const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');

const loadEsm = (relPath) => import(pathToFileURL(path.join(root, relPath)).href);

test('Work Hub Math: computeEffectiveAmount & sumActiveWorkAssignmentsCost', async () => {
  const {
    WORK_STATUS_ORDER,
    WORK_STATUS_META,
    computeEffectiveAmount,
    sumActiveWorkAssignmentsCost
  } = await loadEsm('src/utils/workHubMath.js');

  assert.equal(WORK_STATUS_ORDER.length, 9);
  for (const code of WORK_STATUS_ORDER) {
    assert.ok(WORK_STATUS_META[code], `Missing status meta for ${code}`);
    assert.equal(WORK_STATUS_META[code].code, code);
  }

  // Zero-cost statuses and voided flag
  assert.equal(computeEffectiveAmount({ status: 'rejected', total_amount: 500 }), 0);
  assert.equal(computeEffectiveAmount({ status: 'cancelled', total_amount: 500 }), 0);
  assert.equal(computeEffectiveAmount({ status: 'in_progress', total_amount: 500, is_voided: true }), 0);
  assert.equal(computeEffectiveAmount({ status: 'paid', effective_amount: 1200, is_voided: true }), 0);

  // Active statuses contribute to project cost
  assert.equal(computeEffectiveAmount({ status: 'open', quantity: 10, unit_rate: 25 }), 250);
  assert.equal(computeEffectiveAmount({ status: 'assigned', total_amount: 300 }), 300);
  assert.equal(computeEffectiveAmount({ status: 'in_progress', total_amount: 450 }), 450);
  assert.equal(computeEffectiveAmount({ status: 'pending_review', total_amount: 120 }), 120);
  assert.equal(computeEffectiveAmount({ status: 'revision_requested', total_amount: 80 }), 80);
  assert.equal(computeEffectiveAmount({ status: 'waiting_payout', effective_amount: 600 }), 600);
  assert.equal(computeEffectiveAmount({ status: 'paid', effective_amount: 900 }), 900);

  // Zero-rate ("รอแจ้งค่าตอบแทน") is valid and returns 0
  assert.equal(computeEffectiveAmount({ status: 'open', quantity: 5, unit_rate: 0 }), 0);

  const tasks = [
    { status: 'open', quantity: 2, unit_rate: 100 }, // 200
    { status: 'assigned', total_amount: 150 }, // 150
    { status: 'rejected', total_amount: 999 }, // 0
    { status: 'in_progress', total_amount: 300 }, // 300
    { status: 'waiting_payout', effective_amount: 400 }, // 400
    { status: 'paid', effective_amount: 500 }, // 500
    { status: 'cancelled', total_amount: 888 }, // 0
    { status: 'paid', effective_amount: 777, is_voided: true } // 0
  ];
  assert.equal(sumActiveWorkAssignmentsCost(tasks), 1550);
});

test('Work Hub Math: getScopedPeriodBounds & shiftScopedAnchorDate reject invalid/all scope', async () => {
  const { getScopedPeriodBounds, shiftScopedAnchorDate } = await loadEsm('src/utils/workHubMath.js');

  // Day scope
  const dayBounds = getScopedPeriodBounds('day', '2026-12-16');
  assert.equal(dayBounds.scope, 'day');
  assert.equal(dayBounds.startDate, '2026-12-16');
  assert.equal(dayBounds.endDate, '2026-12-16');
  assert.ok(dayBounds.label.includes('2569'));

  // Week scope (ISO Mon..Sun) — 2026-12-16 is Wednesday -> Mon 2026-12-14 .. Sun 2026-12-20
  const weekBounds = getScopedPeriodBounds('week', '2026-12-16');
  assert.equal(weekBounds.scope, 'week');
  assert.equal(weekBounds.startDate, '2026-12-14');
  assert.equal(weekBounds.endDate, '2026-12-20');

  // Sunday edge case: 2026-12-20 is Sunday -> still Mon 2026-12-14 .. Sun 2026-12-20
  const sundayWeekBounds = getScopedPeriodBounds('week', '2026-12-20');
  assert.equal(sundayWeekBounds.startDate, '2026-12-14');
  assert.equal(sundayWeekBounds.endDate, '2026-12-20');

  // Month scope (including leap year Feb 2028)
  const monthBounds = getScopedPeriodBounds('month', '2026-12-16');
  assert.equal(monthBounds.startDate, '2026-12-01');
  assert.equal(monthBounds.endDate, '2026-12-31');

  const leapMonth = getScopedPeriodBounds('month', '2028-02-10');
  assert.equal(leapMonth.startDate, '2028-02-01');
  assert.equal(leapMonth.endDate, '2028-02-29');

  // STRICT: 'all' or any invalid scope MUST throw
  assert.throws(
    () => getScopedPeriodBounds('all', '2026-12-16'),
    /ช่วงเวลาไม่ถูกต้อง รองรับเฉพาะรายวัน รายสัปดาห์ หรือรายเดือน/
  );
  assert.throws(
    () => getScopedPeriodBounds('year', '2026-12-16'),
    /ช่วงเวลาไม่ถูกต้อง รองรับเฉพาะรายวัน รายสัปดาห์ หรือรายเดือน/
  );
  assert.throws(
    () => getScopedPeriodBounds('', '2026-12-16'),
    /ช่วงเวลาไม่ถูกต้อง รองรับเฉพาะรายวัน รายสัปดาห์ หรือรายเดือน/
  );

  // Shift anchor dates cleanly (including end-of-month clamping)
  assert.equal(shiftScopedAnchorDate('day', '2026-12-16', 1), '2026-12-17');
  assert.equal(shiftScopedAnchorDate('week', '2026-12-16', -1), '2026-12-09');
  assert.equal(shiftScopedAnchorDate('month', '2026-01-31', 1), '2026-02-28');
  assert.equal(shiftScopedAnchorDate('month', '2028-01-31', 1), '2028-02-29');
});

test('Work Hub Math: getDeadlineStatus, isAssignmentUnread, generateTaskCode', async () => {
  const { getDeadlineStatus, isAssignmentUnread, generateTaskCode } = await loadEsm(
    'src/utils/workHubMath.js'
  );

  const now = new Date('2026-12-16T12:00:00Z');
  assert.equal(getDeadlineStatus(null, now).urgency, 'none');
  assert.equal(getDeadlineStatus('2026-12-16T10:00:00Z', now).urgency, 'overdue');
  assert.equal(getDeadlineStatus('2026-12-16T18:00:00Z', now).urgency, 'urgent');
  assert.equal(getDeadlineStatus('2026-12-17T12:00:00Z', now).urgency, 'urgent'); // exact 24h
  assert.equal(getDeadlineStatus('2026-12-18T00:00:00Z', now).urgency, 'soon'); // 36h
  assert.equal(getDeadlineStatus('2026-12-20T12:00:00Z', now).urgency, 'normal'); // 96h

  assert.equal(
    isAssignmentUnread({ updated_at: '2026-12-16T12:00:00Z' }, { last_seen_updated_at: '2026-12-16T11:00:00Z' }),
    true
  );
  assert.equal(
    isAssignmentUnread({ updated_at: '2026-12-16T12:00:00Z' }, { last_seen_updated_at: '2026-12-16T12:00:00Z' }),
    false
  );

  assert.equal(generateTaskCode([], '2026-12-16'), 'T-2612-001');
  assert.equal(
    generateTaskCode(['T-2612-001', 'T-2612-009', 'T-2611-050'], '2026-12-16'),
    'T-2612-010'
  );
});

test('Tutorial Media: parseYouTubeUrl & parseGoogleDriveVideoUrl', async () => {
  const { parseYouTubeUrl, parseGoogleDriveVideoUrl } = await loadEsm('src/utils/tutorialMedia.js');

  const expectedId = 'dQw4w9WgXcQ';
  const urls = [
    `https://www.youtube.com/watch?v=${expectedId}&t=42s`,
    `https://youtu.be/${expectedId}`,
    `https://www.youtube.com/shorts/${expectedId}`,
    `https://www.youtube.com/embed/${expectedId}`,
    `https://m.youtube.com/watch?v=${expectedId}`
  ];

  for (const url of urls) {
    const parsed = parseYouTubeUrl(url);
    assert.ok(parsed, `Expected valid YouTube parse for ${url}`);
    assert.equal(parsed.videoId, expectedId);
    assert.equal(parsed.embedUrl, `https://www.youtube.com/embed/${expectedId}`);
    assert.equal(parsed.thumbnailUrl, `https://img.youtube.com/vi/${expectedId}/hqdefault.jpg`);
    assert.equal(parsed.canonicalUrl, `https://www.youtube.com/watch?v=${expectedId}`);
  }

  assert.equal(parseYouTubeUrl('https://vimeo.com/123456'), null);
  assert.equal(parseYouTubeUrl('https://www.youtube.com/watch?v=short'), null);
  assert.equal(parseYouTubeUrl('not-a-url'), null);
  assert.equal(parseYouTubeUrl(''), null);

  const driveId = '1AbCdEfGhIjKlMnOpQrStUvWxYz';
  const driveUrls = [
    `https://drive.google.com/file/d/${driveId}/view?usp=sharing`,
    `https://drive.google.com/file/d/${driveId}/preview`,
    `https://drive.google.com/open?id=${driveId}`,
    `https://drive.google.com/uc?export=download&id=${driveId}`
  ];

  for (const url of driveUrls) {
    const parsed = parseGoogleDriveVideoUrl(url);
    assert.ok(parsed, `Expected valid Drive parse for ${url}`);
    assert.equal(parsed.fileId, driveId);
    assert.equal(parsed.previewUrl, `https://drive.google.com/file/d/${driveId}/preview`);
    assert.equal(parsed.viewUrl, `https://drive.google.com/file/d/${driveId}/view`);
    assert.equal(parsed.thumbnailUrl, `https://drive.google.com/thumbnail?id=${driveId}&sz=w800`);
  }

  assert.equal(parseGoogleDriveVideoUrl('https://example.com/file/d/1AbCdEfGhIjKlMn'), null);
  assert.equal(parseGoogleDriveVideoUrl('https://drive.google.com/drive/my-drive'), null);
});

test('Zod Schemas: workHubSchema validation & index.js re-exports', async () => {
  const schemas = await loadEsm('src/schemas/index.js');

  assert.ok(schemas.tutorialStepSchema);
  assert.ok(schemas.tutorialMediaItemSchema);
  assert.ok(schemas.tutorialFormSchema);
  assert.ok(schemas.workAssignmentFormSchema);
  assert.ok(schemas.workSubmissionSchema);
  assert.ok(schemas.workRevisionSchema);
  assert.ok(schemas.lineBotFormSchema);
  assert.ok(schemas.discordWebhookFormSchema);

  // unit_rate: 0 is allowed ("รอแจ้งค่าตอบแทน")
  const zeroRateRes = schemas.workAssignmentFormSchema.safeParse({
    project_id: 'P-001',
    title: 'พับดอกไม้ธนบัตร 100 ใบ',
    assigned_date: '2026-12-16',
    quantity: 100,
    unit_rate: 0
  });
  assert.equal(zeroRateRes.success, true);
  assert.equal(zeroRateRes.data.unit_rate, 0);
  assert.equal(zeroRateRes.data.unit_label, 'ชิ้น');

  // Negative unit_rate is rejected
  const negRateRes = schemas.workAssignmentFormSchema.safeParse({
    project_id: 'P-001',
    title: 'งานติดลบ',
    assigned_date: '2026-12-16',
    quantity: 5,
    unit_rate: -10
  });
  assert.equal(negRateRes.success, false);

  // Quantity <= 0 is rejected
  const zeroQtyRes = schemas.workAssignmentFormSchema.safeParse({
    project_id: 'P-001',
    title: 'งานจำนวน 0',
    assigned_date: '2026-12-16',
    quantity: 0,
    unit_rate: 50
  });
  assert.equal(zeroQtyRes.success, false);

  // Revision requires non-empty note
  assert.equal(schemas.workRevisionSchema.safeParse({ note: '' }).success, false);
  assert.equal(schemas.workRevisionSchema.safeParse({ note: 'ขอปรับมุมพับให้เท่ากัน' }).success, true);

  // Tutorial defaults & blocks data:/blob: media URLs
  const tutOk = schemas.tutorialFormSchema.safeParse({
    title: 'วิธีพับกุหลาบธนบัตร',
    default_unit_rate: '15',
    banknote_per_unit: '3'
  });
  assert.equal(tutOk.success, true);
  assert.equal(tutOk.data.category, 'ทั่วไป');
  assert.equal(tutOk.data.unit_label, 'ชิ้น');
  assert.equal(tutOk.data.default_unit_rate, 15);
  assert.equal(tutOk.data.banknote_per_unit, 3);

  const tutBadMedia = schemas.tutorialFormSchema.safeParse({
    title: 'คู่มือมี base64',
    media_items: [{ type: 'image', url: 'data:image/jpeg;base64,AAAA' }]
  });
  assert.equal(tutBadMedia.success, false);

  // Discord Webhook URL allowlist
  assert.equal(
    schemas.discordWebhookFormSchema.safeParse({
      name: 'ห้องแจ้งเตือนงาน',
      webhook_url: 'https://discord.com/api/webhooks/123456789/abcdef'
    }).success,
    true
  );
  assert.equal(
    schemas.discordWebhookFormSchema.safeParse({
      name: 'ลิงก์ปลอม',
      webhook_url: 'https://evil.example.com/api/webhooks/123'
    }).success,
    false
  );

  // LINE Bot validation
  assert.equal(
    schemas.lineBotFormSchema.safeParse({
      name: 'บอทหลักร้าน',
      channel_access_token: 'tok_abc',
      channel_secret: 'sec_123',
      routing_mode: 'shared_pool',
      monthly_push_limit: 500
    }).success,
    true
  );
});

test('Static Guardrails: ZERO SELECT *, ZERO all scope, ZERO secret caching in localStorage/Dexie', () => {
  const tutorialSvcSrc = fs.readFileSync(path.join(root, 'src/services/tutorialService.js'), 'utf8');
  const workSvcSrc = fs.readFileSync(path.join(root, 'src/services/workAssignmentService.js'), 'utf8');
  const mathSrc = fs.readFileSync(path.join(root, 'src/utils/workHubMath.js'), 'utf8');
  const dbSrc = fs.readFileSync(path.join(root, 'src/services/db.js'), 'utf8');

  // 1. ZERO SELECT * in Supabase queries
  const selectStarRegex = /\.select\(\s*['"`]\s*\*\s*['"`]\s*\)|SELECT\s+\*/i;
  assert.equal(selectStarRegex.test(tutorialSvcSrc), false, 'tutorialService.js must have ZERO SELECT *');
  assert.equal(selectStarRegex.test(workSvcSrc), false, 'workAssignmentService.js must have ZERO SELECT *');

  // 2. ZERO 'all' time scope in workAssignmentService.js or workHubMath.js
  const allScopeLiteralRegex = /['"`]all['"`]/i;
  assert.equal(allScopeLiteralRegex.test(workSvcSrc), false, 'workAssignmentService.js must have ZERO "all" scope');
  assert.equal(allScopeLiteralRegex.test(mathSrc), false, 'workHubMath.js must have ZERO "all" scope');

  // 3. ZERO localStorage / sessionStorage / Dexie caching of line_bots or discord_webhooks
  assert.equal(/localStorage|sessionStorage/i.test(workSvcSrc), false, 'workAssignmentService.js must NEVER use localStorage/sessionStorage');
  assert.equal(/db\.line_bots|db\.discord_webhooks/i.test(workSvcSrc), false, 'workAssignmentService.js must NEVER cache line_bots or discord_webhooks in Dexie');
  assert.equal(/\bline_bots\b|\bdiscord_webhooks\b/i.test(dbSrc), false, 'db.js must NEVER define line_bots or discord_webhooks tables');

  // 4. db.js defines version 11 with required Work Hub stores
  assert.ok(/db\.version\(11\)\.stores\(/.test(dbSrc), 'db.js must define db.version(11)');
  assert.ok(/\btutorials\s*:/.test(dbSrc), 'db.js v11 must define tutorials store');
  assert.ok(/\bwork_assignments\s*:/.test(dbSrc), 'db.js v11 must define work_assignments store');
  assert.ok(/\bwork_assignment_reads\s*:/.test(dbSrc), 'db.js v11 must define work_assignment_reads store');
});

test('Tutorial Media: buildRenamedDriveFileName & extension/size helpers', async () => {
  const {
    extractFileExtension,
    stripFileExtension,
    formatFileSizeLabel,
    buildRenamedDriveFileName
  } = await loadEsm('src/utils/tutorialMedia.js');

  assert.equal(extractFileExtension('IMG_001.PNG', 'image/png'), '.png');
  assert.equal(extractFileExtension('banner.WEBP', ''), '.webp');
  assert.equal(extractFileExtension('clip.MOV', 'video/quicktime'), '.mov');
  assert.equal(extractFileExtension('no_ext_file', 'video/mp4'), '.mp4');
  assert.equal(stripFileExtension('วิธีพับ.ขั้นที่1.png'), 'วิธีพับ.ขั้นที่1');
  assert.equal(formatFileSizeLabel(420 * 1024), '420 KB');
  assert.equal(formatFileSizeLabel(Math.round(18.4 * 1024 * 1024)), '18.4 MB');

  const fixedDate = new Date(2026, 11, 16); // 2026-12-16

  // Thai title + running index + date + extension preservation
  assert.equal(
    buildRenamedDriveFileName({
      prefix: 'TUT',
      label: 'วิธีพับกุหลาบธนบัตร',
      index: 1,
      originalName: 'IMG_9999.PNG',
      mimeType: 'image/png',
      date: fixedDate
    }),
    'TUT_วิธีพับกุหลาบธนบัตร_20261216_01.png'
  );

  assert.equal(
    buildRenamedDriveFileName({
      prefix: 'TUT',
      label: 'ซุ้มดอกไม้',
      stepOrder: 3,
      originalName: 'photo.WEBP',
      mimeType: 'image/webp',
      date: fixedDate
    }),
    'TUT_ซุ้มดอกไม้_Step3_20261216.webp'
  );

  assert.equal(
    buildRenamedDriveFileName({
      prefix: 'TUT',
      label: 'สอนพับ',
      index: 2,
      originalName: 'raw_clip.MOV',
      mimeType: 'video/quicktime',
      date: fixedDate
    }),
    'TUT_สอนพับ_20261216_02.mov'
  );

  // Custom user filename overrides auto name while preserving extension without duplicating .mp4.mp4
  assert.equal(
    buildRenamedDriveFileName({
      prefix: 'TUT',
      label: 'ชื่อเดิม',
      customBaseName: 'คลิปสอนพับกุหลาบ_รอบแรก.mp4',
      originalName: 'VID_1234.MP4',
      mimeType: 'video/mp4',
      date: fixedDate
    }),
    'คลิปสอนพับกุหลาบ_รอบแรก.mp4'
  );

  assert.equal(
    buildRenamedDriveFileName({
      prefix: 'TUT',
      customBaseName: 'คลิปซ้ำนามสกุล.mp4.MP4',
      originalName: 'VID_1234.mp4',
      mimeType: 'video/mp4',
      date: fixedDate
    }),
    'คลิปซ้ำนามสกุล.mp4'
  );

  // Strips forbidden filesystem / Drive characters (/\:*?"<>|)
  const sanitized = buildRenamedDriveFileName({
    prefix: 'TUT',
    customBaseName: 'งาน/ด่วน\\พิเศษ:ขั้น*ตอน?"<1>|จริง',
    originalName: 'sample.mp4',
    mimeType: 'video/mp4',
    date: fixedDate
  });
  assert.equal(/[\\/:*?"<>|]/.test(sanitized), false, `Forbidden char remained in: ${sanitized}`);
  assert.ok(sanitized.endsWith('.mp4'));
  assert.ok(sanitized.includes('งาน'));
  assert.ok(sanitized.includes('จริง'));
});

test('Tutorial Media: uploadFilesDirectToDrive sends raw File/Blob binary directly in 1 batch', async () => {
  const { uploadFilesDirectToDrive } = await loadEsm('src/utils/tutorialMedia.js');

  const originalFetch = globalThis.fetch;
  const originalXHR = globalThis.XMLHttpRequest;

  const fetchCalls = [];
  const xhrCalls = [];

  const imgBlob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], {
    type: 'image/png'
  });
  const vidBlob = new Blob([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], {
    type: 'video/mp4'
  });

  globalThis.fetch = async (url, init) => {
    const bodyJson = JSON.parse(init.body);
    fetchCalls.push({ url, body: bodyJson });

    if (bodyJson.action === 'createUploadSessions') {
      return {
        ok: true,
        async json() {
          return {
            status: 'success',
            sessions: bodyJson.files.map((f, idx) => ({
              clientId: f.clientId,
              success: true,
              sessionUri: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=sess_${idx}`
            }))
          };
        }
      };
    }

    if (bodyJson.action === 'finalizeUploads') {
      return {
        ok: true,
        async json() {
          return {
            status: 'success',
            results: bodyJson.fileIds.map((id) => ({ fileId: id, success: true }))
          };
        }
      };
    }

    throw new Error(`Unexpected fetch action: ${bodyJson.action}`);
  };

  let xhrCounter = 0;
  globalThis.XMLHttpRequest = class MockXMLHttpRequest {
    constructor() {
      this.headers = {};
      this.upload = {};
      this.status = 0;
      this.responseText = '';
    }
    open(method, url) {
      this.method = method;
      this.url = url;
    }
    setRequestHeader(k, v) {
      this.headers[k] = v;
    }
    getResponseHeader() {
      return '';
    }
    send(body) {
      const idx = xhrCounter++;
      xhrCalls.push({
        method: this.method,
        url: this.url,
        headers: this.headers,
        body
      });
      if (typeof this.upload.onprogress === 'function') {
        this.upload.onprogress({
          lengthComputable: true,
          loaded: body.size,
          total: body.size
        });
      }
      this.status = 200;
      const driveId = idx === 0 ? '1ImgDriveFileId0001' : '1VidDriveFileId0002';
      this.responseText = JSON.stringify({ id: driveId });
      if (typeof this.onload === 'function') {
        this.onload();
      }
    }
  };

  try {
    const fileProgressEvents = [];
    const overallProgressEvents = [];

    const results = await uploadFilesDirectToDrive({
      files: [
        { file: imgBlob, fileName: 'ภาพตัวอย่างกุหลาบ.png' },
        { file: vidBlob, fileName: 'คลิปสอนพับกุหลาบ.mp4' }
      ],
      folderId: '1FolderAbcDefGhIjKlMn',
      scriptUrl: 'https://script.google.com/macros/s/AKfycbTestScript/exec',
      onFileProgress: (idx, pct) => fileProgressEvents.push([idx, pct]),
      onOverallProgress: (pct) => overallProgressEvents.push(pct)
    });

    // 1. Exactly 2 Apps Script POST calls: createUploadSessions + finalizeUploads
    assert.equal(fetchCalls.length, 2);
    assert.equal(fetchCalls[0].body.action, 'createUploadSessions');
    assert.equal(fetchCalls[0].body.files.length, 2);
    assert.equal(fetchCalls[0].body.files[0].fileName, 'ภาพตัวอย่างกุหลาบ.png');
    assert.equal(fetchCalls[0].body.files[0].mimeType, 'image/png');
    assert.equal(fetchCalls[0].body.files[1].fileName, 'คลิปสอนพับกุหลาบ.mp4');
    assert.equal(fetchCalls[0].body.files[1].mimeType, 'video/mp4');

    // 2. Direct binary XHR PUT — raw Blob object passed straight to xhr.send (ZERO Base64!)
    assert.equal(xhrCalls.length, 2);
    assert.equal(xhrCalls[0].method, 'PUT');
    assert.strictEqual(xhrCalls[0].body, imgBlob);
    assert.notEqual(typeof xhrCalls[0].body, 'string');
    assert.equal(xhrCalls[1].method, 'PUT');
    assert.strictEqual(xhrCalls[1].body, vidBlob);
    assert.notEqual(typeof xhrCalls[1].body, 'string');

    // 3. Single batch finalizeUploads with both Drive fileIds
    assert.equal(fetchCalls[1].body.action, 'finalizeUploads');
    assert.deepEqual(fetchCalls[1].body.fileIds, [
      '1ImgDriveFileId0001',
      '1VidDriveFileId0002'
    ]);

    // 4. Verified output URLs
    assert.equal(results.length, 2);
    assert.equal(results[0].isVideo, false);
    assert.equal(results[0].fileId, '1ImgDriveFileId0001');
    assert.equal(results[0].fileName, 'ภาพตัวอย่างกุหลาบ.png');
    assert.equal(results[0].imageUrl, 'https://lh3.googleusercontent.com/d/1ImgDriveFileId0001');
    assert.equal(results[0].url, 'https://lh3.googleusercontent.com/d/1ImgDriveFileId0001');

    assert.equal(results[1].isVideo, true);
    assert.equal(results[1].fileId, '1VidDriveFileId0002');
    assert.equal(results[1].fileName, 'คลิปสอนพับกุหลาบ.mp4');
    assert.equal(results[1].previewUrl, 'https://drive.google.com/file/d/1VidDriveFileId0002/preview');
    assert.equal(results[1].url, 'https://drive.google.com/file/d/1VidDriveFileId0002/preview');
    assert.equal(results[1].isProcessing, true);

    assert.ok(overallProgressEvents.includes(100));
    assert.ok(fileProgressEvents.some(([idx, pct]) => idx === 0 && pct === 100));
    assert.ok(fileProgressEvents.some(([idx, pct]) => idx === 1 && pct === 100));
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.XMLHttpRequest = originalXHR;
  }
});

test('Tutorial Media: buildIdDriveFileName & 1-step instant upload in TutorialMediaUploader', async () => {
  const { buildIdDriveFileName } = await loadEsm('src/utils/tutorialMedia.js');

  assert.equal(
    buildIdDriveFileName({
      id: '550e8400-e29b-41d4-a716-446655440000',
      itemId: 'media-123',
      originalName: 'IMG_001.PNG',
      mimeType: 'image/png'
    }),
    '550e8400-e29b-41d4-a716-446655440000_media-123.png'
  );

  assert.equal(
    buildIdDriveFileName({
      id: 'tut-uuid-1',
      part: 'step2',
      itemId: 'ab12cd34',
      originalName: 'photo.WEBP',
      mimeType: 'image/webp'
    }),
    'tut-uuid-1_step2_ab12cd34.webp'
  );

  assert.equal(
    buildIdDriveFileName({
      id: 'T-2612-001',
      part: 'submission',
      itemId: 'f9e8d7c6',
      originalName: 'work.JPG',
      mimeType: 'image/jpeg'
    }),
    'T-2612-001_submission_f9e8d7c6.jpg'
  );

  assert.equal(
    buildIdDriveFileName({
      id: 'tut-vid-1',
      itemId: 'clip-99',
      originalName: 'raw_video_without_ext',
      mimeType: 'video/mp4'
    }),
    'tut-vid-1_clip-99.mp4'
  );

  assert.equal(
    buildIdDriveFileName({
      id: 'tut-vid-2',
      itemId: 'clip-88',
      originalName: 'iphone_clip',
      mimeType: 'video/quicktime'
    }),
    'tut-vid-2_clip-88.mov'
  );

  const uploaderSrc = fs.readFileSync(
    path.join(root, 'src/components/tutorials/TutorialMediaUploader.jsx'),
    'utf8'
  );
  assert.equal(/\bstagedFiles\b/.test(uploaderSrc), false, 'TutorialMediaUploader must not have staging queue');
  assert.equal(
    uploaderSrc.includes('คิวไฟล์รออัปโหลด'),
    false,
    'TutorialMediaUploader must not render pre-upload rename queue'
  );
  assert.ok(
    uploaderSrc.includes('uploadFilesDirectToDrive'),
    'TutorialMediaUploader must upload directly via uploadFilesDirectToDrive'
  );
  assert.ok(
    uploaderSrc.includes('buildIdDriveFileName'),
    'TutorialMediaUploader must auto-name Drive files from generated ID'
  );
});

test('Work Hub Media & Grouping: resolveTaskCardMedia (6-tier fallback + data/blob rejection) & groupTasksByProject (zero financial leakage)', async () => {
  const { resolveTaskCardMedia, groupTasksByProject } = await loadEsm('src/utils/workHubMath.js');

  const tutorials = {
    'tut-1': {
      id: 'tut-1',
      media_items: [{ type: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ' }],
      steps: [{ image_url: 'https://lh3.googleusercontent.com/d/STEP_TUT' }]
    },
    'tut-2': {
      id: 'tut-2',
      media_items: [{ type: 'drive_video', drive_file_id: 'DRIVE_VID_123456' }],
      steps: []
    }
  };
  const projectImages = {
    'P-0406': 'https://lh3.googleusercontent.com/d/PROJ_COVER_0406'
  };

  // Tier 1: task media_snapshot image wins over everything
  assert.deepEqual(
    resolveTaskCardMedia(
      {
        project_id: 'P-0406',
        tutorial_id: 'tut-1',
        media_snapshot: [{ type: 'image', url: 'https://lh3.googleusercontent.com/d/TASK_IMG' }],
        steps_snapshot: [{ image_url: 'https://lh3.googleusercontent.com/d/STEP_IMG' }],
        submission_images: ['https://lh3.googleusercontent.com/d/SUB_IMG']
      },
      { tutorialById: tutorials, projectImageById: projectImages }
    ),
    { url: 'https://lh3.googleusercontent.com/d/TASK_IMG', isVideo: false, source: 'task_media' }
  );

  // Rejects data:/blob: and falls through to Tier 2 (task steps_snapshot)
  assert.deepEqual(
    resolveTaskCardMedia(
      {
        project_id: 'P-0406',
        media_snapshot: [
          { type: 'image', url: 'data:image/png;base64,AAAA' },
          { type: 'image', url: 'blob:http://localhost/1234' }
        ],
        steps_snapshot: [{ image_url: 'https://lh3.googleusercontent.com/d/STEP_OK' }]
      },
      { tutorialById: tutorials, projectImageById: projectImages }
    ),
    { url: 'https://lh3.googleusercontent.com/d/STEP_OK', isVideo: false, source: 'task_step' }
  );

  // Tier 3: linked tutorial YouTube & Drive Video thumbnails
  assert.deepEqual(
    resolveTaskCardMedia(
      { project_id: 'P-0406', tutorial_id: 'tut-1', media_snapshot: [], steps_snapshot: [] },
      { tutorialById: tutorials, projectImageById: projectImages }
    ),
    { url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', isVideo: true, source: 'tutorial' }
  );
  assert.deepEqual(
    resolveTaskCardMedia(
      { project_id: 'P-0406', tutorial_id: 'tut-2', media_snapshot: [], steps_snapshot: [] },
      { tutorialById: tutorials, projectImageById: projectImages }
    ),
    { url: 'https://drive.google.com/thumbnail?id=DRIVE_VID_123456&sz=w800', isVideo: true, source: 'tutorial' }
  );

  // Tier 4: submission_images fallback
  assert.deepEqual(
    resolveTaskCardMedia(
      { project_id: 'P-0406', submission_images: [{ url: 'https://lh3.googleusercontent.com/d/SUB_1' }] },
      { tutorialById: tutorials, projectImageById: projectImages }
    ),
    { url: 'https://lh3.googleusercontent.com/d/SUB_1', isVideo: false, source: 'submission' }
  );

  // Tier 5: default includeProjectFallback=false does NOT leak project photo onto TaskCard
  assert.deepEqual(
    resolveTaskCardMedia(
      { project_id: 'P-0406' },
      { tutorialById: tutorials, projectImageById: projectImages }
    ),
    { url: '', isVideo: false, source: 'none' }
  );

  // Explicit opt-in includeProjectFallback=true still resolves project cover
  assert.deepEqual(
    resolveTaskCardMedia(
      { project_id: 'P-0406' },
      { tutorialById: tutorials, projectImageById: projectImages, includeProjectFallback: true }
    ),
    { url: 'https://lh3.googleusercontent.com/d/PROJ_COVER_0406', isVideo: false, source: 'project' }
  );

  // Tier 6: clean none
  assert.deepEqual(
    resolveTaskCardMedia({ project_id: 'P-9999' }, { tutorialById: tutorials, projectImageById: projectImages }),
    { url: '', isVideo: false, source: 'none' }
  );

  // groupTasksByProject: stable order, unassigned last, counts accurate, ZERO financial leakage
  const groups = groupTasksByProject(
    [
      { id: '1', project_id: '', title: 'งานทั่วไป', status: 'open' },
      { id: '2', project_id: 'P-0406', project_name: 'Zeenunew แบรคดรอปเล็ก', status: 'waiting_payout' },
      { id: '3', project_id: 'P-0386', status: 'pending_review' },
      { id: '4', project_id: 'P-0406', status: 'rejected' }
    ],
    {
      projectMetaById: {
        'P-0406': {
          name: 'Zeenunew แบรคดรอปเล็ก',
          deliveryDateDisplay: '20/12/2569',
          image: 'https://lh3.googleusercontent.com/d/PROJ_COVER_0406',
          totalRevenue: 50000,
          netProfit: 20000
        },
        'P-0386': {
          name: 'ซุ้มดอกไม้คอนเสิร์ต',
          deliveryDateDisplay: '18/12/2569',
          image: ''
        }
      }
    }
  );

  assert.equal(groups.length, 3);
  assert.equal(groups[0].projectId, 'P-0406');
  assert.equal(groups[0].tasks.length, 2);
  assert.equal(groups[0].counts.total, 2);
  assert.equal(groups[0].counts.waiting_payout, 1);
  assert.equal(groups[0].counts.rejected, 1);
  assert.equal(groups[0].projectImage, 'https://lh3.googleusercontent.com/d/PROJ_COVER_0406');
  assert.equal('totalRevenue' in groups[0], false, 'group must never leak totalRevenue');
  assert.equal('netProfit' in groups[0], false, 'group must never leak netProfit');

  assert.equal(groups[1].projectId, 'P-0386');
  assert.equal(groups[1].projectName, 'ซุ้มดอกไม้คอนเสิร์ต');
  assert.equal(groups[1].counts.pending_review, 1);

  assert.equal(groups[2].key, '__unassigned__');
  assert.equal(groups[2].projectId, '');
  assert.equal(groups[2].projectName, 'งานทั่วไป (ไม่ระบุโปรเจกต์)');
});

test('Tutorial Media: uploadFilesDirectToDrive flags legacy Apps Script responses with LEGACY_APPS_SCRIPT', async () => {
  const { uploadFilesDirectToDrive } = await loadEsm('src/utils/tutorialMedia.js');
  const originalFetch = globalThis.fetch;

  const imgBlob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], {
    type: 'image/png'
  });

  try {
    // Case 1: legacy Apps Script returns HTTP 200 with empty `{}` JSON
    globalThis.fetch = async () => ({
      ok: true,
      async json() {
        return {};
      }
    });

    await assert.rejects(
      () =>
        uploadFilesDirectToDrive({
          files: [{ file: imgBlob, fileName: 'qr.png' }],
          folderId: '1dPrO7Beo7wfdzBo4UEYDgtvwXNFM1',
          scriptUrl: 'https://script.google.com/macros/s/AKfycbLegacyScript/exec'
        }),
      (err) => err && err.code === 'LEGACY_APPS_SCRIPT'
    );

    // Case 2: legacy Apps Script returns status: 'error' with Unknown action message
    globalThis.fetch = async () => ({
      ok: true,
      async json() {
        return { status: 'error', message: 'Unknown action: createUploadSessions' };
      }
    });

    await assert.rejects(
      () =>
        uploadFilesDirectToDrive({
          files: [{ file: imgBlob, fileName: 'qr.png' }],
          folderId: '1dPrO7Beo7wfdzBo4UEYDgtvwXNFM1',
          scriptUrl: 'https://script.google.com/macros/s/AKfycbLegacyScript/exec'
        }),
      (err) => err && err.code === 'LEGACY_APPS_SCRIPT'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Work Hub Math: buildWorkAssignmentEditSummary, resolveTaskCompensation, isHeldForAssignTask & getTaskStatusMeta', async () => {
  const {
    buildWorkAssignmentEditSummary,
    isActiveAttendanceForDailyWage,
    resolveTaskCompensation,
    isHeldForAssignTask,
    getTaskStatusMeta
  } = await loadEsm('src/utils/workHubMath.js');

  // 1. Held-for-assign status meta & detection
  const heldTask = { status: 'assigned', assignee_staff_id: null };
  assert.equal(isHeldForAssignTask(heldTask), true);
  assert.equal(getTaskStatusMeta(heldTask).shortLabel, 'รอจ่ายงาน');
  assert.equal(getTaskStatusMeta(heldTask).label, 'ลงงานไว้ (รอจ่ายงาน)');
  assert.equal(isHeldForAssignTask({ status: 'assigned', assignee_staff_id: '2621001' }), false);
  assert.equal(isHeldForAssignTask({ status: 'open', assignee_staff_id: null }), false);

  // 2. Edit summary diff generator
  const summary = buildWorkAssignmentEditSummary(
    {
      status: 'paid',
      title: 'ทดสอบ 2',
      assignee_staff_id: '2611001',
      quantity: 1,
      unit_label: 'ชิ้น',
      unit_rate: 0,
      compensation_type: 'piece_rate',
      attendance_date: null
    },
    {
      status: 'waiting_payout',
      title: 'พับกุหลาบ',
      assignee_staff_id: null,
      quantity: 5,
      unit_label: 'ชิ้น',
      unit_rate: 50,
      compensation_type: 'daily_wage',
      attendance_date: '2026-12-17'
    },
    {
      staffNameById: { '2611001': 'Lukyeekubbbbb' }
    }
  );
  assert.ok(summary.includes('สถานะ:'), `expected status diff in: ${summary}`);
  assert.ok(summary.includes('ชื่องาน:'), `expected title diff in: ${summary}`);
  assert.ok(summary.includes('ผู้รับผิดชอบ:'), `expected assignee diff in: ${summary}`);
  assert.ok(summary.includes('งานว่าง'), `expected งานว่าง in: ${summary}`);
  assert.ok(summary.includes('จำนวน:'), `expected quantity diff in: ${summary}`);
  assert.ok(summary.includes('ค่าตอบแทน:'), `expected rate diff in: ${summary}`);
  assert.ok(summary.includes('ค่าตอบแทนรายวัน'), `expected compensation_type diff in: ${summary}`);

  // No-diff fallback
  assert.equal(
    buildWorkAssignmentEditSummary({ title: 'A', status: 'open' }, { title: 'A', status: 'open' }),
    'แก้ไขรายละเอียดงาน'
  );

  // 3. Attendance active helper
  assert.equal(isActiveAttendanceForDailyWage({ status: 'present', clock_in: '09:00' }), true);
  assert.equal(isActiveAttendanceForDailyWage({ status: 'pending', clock_in: '09:05' }), true);
  assert.equal(isActiveAttendanceForDailyWage({ status: 'pending', clock_in: '' }), false);
  assert.equal(isActiveAttendanceForDailyWage({ status: 'absent', clock_in: '' }), false);
  assert.equal(isActiveAttendanceForDailyWage({ status: 'leave', clock_in: '' }), false);
  assert.equal(isActiveAttendanceForDailyWage({ status: 'rejected', clock_in: '09:00' }), false);

  const attendanceList = [
    {
      id: 'att-today',
      staff_id: '2621001',
      work_date: '2026-12-17',
      clock_in: '09:00',
      clock_out: '18:00',
      status: 'present'
    },
    {
      id: 'att-absent',
      staff_id: '2621002',
      work_date: '2026-12-17',
      clock_in: '',
      clock_out: '',
      status: 'absent'
    }
  ];

  // Explicit piece rate (> 0) NEVER gets overwritten by same-day attendance
  const pieceComp = resolveTaskCompensation(
    { status: 'in_progress', assignee_staff_id: '2621001', assigned_date: '2026-12-17', quantity: 10, unit_rate: 15, total_amount: 150 },
    attendanceList
  );
  assert.equal(pieceComp.mode, 'piece_rate');
  assert.equal(pieceComp.isDailyWage, false);
  assert.equal(pieceComp.isPendingRate, false);

  // Zero-rate task on same day as active attendance -> auto-matches as daily_wage!
  const autoDaily = resolveTaskCompensation(
    { status: 'in_progress', assignee_staff_id: '2621001', assigned_date: '2026-12-17', quantity: 1, unit_rate: 0, total_amount: 0 },
    attendanceList
  );
  assert.equal(autoDaily.mode, 'daily_wage');
  assert.equal(autoDaily.isDailyWage, true);
  assert.equal(autoDaily.isAutoMatched, true);
  assert.equal(autoDaily.attendanceDate, '2026-12-17');
  assert.ok(autoDaily.attendanceLabel.includes('09:00–18:00'));

  // Zero-rate task with absent attendance stays pending_rate
  const pendingComp = resolveTaskCompensation(
    { status: 'in_progress', assignee_staff_id: '2621002', assigned_date: '2026-12-17', quantity: 1, unit_rate: 0, total_amount: 0 },
    attendanceList
  );
  assert.equal(pendingComp.mode, 'pending_rate');
  assert.equal(pendingComp.isPendingRate, true);

  // Task created 2 days earlier manually linked to today's attendance
  const manualCrossDay = resolveTaskCompensation(
    {
      status: 'in_progress',
      assignee_staff_id: '2621001',
      assigned_date: '2026-12-15',
      quantity: 1,
      unit_rate: 0,
      total_amount: 0,
      compensation_type: 'daily_wage',
      attendance_id: 'att-today',
      attendance_date: '2026-12-17'
    },
    attendanceList
  );
  assert.equal(manualCrossDay.mode, 'daily_wage');
  assert.equal(manualCrossDay.isDailyWage, true);
  assert.equal(manualCrossDay.isAutoMatched, false);
  assert.equal(manualCrossDay.attendanceDate, '2026-12-17');
  assert.ok(manualCrossDay.attendanceLabel.includes('09:00–18:00'));
});
