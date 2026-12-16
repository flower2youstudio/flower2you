import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  extractDriveFileId,
  extractDriveFolderId,
  uploadAudioToDriveLibrary,
  uploadImageAssetsBatchToDrive,
  uploadImageDataUrlToDrive,
  validateAppsScriptUrl,
} from '../src/services/mediaCacheService.js';
import {
  buildSceneSummaryJson,
  collectSceneAssetRefs,
  stripInlineDataUrlsForCloud,
} from '../src/services/sceneSyncService.js';
import { extractFolderIdFromDriveFolders } from '../src/services/studioCloudConfig.js';
import {
  buildStudio3DChecklistItemsFromBom,
  mergeStudio3DChecklistItems,
} from '../src/utils/checklistSmartDiff.js';
import {
  createMoneyCakeObject,
  createPngBoardObject,
  createPrimitiveObject,
  DEFAULT_PRICING_RATES,
} from '../src/constants/studioCatalog.js';
import { calculateSceneBom } from '../src/utils/bomPricingCalculator.js';

const SAMPLE_DRIVE_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz_012345';
const SAMPLE_DRIVE_ID_2 = '1ZxYwVuTsRqPoNmLkJiHgFeDcBa-987654';
const SAMPLE_DRIVE_ID_3 = '1MnOpQrStUvWxYzAbCdEfGhIjKl_556677';
const SAMPLE_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SAMPLE_BLOB_URL = 'blob:https://flower2u.app/6b2a9d31-8c74-4b4e-8f12-111122223333';

describe('mediaCacheService — extractDriveFileId & validateAppsScriptUrl', () => {
  it('extracts Google Drive file IDs across all 5 supported input formats', () => {
    const inputs = [
      SAMPLE_DRIVE_ID,
      `https://drive.google.com/file/d/${SAMPLE_DRIVE_ID}/view?usp=sharing`,
      `https://drive.google.com/open?id=${SAMPLE_DRIVE_ID}`,
      `https://drive.google.com/uc?export=view&id=${SAMPLE_DRIVE_ID}`,
      `https://lh3.googleusercontent.com/d/${SAMPLE_DRIVE_ID}=w1200`,
    ];

    for (const input of inputs) {
      assert.equal(extractDriveFileId(input), SAMPLE_DRIVE_ID, `Failed for input: ${input}`);
    }
  });

  it('returns empty string for invalid or malformed Drive file ID inputs', () => {
    const invalidInputs = [
      '',
      '   ',
      null,
      undefined,
      12345678901234567890,
      'short_id',
      'https://drive.google.com/file/d/short/view',
      'https://example.com/images/photo.png',
      'javascript:alert(1)',
    ];

    for (const bad of invalidInputs) {
      assert.equal(extractDriveFileId(bad), '', `Expected empty string for: ${String(bad)}`);
    }
  });

  it('validates Apps Script /exec URLs and rejects http:, javascript:, empty, and unsafe URLs', () => {
    assert.equal(
      validateAppsScriptUrl('https://script.google.com/macros/s/AKfycbx91234567890abcdef/exec'),
      true
    );
    assert.equal(
      validateAppsScriptUrl('  https://script.google.com/macros/s/AKfycbx91234567890abcdef/exec  '),
      true
    );

    const rejected = [
      'http://script.google.com/macros/s/AKfycbx91234567890abcdef/exec',
      'https://script.google.com/macros/s/AKfycbx91234567890abcdef/dev',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'blob:https://flower2u.app/abc',
      'file:///etc/passwd',
      'https://localhost/macros/s/abc/exec',
      'https://127.0.0.1/exec',
      'https://user:pass@script.google.com/macros/s/abc/exec',
      '',
      '   ',
      null,
      undefined,
      'not-a-url',
    ];

    for (const badUrl of rejected) {
      assert.equal(validateAppsScriptUrl(badUrl), false, `Should reject: ${String(badUrl)}`);
    }
  });
});

describe('sceneSyncService — collectSceneAssetRefs & stripInlineDataUrlsForCloud', () => {
  function buildAllSixSlotsScene() {
    return {
      meta: {
        sceneCode: '0042',
        title: 'บูธทดสอบครบ 6 สล็อต',
      },
      objects: [
        {
          id: 'board-1',
          type: 'png_board',
          props: {
            asset: {
              driveFileId: `https://drive.google.com/file/d/${SAMPLE_DRIVE_ID}/view`,
              dataUrl: SAMPLE_DATA_URL,
              objectUrl: SAMPLE_BLOB_URL,
              outerPolygons: [[[0, 0], [1, 0], [1, 1], [0, 1]]],
              holePolygons: [[[0.2, 0.2], [0.4, 0.2], [0.4, 0.4]]],
              contourVersion: 3,
              pixelWidth: 1200,
              pixelHeight: 1800,
              mimeType: 'image/png',
            },
            backAsset: {
              driveFileId: SAMPLE_DRIVE_ID_2,
              dataUrl: SAMPLE_DATA_URL,
              objectUrl: SAMPLE_BLOB_URL,
              outerPolygons: [[[0, 0], [1, 0], [0.5, 1]]],
              holePolygons: [],
              contourVersion: 3,
              pixelWidth: 800,
              pixelHeight: 1200,
            },
          },
        },
        {
          id: 'podium-1',
          type: 'primitive',
          props: {
            shape: 'cylinder',
            surfaceImage: {
              driveFileId: SAMPLE_DRIVE_ID, // intentional duplicate to test dedup
              dataUrl: SAMPLE_DATA_URL,
              objectUrl: SAMPLE_BLOB_URL,
              pixelWidth: 600,
              pixelHeight: 600,
            },
            topImage: {
              driveFileId: SAMPLE_DRIVE_ID_3,
              dataUrl: SAMPLE_DATA_URL,
              pixelWidth: 512,
              pixelHeight: 512,
            },
            wrapStripImage: {
              driveFileId: SAMPLE_DRIVE_ID_2, // intentional duplicate
              dataUrl: SAMPLE_DATA_URL,
              objectUrl: SAMPLE_BLOB_URL,
              pixelWidth: 2048,
              pixelHeight: 512,
            },
          },
        },
        {
          id: 'box-1',
          type: 'primitive',
          props: {
            shape: 'box',
            faceImages: {
              top: { driveFileId: SAMPLE_DRIVE_ID, dataUrl: SAMPLE_DATA_URL, pixelWidth: 400, pixelHeight: 400 },
              front: { driveFileId: SAMPLE_DRIVE_ID_2, dataUrl: SAMPLE_DATA_URL, objectUrl: SAMPLE_BLOB_URL, pixelWidth: 400, pixelHeight: 800 },
              right: { driveFileId: SAMPLE_DRIVE_ID_3, dataUrl: SAMPLE_DATA_URL, pixelWidth: 400, pixelHeight: 800 },
              back: { driveFileId: SAMPLE_DRIVE_ID, dataUrl: SAMPLE_DATA_URL, pixelWidth: 400, pixelHeight: 800 },
              left: { driveFileId: SAMPLE_DRIVE_ID_2, objectUrl: SAMPLE_BLOB_URL, pixelWidth: 400, pixelHeight: 800 },
            },
          },
        },
      ],
    };
  }

  it('collects asset references across all 6 asset slots including all 5 faceImages faces', () => {
    const scene = buildAllSixSlotsScene();
    const refs = collectSceneAssetRefs(scene.objects);

    // 2 (board) + 3 (podium) + 5 (box faceImages) = 10 refs total
    assert.equal(refs.length, 10);

    const singleSlots = refs.filter((r) => r.slot !== 'faceImages').map((r) => r.slot);
    assert.deepEqual(
      singleSlots.sort(),
      ['asset', 'backAsset', 'surfaceImage', 'topImage', 'wrapStripImage'].sort()
    );

    const faceKeys = refs.filter((r) => r.slot === 'faceImages').map((r) => r.faceKey);
    assert.deepEqual(faceKeys.sort(), ['top', 'front', 'right', 'back', 'left'].sort());
  });

  it('strips dataUrl and objectUrl across all 6 slots while preserving geometry/Drive metadata and deduplicating assetDriveIds', () => {
    const original = buildAllSixSlotsScene();
    const { cleanSceneJson, assetDriveIds } = stripInlineDataUrlsForCloud(original);

    // Deduplicated canonical raw Drive IDs
    assert.deepEqual(assetDriveIds, [SAMPLE_DRIVE_ID, SAMPLE_DRIVE_ID_2, SAMPLE_DRIVE_ID_3]);

    // Original object is not mutated
    assert.equal(original.objects[0].props.asset.dataUrl, SAMPLE_DATA_URL);
    assert.equal(original.objects[0].props.asset.objectUrl, SAMPLE_BLOB_URL);

    // Board front asset preserves metadata & strips inline URLs
    const cleanFront = cleanSceneJson.objects[0].props.asset;
    assert.equal('dataUrl' in cleanFront, false);
    assert.equal('objectUrl' in cleanFront, false);
    assert.equal(cleanFront.driveFileId, SAMPLE_DRIVE_ID);
    assert.deepEqual(cleanFront.outerPolygons, [[[0, 0], [1, 0], [1, 1], [0, 1]]]);
    assert.deepEqual(cleanFront.holePolygons, [[[0.2, 0.2], [0.4, 0.2], [0.4, 0.4]]]);
    assert.equal(cleanFront.contourVersion, 3);
    assert.equal(cleanFront.pixelWidth, 1200);
    assert.equal(cleanFront.pixelHeight, 1800);

    // Every cleaned asset across all 6 slots has zero dataUrl/objectUrl
    const cleanedRefs = collectSceneAssetRefs(cleanSceneJson.objects);
    assert.equal(cleanedRefs.length, 10);
    for (const ref of cleanedRefs) {
      assert.equal('dataUrl' in ref.asset, false, `dataUrl leaked in ${ref.slot}`);
      assert.equal('objectUrl' in ref.asset, false, `objectUrl leaked in ${ref.slot}`);
      assert.ok(ref.asset.driveFileId, `driveFileId missing in ${ref.slot}`);
      assert.ok(ref.asset.pixelWidth > 0);
      assert.ok(ref.asset.pixelHeight > 0);
    }

    const serialized = JSON.stringify(cleanSceneJson);
    assert.equal(/(data:image\/|blob:)/i.test(serialized), false);
  });

  it('throws if any stray data:image/ or blob: string survives outside known asset slots (Zero-Base64 guarantee)', () => {
    const strayDataScene = {
      meta: { title: 'Stray Base64', preview: SAMPLE_DATA_URL },
      objects: [],
    };
    assert.throws(() => stripInlineDataUrlsForCloud(strayDataScene));

    const strayBlobScene = {
      meta: { title: 'Stray Blob' },
      objects: [
        {
          id: 'obj-stray',
          type: 'primitive',
          props: { customTextureUrl: SAMPLE_BLOB_URL },
        },
      ],
    };
    assert.throws(() => stripInlineDataUrlsForCloud(strayBlobScene));
  });
});

describe('sceneSyncService — buildSceneSummaryJson', () => {
  it('produces a compact summary JSON with strictly separated productionTotal vs banknoteTotal', () => {
    const board = createPngBoardObject({
      id: 'board-main',
      name: 'ฉากหลังงานแฟนมีต',
      props: {
        widthCm: 300,
        heightCm: 200,
        materialType: 'foam',
        asset: {
          driveFileId: SAMPLE_DRIVE_ID,
          dataUrl: SAMPLE_DATA_URL.repeat(40), // large inline payload must NOT enter summary
        },
      },
    });

    const cake = createMoneyCakeObject({
      id: 'cake-main',
      name: 'เค้กเงิน 2 ชั้น',
      props: {
        tiers: [
          { diameterCm: 36, heightCm: 15, wrapType: 'banknote_rolled', banknoteDenom: 100 },
          { diameterCm: 26, heightCm: 15, wrapType: 'banknote_rolled', banknoteDenom: 500 },
        ],
        acrylicBox: { enabled: true },
      },
    });

    const podium = createPrimitiveObject({
      id: 'podium-main',
      name: 'แท่นวางเค้ก',
      props: { shape: 'cylinder', diameterCm: 50, heightCm: 80 },
    });

    const updatedAt = '2026-12-05T10:00:00.000Z';
    const summary = buildSceneSummaryJson([board, cake, podium], DEFAULT_PRICING_RATES, { updatedAt });

    assert.ok(summary.overallDimCm && typeof summary.overallDimCm.w === 'number');
    assert.ok(summary.overallDimCm.w > 0 && summary.overallDimCm.h > 0);
    assert.ok(Array.isArray(summary.tags) && summary.tags.length > 0);
    assert.ok(Array.isArray(summary.items) && summary.items.length === 3);
    assert.ok(Array.isArray(summary.materialsSummary) && summary.materialsSummary.length > 0);
    assert.equal(summary.updatedAt, updatedAt);

    // Verify strict financial separation: production craft cost vs real banknote face value
    const expectedBom = calculateSceneBom([board, cake, podium], DEFAULT_PRICING_RATES);
    assert.ok(summary.totals.productionTotal > 0);
    assert.ok(summary.totals.banknoteTotal > 0);
    assert.notEqual(summary.totals.productionTotal, summary.totals.banknoteTotal);
    assert.equal(summary.totals.productionTotal, expectedBom.totals.productionTotal);
    assert.equal(summary.totals.banknoteTotal, expectedBom.totals.banknoteTotal);
    assert.equal(
      summary.totals.grandTotal,
      summary.totals.productionTotal + summary.totals.banknoteTotal
    );

    // Compact & zero base64 in summary
    const serialized = JSON.stringify(summary);
    assert.equal(serialized.includes('data:image/'), false);
    assert.ok(serialized.length < 4096, `Summary JSON too large: ${serialized.length} bytes`);
  });
});

describe('checklistSmartDiff — buildStudio3DChecklistItemsFromBom & mergeStudio3DChecklistItems', () => {
  it('sanitizes perObjectImageUrls (rejects data:/blob:, keeps https://) and emits per-denomination banknotes (20/50/100/500/1000)', () => {
    const bom = {
      items: [
        {
          id: 'obj-board-1',
          type: 'png_board',
          name: 'ป้ายไดคัทศิลปิน',
          materialLabel: 'โฟมบอร์ด',
          dimText: '120×180 ซม.',
          qtyText: '2.16 ตร.ม.',
        },
        {
          id: 'obj-cake-1',
          type: 'money_cake',
          name: 'เค้กเงิน 5 ชั้นรวมแบงค์',
          materialLabel: 'เค้กเงิน',
          dimText: 'Ø40×75 ซม.',
          acrylicEnabled: true,
          tierBreakdown: [
            { tierNumber: 1, diameterCm: 40, heightCm: 15, circumferenceCm: 125.7 },
          ],
        },
      ],
      totals: {
        banknotesByDenom: [
          { denom: 20, count: 10, amount: 200 },
          { denom: 50, count: 8, amount: 400 },
          { denom: 100, count: 25, amount: 2500 },
          { denom: 500, count: 12, amount: 6000 },
          { denom: 1000, count: 6, amount: 6000 },
        ],
      },
      materialsSummary: [
        {
          key: 'board_foam_10',
          category: 'board',
          label: 'โฟมบอร์ด 10 มม.',
          qtyText: '2.16 ตร.ม.',
          specText: '1 แผ่น',
        },
        {
          // Should be skipped because banknote category is emitted individually
          key: 'banknote_100',
          category: 'banknote',
          label: 'ธนบัตร 100 บาท',
          qtyText: '25 ใบ',
        },
      ],
    };

    const validPhoto1 = 'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_012345';
    const validPhoto2 = 'https://cdn.flower2u.app/showcase/board-1.jpg';

    const items = buildStudio3DChecklistItemsFromBom({
      sceneId: 'scene-uuid-01',
      sceneCode: '0088',
      title: 'งานเปิดตัว',
      bom,
      perObjectImageUrls: {
        'obj-board-1': [
          SAMPLE_DATA_URL,
          SAMPLE_BLOB_URL,
          'javascript:alert(1)',
          validPhoto1,
          validPhoto1, // duplicate should be deduped
          validPhoto2,
        ],
        'obj-cake-1': SAMPLE_DATA_URL,
      },
    });

    const boardRow = items.find((i) => i.metadata.studio3d_object_id === 'obj-board-1');
    assert.ok(boardRow);
    assert.deepEqual(boardRow.image_urls, [validPhoto1, validPhoto2]);
    assert.deepEqual(boardRow.metadata.image_urls, [validPhoto1, validPhoto2]);
    assert.equal(boardRow.unit, 'แผ่น');

    const cakeRow = items.find((i) => i.metadata.studio3d_object_id === 'obj-cake-1');
    assert.ok(cakeRow);
    assert.deepEqual(cakeRow.image_urls, []);
    assert.equal(cakeRow.unit, 'ชุด');

    // All 5 banknote denominations emitted with exact counts & metadata
    const banknoteRows = items.filter((i) => i.item_kind === 'banknote');
    assert.deepEqual(
      banknoteRows.map((r) => [r.denomination, r.quantity, r.required_qty, r.unit, r.metadata.source_ref_id]),
      [
        [20, 10, 10, 'ใบ', 'studio3d:banknote:20'],
        [50, 8, 8, 'ใบ', 'studio3d:banknote:50'],
        [100, 25, 25, 'ใบ', 'studio3d:banknote:100'],
        [500, 12, 12, 'ใบ', 'studio3d:banknote:500'],
        [1000, 6, 6, 'ใบ', 'studio3d:banknote:1000'],
      ]
    );
  });

  it('merges smart-diff cleanly: preserves manual items, ready checkmarks, audit metadata, manual photos, drops removed parents + orphaned children, and sets sequential sort_order', () => {
    const manualPhoto = 'https://lh3.googleusercontent.com/d/1ManualPhotoId_1234567890';
    const staffAddedPhoto = 'https://lh3.googleusercontent.com/d/1StaffExtraPhoto_123456789';
    const incomingPhoto = 'https://lh3.googleusercontent.com/d/1IncomingRender_9876543210';

    const existingItems = [
      // 1. Non-studio3d manual item (must stay 100% intact)
      {
        id: '11111111-1111-4111-8111-111111111111',
        parent_id: null,
        section: 'logistics',
        item_kind: 'task',
        status: 'ready',
        description: 'เตรียมรถขนส่ง 6 ล้อ',
        quantity: 1,
        required_qty: 1,
        unit: 'คัน',
        notes: 'นัด 06:00 น.',
        image_urls: [manualPhoto],
        metadata: {
          source_type: 'manual',
          checked_by: 'พี่เอ',
          checked_at: '2026-12-05T08:00:00.000Z',
          custom_flag: 'keep-me',
        },
      },
      // 2. Existing studio3d item that WILL match incoming (checked 'ready' + audit + manual photo)
      {
        id: '22222222-2222-4222-8222-222222222222',
        parent_id: null,
        section: 'production',
        item_kind: 'banknote',
        status: 'ready',
        denomination: 100,
        description: 'ธนบัตร 100 บาท (เดิม 20 ใบ)',
        quantity: 20,
        required_qty: 20,
        unit: 'ใบ',
        image_urls: [staffAddedPhoto],
        metadata: {
          source_type: 'studio3d',
          source_ref_id: 'studio3d:banknote:100',
          studio3d_object_id: 'banknote:100',
          checked_by: 'น้องบี',
          checked_at: '2026-12-05T09:15:00.000Z',
        },
      },
      // 3. Existing studio3d item that will be REMOVED
      {
        id: '33333333-3333-4333-8333-333333333333',
        parent_id: null,
        section: 'production',
        item_kind: 'task',
        status: 'todo',
        description: 'เสาโค้งเก่าที่ลบออกแล้ว',
        quantity: 1,
        required_qty: 1,
        metadata: {
          source_type: 'studio3d',
          source_ref_id: 'studio3d:obj:removed-arch',
          studio3d_object_id: 'removed-arch',
        },
      },
      // 4. Child of removed studio3d item (must be cascade-dropped to prevent FK 23503)
      {
        id: '44444444-4444-4444-8444-444444444444',
        parent_id: '33333333-3333-4333-8333-333333333333',
        section: 'production',
        item_kind: 'task',
        status: 'todo',
        description: 'ลูกของเสาโค้งเก่า',
        metadata: { source_type: 'manual' },
      },
      // 5. Grandchild of removed studio3d item (must also be cascade-dropped)
      {
        id: '55555555-5555-4555-8555-555555555555',
        parent_id: '44444444-4444-4444-8444-444444444444',
        section: 'production',
        item_kind: 'task',
        status: 'todo',
        description: 'หลานของเสาโค้งเก่า',
        metadata: { source_type: 'manual' },
      },
    ];

    const incomingItems = [
      // Updates existing banknote:100 with new description, quantity 35, and new photo
      {
        section: 'production',
        item_kind: 'banknote',
        status: 'todo',
        denomination: 100,
        description: 'ธนบัตร 100 บาท (เค้กเงิน 3D — 35 ใบ = ฿3,500)',
        quantity: 35,
        required_qty: 35,
        unit: 'ใบ',
        notes: 'อัปเดตจำนวนใหม่',
        image_urls: [incomingPhoto, SAMPLE_DATA_URL],
        metadata: {
          source_type: 'studio3d',
          source_ref_id: 'studio3d:banknote:100',
          studio3d_object_id: 'banknote:100',
          studio3d_scene_code: '0099',
        },
      },
      // Brand-new studio3d item
      {
        section: 'production',
        item_kind: 'task',
        status: 'todo',
        description: 'ป้ายไฟ LED ใหม่ (100×60 ซม.)',
        quantity: 1,
        required_qty: 1,
        unit: 'แผ่น',
        image_urls: [incomingPhoto],
        metadata: {
          source_type: 'studio3d',
          source_ref_id: 'studio3d:obj:new-led-board',
          studio3d_object_id: 'new-led-board',
          studio3d_scene_code: '0099',
        },
      },
    ];

    const { items: merged, stats } = mergeStudio3DChecklistItems(existingItems, incomingItems);

    assert.deepEqual(stats, {
      preservedCheckedCount: 1,
      updatedCount: 1,
      addedCount: 1,
      removedCount: 1,
    });

    // Only manual item + matched banknote + new board remain (3 items; removed parent + child + grandchild dropped)
    assert.equal(merged.length, 3);
    assert.equal(merged.some((i) => i.id === '33333333-3333-4333-8333-333333333333'), false);
    assert.equal(merged.some((i) => i.id === '44444444-4444-4444-8444-444444444444'), false);
    assert.equal(merged.some((i) => i.id === '55555555-5555-4555-8555-555555555555'), false);

    // 1) Non-studio3d manual item untouched
    const manual = merged[0];
    assert.equal(manual.id, '11111111-1111-4111-8111-111111111111');
    assert.equal(manual.status, 'ready');
    assert.equal(manual.description, 'เตรียมรถขนส่ง 6 ล้อ');
    assert.equal(manual.metadata.custom_flag, 'keep-me');
    assert.equal(manual.metadata.checked_by, 'พี่เอ');
    assert.deepEqual(manual.image_urls, [manualPhoto]);

    // 2) Matched studio3d item preserves UUID, 'ready' status, audit metadata, and manual image_urls while updating qty/desc
    const matched = merged[1];
    assert.equal(matched.id, '22222222-2222-4222-8222-222222222222');
    assert.equal(matched.status, 'ready');
    assert.equal(matched.description, 'ธนบัตร 100 บาท (เค้กเงิน 3D — 35 ใบ = ฿3,500)');
    assert.equal(matched.quantity, 35);
    assert.equal(matched.required_qty, 35);
    assert.equal(matched.metadata.checked_by, 'น้องบี');
    assert.equal(matched.metadata.checked_at, '2026-12-05T09:15:00.000Z');
    assert.deepEqual(matched.image_urls, [staffAddedPhoto, incomingPhoto]);
    assert.deepEqual(matched.metadata.image_urls, [staffAddedPhoto, incomingPhoto]);

    // 3) Newly added studio3d item gets tmp-s3d-... ID and status 'todo'
    const added = merged[2];
    assert.ok(added.id.startsWith('tmp-s3d-'), `Expected tmp-s3d- prefix, got: ${added.id}`);
    assert.equal(added.status, 'todo');
    assert.equal(added.description, 'ป้ายไฟ LED ใหม่ (100×60 ซม.)');
    assert.deepEqual(added.image_urls, [incomingPhoto]);

    // Sequential sort_order and metadata.sort_order on every item
    merged.forEach((item, idx) => {
      assert.equal(item.sort_order, idx);
      assert.equal(item.metadata.sort_order, idx);
    });
  });
});

describe('mediaCacheService — extractDriveFolderId & uploadImageDataUrlToDrive', () => {
  it('extracts raw Drive folder IDs from folder URLs, query ?id= links, and raw IDs', () => {
    const folderId = '1AbCdEfGhIjKlMnOpQrSt';
    assert.equal(
      extractDriveFolderId(`https://drive.google.com/drive/folders/${folderId}?usp=sharing`),
      folderId
    );
    assert.equal(
      extractDriveFolderId(`https://drive.google.com/open?id=${folderId}`),
      folderId
    );
    assert.equal(
      extractDriveFolderId(`https://drive.google.com/drive/u/0/folders/${folderId}`),
      folderId
    );
    assert.equal(extractDriveFolderId(`  ${folderId}  `), folderId);
    assert.equal(extractDriveFolderId(''), '');
    assert.equal(extractDriveFolderId(null), '');
  });

  it('uploads PNG and transparent WebP via Direct Binary Resumable Upload (createUploadSessions -> raw Blob PUT -> finalizeUploads, ZERO Base64)', async () => {
    const originalFetch = globalThis.fetch;
    const rawFolderId = '1FolderIdAbCdEfGhIjKlMn';
    const uploadScriptUrl = 'https://script.google.com/macros/s/AKfycbx91234567890abcdef/exec';
    const capturedCalls = [];
    let sessionSeq = 0;

    globalThis.fetch = async (url, options = {}) => {
      const method = String(options.method || 'GET').toUpperCase();
      if (method === 'PUT') {
        const idx = Number(new URL(url).searchParams.get('seq') || '0');
        const assignedId = idx === 1 ? SAMPLE_DRIVE_ID : SAMPLE_DRIVE_ID_2;
        capturedCalls.push({
          kind: 'PUT',
          url,
          headers: options.headers || {},
          body: options.body,
        });
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ id: assignedId }),
          headers: new Headers(),
        };
      }

      const payload = JSON.parse(options.body);
      capturedCalls.push({ kind: 'POST', url, payload });

      if (payload.action === 'createUploadSessions') {
        return {
          ok: true,
          json: async () => ({
            status: 'success',
            sessions: payload.files.map((f) => {
              sessionSeq += 1;
              return {
                clientId: f.clientId,
                success: true,
                sessionUri: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&seq=${sessionSeq}`,
                fileName: f.fileName,
              };
            }),
          }),
        };
      }

      if (payload.action === 'finalizeUploads') {
        return {
          ok: true,
          json: async () => ({
            status: 'success',
            files: payload.fileIds.map((fid) => ({
              fileId: fid,
              success: true,
              imageUrl: `https://lh3.googleusercontent.com/d/${fid}`,
              previewUrl: `https://drive.google.com/file/d/${fid}/preview`,
              viewUrl: `https://drive.google.com/file/d/${fid}/view`,
              thumbnailUrl: `https://drive.google.com/thumbnail?id=${fid}&sz=w800`,
            })),
          }),
        };
      }

      throw new Error(`Unexpected action: ${payload.action}`);
    };

    try {
      const uploadedPng = await uploadImageDataUrlToDrive(SAMPLE_DATA_URL, {
        fileName: 'thumb_front.png',
        folderId: `https://drive.google.com/drive/folders/${rawFolderId}?usp=sharing`,
        uploadScriptUrl,
      });

      const webpDataUrl = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
      const uploadedWebp = await uploadImageDataUrlToDrive(webpDataUrl, {
        fileName: 'ชิ้นหลัก-400x240cm.webp',
        folderId: rawFolderId,
        uploadScriptUrl,
      });

      // 2 files × (createUploadSessions + PUT + finalizeUploads) = 6 calls
      assert.equal(capturedCalls.length, 6);

      // 1) PNG upload
      assert.equal(capturedCalls[0].kind, 'POST');
      assert.equal(capturedCalls[0].url, uploadScriptUrl);
      assert.equal(capturedCalls[0].payload.action, 'createUploadSessions');
      assert.equal(capturedCalls[0].payload.files[0].folderId, rawFolderId);
      assert.equal(capturedCalls[0].payload.files[0].fileName, 'thumb_front.png');
      assert.equal(capturedCalls[0].payload.files[0].mimeType, 'image/png');
      assert.ok(capturedCalls[0].payload.files[0].fileSize > 0);
      assert.equal('fileData' in capturedCalls[0].payload.files[0], false);

      assert.equal(capturedCalls[1].kind, 'PUT');
      assert.ok(capturedCalls[1].body instanceof Blob, 'PUT body must be a raw binary Blob');
      assert.equal(capturedCalls[1].headers['Content-Type'], 'image/png');

      assert.equal(capturedCalls[2].kind, 'POST');
      assert.equal(capturedCalls[2].payload.action, 'finalizeUploads');
      assert.deepEqual(capturedCalls[2].payload.fileIds, [SAMPLE_DRIVE_ID]);
      assert.equal(uploadedPng.driveFileId, SAMPLE_DRIVE_ID);
      assert.equal(uploadedPng.mimeType, 'image/png');
      assert.equal(uploadedPng.url, `https://lh3.googleusercontent.com/d/${SAMPLE_DRIVE_ID}`);

      // 2) Transparent WebP upload with Thai filename
      assert.equal(capturedCalls[3].payload.action, 'createUploadSessions');
      assert.equal(capturedCalls[3].payload.files[0].folderId, rawFolderId);
      assert.equal(capturedCalls[3].payload.files[0].fileName, 'ชิ้นหลัก-400x240cm.webp');
      assert.equal(capturedCalls[3].payload.files[0].mimeType, 'image/webp');

      assert.equal(capturedCalls[4].kind, 'PUT');
      assert.ok(capturedCalls[4].body instanceof Blob, 'WebP PUT body must be a raw binary Blob');
      assert.equal(capturedCalls[4].headers['Content-Type'], 'image/webp');

      assert.equal(capturedCalls[5].payload.action, 'finalizeUploads');
      assert.deepEqual(capturedCalls[5].payload.fileIds, [SAMPLE_DRIVE_ID_2]);
      assert.equal(uploadedWebp.driveFileId, SAMPLE_DRIVE_ID_2);
      assert.equal(uploadedWebp.mimeType, 'image/webp');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('batches multiple images via uploadImageAssetsBatchToDrive in 1 createUploadSessions + N raw Blob PUTs + 1 finalizeUploads', async () => {
    const originalFetch = globalThis.fetch;
    const rawFolderId = '1FolderIdAbCdEfGhIjKlMn';
    const uploadScriptUrl = 'https://script.google.com/macros/s/AKfycbx91234567890abcdef/exec';
    const webpDataUrl = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    const idsByIdx = [SAMPLE_DRIVE_ID, SAMPLE_DRIVE_ID_2];
    const stats = { createCalls: 0, putCalls: 0, finalizeCalls: 0 };
    let createdFilesCount = 0;
    let finalizedIds = [];

    globalThis.fetch = async (url, options = {}) => {
      const method = String(options.method || 'GET').toUpperCase();
      if (method === 'PUT') {
        stats.putCalls += 1;
        assert.ok(options.body instanceof Blob, 'Batch PUT must send raw Blob');
        const idx = Number(new URL(url).searchParams.get('idx') || '0');
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ id: idsByIdx[idx] }),
          headers: new Headers(),
        };
      }

      const payload = JSON.parse(options.body);
      if (payload.action === 'createUploadSessions') {
        stats.createCalls += 1;
        createdFilesCount = payload.files.length;
        return {
          ok: true,
          json: async () => ({
            status: 'success',
            sessions: payload.files.map((f, idx) => ({
              clientId: f.clientId,
              success: true,
              sessionUri: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&idx=${idx}`,
              fileName: f.fileName,
            })),
          }),
        };
      }

      if (payload.action === 'finalizeUploads') {
        stats.finalizeCalls += 1;
        finalizedIds = payload.fileIds;
        return {
          ok: true,
          json: async () => ({
            status: 'success',
            files: payload.fileIds.map((fid) => ({
              fileId: fid,
              success: true,
              imageUrl: `https://lh3.googleusercontent.com/d/${fid}`,
            })),
          }),
        };
      }

      throw new Error(`Unexpected action: ${payload.action}`);
    };

    try {
      const resultMap = await uploadImageAssetsBatchToDrive(
        [
          { key: 'front', dataUrl: SAMPLE_DATA_URL, fileName: 'studio3d_0001_obj1_asset_a1.png' },
          { key: 'back', dataUrl: webpDataUrl, fileName: 'studio3d_0001_obj1_backAsset_b2.webp' },
        ],
        {
          folderId: `https://drive.google.com/drive/folders/${rawFolderId}?usp=sharing`,
          uploadScriptUrl,
        }
      );

      assert.deepEqual(stats, { createCalls: 1, putCalls: 2, finalizeCalls: 1 });
      assert.equal(createdFilesCount, 2);
      assert.deepEqual(finalizedIds, [SAMPLE_DRIVE_ID, SAMPLE_DRIVE_ID_2]);
      assert.equal(resultMap.get('front')?.driveFileId, SAMPLE_DRIVE_ID);
      assert.equal(resultMap.get('front')?.mimeType, 'image/png');
      assert.equal(resultMap.get('back')?.driveFileId, SAMPLE_DRIVE_ID_2);
      assert.equal(resultMap.get('back')?.mimeType, 'image/webp');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('gracefully falls back to legacy uploadAsset with canonical Data URL when Apps Script returns Unknown action: createUploadSessions', async () => {
    const originalFetch = globalThis.fetch;
    const rawFolderId = '1FolderIdAbCdEfGhIjKlMn';
    const uploadScriptUrl = 'https://script.google.com/macros/s/AKfycbx91234567890abcdef/exec';
    const capturedCalls = [];

    globalThis.fetch = async (url, options) => {
      const payload = JSON.parse(options.body);
      capturedCalls.push({ url, payload });

      if (payload.action === 'createUploadSessions') {
        return {
          ok: true,
          json: async () => ({
            status: 'error',
            message: 'Unknown action: createUploadSessions',
          }),
        };
      }

      if (payload.action === 'uploadAsset') {
        return {
          ok: true,
          json: async () => ({
            status: 'success',
            fileId: SAMPLE_DRIVE_ID,
          }),
        };
      }

      throw new Error(`Unexpected action: ${payload.action}`);
    };

    try {
      const uploadedPng = await uploadImageDataUrlToDrive(SAMPLE_DATA_URL, {
        fileName: 'thumb_front.png',
        folderId: `https://drive.google.com/drive/folders/${rawFolderId}?usp=sharing`,
        uploadScriptUrl,
      });

      const webpDataUrl = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
      const uploadedWebp = await uploadImageDataUrlToDrive(webpDataUrl, {
        fileName: 'ชิ้นหลัก-400x240cm.png',
        folderId: rawFolderId,
        uploadScriptUrl,
      });

      assert.equal(capturedCalls.length, 4);
      assert.equal(capturedCalls[0].payload.action, 'createUploadSessions');
      assert.equal(capturedCalls[1].payload.action, 'uploadAsset');
      assert.equal(capturedCalls[1].payload.data.folderId, rawFolderId);
      assert.equal(capturedCalls[1].payload.data.fileName, 'thumb_front.png');
      assert.equal(capturedCalls[1].payload.data.mimeType, 'image/png');
      assert.equal(capturedCalls[1].payload.data.fileData, SAMPLE_DATA_URL);
      assert.equal(uploadedPng.driveFileId, SAMPLE_DRIVE_ID);

      assert.equal(capturedCalls[2].payload.action, 'createUploadSessions');
      assert.equal(capturedCalls[3].payload.action, 'uploadAsset');
      assert.equal(capturedCalls[3].payload.data.folderId, rawFolderId);
      assert.equal(capturedCalls[3].payload.data.fileName, 'ชิ้นหลัก-400x240cm.png');
      assert.equal(capturedCalls[3].payload.data.mimeType, 'image/webp');
      assert.equal(capturedCalls[3].payload.data.fileData, webpDataUrl);
      assert.equal(uploadedWebp.driveFileId, SAMPLE_DRIVE_ID);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('uploads audio directly via uploadAudioToDriveLibrary using raw binary PUT without Base64', async () => {
    const originalFetch = globalThis.fetch;
    const rawFolderId = '1MusicFolderAbCdEfGhIjKl';
    const uploadScriptUrl = 'https://script.google.com/macros/s/AKfycbx91234567890abcdef/exec';
    const mediaScriptUrl = 'https://script.google.com/macros/s/AKfycbyMediaScript123456/exec';
    const capturedCalls = [];

    globalThis.fetch = async (url, options = {}) => {
      const method = String(options.method || 'GET').toUpperCase();
      if (method === 'PUT') {
        capturedCalls.push({
          kind: 'PUT',
          url,
          headers: options.headers || {},
          body: options.body,
        });
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ id: SAMPLE_DRIVE_ID_3 }),
          headers: new Headers(),
        };
      }

      const payload = JSON.parse(options.body);
      capturedCalls.push({ kind: 'POST', url, payload });

      if (payload.action === 'createUploadSessions') {
        return {
          ok: true,
          json: async () => ({
            status: 'success',
            sessions: [
              {
                clientId: payload.files[0].clientId,
                success: true,
                sessionUri: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&audio=1',
                fileName: payload.files[0].fileName,
              },
            ],
          }),
        };
      }

      if (payload.action === 'finalizeUploads') {
        return {
          ok: true,
          json: async () => ({
            status: 'success',
            files: [{ fileId: SAMPLE_DRIVE_ID_3, success: true }],
          }),
        };
      }

      throw new Error(`Unexpected action: ${payload.action}`);
    };

    try {
      const audioBlob = new Blob([new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00])], {
        type: 'audio/mpeg',
      });
      Object.defineProperty(audioBlob, 'name', { value: 'เพลงประกอบงาน.mp3', configurable: true });

      const uploaded = await uploadAudioToDriveLibrary(audioBlob, {
        mediaScriptUrl,
        uploadScriptUrl,
        folderId: `https://drive.google.com/drive/folders/${rawFolderId}`,
      });

      assert.equal(capturedCalls.length, 3);
      assert.equal(capturedCalls[0].url, uploadScriptUrl);
      assert.equal(capturedCalls[0].payload.action, 'createUploadSessions');
      assert.equal(capturedCalls[0].payload.files[0].folderId, rawFolderId);
      assert.equal(capturedCalls[0].payload.files[0].fileName, 'เพลงประกอบงาน.mp3');
      assert.equal(capturedCalls[0].payload.files[0].mimeType, 'audio/mpeg');
      assert.equal(capturedCalls[0].payload.files[0].fileSize, 8);

      assert.equal(capturedCalls[1].kind, 'PUT');
      assert.ok(capturedCalls[1].body instanceof Blob, 'Audio PUT body must be raw binary Blob');
      assert.equal(capturedCalls[1].headers['Content-Type'], 'audio/mpeg');

      assert.equal(capturedCalls[2].payload.action, 'finalizeUploads');
      assert.deepEqual(capturedCalls[2].payload.fileIds, [SAMPLE_DRIVE_ID_3]);

      assert.deepEqual(uploaded, {
        fileId: SAMPLE_DRIVE_ID_3,
        fileName: 'เพลงประกอบงาน.mp3',
        mimeType: 'audio/mpeg',
        byteSize: 8,
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('sceneSyncService — save thumbnail camera view', () => {
  it('captures the save thumbnail using straight-on front view at Full HD 1920x1080 inside saveSceneToCloud', () => {
    const source = fs.readFileSync(
      new URL('../src/services/sceneSyncService.js', import.meta.url),
      'utf8'
    );
    const saveStart = source.indexOf('export async function saveSceneToCloud');
    assert.ok(saveStart !== -1, 'saveSceneToCloud must exist');
    const saveSlice = source.slice(saveStart, saveStart + 4000);
    const captureMatch = saveSlice.match(/captureSingleView\(\{[\s\S]*?\}\)/);
    assert.ok(captureMatch, 'captureSingleView call must exist in saveSceneToCloud');
    assert.match(captureMatch[0], /viewName:\s*'front'/);
    assert.match(captureMatch[0], /aspectId:\s*'16:9'/);
    assert.match(captureMatch[0], /scale:\s*1\b/);
    assert.match(saveSlice, /resizeDataUrlToThumbnailJpeg\(\s*rawShot\s*,\s*1920\s*,\s*1080/);
  });
});

describe('studioCloudConfig — extractFolderIdFromDriveFolders & shop_settings select hygiene', () => {
  it('never falls back to internal item.id when folderId is empty and prioritizes studio3d / studio3d_music types', () => {
    const emptyFolders = [
      { id: 'f_assets', type: 'assets', name: 'Assets', folderId: '' },
      { id: 'assets_default', type: 'reference', name: 'Reference', folder_id: '   ' },
    ];
    assert.equal(extractFolderIdFromDriveFolders(emptyFolders, 'image'), '');
    assert.equal(extractFolderIdFromDriveFolders(emptyFolders, 'music'), '');

    const mixedFolders = [
      { id: 'f_assets', type: 'assets', name: 'โฟลเดอร์ไฟล์หลัก', folderId: '' },
      { id: 'f_ref', type: 'reference', name: 'Reference', folderId: '1RefFolderId_1111111111' },
      { id: 'f_assets_2', type: 'assets', name: 'Assets', folderId: '1AssetsFolderId_2222222' },
      {
        id: 'f_s3d',
        type: 'studio3d',
        name: 'Studio 3D Images',
        folderId: 'https://drive.google.com/drive/folders/1Studio3DFolder_3333333?usp=sharing',
      },
      {
        id: 'f_s3d_music',
        type: 'studio3d_music',
        name: 'Studio 3D Music',
        folderId: '1Studio3DMusic_44444444',
      },
    ];

    assert.equal(
      extractFolderIdFromDriveFolders(mixedFolders, 'image'),
      '1Studio3DFolder_3333333'
    );
    assert.equal(
      extractFolderIdFromDriveFolders(mixedFolders, 'music'),
      '1Studio3DMusic_44444444'
    );

    const withoutDedicatedMusic = mixedFolders.filter((f) => f.type !== 'studio3d_music');
    assert.equal(
      extractFolderIdFromDriveFolders(withoutDedicatedMusic, 'music'),
      '1Studio3DFolder_3333333'
    );

    const onlyRefValid = [
      { id: 'f_assets', type: 'assets', folderId: '' },
      { id: 'f_ref', type: 'reference', folderId: '1RefFolderId_1111111111' },
    ];
    assert.equal(extractFolderIdFromDriveFolders(onlyRefValid, 'image'), '1RefFolderId_1111111111');
  });

  it('does not select non-existent studio3d_image_folder_id or studio3d_music_folder_id columns from shop_settings', () => {
    const source = fs.readFileSync(
      new URL('../src/services/studioCloudConfig.js', import.meta.url),
      'utf8'
    );
    const fnStart = source.indexOf('async function fetchRemoteShopSettings');
    assert.ok(fnStart !== -1, 'fetchRemoteShopSettings must exist');
    const fnEnd = source.indexOf('export async function resolveStudioCloudConfig', fnStart);
    const fnSlice = source.slice(fnStart, fnEnd !== -1 ? fnEnd : undefined);

    assert.equal(fnSlice.includes('studio3d_image_folder_id'), false);
    assert.equal(fnSlice.includes('studio3d_music_folder_id'), false);
  });
});
