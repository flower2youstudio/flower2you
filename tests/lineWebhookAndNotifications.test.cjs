const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');

const edgeModuleCache = new Map();

function wrapEdgeFactory(factory) {
  return (deps) => {
    const edgeHandler = factory(deps);
    return async (reqLike, mockRes) => {
      if (reqLike instanceof Request && mockRes === undefined) {
        return edgeHandler(reqLike);
      }
      const method = String(reqLike?.method || 'POST').toUpperCase();
      let url = reqLike?.url || 'https://proj.supabase.co/functions/v1/line-webhook';
      if (url.startsWith('/')) url = `https://proj.supabase.co${url}`;
      if (reqLike?.query?.botId && !url.includes('botId=')) {
        const sep = url.includes('?') ? '&' : '?';
        url = `${url}${sep}botId=${encodeURIComponent(reqLike.query.botId)}`;
      }
      const headers = new Headers();
      for (const [k, v] of Object.entries(reqLike?.headers || {})) {
        if (v !== undefined && v !== null) headers.set(k, String(v));
      }
      let body;
      if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
        if (reqLike?.rawBody !== undefined) {
          body = reqLike.rawBody;
        } else if (reqLike?.body !== undefined) {
          body =
            typeof reqLike.body === 'string' || reqLike.body instanceof Uint8Array
              ? reqLike.body
              : JSON.stringify(reqLike.body);
          if (!headers.has('content-type')) headers.set('content-type', 'application/json');
        }
      }
      const webReq = new Request(url, { method, headers, body });
      const response = await edgeHandler(webReq);
      if (mockRes) {
        mockRes.statusCode = response.status;
        response.headers.forEach((val, key) => {
          mockRes.headers[key.toLowerCase()] = val;
        });
        const text = await response.text();
        mockRes.body = text ? JSON.parse(text) : null;
      }
      return response;
    };
  };
}

async function importEdgeModule(relPath) {
  if (edgeModuleCache.has(relPath)) return edgeModuleCache.get(relPath);
  const fullPath = path.resolve(__dirname, '..', relPath);
  const out = await esbuild.build({
    entryPoints: [fullPath],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    plugins: [
      {
        name: 'deno-npm-compat',
        setup(build) {
          build.onResolve({ filter: /^npm:@supabase\/supabase-js/ }, () => ({
            path: '@supabase/supabase-js',
            external: true,
          }));
        },
      },
    ],
  });
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', out.outputFiles[0].text);
  fn(require, mod, mod.exports);
  const exported = { ...mod.exports };
  if (typeof exported.createLineWebhookHandler === 'function') {
    exported.createLineWebhookHandler = wrapEdgeFactory(exported.createLineWebhookHandler);
  }
  if (typeof exported.createDispatchHandler === 'function') {
    exported.createDispatchHandler = wrapEdgeFactory(exported.createDispatchHandler);
  }
  if (typeof exported.createDiscordSummaryHandler === 'function') {
    exported.createDiscordSummaryHandler = wrapEdgeFactory(exported.createDiscordSummaryHandler);
  }
  edgeModuleCache.set(relPath, exported);
  return exported;
}

const SECRETS = {
  channelSecret: 'super-secret-line-channel-secret-999',
  channelAccessToken: 'super-secret-line-access-token-888',
  discordWebhookUrl: 'https://discord.com/api/webhooks/1234567890/super-secret-discord-token-777',
  serviceRoleKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.super-secret-service-role-key-666',
};

function createMockRes() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: null,
    setHeader(name, value) {
      headers[String(name).toLowerCase()] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end(raw) {
      this.body = raw ? JSON.parse(raw) : null;
      return this;
    },
  };
}

function createInMemoryAdmin(initialState = {}) {
  const tables = {
    line_bots: structuredClone(initialState.line_bots || []),
    staff_line_bindings: structuredClone(initialState.staff_line_bindings || []),
    work_assignments: structuredClone(initialState.work_assignments || []),
    projects: structuredClone(initialState.projects || []),
    tutorials: structuredClone(initialState.tutorials || []),
    staff_users: structuredClone(initialState.staff_users || []),
    discord_webhooks: structuredClone(initialState.discord_webhooks || []),
    notification_logs: structuredClone(initialState.notification_logs || []),
  };

  const authUsers = initialState.authUsers || {};
  const rpcCalls = [];
  const updateCalls = [];

  function matchesFilters(row, filters) {
    return filters.every((f) => {
      const val = row[f.col];
      switch (f.op) {
        case 'eq':
          return val === f.val;
        case 'is':
          return f.val === null ? val === null || val === undefined : val === f.val;
        case 'in':
          return Array.isArray(f.val) && f.val.includes(val);
        case 'gte':
          return String(val || '') >= String(f.val || '');
        case 'lte':
          return String(val || '') <= String(f.val || '');
        case 'gt':
          return String(val || '') > String(f.val || '');
        default:
          return true;
      }
    });
  }

  function createQueryBuilder(tableName) {
    const state = {
      mode: 'select',
      filters: [],
      patch: null,
      insertRows: null,
      orderCol: null,
      orderAsc: true,
      limitNum: null,
      singleMode: null,
    };

    const builder = {
      select() {
        return builder;
      },
      insert(payload) {
        state.mode = 'insert';
        state.insertRows = Array.isArray(payload) ? payload : [payload];
        return builder;
      },
      update(patch) {
        state.mode = 'update';
        state.patch = patch;
        return builder;
      },
      eq(col, val) {
        state.filters.push({ op: 'eq', col, val });
        return builder;
      },
      is(col, val) {
        state.filters.push({ op: 'is', col, val });
        return builder;
      },
      in(col, val) {
        state.filters.push({ op: 'in', col, val });
        return builder;
      },
      gte(col, val) {
        state.filters.push({ op: 'gte', col, val });
        return builder;
      },
      lte(col, val) {
        state.filters.push({ op: 'lte', col, val });
        return builder;
      },
      gt(col, val) {
        state.filters.push({ op: 'gt', col, val });
        return builder;
      },
      order(col, opts = {}) {
        state.orderCol = col;
        state.orderAsc = opts.ascending !== false;
        return builder;
      },
      limit(n) {
        state.limitNum = n;
        return builder;
      },
      maybeSingle() {
        state.singleMode = 'maybeSingle';
        return execute();
      },
      single() {
        state.singleMode = 'single';
        return execute();
      },
      then(resolve, reject) {
        return execute().then(resolve, reject);
      },
    };

    async function execute() {
      const rows = tables[tableName];
      if (!rows) {
        return { data: null, error: { message: `Unknown table ${tableName}` } };
      }

      if (state.mode === 'insert') {
        const inserted = state.insertRows.map((item, idx) => ({
          id: item.id || `${tableName}-${rows.length + idx + 1}`,
          created_at: new Date().toISOString(),
          ...structuredClone(item),
        }));
        rows.push(...inserted);
        if (state.singleMode) {
          return { data: inserted[0] || null, error: null };
        }
        return { data: inserted, error: null };
      }

      if (state.mode === 'update') {
        const matched = rows.filter((r) => matchesFilters(r, state.filters));
        for (const r of matched) {
          Object.assign(r, structuredClone(state.patch));
        }
        updateCalls.push({ table: tableName, patch: structuredClone(state.patch), count: matched.length });
        if (state.singleMode) {
          return { data: matched[0] ? structuredClone(matched[0]) : null, error: null };
        }
        return { data: matched.map((r) => structuredClone(r)), error: null };
      }

      let matched = rows.filter((r) => matchesFilters(r, state.filters));
      if (state.orderCol) {
        matched = [...matched].sort((a, b) => {
          const av = String(a[state.orderCol] ?? '');
          const bv = String(b[state.orderCol] ?? '');
          return state.orderAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }
      if (typeof state.limitNum === 'number') {
        matched = matched.slice(0, state.limitNum);
      }
      const cloned = matched.map((r) => structuredClone(r));

      if (state.singleMode === 'maybeSingle') {
        return { data: cloned[0] || null, error: null };
      }
      if (state.singleMode === 'single') {
        if (!cloned[0]) {
          return { data: null, error: { message: 'Row not found' } };
        }
        return { data: cloned[0], error: null };
      }
      return { data: cloned, error: null };
    }

    return builder;
  }

  return {
    tables,
    rpcCalls,
    updateCalls,
    auth: {
      async getUser(token) {
        const user = authUsers[token];
        if (!user) {
          return { data: { user: null }, error: { message: 'Invalid token' } };
        }
        return { data: { user }, error: null };
      },
    },
    from(tableName) {
      return createQueryBuilder(tableName);
    },
    async rpc(fnName, params) {
      rpcCalls.push({ fnName, params: structuredClone(params) });

      if (fnName === 'claim_work_assignment') {
        const task = tables.work_assignments.find((t) => t.id === params.p_assignment_id);
        if (!task) return { data: { ok: false, code: 'NOT_FOUND' }, error: null };
        if (task.is_voided) return { data: { ok: false, code: 'VOIDED' }, error: null };
        if (task.status !== 'open' || task.assignee_staff_id) {
          return { data: { ok: false, code: 'ALREADY_CLAIMED' }, error: null };
        }
        task.assignee_staff_id = params.p_staff_id;
        task.status = 'in_progress';
        return {
          data: { ok: true, code: 'CLAIMED', status: 'in_progress', assignment_id: task.id },
          error: null,
        };
      }

      if (fnName === 'transition_work_assignment') {
        const task = tables.work_assignments.find((t) => t.id === params.p_assignment_id);
        if (!task) return { data: null, error: { message: 'Work assignment not found' } };
        if (task.assignee_staff_id !== params.p_actor_staff_id) {
          return { data: null, error: { message: 'Forbidden' } };
        }
        if (params.p_action === 'accept' && task.status === 'assigned') {
          task.status = 'in_progress';
          return { data: { ok: true, to_status: 'in_progress' }, error: null };
        }
        if (params.p_action === 'reject' && task.status === 'assigned') {
          task.status = 'rejected';
          task.rejection_reason = params.p_note || '';
          task.effective_amount = 0;
          return { data: { ok: true, to_status: 'rejected', effective_amount: 0 }, error: null };
        }
        if (
          params.p_action === 'submit_review' &&
          (task.status === 'in_progress' || task.status === 'revision_requested')
        ) {
          task.status = 'pending_review';
          task.submission_note = params.p_note || '';
          return { data: { ok: true, to_status: 'pending_review' }, error: null };
        }
        return { data: null, error: { message: 'Invalid transition' } };
      }

      return { data: null, error: { message: `Unhandled RPC ${fnName}` } };
    },
  };
}

function createFetchRecorder(okStatus = 200) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({
      url: String(url),
      method: options.method || 'GET',
      headers: options.headers || {},
      body: options.body ? JSON.parse(options.body) : null,
    });
    return {
      ok: okStatus >= 200 && okStatus < 300,
      status: okStatus,
      async json() {
        return {};
      },
      async text() {
        return '';
      },
    };
  };
  return { calls, fetchImpl };
}

function assertNoSecretsLeaked(value, contextLabel = 'output') {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  for (const [key, secret] of Object.entries(SECRETS)) {
    assert.ok(
      !serialized.includes(secret),
      `Secret "${key}" leaked in ${contextLabel}!`
    );
  }
}

describe('Phase 5B — LINE Webhook, Notification Dispatch & Discord Summary', () => {
  test('1. Rejects missing/invalid X-Line-Signature with HTTP 401 and 0 side effects; accepts valid empty verification', async () => {
    const { createLineWebhookHandler } = await importEdgeModule('supabase/functions/line-webhook/index.ts');
    const { computeLineSignature } = await importEdgeModule('supabase/functions/_shared/lineCrypto.ts');

    const admin = createInMemoryAdmin({
      line_bots: [
        {
          id: 'bot-1',
          name: 'Bot Main',
          channel_access_token: SECRETS.channelAccessToken,
          channel_secret: SECRETS.channelSecret,
          routing_mode: 'shared_pool',
          linked_staff_id: null,
          monthly_push_count: 10,
          monthly_push_month: '2026-12',
          monthly_push_limit: 300,
          is_active: true,
        },
      ],
    });
    const { calls, fetchImpl } = createFetchRecorder();
    const handler = createLineWebhookHandler({
      getAdmin: () => admin,
      fetchImpl,
      getAppUrl: () => 'https://flower2u.test',
    });

    const rawBody = Buffer.from(
      JSON.stringify({
        events: [
          {
            type: 'postback',
            replyToken: 'reply-bad',
            source: { userId: 'U-1' },
            postback: { data: 'action=claim&id=task-1' },
          },
        ],
      }),
      'utf8'
    );

    // 1a. Missing signature -> 401
    const resMissing = createMockRes();
    await handler(
      { method: 'POST', query: { botId: 'bot-1' }, headers: {}, rawBody },
      resMissing
    );
    assert.equal(resMissing.statusCode, 401);
    assert.equal(admin.rpcCalls.length, 0);
    assert.equal(calls.length, 0);
    assertNoSecretsLeaked(resMissing.body, 'missing-sig response');

    // 1b. Invalid signature -> 401
    const resInvalid = createMockRes();
    await handler(
      {
        method: 'POST',
        query: { botId: 'bot-1' },
        headers: { 'x-line-signature': 'invalid-hmac-signature==' },
        rawBody,
      },
      resInvalid
    );
    assert.equal(resInvalid.statusCode, 401);
    assert.equal(admin.rpcCalls.length, 0);
    assert.equal(calls.length, 0);
    assertNoSecretsLeaked(resInvalid.body, 'invalid-sig response');

    // 1c. Non-POST -> 405
    const resGet = createMockRes();
    await handler({ method: 'GET', query: { botId: 'bot-1' }, headers: {} }, resGet);
    assert.equal(resGet.statusCode, 405);

    // 1d. Valid LINE webhook verification with empty events: [] -> 200
    const verifyBody = Buffer.from(JSON.stringify({ destination: 'Ubot', events: [] }), 'utf8');
    const validSig = await computeLineSignature(verifyBody, SECRETS.channelSecret);
    const resVerify = createMockRes();
    await handler(
      {
        method: 'POST',
        url: '/api/line/webhook/bot-1',
        headers: { 'x-line-signature': validSig },
        rawBody: verifyBody,
      },
      resVerify
    );
    assert.equal(resVerify.statusCode, 200);
    assert.equal(resVerify.body.ok, true);
    assert.equal(calls.length, 0);
  });

  test('2. Race-condition postback claim: 1st gets green Flex + Discord; 2nd gets gray Flex with ZERO claimer info', async () => {
    const { createLineWebhookHandler } = await importEdgeModule('supabase/functions/line-webhook/index.ts');
    const { computeLineSignature } = await importEdgeModule('supabase/functions/_shared/lineCrypto.ts');

    const admin = createInMemoryAdmin({
      line_bots: [
        {
          id: 'bot-pool',
          name: 'Pool Bot',
          channel_access_token: SECRETS.channelAccessToken,
          channel_secret: SECRETS.channelSecret,
          routing_mode: 'shared_pool',
          linked_staff_id: null,
          monthly_push_count: 42,
          monthly_push_month: '2026-12',
          monthly_push_limit: 300,
          is_active: true,
        },
      ],
      staff_users: [
        { id: 'STF-FIRST-SECRET', full_name: 'สมหญิง ขยันดี', nickname: 'พี่กิ๊บ', username: 'kib_secret' },
        { id: 'STF-SECOND', full_name: 'สมชาย รอบสอง', nickname: 'บอย', username: 'boy' },
      ],
      staff_line_bindings: [
        { id: 'b-1', staff_id: 'STF-FIRST-SECRET', bot_id: 'bot-pool', line_user_id: 'U-FIRST', is_active: true },
        { id: 'b-2', staff_id: 'STF-SECOND', bot_id: 'bot-pool', line_user_id: 'U-SECOND', is_active: true },
      ],
      work_assignments: [
        {
          id: 'task-open-1',
          project_id: 'P-1001',
          title: 'พับดอกไม้ธนบัตร 50 ช่อ',
          quantity: 50,
          unit_label: 'ช่อ',
          unit_rate: 20,
          total_amount: 1000,
          effective_amount: 1000,
          status: 'open',
          assignee_staff_id: null,
          is_voided: false,
        },
      ],
      discord_webhooks: [
        {
          id: 'dw-1',
          name: 'Admin Channel',
          webhook_url: SECRETS.discordWebhookUrl,
          events: { claimed: true, accepted: true, rejected: true, submitted: true },
          is_active: true,
        },
      ],
    });

    const { calls, fetchImpl } = createFetchRecorder();
    const handler = createLineWebhookHandler({
      getAdmin: () => admin,
      fetchImpl,
      getAppUrl: () => 'https://flower2u.test',
    });

    // Worker 1 claims first
    const body1 = Buffer.from(
      JSON.stringify({
        events: [
          {
            type: 'postback',
            replyToken: 'reply-token-1',
            source: { userId: 'U-FIRST' },
            postback: { data: 'action=claim&id=task-open-1' },
          },
        ],
      }),
      'utf8'
    );
    const res1 = createMockRes();
    await handler(
      {
        method: 'POST',
        query: { botId: 'bot-pool' },
        headers: { 'x-line-signature': await computeLineSignature(body1, SECRETS.channelSecret) },
        rawBody: body1,
      },
      res1
    );

    assert.equal(res1.statusCode, 200);
    const reply1 = calls.find((c) => c.url.includes('/message/reply') && c.body.replyToken === 'reply-token-1');
    assert.ok(reply1, 'Expected LINE Reply API call for 1st claimer');
    assert.ok(
      JSON.stringify(reply1.body).includes('คุณได้รับงานนี้แล้ว'),
      'Expected green claim success Flex message'
    );
    assert.equal(reply1.body.messages[0].contents.header.backgroundColor, '#059669');

    const discordClaim = calls.find((c) => c.url === SECRETS.discordWebhookUrl);
    assert.ok(discordClaim, 'Expected Discord forward on successful claim');
    assert.ok(JSON.stringify(discordClaim.body).includes('กดรับงานว่าง'));

    // Worker 2 tries to claim the SAME task -> ALREADY_CLAIMED
    const body2 = Buffer.from(
      JSON.stringify({
        events: [
          {
            type: 'postback',
            replyToken: 'reply-token-2',
            source: { userId: 'U-SECOND' },
            postback: { data: 'action=claim&id=task-open-1' },
          },
        ],
      }),
      'utf8'
    );
    const res2 = createMockRes();
    await handler(
      {
        method: 'POST',
        query: { botId: 'bot-pool' },
        headers: { 'x-line-signature': await computeLineSignature(body2, SECRETS.channelSecret) },
        rawBody: body2,
      },
      res2
    );

    assert.equal(res2.statusCode, 200);
    const reply2 = calls.find((c) => c.url.includes('/message/reply') && c.body.replyToken === 'reply-token-2');
    assert.ok(reply2, 'Expected LINE Reply API call for 2nd claimer');
    const serializedReply2 = JSON.stringify(reply2.body);
    assert.ok(serializedReply2.includes('งานนี้มีผู้รับดำเนินการเรียบร้อยแล้ว'));
    assert.equal(reply2.body.messages[0].contents.header.backgroundColor, '#64748B');

    // STRICT PRIVACY CHECK: zero claimer ID or name leaked!
    assert.ok(!serializedReply2.includes('STF-FIRST-SECRET'), 'Claimer staff ID must NOT leak!');
    assert.ok(!serializedReply2.includes('สมหญิง'), 'Claimer full name must NOT leak!');
    assert.ok(!serializedReply2.includes('พี่กิ๊บ'), 'Claimer nickname must NOT leak!');
    assert.ok(!serializedReply2.includes('kib_secret'), 'Claimer username must NOT leak!');
    assert.ok(!serializedReply2.includes('U-FIRST'), 'Claimer LINE user ID must NOT leak!');

    // Push count NEVER touched!
    assert.equal(admin.tables.line_bots[0].monthly_push_count, 42);
    assert.equal(
      calls.filter((c) => c.url.includes('/message/push')).length,
      0,
      'Webhook must NEVER call LINE Push API'
    );
  });

  test('3. Webhook Reply API (Thai commands & accept/reject/submit_review) NEVER increments monthly_push_count and ONLY hits /message/reply', async () => {
    const { createLineWebhookHandler } = await importEdgeModule('supabase/functions/line-webhook/index.ts');
    const { computeLineSignature } = await importEdgeModule('supabase/functions/_shared/lineCrypto.ts');

    const admin = createInMemoryAdmin({
      line_bots: [
        {
          id: 'bot-cmd',
          name: 'Staff Bot',
          channel_access_token: SECRETS.channelAccessToken,
          channel_secret: SECRETS.channelSecret,
          routing_mode: 'assigned_staff',
          linked_staff_id: 'STF-10',
          monthly_push_count: 55,
          monthly_push_month: '2026-12',
          monthly_push_limit: 300,
          is_active: true,
        },
      ],
      staff_users: [{ id: 'STF-10', full_name: 'นิภา จัดช่อ', nickname: 'ฟ้า', username: 'fah' }],
      staff_line_bindings: [
        { id: 'b-10', staff_id: 'STF-10', bot_id: 'bot-cmd', line_user_id: 'U-FAH', is_active: true },
      ],
      tutorials: [
        {
          id: 'tut-1',
          title: 'วิธีพับดอกกุหลาบแบงก์ 100',
          category: 'พับธนบัตร',
          description: 'พับทีละกลีบตามขั้นตอน',
          default_unit_rate: 15,
          unit_label: 'ดอก',
          is_active: true,
        },
      ],
      work_assignments: [
        {
          id: 't-open',
          project_id: 'P-1',
          title: 'งานว่าง 1',
          quantity: 10,
          unit_label: 'ชิ้น',
          total_amount: 300,
          effective_amount: 300,
          status: 'open',
          assignee_staff_id: null,
          assigned_date: '2026-12-10',
          is_voided: false,
        },
        {
          id: 't-assigned',
          project_id: 'P-2',
          title: 'งานระบุตัวรอรับ',
          quantity: 5,
          unit_label: 'ชิ้น',
          total_amount: 250,
          effective_amount: 250,
          status: 'assigned',
          assignee_staff_id: 'STF-10',
          assigned_date: '2026-12-11',
          is_voided: false,
        },
        {
          id: 't-assigned-reject',
          project_id: 'P-2B',
          title: 'งานระบุตัวปฏิเสธ',
          quantity: 3,
          unit_label: 'ชิ้น',
          total_amount: 150,
          effective_amount: 150,
          status: 'assigned',
          assignee_staff_id: 'STF-10',
          assigned_date: '2026-12-11',
          is_voided: false,
        },
        {
          id: 't-progress',
          project_id: 'P-3',
          tutorial_id: 'tut-1',
          title: 'งานกำลังทำ',
          quantity: 20,
          unit_label: 'ดอก',
          unit_rate: 15,
          total_amount: 300,
          effective_amount: 300,
          status: 'in_progress',
          assignee_staff_id: 'STF-10',
          assigned_date: '2026-12-12',
          steps_snapshot: ['ขั้นตอน 1'],
          media_snapshot: [],
          is_voided: false,
        },
        {
          id: 't-rev',
          project_id: 'P-4',
          title: 'งานต้องแก้',
          quantity: 5,
          unit_label: 'ช่อ',
          total_amount: 500,
          effective_amount: 500,
          status: 'revision_requested',
          revision_note: 'ปรับริบบิ้นให้แน่นขึ้น',
          assignee_staff_id: 'STF-10',
          assigned_date: '2026-12-12',
          is_voided: false,
        },
        {
          id: 't-wait-pay',
          project_id: 'P-5',
          title: 'งานรอโอน',
          total_amount: 450,
          effective_amount: 450,
          status: 'waiting_payout',
          assignee_staff_id: 'STF-10',
          assigned_date: '2026-12-05',
          is_voided: false,
        },
        {
          id: 't-paid',
          project_id: 'P-6',
          title: 'งานโอนแล้ว',
          total_amount: 800,
          effective_amount: 800,
          status: 'paid',
          assignee_staff_id: 'STF-10',
          assigned_date: '2026-12-02',
          is_voided: false,
        },
      ],
      discord_webhooks: [
        {
          id: 'dw-1',
          name: 'Ops',
          webhook_url: SECRETS.discordWebhookUrl,
          events: { accepted: true, rejected: true, submitted: true },
          is_active: true,
        },
      ],
    });

    const { calls, fetchImpl } = createFetchRecorder();
    const handler = createLineWebhookHandler({
      getAdmin: () => admin,
      fetchImpl,
      getAppUrl: () => 'https://flower2u.test',
      now: () => new Date('2026-12-16T09:00:00Z'),
    });

    const commands = ['งานว่าง', 'งานค้าง', 'แก้ไข', 'ยอดเงิน', 'วิธีทำ', 'เมนู'];
    const events = [
      ...commands.map((text, idx) => ({
        type: 'message',
        replyToken: `rt-cmd-${idx}`,
        source: { userId: 'U-FAH' },
        message: { type: 'text', text },
      })),
      {
        type: 'postback',
        replyToken: 'rt-accept',
        source: { userId: 'U-FAH' },
        postback: { data: 'action=accept&id=t-assigned' },
      },
      {
        type: 'postback',
        replyToken: 'rt-reject',
        source: { userId: 'U-FAH' },
        postback: { data: 'action=reject&id=t-assigned-reject' },
      },
      {
        type: 'postback',
        replyToken: 'rt-submit',
        source: { userId: 'U-FAH' },
        postback: { data: 'action=submit_review&id=t-progress' },
      },
    ];

    const rawBody = Buffer.from(JSON.stringify({ events }), 'utf8');
    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        query: { botId: 'bot-cmd' },
        headers: { 'x-line-signature': await computeLineSignature(rawBody, SECRETS.channelSecret) },
        rawBody,
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.processed, events.length);

    const lineReplyCalls = calls.filter((c) => c.url === 'https://api.line.me/v2/bot/message/reply');
    const linePushCalls = calls.filter((c) => c.url.includes('/message/push'));
    assert.equal(lineReplyCalls.length, events.length, 'Every command & postback must use Reply API');
    assert.equal(linePushCalls.length, 0, 'Webhook must NEVER call LINE Push API');

    // Verify monthly_push_count NEVER changed
    assert.equal(admin.tables.line_bots[0].monthly_push_count, 55);
    assert.equal(
      admin.updateCalls.filter((u) => u.table === 'line_bots').length,
      0,
      'Webhook must never update line_bots quota counter'
    );

    // Verify wallet summary response (rt-cmd-3)
    const walletReply = lineReplyCalls.find((c) => c.body.replyToken === 'rt-cmd-3');
    const walletText = JSON.stringify(walletReply.body);
    assert.ok(walletText.includes('฿450'), 'Wallet summary should show waiting total ฿450');
    assert.ok(walletText.includes('฿800'), 'Wallet summary should show paid total ฿800');
    assert.ok(walletText.includes('฿1,250'), 'Wallet summary should show combined total ฿1,250');

    // Verify tutorial carousel response (rt-cmd-4)
    const tutorialReply = lineReplyCalls.find((c) => c.body.replyToken === 'rt-cmd-4');
    assert.ok(JSON.stringify(tutorialReply.body).includes('วิธีพับดอกกุหลาบแบงก์ 100'));

    // Verify submitted review reply (rt-submit)
    const submitReply = lineReplyCalls.find((c) => c.body.replyToken === 'rt-submit');
    assert.ok(JSON.stringify(submitReply.body).includes('ส่งตรวจงานแล้ว'));

    // Verify Discord forwarded accepted, rejected, submitted
    const discordCalls = calls.filter((c) => c.url === SECRETS.discordWebhookUrl);
    assert.equal(discordCalls.length, 3);
    assertNoSecretsLeaked(res.body, 'webhook commands response');
    assertNoSecretsLeaked(admin.tables.notification_logs, 'webhook notification logs');
  });

  test('4. Account linking "ผูกบัญชี 123456" binds line_user_id, clears link_code, and replies confirmation', async () => {
    const { createLineWebhookHandler } = await importEdgeModule('supabase/functions/line-webhook/index.ts');
    const { computeLineSignature } = await importEdgeModule('supabase/functions/_shared/lineCrypto.ts');

    const admin = createInMemoryAdmin({
      line_bots: [
        {
          id: 'bot-link',
          name: 'Bot Link',
          channel_access_token: SECRETS.channelAccessToken,
          channel_secret: SECRETS.channelSecret,
          routing_mode: 'shared_pool',
          linked_staff_id: null,
          monthly_push_count: 0,
          monthly_push_month: '2026-12',
          monthly_push_limit: 300,
          is_active: true,
        },
      ],
      staff_users: [{ id: 'STF-22', full_name: 'มาลี สายดอกไม้', nickname: 'มิ้นท์', username: 'mint' }],
      staff_line_bindings: [
        {
          id: 'bind-22',
          staff_id: 'STF-22',
          bot_id: 'bot-link',
          line_user_id: null,
          link_code: '123456',
          link_code_expires_at: '2026-12-16T10:00:00Z',
          linked_at: null,
          is_active: true,
        },
      ],
    });

    const { calls, fetchImpl } = createFetchRecorder();
    const handler = createLineWebhookHandler({
      getAdmin: () => admin,
      fetchImpl,
      getAppUrl: () => 'https://flower2u.test',
      now: () => new Date('2026-12-16T09:50:00Z'),
    });

    const rawBody = Buffer.from(
      JSON.stringify({
        events: [
          {
            type: 'message',
            replyToken: 'rt-link-ok',
            source: { userId: 'U-MINT-NEW' },
            message: { type: 'text', text: 'ผูกบัญชี 123456' },
          },
        ],
      }),
      'utf8'
    );

    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        query: { botId: 'bot-link' },
        headers: { 'x-line-signature': await computeLineSignature(rawBody, SECRETS.channelSecret) },
        rawBody,
      },
      res
    );

    assert.equal(res.statusCode, 200);
    const updatedBinding = admin.tables.staff_line_bindings[0];
    assert.equal(updatedBinding.line_user_id, 'U-MINT-NEW');
    assert.equal(updatedBinding.link_code, null);
    assert.equal(updatedBinding.link_code_expires_at, null);
    assert.ok(updatedBinding.linked_at, 'linked_at should be stamped');

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://api.line.me/v2/bot/message/reply');
    assert.ok(JSON.stringify(calls[0].body).includes('ผูกบัญชีเรียบร้อยแล้ว'));
    assert.equal(admin.tables.line_bots[0].monthly_push_count, 0);
    assert.equal(admin.tables.notification_logs[0].channel, 'line_reply');
  });

  test('5. Dispatch enforces 300/300 quota cap (skipped_quota) and triggers Discord 90% alert on 269 -> 270', async () => {
    const { createDispatchHandler } = await importEdgeModule('supabase/functions/notifications-dispatch/index.ts');

    const admin = createInMemoryAdmin({
      authUsers: {
        'admin-jwt': { id: 'auth-admin-1' },
        'worker-jwt': { id: 'auth-worker-1' },
      },
      staff_users: [
        {
          id: 'STF-ADMIN',
          auth_user_id: 'auth-admin-1',
          full_name: 'หัวหน้า ร้านดอกไม้',
          nickname: 'บอส',
          is_active: true,
          roles: { name: 'admin', can_manage_users: true, can_manage_tasks: true },
        },
        {
          id: 'STF-WORKER',
          auth_user_id: 'auth-worker-1',
          full_name: 'พนักงาน หนึ่ง',
          nickname: 'เอก',
          is_active: true,
          roles: { name: 'staff', can_manage_users: false, can_manage_tasks: false },
        },
      ],
      line_bots: [
        {
          id: 'bot-full',
          name: 'Bot Full 300',
          line_official_id: '@fullbot',
          channel_access_token: SECRETS.channelAccessToken,
          routing_mode: 'assigned_staff',
          linked_staff_id: 'STF-WORKER',
          push_events: { new_assigned: true, new_open: true, revision_requested: true, paid: true },
          monthly_push_count: 300,
          monthly_push_month: '2026-12',
          monthly_push_limit: 300,
          is_active: true,
        },
        {
          id: 'bot-269',
          name: 'Bot Almost Full',
          line_official_id: '@bot269',
          channel_access_token: SECRETS.channelAccessToken,
          routing_mode: 'shared_pool',
          linked_staff_id: null,
          push_events: { new_assigned: true, new_open: true, revision_requested: true, paid: true },
          monthly_push_count: 269,
          monthly_push_month: '2026-12',
          monthly_push_limit: 300,
          is_active: true,
        },
      ],
      staff_line_bindings: [
        { id: 'b-full', staff_id: 'STF-WORKER', bot_id: 'bot-full', line_user_id: 'U-W1', is_active: true },
        { id: 'b-269', staff_id: 'STF-WORKER', bot_id: 'bot-269', line_user_id: 'U-W2', is_active: true },
      ],
      work_assignments: [
        {
          id: 'task-assign-1',
          project_id: 'P-900',
          title: 'จัดซุ้มดอกไม้',
          quantity: 2,
          unit_label: 'ซุ้ม',
          total_amount: 1200,
          effective_amount: 1200,
          status: 'assigned',
          assignee_staff_id: 'STF-WORKER',
          is_voided: false,
        },
      ],
      discord_webhooks: [
        {
          id: 'dw-ops',
          name: 'Ops Discord',
          webhook_url: SECRETS.discordWebhookUrl,
          events: { created: true, paid: true },
          is_active: true,
        },
      ],
    });

    const { calls, fetchImpl } = createFetchRecorder();
    const handler = createDispatchHandler({
      getAdmin: () => admin,
      fetchImpl,
      getAppUrl: () => 'https://flower2u.test',
      now: () => new Date('2026-12-16T08:00:00Z'),
    });

    // 5a. Non-admin cannot invoke test_line -> 403
    const resNonAdmin = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer worker-jwt' },
        body: { eventType: 'test_line', botId: 'bot-269', staff_id: 'STF-ADMIN' },
      },
      resNonAdmin
    );
    assert.equal(resNonAdmin.statusCode, 403);

    // 5b. Unauthenticated request -> 401
    const resUnauth = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: {},
        body: { eventType: 'new_assigned', assignmentId: 'task-assign-1' },
      },
      resUnauth
    );
    assert.equal(resUnauth.statusCode, 401);

    // 5c. Dispatch new_assigned: bot-full skips (300/300), bot-269 pushes (269 -> 270) + triggers 90% Discord warning!
    const resDispatch = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer admin-jwt' },
        body: {
          eventType: 'new_assigned',
          assignmentId: 'task-assign-1',
        },
      },
      resDispatch
    );

    assert.equal(resDispatch.statusCode, 200);
    assert.equal(resDispatch.body.ok, true);
    assert.equal(resDispatch.body.lineSent, 1);
    assert.equal(resDispatch.body.lineSkippedQuota, 1);
    assert.equal(resDispatch.body.discordSent, 1);

    // Verify exact LINE Push calls: ONLY 1 (to U-W2 via bot-269; ZERO to U-W1 via bot-full!)
    const linePushCalls = calls.filter((c) => c.url === 'https://api.line.me/v2/bot/message/push');
    assert.equal(linePushCalls.length, 1);
    assert.equal(linePushCalls[0].body.to, 'U-W2');

    // Verify bot counters
    assert.equal(admin.tables.line_bots[0].monthly_push_count, 300);
    assert.equal(admin.tables.line_bots[1].monthly_push_count, 270);

    // Verify skipped_quota log exists
    const skippedLog = admin.tables.notification_logs.find(
      (l) => l.bot_id === 'bot-full' && l.status === 'skipped_quota'
    );
    assert.ok(skippedLog, 'Expected skipped_quota log for bot-full');

    // Verify Discord received BOTH the 90% quota warning embed AND the created task event embed!
    const discordCalls = calls.filter((c) => c.url === SECRETS.discordWebhookUrl);
    assert.equal(discordCalls.length, 2);
    const quotaWarningCall = discordCalls.find((c) =>
      JSON.stringify(c.body).includes('โควต้า LINE Push ใกล้เต็ม')
    );
    assert.ok(quotaWarningCall, 'Expected 90% quota warning embed to Discord on 269 -> 270');
    assert.ok(JSON.stringify(quotaWarningCall.body).includes('270/300'));

    assertNoSecretsLeaked(resDispatch.body, 'dispatch response');
    assertNoSecretsLeaked(admin.tables.notification_logs, 'dispatch logs');
  });

  test('6. Dispatch deduplicates repeat calls with the same idempotencyKey', async () => {
    const { createDispatchHandler } = await importEdgeModule('supabase/functions/notifications-dispatch/index.ts');

    const admin = createInMemoryAdmin({
      authUsers: { 'admin-jwt': { id: 'auth-admin-1' } },
      staff_users: [
        {
          id: 'STF-ADMIN',
          auth_user_id: 'auth-admin-1',
          full_name: 'Admin',
          is_active: true,
          roles: { name: 'admin', can_manage_users: true, can_manage_tasks: true },
        },
      ],
      work_assignments: [
        {
          id: 'task-dup',
          project_id: 'P-1',
          title: 'งานทดสอบกันส่งซ้ำ',
          total_amount: 500,
          effective_amount: 500,
          status: 'paid',
          assignee_staff_id: 'STF-ADMIN',
          is_voided: false,
        },
      ],
      discord_webhooks: [
        {
          id: 'dw-1',
          name: 'Ops',
          webhook_url: SECRETS.discordWebhookUrl,
          events: { paid: true },
          is_active: true,
        },
      ],
    });

    const { calls, fetchImpl } = createFetchRecorder();
    const handler = createDispatchHandler({
      getAdmin: () => admin,
      fetchImpl,
      getAppUrl: () => 'https://flower2u.test',
    });

    const req = {
      method: 'POST',
      headers: { authorization: 'Bearer admin-jwt' },
      body: {
        eventType: 'paid',
        assignmentId: 'task-dup',
        idempotencyKey: 'paid:task-dup:v1',
      },
    };

    const res1 = createMockRes();
    await handler(req, res1);
    assert.equal(res1.statusCode, 200);
    assert.equal(res1.body.discordSent, 1);
    assert.equal(calls.length, 1);

    // Second call with identical idempotencyKey -> skipped duplicate, 0 new network calls
    const res2 = createMockRes();
    await handler(req, res2);
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body.ok, true);
    assert.equal(res2.body.skipped, 'duplicate');
    assert.equal(calls.length, 1, 'Duplicate call must NOT fire another webhook');
  });

  test('7. discord-summary aggregates all 6 metrics accurately and rejects non-manager callers with HTTP 403', async () => {
    const { createDiscordSummaryHandler } = await importEdgeModule(
      'supabase/functions/discord-summary/index.ts'
    );

    const admin = createInMemoryAdmin({
      authUsers: {
        'manager-jwt': { id: 'auth-mgr' },
        'worker-jwt': { id: 'auth-worker' },
      },
      staff_users: [
        {
          id: 'STF-MGR',
          auth_user_id: 'auth-mgr',
          full_name: 'ผู้จัดการ',
          is_active: true,
          roles: { name: 'supervisor', can_manage_users: false, can_manage_tasks: true },
        },
        {
          id: 'STF-WRK',
          auth_user_id: 'auth-worker',
          full_name: 'ช่างทั่วไป',
          is_active: true,
          roles: { name: 'worker', can_manage_users: false, can_manage_tasks: false },
        },
      ],
      work_assignments: [
        // Open + overdue
        { id: '1', status: 'open', deadline_at: '2026-12-15T10:00:00Z', effective_amount: 100, is_voided: false },
        // Open + not overdue
        { id: '2', status: 'open', deadline_at: '2026-12-20T10:00:00Z', effective_amount: 100, is_voided: false },
        // In progress + overdue
        { id: '3', status: 'in_progress', deadline_at: '2026-12-16T01:00:00Z', effective_amount: 200, is_voided: false },
        // Pending review + not overdue
        { id: '4', status: 'pending_review', deadline_at: '2026-12-18T10:00:00Z', effective_amount: 300, is_voided: false },
        // Rejected (past deadline, must NOT count as overdue)
        { id: '5', status: 'rejected', deadline_at: '2026-12-10T10:00:00Z', effective_amount: 0, is_voided: false },
        // Waiting payout #1 (past deadline, must NOT count as overdue)
        { id: '6', status: 'waiting_payout', deadline_at: '2026-12-10T10:00:00Z', effective_amount: 450.5, is_voided: false },
        // Waiting payout #2
        { id: '7', status: 'waiting_payout', deadline_at: null, effective_amount: 300.25, is_voided: false },
        // Voided row (must be completely ignored)
        { id: '8', status: 'waiting_payout', deadline_at: '2026-12-01T00:00:00Z', effective_amount: 9999, is_voided: true },
      ],
      discord_webhooks: [
        {
          id: 'dw-sum-1',
          name: 'Daily Summary Channel',
          webhook_url: SECRETS.discordWebhookUrl,
          events: { daily_summary: true },
          is_active: true,
        },
        {
          id: 'dw-sum-disabled',
          name: 'Disabled Summary Channel',
          webhook_url: 'https://discord.com/api/webhooks/000/disabled-secret',
          events: { daily_summary: false },
          is_active: true,
        },
      ],
    });

    const { calls, fetchImpl } = createFetchRecorder();
    const handler = createDiscordSummaryHandler({
      getAdmin: () => admin,
      fetchImpl,
      getAppUrl: () => 'https://flower2u.test',
      now: () => new Date('2026-12-16T12:00:00Z'),
    });

    // Non-manager rejected with 403
    const resForbidden = createMockRes();
    await handler(
      { method: 'POST', headers: { authorization: 'Bearer worker-jwt' } },
      resForbidden
    );
    assert.equal(resForbidden.statusCode, 403);
    assert.equal(calls.length, 0);

    // Manager succeeds
    const resOk = createMockRes();
    await handler(
      { method: 'POST', headers: { authorization: 'Bearer manager-jwt' } },
      resOk
    );

    assert.equal(resOk.statusCode, 200);
    assert.equal(resOk.body.ok, true);
    assert.equal(resOk.body.sentCount, 1);
    assert.deepEqual(resOk.body.stats, {
      openCount: 2,
      inProgressCount: 1,
      pendingReviewCount: 1,
      rejectedCount: 1,
      overdueCount: 2,
      waitingPayoutCount: 2,
      waitingPayoutTotal: 750.75,
    });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, SECRETS.discordWebhookUrl);
    assert.ok(JSON.stringify(calls[0].body).includes('750.75'));
    assertNoSecretsLeaked(resOk.body, 'discord-summary response');
    assertNoSecretsLeaked(admin.tables.notification_logs, 'discord-summary logs');
  });

  test('8. All 8 Discord embed builders produce valid rich embeds and zero secrets leak anywhere', async () => {
    const {
      DISCORD_EVENT_COLORS,
      buildTaskEventEmbed,
      buildQuotaWarningEmbed,
      buildDailySummaryEmbed,
    } = await importEdgeModule('supabase/functions/_shared/discordBuilder.ts');

    const eventTypes = [
      'created',
      'claimed',
      'accepted',
      'rejected',
      'submitted',
      'revision_requested',
      'waiting_payout',
      'paid',
    ];

    const sampleTask = {
      id: 'task-embed-1',
      project_id: 'P-777',
      title: 'จัดช่อดอกไม้รับปริญญา',
      quantity: 3,
      unit_label: 'ช่อ',
      total_amount: 900,
      deadline_at: '2026-12-20T09:00:00Z',
      rejection_reason: 'ติดงานอื่น',
      revision_note: 'เพิ่มโบว์สีขาว',
      submission_note: 'ส่งครบเรียบร้อย',
      voucher_number: 'PV-202612-001',
    };

    for (const evt of eventTypes) {
      const payload = buildTaskEventEmbed(
        evt,
        { task: sampleTask, actorName: 'น้องพลอย', source: 'web' },
        'https://flower2u.test'
      );
      assert.ok(Array.isArray(payload.embeds) && payload.embeds.length === 1, `Embed missing for ${evt}`);
      const embed = payload.embeds[0];
      assert.ok(typeof embed.title === 'string' && embed.title.length > 0);
      assert.equal(embed.color, DISCORD_EVENT_COLORS[evt]);
      assert.ok(embed.description.includes('https://flower2u.test/tasks?taskId=task-embed-1'));
      assert.ok(Array.isArray(embed.fields) && embed.fields.length >= 3);
      assertNoSecretsLeaked(payload, `discord embed ${evt}`);
    }

    const quotaEmbed = buildQuotaWarningEmbed({
      name: 'Bot Main',
      line_official_id: '@flower2u',
      monthly_push_count: 270,
      monthly_push_limit: 300,
      monthly_push_month: '2026-12',
    });
    assert.equal(quotaEmbed.embeds[0].color, DISCORD_EVENT_COLORS.quota_warning);
    assert.ok(quotaEmbed.embeds[0].description.includes('270/300'));
    assertNoSecretsLeaked(quotaEmbed, 'quota warning embed');

    const dailyEmbed = buildDailySummaryEmbed(
      {
        openCount: 3,
        inProgressCount: 4,
        pendingReviewCount: 2,
        rejectedCount: 1,
        overdueCount: 1,
        waitingPayoutCount: 5,
        waitingPayoutTotal: 2400,
      },
      'https://flower2u.test'
    );
    assert.equal(dailyEmbed.embeds[0].color, DISCORD_EVENT_COLORS.daily_summary);
    assert.equal(dailyEmbed.embeds[0].fields.length, 6);
    assertNoSecretsLeaked(dailyEmbed, 'daily summary embed');
  });

  test('9. Unlinked user sending /chatid or /id receives 2-bubble free Reply with exact lineUserId and 0 push quota usage', async () => {
    const { createLineWebhookHandler } = await importEdgeModule('supabase/functions/line-webhook/index.ts');
    const { computeLineSignature } = await importEdgeModule('supabase/functions/_shared/lineCrypto.ts');

    const admin = createInMemoryAdmin({
      line_bots: [
        {
          id: 'bot-chatid',
          name: 'Bot ChatId',
          channel_access_token: SECRETS.channelAccessToken,
          channel_secret: SECRETS.channelSecret,
          routing_mode: 'shared_pool',
          linked_staff_id: null,
          monthly_push_count: 17,
          monthly_push_month: '2026-12',
          monthly_push_limit: 300,
          is_active: true,
        },
      ],
      staff_line_bindings: [],
    });

    const { calls, fetchImpl } = createFetchRecorder();
    const handler = createLineWebhookHandler({
      getAdmin: () => admin,
      fetchImpl,
      getAppUrl: () => 'https://flower2u.test',
    });

    const userId1 = 'U1234567890abcdef1234567890abcdef';
    const userId2 = 'U9876543210fedcba9876543210fedcba';

    const rawBody = Buffer.from(
      JSON.stringify({
        events: [
          {
            type: 'message',
            replyToken: 'rt-chatid-1',
            source: { userId: userId1 },
            message: { type: 'text', text: '/chatid' },
          },
          {
            type: 'message',
            replyToken: 'rt-chatid-2',
            source: { userId: userId2 },
            message: { type: 'text', text: '/id' },
          },
        ],
      }),
      'utf8'
    );

    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        query: { botId: 'bot-chatid' },
        headers: { 'x-line-signature': await computeLineSignature(rawBody, SECRETS.channelSecret) },
        rawBody,
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.processed, 2);

    const replyCalls = calls.filter((c) => c.url === 'https://api.line.me/v2/bot/message/reply');
    const pushCalls = calls.filter((c) => c.url.includes('/message/push'));
    assert.equal(replyCalls.length, 2, 'Both /chatid and /id must use Reply API');
    assert.equal(pushCalls.length, 0, 'Must never invoke LINE Push API');
    assert.equal(calls.length, 2, 'Only Reply API endpoints should be called');

    // Verify 0 monthly_push_count increment
    assert.equal(admin.tables.line_bots[0].monthly_push_count, 17);
    assert.equal(
      admin.updateCalls.filter((u) => u.table === 'line_bots').length,
      0,
      'Must never update line_bots push quota'
    );

    // Verify /chatid reply bubbles
    const reply1 = replyCalls.find((c) => c.body.replyToken === 'rt-chatid-1');
    assert.ok(reply1);
    assert.equal(reply1.body.messages.length, 2);
    assert.equal(reply1.body.messages[0].type, 'text');
    assert.equal(reply1.body.messages[1].type, 'text');
    assert.strictEqual(reply1.body.messages[1].text, userId1);

    // Verify /id reply bubbles
    const reply2 = replyCalls.find((c) => c.body.replyToken === 'rt-chatid-2');
    assert.ok(reply2);
    assert.equal(reply2.body.messages.length, 2);
    assert.equal(reply2.body.messages[0].type, 'text');
    assert.equal(reply2.body.messages[1].type, 'text');
    assert.strictEqual(reply2.body.messages[1].text, userId2);

    // Verify audit logs
    const chatIdLogs = admin.tables.notification_logs.filter(
      (l) => l.channel === 'line_reply' && l.event_type === 'cmd_chatid' && l.status === 'sent'
    );
    assert.equal(chatIdLogs.length, 2);
    assertNoSecretsLeaked(res.body, 'chatid response');
    assertNoSecretsLeaked(admin.tables.notification_logs, 'chatid notification logs');
  });

  test('10. Supabase Edge Functions: OPTIONS CORS preflight, ?botId= query routing, and x-cron-secret scheduled Discord summary', async () => {
    const { createLineWebhookHandler } = await importEdgeModule('supabase/functions/line-webhook/index.ts');
    const { createDispatchHandler } = await importEdgeModule('supabase/functions/notifications-dispatch/index.ts');
    const { createDiscordSummaryHandler } = await importEdgeModule('supabase/functions/discord-summary/index.ts');
    const { computeLineSignature } = await importEdgeModule('supabase/functions/_shared/lineCrypto.ts');

    const admin = createInMemoryAdmin({
      line_bots: [
        {
          id: 'bot-edge-query',
          name: 'Edge Query Bot',
          channel_access_token: SECRETS.channelAccessToken,
          channel_secret: SECRETS.channelSecret,
          routing_mode: 'shared_pool',
          linked_staff_id: null,
          monthly_push_count: 0,
          monthly_push_month: '2026-12',
          monthly_push_limit: 300,
          is_active: true,
        },
      ],
      work_assignments: [
        { id: 't-cron-1', status: 'open', effective_amount: 200, is_voided: false },
      ],
      discord_webhooks: [
        {
          id: 'wh-cron',
          name: 'Daily Ops',
          webhook_url: SECRETS.discordWebhookUrl,
          events: { daily_summary: true },
          is_active: true,
        },
      ],
    });
    const { calls, fetchImpl } = createFetchRecorder();

    const webhookHandler = createLineWebhookHandler({ getAdmin: () => admin, fetchImpl });
    const dispatchHandler = createDispatchHandler({ getAdmin: () => admin, fetchImpl });
    const summaryHandler = createDiscordSummaryHandler({
      getAdmin: () => admin,
      fetchImpl,
      cronSecret: 'my-cron-secret-2026',
    });

    // 10a. CORS OPTIONS preflight -> 204 + Access-Control-Allow-Origin: *
    for (const h of [webhookHandler, dispatchHandler, summaryHandler]) {
      const preflightRes = await h(
        new Request('https://proj.supabase.co/functions/v1/test', { method: 'OPTIONS' })
      );
      assert.equal(preflightRes.status, 204);
      assert.equal(preflightRes.headers.get('access-control-allow-origin'), '*');
    }

    // 10b. ?botId= query routing on line-webhook Edge Function
    const verifyPayload = JSON.stringify({ destination: 'Ubot', events: [] });
    const sig = await computeLineSignature(verifyPayload, SECRETS.channelSecret);
    const webhookRes = await webhookHandler(
      new Request('https://proj.supabase.co/functions/v1/line-webhook?botId=bot-edge-query', {
        method: 'POST',
        headers: { 'x-line-signature': sig, 'content-type': 'application/json' },
        body: verifyPayload,
      })
    );
    assert.equal(webhookRes.status, 200);
    const webhookJson = await webhookRes.json();
    assert.equal(webhookJson.ok, true);

    // 10c. Wrong x-cron-secret (no Bearer token) -> 401
    const badCronRes = await summaryHandler(
      new Request('https://proj.supabase.co/functions/v1/discord-summary', {
        method: 'POST',
        headers: { 'x-cron-secret': 'wrong-secret' },
      })
    );
    assert.equal(badCronRes.status, 401);

    // 10d. Valid x-cron-secret -> 200 and sends daily summary to Discord
    const okCronRes = await summaryHandler(
      new Request('https://proj.supabase.co/functions/v1/discord-summary', {
        method: 'POST',
        headers: { 'x-cron-secret': 'my-cron-secret-2026' },
      })
    );
    assert.equal(okCronRes.status, 200);
    const cronJson = await okCronRes.json();
    assert.equal(cronJson.ok, true);
    assert.equal(cronJson.sentCount, 1);
    assert.equal(calls.filter((c) => c.url === SECRETS.discordWebhookUrl).length, 1);
  });

  test('11. assigned_staff bot with unset linked_staff_id pushes to bound staff, keeps locked bot isolated, and enriches project_name', async () => {
    const { createDispatchHandler } = await importEdgeModule(
      'supabase/functions/notifications-dispatch/index.ts'
    );

    const admin = createInMemoryAdmin({
      authUsers: { 'admin-jwt': { id: 'auth-admin-11' } },
      staff_users: [
        {
          id: 'STF-ADMIN',
          auth_user_id: 'auth-admin-11',
          full_name: 'ผู้จัดการ แอดมิน',
          nickname: 'แอดมิน',
          is_active: true,
          roles: { name: 'admin', can_manage_users: true, can_manage_tasks: true },
        },
        {
          id: 'STF-LUKYEE',
          auth_user_id: 'auth-lukyee',
          full_name: 'ลูกหยี ดอกไม้',
          nickname: 'หยี',
          is_active: true,
          roles: { name: 'staff', can_manage_users: false, can_manage_tasks: false },
        },
        {
          id: 'STF-OTHER',
          auth_user_id: 'auth-other',
          full_name: 'พนักงาน อื่น',
          nickname: 'อื่น',
          is_active: true,
          roles: { name: 'staff', can_manage_users: false, can_manage_tasks: false },
        },
      ],
      projects: [
        {
          id: 'P-0406',
          name: 'Zeenunew แบรคดรอปเล็ก',
        },
      ],
      line_bots: [
        {
          id: 'bot-assigned-unlinked',
          name: 'Flower2you_Test',
          line_official_id: '@flower2youtest',
          channel_access_token: SECRETS.channelAccessToken,
          routing_mode: 'assigned_staff',
          linked_staff_id: null,
          push_events: {},
          monthly_push_count: 10,
          monthly_push_month: '2026-12',
          monthly_push_limit: 300,
          is_active: true,
        },
        {
          id: 'bot-assigned-other',
          name: 'Bot Locked Other',
          line_official_id: '@lockedother',
          channel_access_token: 'other-bot-token-not-used',
          routing_mode: 'assigned_staff',
          linked_staff_id: 'STF-OTHER',
          push_events: { new_assigned: true },
          monthly_push_count: 4,
          monthly_push_month: '2026-12',
          monthly_push_limit: 300,
          is_active: true,
        },
      ],
      staff_line_bindings: [
        {
          id: 'bind-lukyee-unlinked',
          staff_id: 'STF-LUKYEE',
          bot_id: 'bot-assigned-unlinked',
          line_user_id: 'U-LUKYEE',
          is_active: true,
        },
        {
          id: 'bind-lukyee-other-bot',
          staff_id: 'STF-LUKYEE',
          bot_id: 'bot-assigned-other',
          line_user_id: 'U-LUKYEE-WRONG-BOT',
          is_active: true,
        },
      ],
      work_assignments: [
        {
          id: 'task-p0406-1',
          project_id: 'P-0406',
          title: 'จัดแบรคดรอปดอกไม้สด',
          quantity: 1,
          unit_label: 'ชุด',
          total_amount: 1500,
          effective_amount: 1500,
          status: 'assigned',
          assignee_staff_id: 'STF-LUKYEE',
          is_voided: false,
        },
      ],
    });

    const { calls, fetchImpl } = createFetchRecorder();
    const handler = createDispatchHandler({
      getAdmin: () => admin,
      fetchImpl,
      getAppUrl: () => 'https://flower2u.test',
      now: () => new Date('2026-12-16T09:00:00Z'),
    });

    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer admin-jwt' },
        body: {
          eventType: 'new_assigned',
          assignmentId: 'task-p0406-1',
        },
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.lineSent, 1);

    const linePushCalls = calls.filter((c) => c.url === 'https://api.line.me/v2/bot/message/push');
    assert.equal(linePushCalls.length, 1, 'Only the unlinked assigned_staff bot should push');
    assert.equal(linePushCalls[0].body.to, 'U-LUKYEE');
    assert.equal(
      linePushCalls[0].headers.Authorization,
      `Bearer ${SECRETS.channelAccessToken}`,
      'Must push using bot-assigned-unlinked token only'
    );

    // Verify Flex message includes enriched project label
    const pushedPayloadStr = JSON.stringify(linePushCalls[0].body);
    assert.ok(
      pushedPayloadStr.includes('P-0406 · Zeenunew แบรคดรอปเล็ก'),
      'Pushed Flex message must include project code and project name'
    );

    // Verify monthly_push_count incremented only on bot-assigned-unlinked (10 -> 11) and NOT on bot-assigned-other (still 4)
    assert.equal(admin.tables.line_bots[0].monthly_push_count, 11);
    assert.equal(admin.tables.line_bots[1].monthly_push_count, 4);

    assertNoSecretsLeaked(res.body, 'test 11 dispatch response');
    assertNoSecretsLeaked(admin.tables.notification_logs, 'test 11 notification logs');
  });

  test('12. sync_line_quota requires admin, syncs live LINE Messaging API quota/consumption, and auto-syncs after push', async () => {
    const { createDispatchHandler } = await importEdgeModule(
      'supabase/functions/notifications-dispatch/index.ts'
    );

    const admin = createInMemoryAdmin({
      authUsers: {
        'admin-jwt': { id: 'auth-admin-12' },
        'worker-jwt': { id: 'auth-worker-12' },
      },
      staff_users: [
        {
          id: 'STF-ADMIN-12',
          auth_user_id: 'auth-admin-12',
          full_name: 'แอดมิน โควต้า',
          nickname: 'แอดมิน',
          is_active: true,
          roles: { name: 'admin', can_manage_users: true, can_manage_tasks: true },
        },
        {
          id: 'STF-WORKER-12',
          auth_user_id: 'auth-worker-12',
          full_name: 'พนักงาน ทั่วไป',
          nickname: 'น้องบีม',
          is_active: true,
          roles: { name: 'staff', can_manage_users: false, can_manage_tasks: false },
        },
      ],
      line_bots: [
        {
          id: 'bot-quota-live',
          name: 'Live Quota Bot',
          line_official_id: '@livequota',
          channel_access_token: SECRETS.channelAccessToken,
          routing_mode: 'shared_pool',
          linked_staff_id: null,
          push_events: { new_assigned: true },
          monthly_push_count: 5,
          monthly_push_month: '2026-12',
          monthly_push_limit: 300,
          is_active: true,
        },
      ],
      staff_line_bindings: [
        {
          id: 'bind-12',
          staff_id: 'STF-WORKER-12',
          bot_id: 'bot-quota-live',
          line_user_id: 'U-WORKER-12',
          is_active: true,
        },
      ],
      work_assignments: [
        {
          id: 'task-quota-12',
          project_id: 'P-1200',
          title: 'จัดแจกันดอกไม้สด',
          quantity: 1,
          unit_label: 'แจกัน',
          total_amount: 800,
          effective_amount: 800,
          status: 'assigned',
          assignee_staff_id: 'STF-WORKER-12',
          is_voided: false,
        },
      ],
    });

    let liveTotalUsage = 18;
    const calls = [];
    const fetchImpl = async (url, options = {}) => {
      const urlStr = String(url);
      calls.push({
        url: urlStr,
        method: options.method || 'GET',
        headers: options.headers || {},
        body: options.body ? JSON.parse(options.body) : null,
      });

      if (urlStr === 'https://api.line.me/v2/bot/message/quota') {
        return {
          ok: true,
          status: 200,
          async json() {
            return { type: 'limited', value: 200 };
          },
          async text() {
            return JSON.stringify({ type: 'limited', value: 200 });
          },
        };
      }

      if (urlStr === 'https://api.line.me/v2/bot/message/quota/consumption') {
        return {
          ok: true,
          status: 200,
          async json() {
            return { totalUsage: liveTotalUsage };
          },
          async text() {
            return JSON.stringify({ totalUsage: liveTotalUsage });
          },
        };
      }

      if (urlStr === 'https://api.line.me/v2/bot/message/push') {
        liveTotalUsage = 19;
        return {
          ok: true,
          status: 200,
          async json() {
            return {};
          },
          async text() {
            return '';
          },
        };
      }

      return {
        ok: true,
        status: 200,
        async json() {
          return {};
        },
        async text() {
          return '';
        },
      };
    };

    const handler = createDispatchHandler({
      getAdmin: () => admin,
      fetchImpl,
      getAppUrl: () => 'https://flower2u.test',
      now: () => new Date('2026-12-16T10:00:00Z'),
    });

    // 12a. Non-admin calling sync_line_quota -> 403
    const resNonAdmin = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer worker-jwt' },
        body: { eventType: 'sync_line_quota' },
      },
      resNonAdmin
    );
    assert.equal(resNonAdmin.statusCode, 403);
    assert.equal(calls.length, 0);
    assertNoSecretsLeaked(resNonAdmin.body, 'test 12 non-admin sync_line_quota');

    // 12b. Admin calling sync_line_quota hits BOTH quota + consumption endpoints & updates line_bots
    const resSync = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer admin-jwt' },
        body: { eventType: 'sync_line_quota', botId: 'bot-quota-live' },
      },
      resSync
    );

    assert.equal(resSync.statusCode, 200);
    assert.equal(resSync.body.ok, true);
    assert.equal(Array.isArray(resSync.body.quotas), true);
    assert.equal(resSync.body.quotas.length, 1);
    assert.deepEqual(resSync.body.quotas[0], {
      botId: 'bot-quota-live',
      used: 18,
      limit: 200,
      remaining: 182,
      quotaType: 'limited',
      synced: true,
      checkedAt: '2026-12-16T10:00:00.000Z',
    });

    const quotaGetCall = calls.find(
      (c) => c.method === 'GET' && c.url === 'https://api.line.me/v2/bot/message/quota'
    );
    const consumptionGetCall = calls.find(
      (c) =>
        c.method === 'GET' && c.url === 'https://api.line.me/v2/bot/message/quota/consumption'
    );
    assert.ok(quotaGetCall, 'Expected GET /v2/bot/message/quota');
    assert.ok(consumptionGetCall, 'Expected GET /v2/bot/message/quota/consumption');
    assert.equal(quotaGetCall.headers.Authorization, `Bearer ${SECRETS.channelAccessToken}`);
    assert.equal(
      consumptionGetCall.headers.Authorization,
      `Bearer ${SECRETS.channelAccessToken}`
    );

    assert.equal(admin.tables.line_bots[0].monthly_push_count, 18);
    assert.equal(admin.tables.line_bots[0].monthly_push_limit, 200);
    assert.equal(admin.tables.line_bots[0].monthly_push_month, '2026-12');
    assertNoSecretsLeaked(resSync.body, 'test 12 admin sync_line_quota response');

    // 12c. Dispatching new_assigned auto-queries live LINE quota after pushing and syncs DB to 19 / 200
    calls.length = 0;
    const resPush = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer admin-jwt' },
        body: {
          eventType: 'new_assigned',
          assignmentId: 'task-quota-12',
        },
      },
      resPush
    );

    assert.equal(resPush.statusCode, 200);
    assert.equal(resPush.body.ok, true);
    assert.equal(resPush.body.lineSent, 1);

    const pushIdx = calls.findIndex(
      (c) => c.method === 'POST' && c.url === 'https://api.line.me/v2/bot/message/push'
    );
    const postPushQuotaIdx = calls.findIndex(
      (c) => c.method === 'GET' && c.url === 'https://api.line.me/v2/bot/message/quota'
    );
    const postPushConsumptionIdx = calls.findIndex(
      (c) =>
        c.method === 'GET' && c.url === 'https://api.line.me/v2/bot/message/quota/consumption'
    );
    assert.ok(pushIdx >= 0, 'Expected LINE Push POST');
    assert.ok(postPushQuotaIdx > pushIdx, 'Expected live quota GET right after push');
    assert.ok(
      postPushConsumptionIdx > pushIdx,
      'Expected live quota consumption GET right after push'
    );

    assert.equal(admin.tables.line_bots[0].monthly_push_count, 19);
    assert.equal(admin.tables.line_bots[0].monthly_push_limit, 200);
    assertNoSecretsLeaked(resPush.body, 'test 12 dispatch response');
    assertNoSecretsLeaked(admin.tables.notification_logs, 'test 12 notification logs');
  });
});
