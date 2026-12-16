const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');

function readRepoFile(...segments) {
  return fs.readFileSync(path.join(ROOT, ...segments), 'utf8');
}

function importRepoModule(...segments) {
  return import(pathToFileURL(path.join(ROOT, ...segments)).href);
}

function extractBlock(source, startPattern, endPattern) {
  const startMatch = source.match(startPattern);
  assert.ok(startMatch, `Expected start marker matching ${startPattern}`);
  const afterStart = source.slice(startMatch.index);
  const endMatch = afterStart.match(endPattern);
  assert.ok(endMatch, `Expected end marker matching ${endPattern}`);
  return afterStart.slice(0, endMatch.index + endMatch[0].length);
}

function assertPermissionMatrixHasStudio3D(source, label) {
  const matrixBlock = extractBlock(
    source,
    /export const DEFAULT_PERMISSION_MATRIX\s*=\s*\{/,
    /\n\};/
  );

  for (const role of ['admin', 'technician', 'accountant']) {
    const roleRegex = new RegExp(
      `${role}\\s*:\\s*\\{[\\s\\S]*?allowed_pages\\s*:\\s*\\[([^\\]]+)\\]`,
      'm'
    );
    const match = matrixBlock.match(roleRegex);
    assert.ok(match, `${label}: expected role "${role}" with allowed_pages`);
    assert.match(
      match[1],
      /['"]Studio3D['"]/,
      `${label}: expected role "${role}" to include 'Studio3D' in allowed_pages`
    );
  }
}

// ---------------------------------------------------------------------------
// 1. studio3dChecklistSync.js
// ---------------------------------------------------------------------------
test('studio3dChecklistSync.sanitizeRemoteHttpsUrl rejects data:/blob: and accepts Drive lh3 URLs', async () => {
  const { sanitizeRemoteHttpsUrl } = await importRepoModule('src', 'utils', 'studio3dChecklistSync.js');

  assert.equal(sanitizeRemoteHttpsUrl('data:image/png;base64,iVBORw0KGgo='), '');
  assert.equal(sanitizeRemoteHttpsUrl('DATA:image/jpeg;base64,/9j/4AAQ='), '');
  assert.equal(sanitizeRemoteHttpsUrl('blob:https://flower2u.app/1234-5678'), '');
  assert.equal(sanitizeRemoteHttpsUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeRemoteHttpsUrl(''), '');
  assert.equal(sanitizeRemoteHttpsUrl(null), '');

  const lh3Url = 'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz=w1200';
  assert.equal(sanitizeRemoteHttpsUrl(lh3Url), lh3Url);
  assert.equal(sanitizeRemoteHttpsUrl(`  ${lh3Url}  `), lh3Url);
  assert.equal(sanitizeRemoteHttpsUrl({ url: lh3Url }), lh3Url);
});

test('studio3dChecklistSync.buildStudio3DChecklistItemsFromSummary builds objects + per-denom banknotes and strips data: URLs', async () => {
  const { buildStudio3DChecklistItemsFromSummary } = await importRepoModule(
    'src',
    'utils',
    'studio3dChecklistSync.js'
  );

  const validImg = 'https://lh3.googleusercontent.com/d/1ValidDriveImageId12345';
  const scene = {
    id: 'scene-uuid-01',
    scene_code: '0042',
    title: 'ฉากเค้กเงินวันเกิด',
    summary_json: {
      items: [
        {
          id: 'backdrop-1',
          name: 'ฉากหลังโค้ง',
          materialLabel: 'พลาสวูด 10 มม.',
          dimText: '240×240 ซม.',
          quantity: 1,
          unit: 'ชุด',
          imageUrls: [
            'data:image/png;base64,AAAA',
            'blob:https://flower2u.app/temp-blob',
            validImg
          ]
        },
        {
          id: 'cake-1',
          name: 'เค้กเงิน 3 ชั้น',
          materialLabel: 'โฟมวงกลม',
          quantity: 1,
          imageUrl: 'data:image/webp;base64,BBBB'
        }
      ],
      totals: {
        banknotesByDenom: {
          100: 40,
          1000: 10,
          500: 0
        }
      }
    }
  };

  const items = buildStudio3DChecklistItemsFromSummary(scene, {
    perObjectImageUrls: {
      'cake-1': ['data:image/png;base64,CCCC', 'https://lh3.googleusercontent.com/d/1CakePreviewId999']
    }
  });

  // 2 object items + 2 banknote items (100 and 1000; 500 has count 0)
  assert.equal(items.length, 4);

  const backdrop = items.find((i) => i.metadata.studio3d_object_id === 'backdrop-1');
  assert.ok(backdrop);
  assert.equal(backdrop.metadata.source_type, 'studio3d');
  assert.equal(backdrop.metadata.source_ref_id, 'studio3d:obj:backdrop-1');
  assert.equal(backdrop.metadata.studio3d_scene_code, '0042');
  assert.deepEqual(backdrop.image_urls, [validImg]);
  assert.deepEqual(backdrop.metadata.image_urls, [validImg]);

  const cake = items.find((i) => i.metadata.studio3d_object_id === 'cake-1');
  assert.ok(cake);
  assert.deepEqual(cake.image_urls, ['https://lh3.googleusercontent.com/d/1CakePreviewId999']);

  const note100 = items.find((i) => i.item_kind === 'banknote' && i.denomination === 100);
  const note1000 = items.find((i) => i.item_kind === 'banknote' && i.denomination === 1000);
  assert.ok(note100);
  assert.equal(note100.quantity, 40);
  assert.equal(note100.required_qty, 40);
  assert.equal(note100.unit, 'ใบ');
  assert.equal(note100.metadata.studio3d_object_id, 'banknote:100');

  assert.ok(note1000);
  assert.equal(note1000.quantity, 10);
  assert.equal(note1000.required_qty, 10);
  assert.equal(note1000.metadata.studio3d_object_id, 'banknote:1000');

  // Verify zero data: or blob: URLs leaked anywhere
  for (const item of items) {
    for (const u of item.image_urls) {
      assert.ok(!u.startsWith('data:') && !u.startsWith('blob:'));
    }
  }
});

test('studio3dChecklistSync.mergeStudio3DChecklistItems preserves manual items, ready status, audit stamps, manual photos, and drops removed items + orphaned children', async () => {
  const { mergeStudio3DChecklistItems } = await importRepoModule(
    'src',
    'utils',
    'studio3dChecklistSync.js'
  );

  const manualPhoto = 'https://lh3.googleusercontent.com/d/1ManualStaffPhoto';
  const incomingPhoto = 'https://lh3.googleusercontent.com/d/1NewSceneRender';

  const existingItems = [
    {
      id: 'uuid-manual-1',
      parent_id: null,
      description: 'เทปกาวสองหน้า (เพิ่มเอง)',
      quantity: 2,
      required_qty: 2,
      status: 'ready',
      is_checked: true,
      metadata: { source_type: 'manual', sort_order: 5 }
    },
    {
      id: 'uuid-obj-keep',
      parent_id: null,
      description: 'ฉากหลังเดิม',
      quantity: 1,
      required_qty: 1,
      status: 'ready',
      is_checked: true,
      image_urls: [manualPhoto],
      metadata: {
        source_type: 'studio3d',
        source_ref_id: 'studio3d:obj:backdrop-1',
        studio3d_object_id: 'backdrop-1',
        checked_by: 'ช่างเอ',
        checked_at: '2026-04-10T09:30:00.000Z',
        image_urls: [manualPhoto],
        sort_order: 10
      }
    },
    {
      id: 'uuid-obj-removed',
      parent_id: null,
      description: 'เสาไฟที่ลบออก',
      quantity: 2,
      required_qty: 2,
      status: 'todo',
      is_checked: false,
      metadata: {
        source_type: 'studio3d',
        source_ref_id: 'studio3d:obj:removed-pillar',
        studio3d_object_id: 'removed-pillar'
      }
    },
    {
      id: 'uuid-orphan-child',
      parent_id: 'uuid-obj-removed',
      description: 'ปลั๊กพ่วงของเสาไฟที่ถูกลบ',
      quantity: 1,
      required_qty: 1,
      status: 'todo',
      is_checked: false,
      metadata: { source_type: 'manual' }
    },
    {
      id: 'uuid-orphan-grandchild',
      parent_id: 'uuid-orphan-child',
      description: 'เทปพันสายไฟ (หลานของรายการที่ถูกลบ)',
      quantity: 1,
      required_qty: 1,
      status: 'todo',
      is_checked: false,
      metadata: { source_type: 'manual' }
    }
  ];

  const incomingItems = [
    {
      id: 'tmp-s3d-obj-backdrop-1',
      parent_id: null,
      section: 'production',
      item_kind: 'task',
      description: 'ฉากหลังโค้ง (อัปเดตขนาด)',
      quantity: 2,
      required_qty: 2,
      unit: 'ชุด',
      image_urls: [incomingPhoto, 'data:image/png;base64,IGNORED'],
      metadata: {
        source_type: 'studio3d',
        source_ref_id: 'studio3d:obj:backdrop-1',
        studio3d_object_id: 'backdrop-1',
        image_urls: [incomingPhoto]
      }
    },
    {
      id: 'tmp-s3d-banknote-1000',
      parent_id: null,
      section: 'production',
      item_kind: 'banknote',
      description: 'ธนบัตร 1000 บาท',
      quantity: 15,
      required_qty: 15,
      unit: 'ใบ',
      denomination: 1000,
      image_urls: [],
      metadata: {
        source_type: 'studio3d',
        source_ref_id: 'studio3d:banknote:1000',
        studio3d_object_id: 'banknote:1000'
      }
    }
  ];

  const { items, stats } = mergeStudio3DChecklistItems(existingItems, incomingItems);

  assert.equal(items.length, 3);
  assert.deepEqual(stats, {
    preservedCheckedCount: 1,
    updatedCount: 1,
    addedCount: 1,
    removedCount: 3
  });

  // Manual item preserved intact
  const manualItem = items.find((i) => i.id === 'uuid-manual-1');
  assert.ok(manualItem);
  assert.equal(manualItem.description, 'เทปกาวสองหน้า (เพิ่มเอง)');
  assert.equal(manualItem.status, 'ready');

  // Matched studio3d item preserves UUID id, ready status, audit stamps, and merges manual + incoming photos
  const kept = items.find((i) => i.id === 'uuid-obj-keep');
  assert.ok(kept);
  assert.equal(kept.description, 'ฉากหลังโค้ง (อัปเดตขนาด)');
  assert.equal(kept.quantity, 2);
  assert.equal(kept.status, 'ready');
  assert.equal(kept.is_checked, true);
  assert.equal(kept.metadata.checked_by, 'ช่างเอ');
  assert.equal(kept.metadata.checked_at, '2026-04-10T09:30:00.000Z');
  assert.deepEqual(kept.image_urls, [manualPhoto, incomingPhoto]);

  // Removed item & transitive orphaned children are dropped
  assert.equal(items.some((i) => i.id === 'uuid-obj-removed'), false);
  assert.equal(items.some((i) => i.id === 'uuid-orphan-child'), false);
  assert.equal(items.some((i) => i.id === 'uuid-orphan-grandchild'), false);

  // Newly added banknote item present
  const added = items.find((i) => i.metadata.studio3d_object_id === 'banknote:1000');
  assert.ok(added);
  assert.equal(added.quantity, 15);
  assert.equal(added.status, 'todo');

  // Sequential sort_order and metadata.sort_order (0, 1, 2)
  items.forEach((item, idx) => {
    assert.equal(item.sort_order, idx);
    assert.equal(item.metadata.sort_order, idx);
  });
});

// ---------------------------------------------------------------------------
// 2. studio3dService.js
// ---------------------------------------------------------------------------
test('studio3dService.STUDIO3D_LIST_COLUMNS strictly excludes scene_json (Zero-Egress)', async () => {
  const { STUDIO3D_LIST_COLUMNS } = await importRepoModule('src', 'services', 'studio3dService.js');
  const cols = STUDIO3D_LIST_COLUMNS.split(',').map((c) => c.trim());

  assert.ok(!cols.includes('scene_json'), 'STUDIO3D_LIST_COLUMNS must never include scene_json');
  assert.ok(!STUDIO3D_LIST_COLUMNS.includes('*'), 'STUDIO3D_LIST_COLUMNS must not use wildcard *');
  for (const required of ['id', 'scene_code', 'title', 'project_id', 'summary_json', 'thumbnail_drive_id', 'asset_drive_ids']) {
    assert.ok(cols.includes(required), `Expected column "${required}" in STUDIO3D_LIST_COLUMNS`);
  }
});

test('studio3dService.buildStudio3DEditorUrl constructs clean editor query URLs', async () => {
  const { buildStudio3DEditorUrl } = await importRepoModule('src', 'services', 'studio3dService.js');

  const url = buildStudio3DEditorUrl({
    sceneId: 'scene-123',
    returnUrl: '/studio3d'
  });

  assert.equal(url, '/studio-3d-app/?sceneId=scene-123&returnUrl=%2Fstudio3d');

  const urlWithExtras = buildStudio3DEditorUrl({
    baseUrl: '/studio-3d-app/',
    sceneId: 'scene-456',
    projectId: 'proj-99',
    projectName: '   ',
    returnUrl: '/plans'
  });
  assert.equal(
    urlWithExtras,
    '/studio-3d-app/?sceneId=scene-456&projectId=proj-99&returnUrl=%2Fplans'
  );
});

test('studio3dService.formatStudio3DLineSummary strictly separates banknote cash total from production cost total', async () => {
  const { formatStudio3DLineSummary } = await importRepoModule('src', 'services', 'studio3dService.js');

  const text = formatStudio3DLineSummary({
    title: 'ซุ้มเค้กเงินคอนเสิร์ต',
    scene_code: '0007',
    summary_json: {
      overallDimCm: { w: 240, h: 220, d: 120 },
      items: [
        { name: 'เค้กเงิน 3 ชั้น', materialLabel: 'โฟมกลม', dimText: 'Ø60×90 ซม.' }
      ],
      totals: {
        productionTotal: 14500,
        banknoteTotal: 50000,
        totalBanknoteCount: 50,
        banknotesByDenom: [{ denom: 1000, count: 50 }]
      }
    }
  });

  assert.match(text, /ซุ้มเค้กเงินคอนเสิร์ต/);
  assert.match(text, /#0007/);
  assert.match(text, /ยอดประเมินค่าชิ้นงาน\/จัดทำ:\s*14,500 บาท/);
  assert.match(text, /ยอดเงินธนบัตรในเค้กเงิน \(แยกจากค่าจัดทำ\):\s*50,000 บาท/);
  assert.match(text, /แบงค์ 1,000×50 ใบ/);
  assert.ok(!text.includes('64,500'), 'Must never combine productionTotal and banknoteTotal into a single sum');
});

// ---------------------------------------------------------------------------
// 3. vercel.json & package.json
// ---------------------------------------------------------------------------
test('vercel.json routes /studio-3d-app before catch-all and installs studio3d', () => {
  const vercel = JSON.parse(readRepoFile('vercel.json'));

  assert.match(vercel.installCommand || '', /studio3d/, 'vercel.json installCommand must install studio3d');
  assert.ok(Array.isArray(vercel.rewrites), 'vercel.json must have rewrites array');

  const idxExact = vercel.rewrites.findIndex((r) => r.source === '/studio-3d-app');
  const idxWildcard = vercel.rewrites.findIndex((r) => r.source === '/studio-3d-app/(.*)');
  const idxCatchAll = vercel.rewrites.findIndex((r) => r.destination === '/index.html');

  assert.ok(idxExact >= 0, 'Missing rewrite for /studio-3d-app');
  assert.ok(idxWildcard >= 0, 'Missing rewrite for /studio-3d-app/(.*)');
  assert.ok(idxCatchAll >= 0, 'Missing SPA catch-all rewrite to /index.html');
  assert.ok(idxExact < idxCatchAll, '/studio-3d-app rewrite must precede SPA catch-all');
  assert.ok(idxWildcard < idxCatchAll, '/studio-3d-app/(.*) rewrite must precede SPA catch-all');
  assert.match(vercel.rewrites[idxCatchAll].source || '', /\(\?!api\//, 'SPA catch-all must exclude /api/ routes');
});

test('root package.json build script builds both main app and studio3d', () => {
  const pkg = JSON.parse(readRepoFile('package.json'));
  const buildScript = pkg?.scripts?.build || '';

  assert.match(buildScript, /\bvite build\b/, 'Root build script must run vite build');
  assert.match(buildScript, /studio3d[\s\S]*build/, 'Root build script must also build studio3d');
});

// ---------------------------------------------------------------------------
// 4. Settings.jsx + syncService.js + App.jsx parity
// ---------------------------------------------------------------------------
test('Settings.jsx and syncService.js include Studio3D in DEFAULT_PERMISSION_MATRIX (admin, technician, accountant)', () => {
  const settingsSrc = readRepoFile('src', 'Settings.jsx');
  const syncSrc = readRepoFile('src', 'services', 'syncService.js');

  assertPermissionMatrixHasStudio3D(settingsSrc, 'src/Settings.jsx');
  assertPermissionMatrixHasStudio3D(syncSrc, 'src/services/syncService.js');
});

test('Settings.jsx includes Studio3D in SYSTEM_MODULES and studio3d + studio3d_music in DRIVE_FOLDER_TYPES', () => {
  const settingsSrc = readRepoFile('src', 'Settings.jsx');

  const modulesBlock = extractBlock(settingsSrc, /export const SYSTEM_MODULES\s*=\s*\[/, /\n\];/);
  assert.match(modulesBlock, /id:\s*['"]Studio3D['"]/, 'SYSTEM_MODULES must include Studio3D');

  const folderTypesBlock = extractBlock(settingsSrc, /const DRIVE_FOLDER_TYPES\s*=\s*\[/, /\n\];/);
  assert.match(folderTypesBlock, /value:\s*['"]studio3d['"]/, 'DRIVE_FOLDER_TYPES must include studio3d');
  assert.match(folderTypesBlock, /value:\s*['"]studio3d_music['"]/, 'DRIVE_FOLDER_TYPES must include studio3d_music');
});

test('App.jsx includes Studio3D in navItems, TAB_ROUTES, ROUTE_TO_TAB, and mobile shortLabelMap', () => {
  const appSrc = readRepoFile('src', 'App.jsx');

  const navBlock = extractBlock(appSrc, /const navItems\s*=\s*\[/, /\n\];/);
  assert.match(navBlock, /name:\s*['"]Studio3D['"]/, 'navItems must include Studio3D');

  const tabRoutesBlock = extractBlock(appSrc, /const TAB_ROUTES\s*=\s*\{/, /\n\};/);
  assert.match(tabRoutesBlock, /Studio3D:\s*['"]studio3d['"]/, 'TAB_ROUTES must map Studio3D');

  const routeToTabBlock = extractBlock(appSrc, /const ROUTE_TO_TAB\s*=\s*\{/, /\n\};/);
  assert.match(routeToTabBlock, /studio3d:\s*['"]Studio3D['"]/, 'ROUTE_TO_TAB must map studio3d to Studio3D');

  const shortLabelBlock = extractBlock(appSrc, /const shortLabelMap\s*=\s*\{/, /\n\s*\};/);
  assert.match(shortLabelBlock, /Studio3D:\s*['"][^'"]+['"]/, 'mobile shortLabelMap must include Studio3D');
});

// ---------------------------------------------------------------------------
// 5. appscript_studio3d_media.gs & add_studio3d_scenes.sql
// ---------------------------------------------------------------------------
test('appscript_studio3d_media.gs handles all 5 required actions', () => {
  const gsSrc = readRepoFile('appscript_studio3d_media.gs');
  const requiredActions = [
    { action: 'getAsset', handler: 'handleGetAsset' },
    { action: 'getAssetsBatch', handler: 'handleGetAssetsBatch' },
    { action: 'listAudio', handler: 'handleListAudio' },
    { action: 'getAudio', handler: 'handleGetAudio' },
    { action: 'uploadAudio', handler: 'handleUploadAudio' }
  ];

  for (const { action, handler } of requiredActions) {
    assert.match(
      gsSrc,
      new RegExp(`function\\s+${handler}\\s*\\(`),
      `appscript_studio3d_media.gs must define ${handler}`
    );
    assert.match(
      gsSrc,
      new RegExp(`action\\s*===\\s*['"]${action}['"]`),
      `appscript_studio3d_media.gs must route action '${action}'`
    );
  }
});

test('database_scripts/add_studio3d_scenes.sql enforces TEXT project_id FK, Zero-Base64 CHECK, RLS, unused asset RPC, and shop_settings columns', () => {
  const sql = readRepoFile('database_scripts', 'add_studio3d_scenes.sql');

  // project_id must be TEXT referencing public.projects(id), NOT UUID
  assert.match(
    sql,
    /project_id\s+TEXT\s+(?:NULL\s+)?REFERENCES\s+public\.projects\s*\(\s*id\s*\)/i,
    'project_id must be TEXT REFERENCES public.projects(id)'
  );
  assert.doesNotMatch(
    sql,
    /project_id\s+UUID/i,
    'project_id must NOT be UUID'
  );

  // Zero-Base64 CHECK constraint
  assert.match(sql, /CHECK\s*\([\s\S]*?data:image\/\|blob:/i, 'Missing Zero-Base64 CHECK constraint');

  // RLS with fn_can_access_studio3d
  assert.match(sql, /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.fn_can_access_studio3d/i);
  assert.match(sql, /ENABLE\s+ROW\s+LEVEL\s+SECURITY/i);
  assert.match(sql, /CREATE\s+POLICY[\s\S]*?public\.fn_can_access_studio3d\s*\(\s*auth\.uid\(\)\s*\)/i);

  // Unused asset RPC
  assert.match(sql, /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.studio3d_check_unused_assets/i);

  // shop_settings columns
  assert.match(sql, /ALTER\s+TABLE\s+public\.shop_settings[\s\S]*?ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+studio3d_app_url/i);
  assert.match(sql, /ALTER\s+TABLE\s+public\.shop_settings[\s\S]*?ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+studio3d_media_script_url/i);
});

// ---------------------------------------------------------------------------
// 6. Clean Production UI & Banned Native Dialogs audit across Phase 4-5 UI files
// ---------------------------------------------------------------------------
test('Phase 4-5 Studio 3D UI files contain zero banned native dialogs or native date inputs', () => {
  const uiFiles = [
    ['src', 'Studio3DHub.jsx'],
    ['src', 'components', 'modals', 'CreateStudio3DModal.jsx'],
    ['src', 'components', 'modals', 'Studio3DDetailModal.jsx'],
    ['studio3d', 'src', 'App.jsx'],
    ['studio3d', 'src', 'components', 'ui', 'TopBar.jsx'],
    ['studio3d', 'src', 'components', 'ui', 'LeftCatalogPanel.jsx'],
    ['studio3d', 'src', 'components', 'ui', 'PricingSummaryModal.jsx'],
    ['studio3d', 'src', 'components', 'ui', 'VideoStudioOverlay.jsx']
  ];

  const bannedPatterns = [
    { name: 'window.alert(', regex: /\bwindow\.alert\s*\(/ },
    { name: 'window.confirm(', regex: /\bwindow\.confirm\s*\(/ },
    { name: 'window.prompt(', regex: /\bwindow\.prompt\s*\(/ },
    { name: 'type="date"', regex: /type\s*=\s*["']date["']/i },
    { name: 'type="datetime-local"', regex: /type\s*=\s*["']datetime-local["']/i }
  ];

  for (const segments of uiFiles) {
    const relPath = segments.join('/');
    const src = readRepoFile(...segments);
    for (const { name, regex } of bannedPatterns) {
      assert.doesNotMatch(
        src,
        regex,
        `${relPath} must not contain banned native UI pattern: ${name}`
      );
    }
  }
});

// ---------------------------------------------------------------------------
// 7. Create Modal, Duplicate Reset Filter Fix, Routing & Favicon Regression
// ---------------------------------------------------------------------------
test('studio3dService.buildStudio3DEditorUrl normalizes /studio3d base URL, supports title/template/notes, and strips recursive returnUrl params', async () => {
  const { buildStudio3DEditorUrl } = await importRepoModule('src', 'services', 'studio3dService.js');

  // Misconfigured Hub route baseUrl must auto-correct to /studio-3d-app/
  assert.equal(
    buildStudio3DEditorUrl({
      baseUrl: '/studio3d',
      action: 'new',
      title: 'บูธวันเกิด',
      template: 'midnight_backdrop',
      notes: 'โทนแดงทอง',
      returnUrl: 'https://192.168.50.143:5174/studio3d?action=new&returnUrl=https%3A%2F%2F192.168.50.143%3A5174%2Fstudio3d'
    }),
    '/studio-3d-app/?action=new&title=%E0%B8%9A%E0%B8%B9%E0%B8%98%E0%B8%A7%E0%B8%B1%E0%B8%99%E0%B9%80%E0%B8%81%E0%B8%B4%E0%B8%94&template=midnight_backdrop&notes=%E0%B9%82%E0%B8%97%E0%B8%99%E0%B9%81%E0%B8%94%E0%B8%87%E0%B8%97%E0%B8%AD%E0%B8%87&returnUrl=https%3A%2F%2F192.168.50.143%3A5174%2Fstudio3d'
  );

  // Trailing slash normalization for /studio-3d-app and /studio-3d
  assert.equal(
    buildStudio3DEditorUrl({ baseUrl: '/studio-3d-app', sceneId: 'abc' }),
    '/studio-3d-app/?sceneId=abc'
  );
  assert.equal(
    buildStudio3DEditorUrl({ baseUrl: '/studio-3d/', sceneId: 'abc' }),
    '/studio-3d-app/?sceneId=abc'
  );
});

test('Studio3DHub removes duplicate reset button inside HeaderFilterPortal and wires CreateStudio3DModal cleanly', () => {
  const hubSrc = readRepoFile('src', 'Studio3DHub.jsx');

  const filterPortalBlock = extractBlock(
    hubSrc,
    /<HeaderFilterPortal\b/,
    /<\/HeaderFilterPortal>/
  );
  assert.doesNotMatch(
    filterPortalBlock,
    /ล้างตัวกรอง/,
    'Studio3DHub.jsx must not render a duplicate ล้างตัวกรอง button inside HeaderFilterPortal'
  );

  assert.match(hubSrc, /<CreateStudio3DModal\b/, 'Studio3DHub.jsx must mount CreateStudio3DModal');
  assert.match(
    hubSrc,
    /handleCreateNewScene[\s\S]*?setIsCreateModalOpen\(true\)/,
    'handleCreateNewScene must open CreateStudio3DModal'
  );
  assert.match(
    hubSrc,
    /window\.location\.origin[\s\S]*?window\.location\.pathname/,
    'Studio3DHub.jsx must construct clean origin+pathname returnUrl instead of raw window.location.href'
  );
  assert.doesNotMatch(
    hubSrc,
    /returnUrl:\s*typeof window !== ['"]undefined['"] \? window\.location\.href/,
    'Studio3DHub.jsx must not pass raw window.location.href as returnUrl'
  );
});

test('CreateStudio3DModal uses ModalShell, h-11 footer buttons, all 4 starter templates, and zero technical notices', () => {
  const modalSrc = readRepoFile('src', 'components', 'modals', 'CreateStudio3DModal.jsx');

  assert.match(modalSrc, /import\s+ModalShell\s+from\s+['"]\.\.\/common\/ModalShell['"]/);
  assert.match(modalSrc, /<ModalShell\b/);
  assert.match(modalSrc, /\bh-11\b/);
  for (const tplId of [
    'blank_studio',
    'midnight_backdrop',
    'money_cake_giftbox',
    'combo_giant_cake_booth'
  ]) {
    assert.match(modalSrc, new RegExp(`['"]${tplId}['"]`), `CreateStudio3DModal must include template "${tplId}"`);
  }
  assert.doesNotMatch(
    modalSrc,
    /(supabase|zero-egress|\.sql\b|indexeddb|pgrst|postgres)/i,
    'CreateStudio3DModal must not contain developer/SQL/Supabase strings'
  );
});

test('vite configs keep unconditional /studio-3d-app/ base and preserve proxy prefix without rewrite strip', () => {
  const studioVite = readRepoFile('studio3d', 'vite.config.js');
  const rootVite = readRepoFile('vite.config.js');

  assert.match(
    studioVite,
    /base:\s*['"]\/studio-3d-app\/['"]/,
    'studio3d/vite.config.js must unconditionally set base: "/studio-3d-app/"'
  );
  assert.doesNotMatch(
    studioVite,
    /command\s*===\s*['"]build['"]\s*\?\s*['"]\/studio-3d-app\/['"]\s*:\s*['"]\/['"]/,
    'studio3d/vite.config.js must not switch base to "/" in dev mode'
  );

  const proxyBlock = extractBlock(rootVite, /'\/studio-3d-app'\s*:\s*\{/, /\n\s*\},/);
  assert.doesNotMatch(
    proxyBlock,
    /rewrite\s*:/,
    'root vite.config.js proxy for /studio-3d-app must NOT strip /studio-3d-app prefix'
  );
});

test('studio3d/index.html uses the main web app PNG icons and both icon files exist in studio3d/public/', () => {
  const studioHtml = readRepoFile('studio3d', 'index.html');

  assert.match(
    studioHtml,
    /<link[^>]*rel=["']icon["'][^>]*href=["']\.\/icon-192\.png["']/,
    'studio3d/index.html must link ./icon-192.png'
  );
  assert.match(
    studioHtml,
    /<link[^>]*rel=["']apple-touch-icon["'][^>]*href=["']\.\/apple-touch-icon\.png["']/,
    'studio3d/index.html must link ./apple-touch-icon.png'
  );
  assert.doesNotMatch(
    studioHtml,
    /data:image\/svg\+xml/i,
    'studio3d/index.html must not keep the old inline SVG cube favicon'
  );

  assert.ok(
    fs.existsSync(path.join(ROOT, 'studio3d', 'public', 'icon-192.png')),
    'studio3d/public/icon-192.png must exist'
  );
  assert.ok(
    fs.existsSync(path.join(ROOT, 'studio3d', 'public', 'apple-touch-icon.png')),
    'studio3d/public/apple-touch-icon.png must exist'
  );
});

test('Studio 3D Hub and modals use custom Flower2U dropdowns (DbCombobox & StatusDropdown) with zero native <select>', () => {
  const targets = [
    ['src', 'Studio3DHub.jsx'],
    ['src', 'components', 'modals', 'CreateStudio3DModal.jsx'],
    ['src', 'components', 'modals', 'Studio3DDetailModal.jsx']
  ];

  for (const segments of targets) {
    const relPath = segments.join('/');
    const src = readRepoFile(...segments);
    assert.doesNotMatch(
      src,
      /<select\b/i,
      `${relPath} must not contain native <select> elements`
    );
  }

  const createModalSrc = readRepoFile('src', 'components', 'modals', 'CreateStudio3DModal.jsx');
  const detailModalSrc = readRepoFile('src', 'components', 'modals', 'Studio3DDetailModal.jsx');
  const hubSrc = readRepoFile('src', 'Studio3DHub.jsx');

  for (const [label, src] of [
    ['src/components/modals/CreateStudio3DModal.jsx', createModalSrc],
    ['src/components/modals/Studio3DDetailModal.jsx', detailModalSrc]
  ]) {
    assert.match(src, /<DbCombobox\b/, `${label} must use <DbCombobox>`);
    assert.match(src, /dbTable=["']projects["']/, `${label} must bind DbCombobox to dbTable="projects"`);
  }

  assert.match(hubSrc, /<StatusDropdown\b/, 'src/Studio3DHub.jsx must use <StatusDropdown>');
});

test('studio3d/src/App.jsx loads cloud scenes safely under React StrictMode and preserves scene identity on save/template switch', () => {
  const appSrc = readRepoFile('studio3d', 'src', 'App.jsx');

  assert.doesNotMatch(
    appSrc,
    /if\s*\(\s*initializedFromUrlRef\.current/,
    'studio3d/src/App.jsx must not gate async URL loading with pre-async initializedFromUrlRef.current check'
  );
  assert.match(
    appSrc,
    /completedUrlKeyRef/,
    'studio3d/src/App.jsx must use completedUrlKeyRef to mark completion only after an uncancelled load'
  );
  assert.match(
    appSrc,
    /loadingCloudSceneRef\.current/,
    'studio3d/src/App.jsx must guard saving while a cloud scene is still loading'
  );
  assert.match(
    appSrc,
    /loadTemplate\s*\(\s*pendingTemplate\.id\s*,\s*\{\s*preserveIdentity:\s*Boolean\s*\(\s*cloudMeta\?\.id\s*\)\s*\}\s*\)/,
    'studio3d/src/App.jsx must preserve cloud scene identity when switching starter template on an existing scene'
  );
});

test('DbCombobox remote search effect avoids infinite loop by excluding mergedOptions/dbItems.length from deps and deduplicating with lastFetchedKeyRef', () => {
  const comboboxSrc = readRepoFile('src', 'components', 'common', 'DbCombobox.jsx');
  const remoteSearchBlock = extractBlock(
    comboboxSrc,
    /\/\/ Bounded live Supabase search/,
    /\n\s*\},\s*\[[^\]]*\]\);/
  );

  assert.match(
    remoteSearchBlock,
    /lastFetchedKeyRef/,
    'DbCombobox remote search effect must deduplicate fetches with lastFetchedKeyRef'
  );

  const depsMatch = remoteSearchBlock.match(/\},\s*\[([^\]]*)\]\);$/);
  assert.ok(depsMatch, 'Expected dependency array at end of DbCombobox remote search useEffect');
  const deps = depsMatch[1];

  assert.doesNotMatch(deps, /\bmergedOptions\b/, 'Remote search useEffect deps must not include mergedOptions');
  assert.doesNotMatch(deps, /\bdbItems\.length\b/, 'Remote search useEffect deps must not include dbItems.length');
  assert.doesNotMatch(deps, /,\s*options\b/, 'Remote search useEffect deps must not include options');
});

test('duplicateStudio3DScene syncs scene_json.meta to new code/title and Studio 3D surfaces thumbnailSkipped warning', () => {
  const serviceSrc = readRepoFile('src', 'services', 'studio3dService.js');
  const dupBlock = extractBlock(
    serviceSrc,
    /export async function duplicateStudio3DScene\s*\(/,
    /\n\}\s*\n/
  );

  assert.match(
    dupBlock,
    /const\s+clonedSceneJson\s*=\s*\{[\s\S]*?meta:\s*\{[\s\S]*?sceneCode:\s*nextCode[\s\S]*?title:\s*clonedTitle[\s\S]*?\}/,
    'duplicateStudio3DScene must sync sceneCode and title inside clonedSceneJson.meta'
  );
  assert.match(
    dupBlock,
    /scene_json:\s*clonedSceneJson/,
    'duplicateStudio3DScene must insert clonedSceneJson into scene_json'
  );

  const appSrc = readRepoFile('studio3d', 'src', 'App.jsx');
  assert.match(
    appSrc,
    /if\s*\(\s*res\.thumbnailSkipped\s*\)/,
    'studio3d/src/App.jsx must surface a warning when res.thumbnailSkipped is true'
  );
});

// ---------------------------------------------------------------------------
// 8. Studio3DHub Default Gallery View, Header Action Portal & 16:9 Thumbnails
// ---------------------------------------------------------------------------
test('Studio3DHub defaults to gallery view, portals header actions, orders gallery before table, and uses 16:9 aspect-video thumbnails across Hub and DetailModal', () => {
  const hubSrc = readRepoFile('src', 'Studio3DHub.jsx');
  const appSrc = readRepoFile('src', 'App.jsx');
  const detailModalSrc = readRepoFile('src', 'components', 'modals', 'Studio3DDetailModal.jsx');

  assert.match(
    hubSrc,
    /const\s*\[\s*viewMode\s*,\s*setViewMode\s*\]\s*=\s*useState\(\s*['"]gallery['"]\s*\)/,
    "src/Studio3DHub.jsx must default viewMode to 'gallery'"
  );
  assert.match(
    hubSrc,
    /createPortal\s*\(/,
    'src/Studio3DHub.jsx must use createPortal for header actions'
  );
  assert.match(
    hubSrc,
    /studio3d-header-action-slot/,
    'src/Studio3DHub.jsx must attach to #studio3d-header-action-slot'
  );
  assert.match(
    hubSrc,
    /\baspect-video\b/,
    'src/Studio3DHub.jsx must use aspect-video for 16:9 thumbnails'
  );

  const galleryIdx = hubSrc.indexOf('การ์ดแกลเลอรี');
  const tableIdx = hubSrc.indexOf('ตารางงาน');
  assert.ok(galleryIdx >= 0, 'src/Studio3DHub.jsx must include การ์ดแกลเลอรี label');
  assert.ok(tableIdx >= 0, 'src/Studio3DHub.jsx must include ตารางงาน label');
  assert.ok(
    galleryIdx < tableIdx,
    'src/Studio3DHub.jsx must order การ์ดแกลเลอรี before ตารางงาน'
  );

  assert.match(
    appSrc,
    /activeTab\s*===\s*['"]Studio3D['"][\s\S]{0,200}id=["']studio3d-header-action-slot["']/,
    'src/App.jsx must render id="studio3d-header-action-slot" for Studio3D'
  );

  assert.match(
    detailModalSrc,
    /\baspect-video\b/,
    'src/components/modals/Studio3DDetailModal.jsx must use aspect-video for 16:9 preview'
  );
});

// ---------------------------------------------------------------------------
// 9. Project Combobox Newest-First Sorting, Hub Project Filter & Inner Scroll Guard
// ---------------------------------------------------------------------------
async function loadDbComboboxExports() {
  const esbuild = require('esbuild');
  const absPath = path.join(ROOT, 'src', 'components', 'common', 'DbCombobox.jsx');
  const result = await esbuild.build({
    entryPoints: [absPath],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'lucide-react'],
    plugins: [
      {
        name: 'stub-db-services',
        setup(build) {
          build.onResolve({ filter: /services\/(db|supabaseClient)(\.js)?$/ }, (args) => ({
            path: args.path,
            namespace: 'stub-svc'
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub-svc' }, () => ({
            contents:
              'export const db = {}; export const getActiveClient = () => null; export default db;',
            loader: 'js'
          }));
        }
      }
    ]
  });
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', result.outputFiles[0].text);
  fn(require, mod, mod.exports);
  return mod.exports;
}

test('DbCombobox.compareProjectsNewestFirst sorts P-XXXX strictly newest-first and falls back to timestamps for non-numeric IDs', async () => {
  const { compareProjectsNewestFirst } = await loadDbComboboxExports();
  assert.equal(typeof compareProjectsNewestFirst, 'function');

  const shuffledNumeric = [
    { id: 'P-0311', name: 'งานกลางเก่า' },
    { id: 'P-0001', name: 'งานเก่าสุด' },
    { id: 'P-0341', name: 'งานล่าสุดชุดสามร้อย' },
    { id: 'P-1000', name: 'งานหลักพันใหม่สุด' },
    { id: 'P-0340', name: 'งานก่อนหน้า' }
  ];
  shuffledNumeric.sort(compareProjectsNewestFirst);
  assert.deepEqual(
    shuffledNumeric.map((p) => p.id),
    ['P-1000', 'P-0341', 'P-0340', 'P-0311', 'P-0001']
  );

  const nonNumericByTimestamp = [
    { id: 'custom-old', updated_at: '2026-01-10T08:00:00.000Z' },
    { id: 'custom-newest', updated_at: '2026-04-12T15:30:00.000Z' },
    { id: 'custom-mid', project_datetime: '2026-03-01T12:00:00.000Z' }
  ];
  nonNumericByTimestamp.sort(compareProjectsNewestFirst);
  assert.deepEqual(
    nonNumericByTimestamp.map((p) => p.id),
    ['custom-newest', 'custom-mid', 'custom-old']
  );
});

test('Studio3DHub uses DbCombobox(projects) for project filter, sorts effectiveProjects newest-first, and always loads local db.projects', () => {
  const hubSrc = readRepoFile('src', 'Studio3DHub.jsx');

  const filterPortalBlock = extractBlock(
    hubSrc,
    /<HeaderFilterPortal\b/,
    /<\/HeaderFilterPortal>/
  );
  const projectFilterSection = extractBlock(
    filterPortalBlock,
    /กรองตามโปรเจกต์/,
    /กรองตามแท็ก/
  );
  assert.match(
    projectFilterSection,
    /<DbCombobox\b[\s\S]*?dbTable=["']projects["']/,
    'กรองตามโปรเจกต์ in Studio3DHub.jsx must use <DbCombobox dbTable="projects" />'
  );
  assert.doesNotMatch(
    projectFilterSection,
    /<StatusDropdown\b/,
    'กรองตามโปรเจกต์ in Studio3DHub.jsx must not use <StatusDropdown />'
  );

  const effectiveProjectsBlock = extractBlock(
    hubSrc,
    /const\s+effectiveProjects\s*=\s*useMemo\s*\(/,
    /\n\s*\},\s*\[[^\]]*\]\);/
  );
  assert.match(
    effectiveProjectsBlock,
    /\.sort\s*\(\s*compareProjectsNewestFirst\s*\)/,
    'effectiveProjects must sort with compareProjectsNewestFirst'
  );

  const dexieEffectBlock = extractBlock(
    hubSrc,
    /useEffect\s*\(\s*\(\)\s*=>\s*\{[\s\S]{0,120}db\?\.projects/,
    /\n\s*\},\s*\[[^\]]*\]\);/
  );
  assert.doesNotMatch(
    dexieEffectBlock,
    /allProjects\.length\s*>\s*0/,
    'Studio3DHub Dexie db.projects effect must not skip loading when allProjects.length > 0'
  );
});

test('DbCombobox orders remote projects descending and ignores inner dropdown scroll events', () => {
  const comboboxSrc = readRepoFile('src', 'components', 'common', 'DbCombobox.jsx');

  assert.match(
    comboboxSrc,
    /\.order\s*\(\s*['"]id['"]\s*,\s*\{\s*ascending:\s*false\s*\}\s*\)/,
    "DbCombobox.jsx must order remote projects descending with .order('id', { ascending: false })"
  );

  const scrollPosBlock = extractBlock(
    comboboxSrc,
    /const\s+updateDropdownPosition\s*=\s*useCallback\s*\(/,
    /\n\s*\},\s*\[[^\]]*\]\);/
  );
  assert.match(
    scrollPosBlock,
    /dropdownRef\.current\.contains\s*\(/,
    'updateDropdownPosition must ignore scroll events originating inside dropdownRef.current'
  );
});

test('Studio3DIcon renders a 24x24 3D box SVG with 3D glyph and App.jsx wires Studio3DIcon into navItems', () => {
  const iconPath = path.join(ROOT, 'src', 'components', 'common', 'Studio3DIcon.jsx');
  assert.ok(fs.existsSync(iconPath), 'src/components/common/Studio3DIcon.jsx must exist');

  const iconSrc = readRepoFile('src', 'components', 'common', 'Studio3DIcon.jsx');
  assert.match(iconSrc, /<svg\b/, 'Studio3DIcon.jsx must render an <svg> element');
  assert.match(iconSrc, /viewBox=["']0 0 24 24["']/, 'Studio3DIcon.jsx must set viewBox="0 0 24 24"');
  const pathMatches = iconSrc.match(/<path\b/g) || [];
  assert.ok(
    pathMatches.length >= 3,
    'Studio3DIcon.jsx must render SVG paths for the 3D box frame and 3D glyph'
  );

  const appSrc = readRepoFile('src', 'App.jsx');
  const navBlock = extractBlock(appSrc, /const navItems\s*=\s*\[/, /\n\];/);
  assert.match(
    navBlock,
    /name:\s*['"]Studio3D['"][^}]*icon:\s*Studio3DIcon\b/,
    'App.jsx navItems must wire Studio3DIcon for Studio3D'
  );
  assert.doesNotMatch(
    navBlock,
    /name:\s*['"]Studio3D['"][^}]*icon:\s*Box\b/,
    'App.jsx navItems must not use Box for Studio3D'
  );
});

// ---------------------------------------------------------------------------
// 10. Studio 3D Mobile UX & Modals Responsive Layout Regressions
// ---------------------------------------------------------------------------
test('studio3d/src/components/ui/TopBar.jsx uses mobile overflow menu, hides pricing/video behind hidden sm:flex, guards left overflow, and overlays mobile title edit', () => {
  const topBarSrc = readRepoFile('studio3d', 'src', 'components', 'ui', 'TopBar.jsx');

  assert.match(
    topBarSrc,
    /\bMoreHorizontal\b/,
    'TopBar.jsx must import and render MoreHorizontal for the mobile overflow menu'
  );
  assert.match(
    topBarSrc,
    /mobile-topbar-more/,
    'TopBar.jsx must expose the mobile-topbar-more overflow menu'
  );

  assert.match(
    topBarSrc,
    /onOpenPricing[\s\S]{0,450}\bhidden\b[^"']*sm:flex[\s\S]{0,450}คิดราคา/,
    'TopBar.jsx must hide the desktop คิดราคา button on mobile with hidden sm:flex'
  );
  assert.match(
    topBarSrc,
    /onOpenVideoStudio[\s\S]{0,450}\bhidden\b[^"']*sm:flex[\s\S]{0,450}วิดีโอ/,
    'TopBar.jsx must hide the desktop วิดีโอ button on mobile with hidden sm:flex'
  );

  assert.match(
    topBarSrc,
    /Left Section[\s\S]{0,220}\boverflow-hidden\b/,
    'TopBar.jsx must guard the left section with overflow-hidden'
  );

  const editTitleBlock = extractBlock(topBarSrc, /editingTitle\s*\?/, /commitTitleEdit/);
  assert.match(
    editTitleBlock,
    /\babsolute\b[^"']*\binset-0\b/,
    'TopBar.jsx must use an absolute inset-0 overlay for mobile inline title editing'
  );
});

test('studio3d/src/components/ui/MobileBottomSheet.jsx promotes Tablet Camera Presets onto Row 1 (justify-between) and keeps Mobile Camera Presets + Quick Toggles on Row 2 with h-8 pills', () => {
  const sheetSrc = readRepoFile('studio3d', 'src', 'components', 'ui', 'MobileBottomSheet.jsx');
  const cameraPresetsBlock = extractBlock(
    sheetSrc,
    /const\s+renderCameraPresets\b/,
    /Top Floating Touch Control Strip/
  );

  assert.ok(
    cameraPresetsBlock.includes('CAMERA_PRESETS.map'),
    'MobileBottomSheet.jsx must define CAMERA_PRESETS.map inside renderCameraPresets'
  );
  assert.match(
    cameraPresetsBlock,
    /\bh-8\b/,
    'MobileBottomSheet.jsx renderCameraPresets must render compact h-8 pills'
  );

  const hudBlock = extractBlock(
    sheetSrc,
    /Top Floating Touch Control Strip/,
    /GPU-Accelerated Sliding Bottom Drawer/
  );

  const modeIdx = hudBlock.indexOf('MODE_PILLS.map');
  const tabletCamIdx = hudBlock.indexOf("renderCameraPresets('hidden min-[680px]:flex')");
  const undoIdx = hudBlock.indexOf('onClick={undo}');
  const mobileCamIdx = hudBlock.indexOf("renderCameraPresets('flex min-[680px]:hidden')");
  const lockFloorIdx = hudBlock.indexOf('setLockFloorY');
  const dimIdx = hudBlock.indexOf('showDimensions');

  assert.ok(modeIdx >= 0, 'MobileBottomSheet.jsx must render MODE_PILLS');
  assert.ok(
    tabletCamIdx >= 0,
    "MobileBottomSheet.jsx must promote tablet Camera Presets on Row 1 via renderCameraPresets('hidden min-[680px]:flex')"
  );
  assert.ok(undoIdx >= 0, 'MobileBottomSheet.jsx must render Undo button');
  assert.ok(
    mobileCamIdx >= 0,
    "MobileBottomSheet.jsx must render mobile-only Camera Presets on Row 2 via renderCameraPresets('flex min-[680px]:hidden')"
  );
  assert.ok(lockFloorIdx >= 0, 'MobileBottomSheet.jsx must render Floor Y-Lock toggle');
  assert.ok(dimIdx >= 0, 'MobileBottomSheet.jsx must render Dimensions toggle');

  const row1Slice = hudBlock.slice(0, mobileCamIdx);
  assert.match(
    row1Slice,
    /\bjustify-between\b/,
    'MobileBottomSheet.jsx Row 1 must use justify-between to align Transform pills, tablet Camera Presets, and Undo/Redo'
  );

  assert.ok(
    modeIdx < tabletCamIdx && tabletCamIdx < undoIdx && undoIdx < mobileCamIdx,
    'MobileBottomSheet.jsx must place MODE_PILLS, tablet Camera Presets, and Undo/Redo on Row 1 before mobile Camera Presets on Row 2'
  );
  assert.ok(
    mobileCamIdx < lockFloorIdx && mobileCamIdx < dimIdx,
    'MobileBottomSheet.jsx must place Quick Scene Toggles on Row 2 alongside mobile-only Camera Presets'
  );

  const row2Slice = hudBlock.slice(mobileCamIdx);
  assert.match(
    row2Slice,
    /\bh-8\b/,
    'MobileBottomSheet.jsx Row 2 must use compact h-8 pills for Quick Scene Toggles'
  );
});

test('Studio3DDetailModal uses flex-col + sm:contents responsive footer, line-clamp-2 sm:truncate title, and progressive tag disclosure', () => {
  const detailSrc = readRepoFile('src', 'components', 'modals', 'Studio3DDetailModal.jsx');

  const footerBlock = extractBlock(detailSrc, /const\s+footer\s*=\s*\(/, /\n\s*\);/);
  assert.match(
    footerBlock,
    /\bflex-col\b/,
    'Studio3DDetailModal footer must stack vertically with flex-col on mobile'
  );
  assert.match(
    footerBlock,
    /\bsm:contents\b/,
    'Studio3DDetailModal footer must use sm:contents for responsive secondary action ordering'
  );
  assert.match(
    footerBlock,
    /\bw-full\b[^"']*\bsm:w-auto\b[\s\S]{0,450}เปิดแก้ไขใน Studio 3D/,
    'Studio3DDetailModal footer primary CTA must be full-width on mobile (w-full sm:w-auto)'
  );

  assert.match(
    detailSrc,
    /\bline-clamp-2\s+sm:truncate\b/,
    'Studio3DDetailModal title must use line-clamp-2 sm:truncate for mobile readability'
  );
  assert.match(
    detailSrc,
    /\bshowAllTags\b/,
    'Studio3DDetailModal must manage showAllTags state for progressive tag disclosure'
  );
  assert.match(
    detailSrc,
    /\bhidden\s+sm:inline-flex\b/,
    'Studio3DDetailModal must hide overflow tags on mobile with hidden sm:inline-flex'
  );
  const quickStripBlock = extractBlock(detailSrc, /Quick Action Strip/, /Itemized BOM Table/);
  assert.match(
    quickStripBlock,
    /\bgrid\s+grid-cols-2\b/,
    'Studio3DDetailModal quick action strip must use a 2-column grid on mobile'
  );
  assert.match(
    quickStripBlock,
    /ก๊อปสรุปส่ง LINE[\s\S]*ส่ง\/อัปเดตเข้าเช็กลิสต์/,
    'Studio3DDetailModal quick action strip must contain both LINE copy and checklist sync buttons'
  );
});

test('CreateStudio3DModal uses grid-cols-[auto_1fr] mobile-safe footer and compact mobile submit label', () => {
  const createSrc = readRepoFile('src', 'components', 'modals', 'CreateStudio3DModal.jsx');

  const footerBlock = extractBlock(createSrc, /const\s+footer\s*=\s*\(/, /\n\s*\);/);
  assert.match(
    footerBlock,
    /grid-cols-\[auto_1fr\]/,
    'CreateStudio3DModal footer must use grid-cols-[auto_1fr] on mobile'
  );
  assert.match(
    footerBlock,
    /\bsm:hidden\b[^>]*>สร้างและเปิด 3D</,
    'CreateStudio3DModal footer must render compact mobile label "สร้างและเปิด 3D"'
  );
  assert.match(
    footerBlock,
    /\bhidden\s+sm:inline\b[^>]*>สร้างและเปิดหน้า Studio 3D</,
    'CreateStudio3DModal footer must preserve desktop label "สร้างและเปิดหน้า Studio 3D"'
  );
});

// ---------------------------------------------------------------------------
// 11. Dev Bridge LAN Guard, Loopback URL Rewrite & Mobile Modal Centering
// ---------------------------------------------------------------------------
test('vite.config.js defines studio3dDevBridgePlugin (process.execPath, port 5175, /studio-3d-app dist fallback) and studio3d/vite.config.js sets allowedHosts: true', () => {
  const rootVite = readRepoFile('vite.config.js');
  const studioVite = readRepoFile('studio3d', 'vite.config.js');

  assert.match(
    rootVite,
    /\bstudio3dDevBridgePlugin\b/,
    'vite.config.js must include studio3dDevBridgePlugin'
  );
  assert.match(
    rootVite,
    /\bprocess\.execPath\b/,
    'vite.config.js studio3dDevBridgePlugin must spawn via process.execPath'
  );
  assert.match(
    rootVite,
    /\b5175\b/,
    'vite.config.js studio3dDevBridgePlugin must target port 5175'
  );
  assert.match(
    rootVite,
    /dist[\s\S]{0,120}studio-3d-app|studio-3d-app[\s\S]{0,120}dist/,
    'vite.config.js must include a /studio-3d-app dist fallback'
  );

  assert.match(
    studioVite,
    /allowedHosts\s*:\s*true/,
    'studio3d/vite.config.js must set allowedHosts: true'
  );
});

test('studio3dService.buildStudio3DEditorUrl rewrites loopback URLs to relative /studio-3d-app/ on LAN hosts while preserving non-loopback absolute URLs', async () => {
  const { buildStudio3DEditorUrl } = await importRepoModule('src', 'services', 'studio3dService.js');

  assert.equal(
    buildStudio3DEditorUrl({
      baseUrl: 'http://localhost:5175/studio-3d-app/',
      sceneId: 's1',
      currentHostname: '192.168.50.143'
    }),
    '/studio-3d-app/?sceneId=s1'
  );

  assert.equal(
    buildStudio3DEditorUrl({
      baseUrl: 'http://127.0.0.1:5175',
      sceneId: 's1',
      currentHostname: '192.168.50.143'
    }),
    '/studio-3d-app/?sceneId=s1'
  );

  assert.equal(
    buildStudio3DEditorUrl({
      baseUrl: 'https://studio.example.com/studio-3d-app/',
      sceneId: 's1',
      currentHostname: '192.168.50.143'
    }),
    'https://studio.example.com/studio-3d-app/?sceneId=s1'
  );
});

test('ModalShell, PricingSummaryModal, ExportModal, and ConfirmDialog center dialogs on mobile with no items-end or rounded-t-3xl', () => {
  const modalFiles = [
    ['src', 'components', 'common', 'ModalShell.jsx'],
    ['studio3d', 'src', 'components', 'ui', 'PricingSummaryModal.jsx'],
    ['studio3d', 'src', 'components', 'ui', 'ExportModal.jsx'],
    ['studio3d', 'src', 'components', 'common', 'ConfirmDialog.jsx']
  ];

  for (const segments of modalFiles) {
    const relPath = segments.join('/');
    const src = readRepoFile(...segments);

    assert.match(
      src,
      /fixed\s+inset-0[^\n"']*items-center\s+justify-center/,
      `${relPath} must center its fixed inset-0 backdrop with items-center justify-center on mobile`
    );
    assert.doesNotMatch(
      src,
      /\bitems-end\b/,
      `${relPath} must not align dialog to bottom with items-end`
    );
    assert.doesNotMatch(
      src,
      /\brounded-t-3xl\b/,
      `${relPath} must not use bottom-sheet rounded-t-3xl`
    );
  }
});

// ---------------------------------------------------------------------------
// 12. Save Unsaved-Dot Inversion & Cloud Save Meta Ordering
// ---------------------------------------------------------------------------
test('TopBar shows save-unsaved-dot only for unsaved changes and studio3d/src/App.jsx syncs sceneCode before setCloudMeta', () => {
  const topBarSrc = readRepoFile('studio3d', 'src', 'components', 'ui', 'TopBar.jsx');

  assert.match(
    topBarSrc,
    /const\s+hasUnsavedChanges\s*=\s*!loadingCloudScene\s*&&\s*cloudMeta\?\.syncStatus\s*!==\s*['"]synced['"]\s*;/,
    'TopBar.jsx must compute hasUnsavedChanges = !loadingCloudScene && cloudMeta?.syncStatus !== "synced"'
  );

  const saveButtonBlock = extractBlock(
    topBarSrc,
    /onClick=\{onSaveCloud\}/,
    /<\/button>/
  );

  assert.match(
    saveButtonBlock,
    /\{!savingCloud\s*&&\s*hasUnsavedChanges\s*\?\s*\([\s\S]*?data-testid=["']save-unsaved-dot["']/,
    'TopBar.jsx must render data-testid="save-unsaved-dot" only when !savingCloud && hasUnsavedChanges'
  );
  assert.doesNotMatch(
    saveButtonBlock,
    /!savingCloud\s*&&\s*cloudMeta\?\.syncStatus\s*===\s*['"]synced['"]/,
    'TopBar.jsx must not show the green dot when cloudMeta?.syncStatus === "synced"'
  );

  const appSrc = readRepoFile('studio3d', 'src', 'App.jsx');
  const saveOkBlock = extractBlock(appSrc, /if\s*\(\s*res\?\.ok\s*\)\s*\{/, /saveDraftToLocal\s*\(\s*\)\s*;/);

  const setMetaIdx = saveOkBlock.indexOf('setMeta({ sceneCode: res.scene.scene_code })');
  const setCloudMetaIdx = saveOkBlock.indexOf('setCloudMeta(res.cloudMeta)');

  assert.ok(setMetaIdx >= 0, 'studio3d/src/App.jsx must call setMeta({ sceneCode: res.scene.scene_code }) on cloud save');
  assert.ok(setCloudMetaIdx >= 0, 'studio3d/src/App.jsx must call setCloudMeta(res.cloudMeta) on cloud save');
  assert.ok(
    setMetaIdx < setCloudMetaIdx,
    'studio3d/src/App.jsx must call setMeta({ sceneCode: res.scene.scene_code }) BEFORE setCloudMeta(res.cloudMeta)'
  );

  assert.match(
    appSrc,
    /populatedStarterObjects\s*=\s*Array\.isArray\(tpl\.objects\)\s*&&\s*tpl\.objects\.length\s*>\s*0/,
    'studio3d/src/App.jsx must track populatedStarterObjects when hydrating empty cloud scene with starter objects'
  );
  assert.match(
    appSrc,
    /cloudMeta:\s*populatedStarterObjects[\s\S]*?syncStatus:\s*['"]dirty['"][\s\S]*?:\s*res\.cloudMeta/,
    'studio3d/src/App.jsx must mark hydrated starter objects cloudMeta as dirty'
  );
});
