const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const syncPath = path.join(__dirname, '..', 'src', 'services', 'syncService.js');
const financePath = path.join(__dirname, '..', 'src', 'Finance.jsx');
const syncSrc = fs.readFileSync(syncPath, 'utf8');
const financeSrc = fs.readFileSync(financePath, 'utf8');

function extractExportedFn(source, signaturePrefix) {
  const start = source.indexOf(signaturePrefix);
  assert.ok(start !== -1, `Expected "${signaturePrefix}"`);
  // Skip parameter list (...) before counting body braces so default `= {}` does not terminate early
  const parenStart = source.indexOf('(', start);
  let parenDepth = 0;
  let bodySearchStart = start;
  for (let i = parenStart; i < source.length; i++) {
    if (source[i] === '(') parenDepth++;
    else if (source[i] === ')') {
      parenDepth--;
      if (parenDepth === 0) {
        bodySearchStart = i + 1;
        break;
      }
    }
  }
  let depth = 0;
  let inBrace = false;
  for (let i = bodySearchStart; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') {
      depth++;
      inBrace = true;
    } else if (ch === '}') {
      depth--;
      if (inBrace && depth === 0) {
        return source.slice(start, i + 1).replace(/^export\s+/, '');
      }
    }
  }
  throw new Error(`Could not find closing brace for ${signaturePrefix}`);
}

test('syncService.js defines PROJECT_SLIPS_COLUMNS and batched Zero-Egress fetchProjectSlipsBatch', () => {
  assert.match(syncSrc, /export const PROJECT_SLIPS_COLUMNS = 'id,slips,updated_at';/);
  assert.match(syncSrc, /export async function fetchProjectSlipsBatch\(/);
  assert.match(syncSrc, /slipsHydratedAt:\s*resolvedSlipsHydratedAt/);
  assert.match(syncSrc, /\.select\(PROJECT_SLIPS_COLUMNS\)/);
  // Ensure PROJECT_LIST_COLUMNS stays lean (does not pull slips globally)
  const listMatch = syncSrc.match(/export const PROJECT_LIST_COLUMNS = \[([\s\S]*?)\]\.join/);
  assert.ok(listMatch, 'PROJECT_LIST_COLUMNS must exist');
  assert.ok(!listMatch[1].includes("'slips'"), 'PROJECT_LIST_COLUMNS must stay lean without slips');
});

test('Finance.jsx imports and invokes fetchProjectSlipsBatch without circular processedData dep', () => {
  assert.match(financeSrc, /fetchProjectSlipsBatch/);
  assert.match(financeSrc, /const scopedProjectsForSlips = useMemo\(/);
  assert.match(financeSrc, /const slips = resolveEffectiveSlips\(item, hydratedSlipsById\);/);
});

test('resolveEffectiveSlips prioritizes fresh own slips, falls back to hydrated slips, and never resurrects deleted slips', () => {
  const fnSrc = extractExportedFn(financeSrc, 'export function resolveEffectiveSlips(');
  const resolveEffectiveSlips = new Function(`${fnSrc}\nreturn resolveEffectiveSlips;`)();

  // 1. Freshly loaded from PROJECT_LIST_COLUMNS (unhydrated) -> uses hydratedMap slips
  const listOnlyProject = { id: 'P-0377', slips: [], updated_at: '2026-11-24T10:00:00Z' };
  const hydratedMap = {
    'P-0377': {
      slips: ['https://lh3.googleusercontent.com/d/slip_377'],
      updatedAt: '2026-11-24T10:00:00Z'
    }
  };
  assert.deepEqual(
    resolveEffectiveSlips(listOnlyProject, hydratedMap),
    ['https://lh3.googleusercontent.com/d/slip_377']
  );

  // 2. Deleted slips & saved locally (slips: [], slipsHydratedAt matches updated_at) -> stays [] even if old hydratedMap still exists
  const deletedSlipsProject = {
    id: 'P-0377',
    slips: [],
    updated_at: '2026-12-16T08:00:00Z',
    slipsHydratedAt: '2026-12-16T08:00:00Z'
  };
  assert.deepEqual(resolveEffectiveSlips(deletedSlipsProject, hydratedMap), []);

  // 3. Stale hydratedMap entry (older updatedAt than project.updated_at) -> ignored until re-hydrated
  const remotelyUpdatedProject = {
    id: 'P-0377',
    slips: [],
    updated_at: '2026-12-16T09:00:00Z',
    slipsHydratedAt: null
  };
  assert.deepEqual(resolveEffectiveSlips(remotelyUpdatedProject, hydratedMap), []);
});

test('fetchProjectSlipsBatch skips already-hydrated projects (0 network calls) and batches only unhydrated/stale projects', async () => {
  const isHydratedSrc = extractExportedFn(syncSrc, 'export function isProjectSlipsHydrated(');
  const batchSrc = extractExportedFn(syncSrc, 'export async function fetchProjectSlipsBatch(');

  let queryCount = 0;
  let lastQueriedIds = [];
  const remoteRows = [
    { id: 'P-0377', slips: ['https://lh3.googleusercontent.com/d/slip_377'], updated_at: '2026-11-24T10:00:00Z' },
    { id: 'P-0378', slips: [], updated_at: '2026-11-25T10:00:00Z' }
  ];
  const localDbStore = new Map([
    ['P-0376', { id: 'P-0376', slips: ['https://lh3.googleusercontent.com/d/slip_376'], updated_at: '2026-11-20T10:00:00Z', slipsHydratedAt: '2026-11-20T10:00:00Z' }],
    ['P-0377', { id: 'P-0377', slips: [], updated_at: '2026-11-24T10:00:00Z' }]
  ]);

  const db = {
    projects: {
      bulkGet: async (ids) => ids.map((id) => localDbStore.get(id) || null),
      bulkPut: async (rows) => {
        rows.forEach((r) => localDbStore.set(r.id, r));
      }
    }
  };
  const getActiveClient = () => ({
    from: () => ({
      select: () => ({
        in: async (_col, ids) => {
          queryCount += 1;
          lastQueriedIds = ids;
          return { data: remoteRows.filter((r) => ids.includes(r.id)), error: null };
        }
      })
    })
  });

  const { fetchProjectSlipsBatch } = new Function(
    'db',
    'getActiveClient',
    'PROJECT_SLIPS_COLUMNS',
    'projectSlipsCache',
    'inFlightSlipsFetches',
    'projectLoadEpoch',
    `${isHydratedSrc}\n${batchSrc}\nreturn { fetchProjectSlipsBatch };`
  )(db, getActiveClient, 'id,slips,updated_at', new Map(), new Map(), 1);

  // First call: P-0375 already hydrated on object, P-0376 hydrated in IDB, P-0377 & P-0378 unhydrated -> only P-0377 & P-0378 hit Supabase!
  const res1 = await fetchProjectSlipsBatch([
    { id: 'P-0375', slips: ['https://lh3.googleusercontent.com/d/slip_375'], updated_at: '2026-11-12T10:00:00Z', slipsHydratedAt: '2026-11-12T10:00:00Z' },
    { id: 'P-0376', slips: [], updated_at: '2026-11-20T10:00:00Z' },
    { id: 'P-0377', slips: [], updated_at: '2026-11-24T10:00:00Z' },
    { id: 'P-0378', slips: [], updated_at: '2026-11-25T10:00:00Z' }
  ]);

  assert.equal(queryCount, 1);
  assert.deepEqual(lastQueriedIds, ['P-0377', 'P-0378']);
  assert.deepEqual(res1['P-0375'].slips, ['https://lh3.googleusercontent.com/d/slip_375']);
  assert.deepEqual(res1['P-0376'].slips, ['https://lh3.googleusercontent.com/d/slip_376']);
  assert.deepEqual(res1['P-0377'].slips, ['https://lh3.googleusercontent.com/d/slip_377']);
  assert.deepEqual(res1['P-0378'].slips, []);
  assert.equal(localDbStore.get('P-0377').slipsHydratedAt, '2026-11-24T10:00:00Z');
  assert.equal(localDbStore.has('P-0378'), false, 'Must not insert stub row for non-local project');

  // Second call with same updated_at -> 0 additional network queries!
  await fetchProjectSlipsBatch([
    { id: 'P-0377', slips: [], updated_at: '2026-11-24T10:00:00Z' },
    { id: 'P-0378', slips: [], updated_at: '2026-11-25T10:00:00Z' }
  ]);
  assert.equal(queryCount, 1);

  // Remote updated_at changed -> triggers re-fetch for stale project only!
  await fetchProjectSlipsBatch([
    { id: 'P-0377', slips: [], updated_at: '2026-12-16T08:30:00Z' }
  ]);
  assert.equal(queryCount, 2);
  assert.deepEqual(lastQueriedIds, ['P-0377']);
});
