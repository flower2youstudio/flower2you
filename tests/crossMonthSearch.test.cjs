const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const clone = (x) => structuredClone(x);

function makeStore(keyName = 'id', initialItems = []) {
  const map = new Map(initialItems.map((x) => [x[keyName], clone(x)]));
  return {
    map,
    toArray: async () => clone([...map.values()]),
    get: async (id) => clone(map.get(id)),
    bulkGet: async (ids) => ids.map((id) => clone(map.get(id))),
    put: async (row) => map.set(row[keyName], clone(row)),
    bulkPut: async (items) => items.forEach((row) => map.set(row[keyName], clone(row))),
    delete: async (id) => map.delete(id),
    bulkDelete: async (ids) => ids.forEach((id) => map.delete(id)),
    clear: async () => map.clear()
  };
}

async function createHarness({
  initialProjects = [],
  respond = () => ({ data: [], error: null }),
  failBulkGet = false,
  nowFn = null
} = {}) {
  const requests = [];
  const warnings = [];
  const projectsStore = makeStore('id', initialProjects);
  if (failBulkGet) {
    projectsStore.bulkGet = async () => {
      throw new Error('IDB read failed');
    };
  }

  const db = {
    transaction: async (_mode, _table, cb) => cb(),
    projects: projectsStore,
    quotations: makeStore('id'),
    material_rates: makeStore('id'),
    delivery_locations: makeStore('id'),
    artists: makeStore('id'),
    customers: makeStore('id'),
    staff: makeStore('id'),
    sync_meta: makeStore('key')
  };

  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'test-user' } } } }) },
    from(table) {
      const q = { table, op: 'select', calls: {} };
      for (const method of ['select', 'or', 'in', 'eq', 'gte', 'lte', 'order', 'limit', 'range', 'maybeSingle', 'single']) {
        q[method] = (...args) => {
          q.calls[method] = args;
          return q;
        };
      }
      q.then = (ok, fail) => {
        requests.push(q);
        return Promise.resolve().then(() => respond(q)).then(ok, fail);
      };
      return q;
    },
    rpc(name, payload) {
      const q = { table: name, op: 'rpc', payload };
      requests.push(q);
      return Promise.resolve().then(() => respond(q));
    },
    channel() {
      return { on() { return this; }, subscribe() { return this; }, send: async () => {} };
    },
    removeChannel() {}
  };

  const schemas = await import(pathToFileURL(path.join(root, 'src/schemas/index.js')));
  const warehouseMock = {
    resetWarehouseAuthSession: () => {},
    onWarehouseAuthSessionChange: () => () => {},
    initWarehouseAuthListener: () => {},
    generateIdempotencyKey: () => '00000000-0000-4000-8000-000000000001',
    dispatchWarehouseCommand: () => Promise.resolve({ success: true }),
    loadWarehouseSummary: () => Promise.resolve({}),
    loadCashSummary: () => Promise.resolve({}),
    loadWarehouseOperations: () => Promise.resolve({}),
    loadWarehouseHistory: () => Promise.resolve({}),
    createItem: () => Promise.resolve({ success: true }),
    saveItemMetadata: () => Promise.resolve({ success: true }),
    addAssetUnit: () => Promise.resolve({ success: true })
  };

  class MockDate extends Date {
    static now() {
      return nowFn ? nowFn() : Date.now();
    }
  }

  const context = vm.createContext({
    console: {
      log() {},
      warn(...args) { warnings.push(args); },
      error() {}
    },
    Date: nowFn ? MockDate : Date,
    Map,
    Set,
    Promise,
    JSON,
    Uint8Array,
    Math
  });

  const mod = new vm.SourceTextModule(
    fs.readFileSync(path.join(root, 'src/services/syncService.js'), 'utf8'),
    { context }
  );
  await mod.link((specifier) => {
    const exports = specifier.includes('supabaseClient')
      ? { supabase: client, getActiveClient: () => client }
      : specifier === './db'
        ? { db }
        : specifier.includes('formatters')
          ? { generateTrackingToken: () => '' }
          : specifier.includes('warehouseService')
            ? warehouseMock
            : schemas;
    return new vm.SyntheticModule(
      Object.keys(exports),
      function () {
        for (const [k, v] of Object.entries(exports)) this.setExport(k, v);
      },
      { context }
    );
  });
  await mod.evaluate();

  return { api: mod.namespace, requests, warnings, projectsStore };
}

test('sanitizeSearchTermForPostgrest preserves Thai names, project codes, and spaces while stripping unsafe operators', async () => {
  const { api } = await createHarness();
  const { sanitizeSearchTermForPostgrest } = api;

  assert.equal(sanitizeSearchTermForPostgrest('  คุณสมชาย ใจดี  '), 'คุณสมชาย ใจดี');
  assert.equal(sanitizeSearchTermForPostgrest('P-0354'), 'P-0354');
  assert.equal(sanitizeSearchTermForPostgrest('  น้องเมย์  ลาดพร้าว '), 'น้องเมย์  ลาดพร้าว');
  assert.equal(sanitizeSearchTermForPostgrest('P-0354,name.ilike.(%admin%)*\\'), 'P-0354name.ilike.admin');
  assert.equal(sanitizeSearchTermForPostgrest(' ,()*%\\ '), '');
  assert.equal(sanitizeSearchTermForPostgrest('   '), '');
  assert.equal(sanitizeSearchTermForPostgrest(null), '');
  assert.equal(sanitizeSearchTermForPostgrest(undefined), '');
});

test('searchProjectsAcrossAllDates returns [] on blank or unsafe-only input with 0 network queries', async () => {
  const { api, requests } = await createHarness();

  assert.deepEqual(clone(await api.searchProjectsAcrossAllDates('')), []);
  assert.deepEqual(clone(await api.searchProjectsAcrossAllDates('   ')), []);
  assert.deepEqual(clone(await api.searchProjectsAcrossAllDates(',()*%\\')), []);
  assert.equal(requests.length, 0);
});

test('searchProjectsAcrossAllDates queries with PROJECT_LIST_COLUMNS & .or(...), preserves local slips/slipsHydratedAt, and caches for 60s', async () => {
  let fakeNow = 1_700_000_000_000;
  const localExisting = {
    id: 'P-0354',
    name: 'งานวันเกิดเก่า',
    images: ['https://lh3.googleusercontent.com/d/img_0354'],
    image: 'https://lh3.googleusercontent.com/d/img_0354',
    slips: ['https://lh3.googleusercontent.com/d/slip_0354'],
    slipsHydratedAt: '2026-09-10T10:00:00Z',
    customerInfo: {
      phone: '0812345678',
      line: '@somchai',
      social: 'fb/somchai',
      email: 'somchai@example.com',
      taxId: '1234567890123',
      address: 'Bangkok'
    },
    updated_at: '2026-09-10T10:00:00Z'
  };

  const remoteRow = {
    id: 'P-0354',
    name: 'งานช่อดอกไม้คุณสมชาย',
    category: 'งานจัดดอกไม้',
    artist_name: 'Nong May',
    customer_name: 'คุณสมชาย ใจดี',
    recipient_name: 'คุณหญิง',
    location_name: 'Impact Arena',
    project_datetime: '2026-09-10T09:00:00Z',
    raw_delivery_start: '2026-09-10T14:00:00',
    delivery_date_display: '2026-09-10 14:00',
    deal_status: 'closed',
    transport_status: 'delivered',
    payment_status: 'paid',
    total_revenue: 15000,
    total_expenses: 5000,
    net_profit: 10000,
    note: 'ส่งด่วน',
    updated_at: '2026-09-10T10:00:00Z'
  };

  const { api, requests, projectsStore } = await createHarness({
    initialProjects: [localExisting],
    nowFn: () => fakeNow,
    respond: (q) => {
      if (q.table === 'projects') return { data: [remoteRow], error: null };
      return { data: [], error: null };
    }
  });

  // First search hits Supabase once
  const results1 = await api.searchProjectsAcrossAllDates(' P-0354 ');
  assert.equal(requests.length, 1);

  const req = requests[0];
  assert.equal(req.table, 'projects');
  assert.deepEqual(clone(req.calls.select), [api.PROJECT_LIST_COLUMNS]);
  assert.deepEqual(clone(req.calls.or), [
    [
      'id.ilike.%P-0354%',
      'name.ilike.%P-0354%',
      'artist_name.ilike.%P-0354%',
      'customer_name.ilike.%P-0354%',
      'recipient_name.ilike.%P-0354%',
      'location_name.ilike.%P-0354%',
      'note.ilike.%P-0354%'
    ].join(',')
  ]);
  assert.deepEqual(clone(req.calls.order), ['project_datetime', { ascending: false }]);
  assert.deepEqual(clone(req.calls.limit), [80]);

  assert.equal(results1.length, 1);
  assert.equal(results1[0].id, 'P-0354');
  assert.equal(results1[0].name, 'งานช่อดอกไม้คุณสมชาย');
  // Local hydrated fields must be preserved
  assert.deepEqual(clone(results1[0].slips), ['https://lh3.googleusercontent.com/d/slip_0354']);
  assert.equal(results1[0].slipsHydratedAt, '2026-09-10T10:00:00Z');
  assert.deepEqual(clone(results1[0].images), ['https://lh3.googleusercontent.com/d/img_0354']);
  assert.equal(results1[0].customerInfo.phone, '0812345678');

  // Persisted to IndexedDB with preserved slips & updated name
  const cachedInDb = projectsStore.map.get('P-0354');
  assert.equal(cachedInDb.name, 'งานช่อดอกไม้คุณสมชาย');
  assert.deepEqual(clone(cachedInDb.slips), ['https://lh3.googleusercontent.com/d/slip_0354']);
  assert.equal(cachedInDb.slipsHydratedAt, '2026-09-10T10:00:00Z');

  // Repeated search within 60s (even with different case) hits cache -> 0 new queries
  fakeNow += 30_000;
  const results2 = await api.searchProjectsAcrossAllDates('p-0354');
  assert.equal(requests.length, 1);
  assert.deepEqual(clone(results2), clone(results1));

  // After TTL expires (60s), queries Supabase again
  fakeNow += 31_000;
  await api.searchProjectsAcrossAllDates('P-0354');
  assert.equal(requests.length, 2);

  // resetProjectLoadCache clears remoteProjectSearchCache immediately
  api.resetProjectLoadCache();
  await api.searchProjectsAcrossAllDates('P-0354');
  assert.equal(requests.length, 3);
});

test('searchProjectsAcrossAllDates caches empty results for 60s and supports includeDetails=true', async () => {
  let fakeNow = 1_700_000_000_000;
  const { api, requests } = await createHarness({
    nowFn: () => fakeNow,
    respond: (q) => {
      if (q.table === 'projects') {
        if (q.calls.or[0].includes('ไม่พบ')) return { data: [], error: null };
        return {
          data: [{ id: 'P-0100', name: 'ช่อดอกไม้พิเศษ', updated_at: '2026-08-01T10:00:00Z' }],
          error: null
        };
      }
      if (q.table === 'project_quotation_items') {
        return { data: [{ id: 'q1', project_id: 'P-0100', category: 'ดอกไม้', detail: 'กุหลาบ', quantity: 2, unit_price: 500, price: 1000 }], error: null };
      }
      if (q.table === 'project_customer_support') {
        return { data: [], error: null };
      }
      if (q.table === 'project_expenses') {
        return { data: [{ id: 'e1', project_id: 'P-0100', category: 'วัสดุ', detail: 'กระดาษห่อ', quantity: 1, unit_price: 200, price: 200 }], error: null };
      }
      return { data: [], error: null };
    }
  });

  // Empty result is cached for 60s
  assert.deepEqual(clone(await api.searchProjectsAcrossAllDates('ไม่พบ')), []);
  assert.equal(requests.length, 1);
  fakeNow += 10_000;
  assert.deepEqual(clone(await api.searchProjectsAcrossAllDates('ไม่พบ')), []);
  assert.equal(requests.length, 1);

  // includeDetails=true fetches child tables and uses detail cache key separately from list cache
  const detailed = await api.searchProjectsAcrossAllDates('P-0100', { includeDetails: true, limit: 25 });
  assert.equal(requests.length, 5); // 1 empty + 1 projects + 3 child tables
  assert.deepEqual(clone(requests[1].calls.limit), [25]);
  assert.equal(detailed.length, 1);
  assert.equal(detailed[0].quotationItems.length, 1);
  assert.equal(detailed[0].quotationItems[0].detail, 'กุหลาบ');
  assert.equal(detailed[0].expenses.length, 1);

  // Second call with includeDetails=true hits detail cache (0 extra queries)
  const detailedCached = await api.searchProjectsAcrossAllDates('p-0100', { includeDetails: true });
  assert.equal(requests.length, 5);
  assert.deepEqual(clone(detailedCached), clone(detailed));
});

test('searchProjectsAcrossAllDates handles Supabase errors and IDB bulkGet failures gracefully', async () => {
  const errHarness = await createHarness({
    respond: () => ({ data: null, error: { message: 'boom' } })
  });
  const resErr = await errHarness.api.searchProjectsAcrossAllDates('P-9999');
  assert.deepEqual(clone(resErr), []);
  assert.equal(errHarness.warnings.length, 1);

  const idbFailHarness = await createHarness({
    failBulkGet: true,
    respond: () => ({
      data: [{ id: 'P-0200', name: 'งานทดสอบ', updated_at: '2026-07-01T00:00:00Z' }],
      error: null
    })
  });
  const resIdb = await idbFailHarness.api.searchProjectsAcrossAllDates('P-0200');
  assert.equal(resIdb.length, 1);
  assert.equal(resIdb[0].id, 'P-0200');
});

test('Plans, Analytics, Finance, and Calendar all wire unified cross-month search consistently', () => {
  const appSrc = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
  const financeSrc = fs.readFileSync(path.join(root, 'src/Finance.jsx'), 'utf8');
  const calendarSrc = fs.readFileSync(path.join(root, 'src/Calendar.jsx'), 'utf8');

  // 1. Plans (App.jsx)
  assert.match(appSrc, /searchProjectsAcrossAllDates/);
  assert.match(appSrc, /if\s*\(!hasSearchQuery\s*&&\s*filter\.dateMode\s*!==\s*'all'\)/);
  assert.match(appSrc, /กำลังค้นหาข้ามทุกเดือนจากข้อความที่พิมพ์/);

  // 2. Analytics (App.jsx)
  assert.match(appSrc, /mode:\s*hasAnalyticsSearch\s*\?\s*'all'\s*:\s*analyticsFilter\.dateMode/);
  assert.match(appSrc, /const\s+dailyWageInAnalytics\s*=\s*hasAnalyticsSearch\s*\?\s*0/);

  // 3. Finance (Finance.jsx)
  assert.match(financeSrc, /searchProjectsAcrossAllDates\(q,\s*\{\s*includeDetails:\s*true\s*\}\)/);
  assert.match(financeSrc, /if\s*\(!hasSearchQuery\s*&&\s*!isDateInSelectedScope\(/);
  assert.match(financeSrc, /effectiveActivities\.find\(/);
  assert.match(financeSrc, /กำลังค้นหาข้ามทุกเดือนจากข้อความที่พิมพ์/);

  // 4. Calendar (Calendar.jsx)
  assert.match(calendarSrc, /searchProjectsAcrossAllDates\(q,\s*\{\s*includeDetails:\s*false\s*\}\)/);
  assert.match(calendarSrc, /ผลการค้นหาข้ามทุกเดือน/);
  assert.match(calendarSrc, /ไปเดือนนี้/);
});
