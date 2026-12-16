import { cmToM } from '../constants/studioCatalog.js';
import { capturePerObjectShowcase, captureSingleView } from '../engine/exportStudioImage.js';
import { getSceneBoundsCm } from '../engine/snapEngine.js';
import { calculateSceneBom } from '../utils/bomPricingCalculator.js';
import {
  buildStudio3DChecklistItemsFromBom,
  mergeStudio3DChecklistItems,
  sanitizeRemoteHttpsUrl,
} from '../utils/checklistSmartDiff.js';
import {
  extractDriveFileId,
  fetchDriveAssetsBatch,
  uploadImageAssetsBatchToDrive,
  uploadImageDataUrlToDrive,
} from './mediaCacheService.js';
import {
  getCurrentStudioUserLabel,
  getStudioSupabase,
  resolveStudioCloudConfig,
} from './studioCloudConfig.js';
import { getStudioDb } from './studioDb.js';

const SINGLE_ASSET_SLOTS = [
  'asset',
  'backAsset',
  'surfaceImage',
  'topImage',
  'wrapStripImage',
];

const FACE_IMAGE_KEYS = ['top', 'front', 'right', 'back', 'left'];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RETAINED_ASSET_FIELDS = new Set([
  'driveFileId',
  'mimeType',
  'sha256',
  'pixelWidth',
  'pixelHeight',
  'aspectRatio',
  'fileName',
  'byteSize',
  'outerPolygons',
  'holePolygons',
  'contourVersion',
  'fitMode',
  'repeatX',
  'repeatY',
  'opacity',
  'rotationDeg',
  'offsetX',
  'offsetY',
]);

function deepCloneJson(value) {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(deepCloneJson);
  }
  const out = {};
  for (const key of Object.keys(value)) {
    const val = value[key];
    if (typeof val !== 'function' && val !== undefined) {
      out[key] = deepCloneJson(val);
    }
  }
  return out;
}

function generateUuid() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function toFriendlyCloudError(error, fallbackMessage) {
  const raw = typeof error === 'string' ? error : error?.message || '';
  const lower = raw.toLowerCase();

  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return new Error('ไม่สามารถเชื่อมต่ออินเทอร์เน็ตได้ กรุณาตรวจสอบสัญญาณแล้วลองใหม่');
  }
  if (
    lower.includes('unauthorized') ||
    lower.includes('permission') ||
    lower.includes('row-level security') ||
    lower.includes('jwt')
  ) {
    return new Error('ไม่มีสิทธิ์ดำเนินการ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
  }

  const hasTechnical =
    /(supabase|postgres|pgrst|sql|indexeddb|zero-egress|rpc|relation|column|constraint|schema cache|42p01|42883|23505|23503)/i.test(
      raw
    );
  const hasThai = /[\u0E00-\u0E7F]/.test(raw);
  if (hasThai && !hasTechnical) {
    return new Error(raw.trim());
  }
  return new Error(fallbackMessage);
}

/**
 * Pure & Node-safe: collects references to all asset objects across all 6 slots:
 * `asset`, `backAsset`, `surfaceImage`, `topImage`, `wrapStripImage`,
 * and `faceImages.{top,front,right,back,left}`.
 */
export function collectSceneAssetRefs(objects = []) {
  const refs = [];
  if (!Array.isArray(objects)) return refs;

  for (const obj of objects) {
    if (!obj || typeof obj !== 'object' || !obj.props || typeof obj.props !== 'object') {
      continue;
    }
    const props = obj.props;

    for (const slot of SINGLE_ASSET_SLOTS) {
      const candidate = props[slot];
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        refs.push({
          objectId: obj.id,
          slot,
          asset: candidate,
        });
      }
    }

    if (props.faceImages && typeof props.faceImages === 'object' && !Array.isArray(props.faceImages)) {
      const keys = new Set([...FACE_IMAGE_KEYS, ...Object.keys(props.faceImages)]);
      for (const faceKey of keys) {
        const faceAsset = props.faceImages[faceKey];
        if (faceAsset && typeof faceAsset === 'object' && !Array.isArray(faceAsset)) {
          refs.push({
            objectId: obj.id,
            slot: 'faceImages',
            faceKey,
            asset: faceAsset,
          });
        }
      }
    }
  }

  return refs;
}

function cleanAssetSlotForCloud(asset, driveIdSet) {
  if (!asset || typeof asset !== 'object') return asset;

  const cleaned = {};
  for (const key of Object.keys(asset)) {
    if (key === 'dataUrl' || key === 'objectUrl') continue;
    const val = asset[key];
    if (typeof val === 'string' && /^(data:|blob:)/i.test(val.trim())) {
      continue;
    }
    if (RETAINED_ASSET_FIELDS.has(key) || (typeof val !== 'string' && val !== undefined)) {
      cleaned[key] = val;
    } else if (typeof val === 'string') {
      cleaned[key] = val;
    }
  }

  const validId = extractDriveFileId(cleaned.driveFileId);
  if (validId) {
    cleaned.driveFileId = validId;
    driveIdSet.add(validId);
  }

  return cleaned;
}

/**
 * Pure & Node-safe: deep-clones a scene JSON, strips `dataUrl` and `objectUrl`
 * across all 6 asset slots while preserving geometry/contour/Drive metadata,
 * collects unique `assetDriveIds`, and strictly asserts zero inline image/blob data remains.
 */
export function stripInlineDataUrlsForCloud(sceneJson) {
  const cleanSceneJson = deepCloneJson(sceneJson || {});
  const driveIdSet = new Set();

  if (Array.isArray(cleanSceneJson.objects)) {
    for (const obj of cleanSceneJson.objects) {
      if (!obj || typeof obj !== 'object' || !obj.props || typeof obj.props !== 'object') {
        continue;
      }
      const props = obj.props;

      for (const slot of SINGLE_ASSET_SLOTS) {
        if (props[slot] && typeof props[slot] === 'object' && !Array.isArray(props[slot])) {
          props[slot] = cleanAssetSlotForCloud(props[slot], driveIdSet);
        }
      }

      if (props.faceImages && typeof props.faceImages === 'object' && !Array.isArray(props.faceImages)) {
        const nextFaces = {};
        for (const faceKey of Object.keys(props.faceImages)) {
          const faceAsset = props.faceImages[faceKey];
          nextFaces[faceKey] =
            faceAsset && typeof faceAsset === 'object' && !Array.isArray(faceAsset)
              ? cleanAssetSlotForCloud(faceAsset, driveIdSet)
              : faceAsset;
        }
        props.faceImages = nextFaces;
      }
    }
  }

  const serialized = JSON.stringify(cleanSceneJson);
  if (/(data:image\/|blob:)/i.test(serialized)) {
    throw new Error('ไม่สามารถบันทึกแบบงานได้ เนื่องจากยังพบรูปภาพที่ยังไม่ได้อัปโหลด');
  }

  return {
    cleanSceneJson,
    assetDriveIds: Array.from(driveIdSet),
  };
}

/**
 * Pure & Node-safe: computes a compact 1–3 KB summary JSON for fast list/card previews.
 */
export function buildSceneSummaryJson(objects = [], pricingRates = {}, meta = {}) {
  const bom = calculateSceneBom(objects, pricingRates);

  return {
    overallDimCm: bom.overallDimCm,
    tags: bom.tags,
    items: bom.items.map((item) => ({
      id: item.id,
      type: item.type,
      name: item.name,
      materialLabel: item.materialLabel,
      dimText: item.dimText,
      qtyText: item.qtyText,
      banknoteCount: item.banknoteCount || 0,
      banknoteAmount: item.banknoteAmount || 0,
      estPrice: item.estPrice || 0,
    })),
    materialsSummary: bom.materialsSummary,
    totals: bom.totals,
    updatedAt: meta?.updatedAt || new Date().toISOString(),
  };
}

/**
 * Queries the highest numeric `scene_code` in `studio3d_scenes` and returns the next 4-digit code.
 */
export async function generateNextSceneCode(supabase) {
  const client = supabase || getStudioSupabase();
  if (!client) return '0001';

  try {
    const { data, error } = await client
      .from('studio3d_scenes')
      .select('scene_code')
      .order('scene_code', { ascending: false })
      .limit(50);

    if (error || !Array.isArray(data) || data.length === 0) {
      return '0001';
    }

    let maxNum = 0;
    for (const row of data) {
      const digits = String(row?.scene_code || '').replace(/\D+/g, '');
      const parsed = parseInt(digits, 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }

    return String(maxNum + 1).padStart(4, '0');
  } catch {
    return '0001';
  }
}

async function resizeDataUrlToThumbnailJpeg(sourceDataUrl, targetW = 1920, targetH = 1080, quality = 0.92) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return sourceDataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(sourceDataUrl);
          return;
        }
        ctx.fillStyle = '#131015';
        ctx.fillRect(0, 0, targetW, targetH);

        const scale = Math.min(targetW / img.width, targetH / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const dx = (targetW - drawW) * 0.5;
        const dy = (targetH - drawH) * 0.5;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, dx, dy, drawW, drawH);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(sourceDataUrl);
      }
    };
    img.onerror = () => resolve(sourceDataUrl);
    img.src = sourceDataUrl;
  });
}

async function cacheSceneRowLocally(row, sceneJson) {
  const db = getStudioDb();
  if (!db || !row?.id) return;
  try {
    await db.scenes.put({
      id: row.id,
      sceneCode: row.scene_code || '',
      projectId: row.project_id || null,
      title: row.title || '',
      version: Number(row.version) || 1,
      thumbnailDriveId: row.thumbnail_drive_id || null,
      assetDriveIds: Array.isArray(row.asset_drive_ids) ? row.asset_drive_ids : [],
      sceneJson,
      summaryJson: row.summary_json || null,
      updatedAt: row.updated_at || new Date().toISOString(),
      updatedBy: row.updated_by || '',
      syncStatus: 'synced',
    });
  } catch {
    // Local cache failure is non-fatal
  }
}

function buildSceneAssetFileName(sceneCode, ref, asset) {
  const safeSceneId = String(sceneCode || 'scene').replace(/[^a-zA-Z0-9_-]+/g, '') || 'scene';
  const safeObjId = String(ref.objectId || 'obj').replace(/[^a-zA-Z0-9_-]+/g, '') || 'obj';
  const safeSlot = String(ref.faceKey || ref.slot || 'img').replace(/[^a-zA-Z0-9_-]+/g, '') || 'img';
  const origExtMatch = String(asset?.fileName || '').trim().match(/\.([a-zA-Z0-9]{2,5})$/);
  const mimeMatch = String(asset?.dataUrl || '').match(/^data:image\/([a-zA-Z0-9+.-]+);base64,/i);
  const rawMimeExt = (mimeMatch?.[1] || '').toLowerCase();
  const ext =
    rawMimeExt === 'jpeg' || rawMimeExt === 'jpg'
      ? 'jpg'
      : rawMimeExt === 'webp'
        ? 'webp'
        : rawMimeExt === 'png'
          ? 'png'
          : (origExtMatch?.[1] || 'png').toLowerCase();
  const shortId = generateUuid().slice(0, 8);
  return `studio3d_${safeSceneId}_${safeObjId}_${safeSlot}_${shortId}.${ext}`;
}

/**
 * Uploads any unsynced local assets, generates a thumbnail, strips inline base64,
 * and saves the scene to cloud with optimistic version locking.
 */
export async function saveSceneToCloud({
  sceneJson,
  pricingRates = {},
  exportBridge = null,
  cloudMeta = null,
  userLabel = '',
  forceOverwrite = false,
} = {}) {
  const config = await resolveStudioCloudConfig();
  const supabase = getStudioSupabase();

  if (!supabase) {
    return {
      ok: false,
      reason: 'unconfigured',
      message: 'ยังไม่ได้ตั้งค่าการเชื่อมต่อคลาวด์ กรุณาตรวจสอบการตั้งค่าระบบ',
    };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData?.session) {
    return {
      ok: false,
      reason: 'auth_required',
      message: 'กรุณาเข้าสู่ระบบก่อนบันทึกแบบงานขึ้นคลาวด์',
    };
  }

  const workingSceneJson = deepCloneJson(sceneJson || {});
  if (!workingSceneJson.meta || typeof workingSceneJson.meta !== 'object') {
    workingSceneJson.meta = {};
  }

  // 1. Batch-upload all unique unsynced dataUrls across all 6 asset slots in one batch
  const assetRefs = collectSceneAssetRefs(workingSceneJson.objects);
  const pendingRefs = [];
  const batchByDataUrl = new Map();
  const uploadedAssetRefs = [];

  for (const ref of assetRefs) {
    const asset = ref.asset;
    const existingDriveId = extractDriveFileId(asset?.driveFileId);
    const hasInlineData = typeof asset?.dataUrl === 'string' && asset.dataUrl.startsWith('data:');

    if (hasInlineData && !existingDriveId) {
      pendingRefs.push(ref);
      if (!batchByDataUrl.has(asset.dataUrl)) {
        batchByDataUrl.set(asset.dataUrl, {
          key: asset.dataUrl,
          dataUrl: asset.dataUrl,
          fileName: buildSceneAssetFileName(workingSceneJson.meta.sceneCode, ref, asset),
        });
      }
    }
  }

  if (batchByDataUrl.size > 0) {
    const uploadedByDataUrl = await uploadImageAssetsBatchToDrive(
      Array.from(batchByDataUrl.values()),
      { folderId: config.imageFolderId, uploadScriptUrl: config.uploadScriptUrl }
    );

    for (const ref of pendingRefs) {
      const asset = ref.asset;
      const uploaded = uploadedByDataUrl.get(asset.dataUrl);
      if (!uploaded) continue;

      asset.driveFileId = uploaded.driveFileId;
      asset.mimeType = asset.mimeType || uploaded.mimeType;
      asset.sha256 = asset.sha256 || uploaded.sha256;
      asset.byteSize = asset.byteSize || uploaded.byteSize;

      uploadedAssetRefs.push({
        objectId: ref.objectId,
        slot: ref.slot,
        ...(ref.faceKey ? { faceKey: ref.faceKey } : {}),
        driveFileId: uploaded.driveFileId,
        sha256: uploaded.sha256,
        mimeType: uploaded.mimeType,
        byteSize: uploaded.byteSize,
      });
    }
  }

  // 2. Auto-capture 1920x1080 Full HD JPEG preview (front view) if WebGL bridge & Drive uploader are ready
  let thumbnailDriveId = cloudMeta?.thumbnailDriveId || null;
  let thumbnailSkipped = false;
  if (
    !exportBridge?.gl ||
    !exportBridge?.scene ||
    !exportBridge?.camera ||
    !config.uploadScriptUrl ||
    !config.imageFolderId
  ) {
    thumbnailSkipped = true;
    console.warn('Studio 3D thumbnail skipped: missing config or bridge', {
      hasBridge: Boolean(exportBridge?.gl),
      hasUploadUrl: Boolean(config.uploadScriptUrl),
      hasImageFolder: Boolean(config.imageFolderId),
    });
  } else {
    try {
      const boundsCm = getSceneBoundsCm(workingSceneJson.objects || []);
      const boundsM = {
        minX: cmToM(boundsCm.minX),
        maxX: cmToM(boundsCm.maxX),
        minY: cmToM(boundsCm.minY),
        maxY: cmToM(boundsCm.maxY),
        minZ: cmToM(boundsCm.minZ),
        maxZ: cmToM(boundsCm.maxZ),
      };
      const rawShot = captureSingleView({
        gl: exportBridge.gl,
        scene: exportBridge.scene,
        camera: exportBridge.camera,
        aspectId: '16:9',
        scale: 1,
        viewName: 'front',
        boundsM,
        controls: exportBridge.controls || null,
      });
      const thumbDataUrl = await resizeDataUrlToThumbnailJpeg(rawShot, 1920, 1080, 0.92);
      const uploadedThumb = await uploadImageDataUrlToDrive(thumbDataUrl, {
        fileName: `studio3d_thumb_${workingSceneJson.meta.sceneCode || 'scene'}_${Date.now()}.jpg`,
        folderId: config.imageFolderId,
        uploadScriptUrl: config.uploadScriptUrl,
      });
      if (uploadedThumb?.driveFileId) {
        thumbnailDriveId = uploadedThumb.driveFileId;
      } else {
        thumbnailSkipped = true;
      }
    } catch (thumbErr) {
      thumbnailSkipped = true;
      console.warn('Studio 3D thumbnail capture/upload skipped:', thumbErr);
      // Keep previous thumbnailDriveId if capture/upload fails
    }
  }

  // 3. Strip inline dataUrls & compute compact summary JSON
  const nowIso = new Date().toISOString();
  workingSceneJson.meta.updatedAt = nowIso;
  const actorLabel = String(userLabel || '').trim() || (await getCurrentStudioUserLabel());
  const { cleanSceneJson, assetDriveIds } = stripInlineDataUrlsForCloud(workingSceneJson);
  const summaryJson = buildSceneSummaryJson(
    workingSceneJson.objects || [],
    pricingRates,
    workingSceneJson.meta
  );

  // 4. Update existing or insert new scene row with optimistic lock
  let savedRow = null;

  if (cloudMeta?.id) {
    const currentVersion = Math.max(1, Number(cloudMeta.version) || 1);
    let targetVersion = currentVersion + 1;

    if (forceOverwrite) {
      const { data: latestRow } = await supabase
        .from('studio3d_scenes')
        .select('version')
        .eq('id', cloudMeta.id)
        .maybeSingle();
      if (latestRow?.version) {
        targetVersion = Math.max(currentVersion, Number(latestRow.version) || 1) + 1;
      }
    }

    const updatePayload = {
      scene_code: cleanSceneJson.meta?.sceneCode || '0001',
      title: cleanSceneJson.meta?.title || 'แบบจำลอง 3D',
      project_id: cleanSceneJson.meta?.projectId || null,
      thumbnail_drive_id: thumbnailDriveId,
      asset_drive_ids: assetDriveIds,
      scene_json: cleanSceneJson,
      summary_json: summaryJson,
      version: targetVersion,
      updated_by: actorLabel,
      updated_at: nowIso,
    };

    let query = supabase
      .from('studio3d_scenes')
      .update(updatePayload)
      .eq('id', cloudMeta.id);

    if (!forceOverwrite) {
      query = query.eq('version', currentVersion);
    }

    const { data, error } = await query.select('*').maybeSingle();
    if (error) {
      throw toFriendlyCloudError(error, 'ไม่สามารถบันทึกแบบงานได้ กรุณาลองใหม่อีกครั้ง');
    }

    if (!data) {
      const { data: latest } = await supabase
        .from('studio3d_scenes')
        .select('id, version, updated_by, updated_at')
        .eq('id', cloudMeta.id)
        .maybeSingle();

      if (latest) {
        return {
          ok: false,
          conflict: true,
          latestVersion: Number(latest.version) || currentVersion,
          latestUpdatedBy: latest.updated_by || 'ผู้ใช้งานอื่น',
          message: 'แบบงานนี้ถูกแก้ไขจากอุปกรณ์อื่นแล้ว กรุณาเลือกบันทึกทับหรือโหลดเวอร์ชันล่าสุด',
        };
      }
      throw new Error('ไม่พบแบบงานเดิมในระบบ กรุณาบันทึกเป็นแบบงานใหม่');
    }

    savedRow = data;
  } else {
    let candidateCode =
      String(cleanSceneJson.meta?.sceneCode || '').trim() ||
      (await generateNextSceneCode(supabase));

    for (let attempt = 0; attempt < 4; attempt += 1) {
      cleanSceneJson.meta.sceneCode = candidateCode;
      const insertPayload = {
        scene_code: candidateCode,
        title: cleanSceneJson.meta?.title || 'แบบจำลอง 3D',
        project_id: cleanSceneJson.meta?.projectId || null,
        thumbnail_drive_id: thumbnailDriveId,
        asset_drive_ids: assetDriveIds,
        scene_json: cleanSceneJson,
        summary_json: summaryJson,
        version: 1,
        created_by: actorLabel,
        updated_by: actorLabel,
        updated_at: nowIso,
      };

      const { data, error } = await supabase
        .from('studio3d_scenes')
        .insert(insertPayload)
        .select('*')
        .single();

      if (!error && data) {
        savedRow = data;
        break;
      }

      if (String(error?.code || '') === '23505' && attempt < 3) {
        candidateCode = await generateNextSceneCode(supabase);
        continue;
      }

      throw toFriendlyCloudError(error, 'ไม่สามารถบันทึกแบบงานใหม่ได้ กรุณาลองใหม่อีกครั้ง');
    }
  }

  // 5. Cache locally
  await cacheSceneRowLocally(savedRow, cleanSceneJson);

  return {
    ok: true,
    scene: savedRow,
    cloudMeta: {
      id: savedRow.id,
      version: Number(savedRow.version) || 1,
      thumbnailDriveId: savedRow.thumbnail_drive_id || null,
      syncStatus: 'synced',
      lastSyncedAt: savedRow.updated_at || nowIso,
    },
    uploadedAssetRefs,
    thumbnailSkipped,
  };
}

/**
 * Loads a Studio 3D scene by UUID or `scene_code`:
 * 1) Fetches lightweight header first
 * 2) Reuses local cached `scene_json` if version matches, otherwise fetches from cloud
 * 3) Hydrates all Drive images across all 6 asset slots from local cache / media service
 */
export async function loadSceneFromCloud(sceneIdOrCode) {
  const key = String(sceneIdOrCode || '').trim();
  if (!key) {
    throw new Error('กรุณาระบุรหัสแบบงานที่ต้องการเปิด');
  }

  const supabase = getStudioSupabase();
  if (!supabase) {
    throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อคลาวด์ กรุณาตรวจสอบการตั้งค่าระบบ');
  }

  const headerCols =
    'id, scene_code, title, project_id, version, thumbnail_drive_id, asset_drive_ids, updated_at, updated_by';
  const lookupCol = UUID_RE.test(key) ? 'id' : 'scene_code';

  const { data: header, error: headerError } = await supabase
    .from('studio3d_scenes')
    .select(headerCols)
    .eq(lookupCol, key)
    .maybeSingle();

  if (headerError) {
    throw toFriendlyCloudError(headerError, 'ไม่สามารถโหลดข้อมูลแบบงานได้ กรุณาลองใหม่อีกครั้ง');
  }
  if (!header) {
    return {
      ok: false,
      reason: 'not_found',
      message: 'ไม่พบแบบงานที่ต้องการ',
    };
  }

  let rawSceneJson = null;
  const db = getStudioDb();
  if (db) {
    try {
      const cached = await db.scenes.get(header.id);
      if (cached && Number(cached.version) === Number(header.version) && cached.sceneJson) {
        rawSceneJson = cached.sceneJson;
      }
    } catch {
      // Ignore local read failure and fetch remotely
    }
  }

  if (!rawSceneJson) {
    const { data: fullRow, error: fullErr } = await supabase
      .from('studio3d_scenes')
      .select('scene_json, summary_json')
      .eq('id', header.id)
      .single();

    if (fullErr || !fullRow?.scene_json) {
      throw toFriendlyCloudError(fullErr, 'ไม่สามารถดาวน์โหลดรายละเอียดแบบงานได้ กรุณาลองใหม่');
    }

    rawSceneJson = fullRow.scene_json;
    await cacheSceneRowLocally({ ...header, summary_json: fullRow.summary_json }, rawSceneJson);
  }

  const sceneData = deepCloneJson(rawSceneJson);
  if (!sceneData.meta || typeof sceneData.meta !== 'object') {
    sceneData.meta = {};
  }
  sceneData.meta.sceneCode = header.scene_code || sceneData.meta.sceneCode || '0001';
  sceneData.meta.title = header.title || sceneData.meta.title || 'แบบจำลอง 3D';
  sceneData.meta.projectId = header.project_id ?? sceneData.meta.projectId ?? null;
  sceneData.meta.updatedAt = header.updated_at || sceneData.meta.updatedAt || new Date().toISOString();

  // Hydrate all Drive assets across all 6 slots
  const refs = collectSceneAssetRefs(sceneData.objects);
  const driveIds = refs
    .map((ref) => extractDriveFileId(ref.asset?.driveFileId))
    .filter(Boolean);

  let missingAssetsCount = 0;
  if (driveIds.length > 0) {
    const config = await resolveStudioCloudConfig();
    const assetMap = await fetchDriveAssetsBatch(driveIds, {
      mediaScriptUrl: config.mediaScriptUrl,
      folderId: config.imageFolderId,
    });

    for (const ref of refs) {
      const driveId = extractDriveFileId(ref.asset?.driveFileId);
      if (!driveId) continue;
      const hydrated = assetMap.get(driveId);
      if (hydrated?.dataUrl) {
        ref.asset.dataUrl = hydrated.dataUrl;
        if (!ref.asset.mimeType && hydrated.mimeType) {
          ref.asset.mimeType = hydrated.mimeType;
        }
        if (!ref.asset.fileName && hydrated.fileName) {
          ref.asset.fileName = hydrated.fileName;
        }
      } else {
        missingAssetsCount += 1;
      }
    }
  }

  return {
    ok: true,
    sceneData,
    cloudMeta: {
      id: header.id,
      version: Number(header.version) || 1,
      thumbnailDriveId: header.thumbnail_drive_id || null,
      syncStatus: 'synced',
      lastSyncedAt: header.updated_at || new Date().toISOString(),
    },
    missingAssetsCount,
  };
}

/**
 * Lists recent Flower2U projects available to link with a Studio 3D scene.
 */
export async function listProjectsForLink() {
  const supabase = getStudioSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('projects')
    .select('id, name, customer_name, artist_name, deal_status, created_at')
    .order('created_at', { ascending: false })
    .limit(60);

  if (error || !Array.isArray(data)) {
    return [];
  }

  return data.map((row) => ({
    id: row.id,
    name: row.name || row.id,
    customer: row.customer_name || '',
    artist: row.artist_name || '',
    status: row.deal_status || '',
    customer_name: row.customer_name || '',
    artist_name: row.artist_name || '',
    deal_status: row.deal_status || '',
  }));
}

function extractChecklistList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.documents)) return data.documents;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

function extractChecklistDetail(data) {
  if (!data || typeof data !== 'object') return { doc: null, items: [] };
  const doc =
    data.document && typeof data.document === 'object'
      ? data.document
      : data.id
        ? data
        : null;
  const items = Array.isArray(data.items)
    ? data.items
    : Array.isArray(data.lines)
      ? data.lines
      : [];
  return { doc, items };
}

/**
 * Syncs Studio 3D BOM items & banknote requirements into a linked Flower2U Project Checklist
 * via Smart Diff Merge (preserving all staff checks, manual rows, and remote photos).
 */
export async function syncStudio3DToProjectChecklist({
  projectId,
  projectName = '',
  sceneId = null,
  sceneCode = '0001',
  title = '',
  objects = [],
  pricingRates = {},
  exportBridge = null,
  includePerObjectPhotos = false,
} = {}) {
  if (!projectId) {
    throw new Error('กรุณาเลือกงาน (โปรเจกต์) ที่ต้องการซิงก์เช็กลิสต์ก่อน');
  }

  const supabase = getStudioSupabase();
  if (!supabase) {
    throw new Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อคลาวด์ กรุณาตรวจสอบการตั้งค่าระบบ');
  }

  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData?.session) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนซิงก์รายการไปยังเช็กลิสต์งาน');
  }

  // 1. Optional isolated per-object showcase photos uploaded to Drive (strictly remote HTTPS URLs)
  const perObjectImageUrls = {};
  if (
    includePerObjectPhotos &&
    exportBridge?.gl &&
    exportBridge?.scene &&
    exportBridge?.camera
  ) {
    const config = await resolveStudioCloudConfig();
    if (config.uploadScriptUrl && config.imageFolderId) {
      const shots = capturePerObjectShowcase({
        gl: exportBridge.gl,
        scene: exportBridge.scene,
        camera: exportBridge.camera,
        objects,
        aspectId: '1:1',
        scale: 0.5,
        controls: exportBridge.controls || null,
      });

      const validShots = shots.filter((shot) => shot?.id && shot?.dataUrl);
      if (validShots.length > 0) {
        try {
          const uploadedMap = await uploadImageAssetsBatchToDrive(
            validShots.map((shot) => ({
              key: shot.id,
              dataUrl: shot.dataUrl,
              fileName: `studio3d_piece_${sceneCode || '0001'}_${shot.id}.png`,
            })),
            {
              folderId: config.imageFolderId,
              uploadScriptUrl: config.uploadScriptUrl,
            }
          );
          for (const shot of validShots) {
            const safeUrl = sanitizeRemoteHttpsUrl(uploadedMap.get(shot.id)?.url);
            if (safeUrl) {
              perObjectImageUrls[shot.id] = safeUrl;
            }
          }
        } catch {
          // Non-blocking: continue syncing remaining items if batch photo upload fails
        }
      }
    }
  }

  // 2. Build incoming checklist items from BOM
  const bom = calculateSceneBom(objects, pricingRates);
  const incomingItems = buildStudio3DChecklistItemsFromBom({
    sceneId,
    sceneCode,
    title,
    bom,
    perObjectImageUrls,
  });

  // 3. Find existing checklist document for this project via checklist_list_documents
  let existingHeader = null;
  let offset = 0;
  const pageSize = 100;

  for (let page = 0; page < 5; page += 1) {
    const { data: listData, error: listError } = await supabase.rpc('checklist_list_documents', {
      p_limit: pageSize,
      p_offset: offset,
    });

    if (listError) {
      throw toFriendlyCloudError(listError, 'ไม่สามารถตรวจสอบเช็กลิสต์ของงานนี้ได้ กรุณาลองใหม่');
    }

    const docs = extractChecklistList(listData);
    existingHeader = docs.find((d) => String(d?.project_id || '') === String(projectId)) || null;
    if (existingHeader) break;

    const hasMore =
      typeof listData?.has_more === 'boolean' ? listData.has_more : docs.length >= pageSize;
    if (!hasMore || docs.length === 0) break;
    offset += pageSize;
  }

  // 4. Load full existing checklist detail if present
  let existingDoc = null;
  let existingItems = [];

  if (existingHeader?.id) {
    const { data: detailData, error: detailError } = await supabase.rpc(
      'checklist_get_document_detail',
      { p_document_id: existingHeader.id }
    );
    if (detailError) {
      throw toFriendlyCloudError(detailError, 'ไม่สามารถโหลดรายละเอียดเช็กลิสต์เดิมได้ กรุณาลองใหม่');
    }
    const extracted = extractChecklistDetail(detailData);
    existingDoc = extracted.doc || existingHeader;
    existingItems = extracted.items;
  }

  // 5. Smart Diff Merge preserving staff checks & manual rows
  const { items: mergedItems, stats } = mergeStudio3DChecklistItems(existingItems, incomingItems);

  const nowIso = new Date().toISOString();
  const baseMeta =
    existingDoc?.metadata && typeof existingDoc.metadata === 'object' ? existingDoc.metadata : {};

  const savePayload = {
    ...(existingDoc?.id ? { id: existingDoc.id } : {}),
    ...(existingDoc?.doc_number ? { doc_number: existingDoc.doc_number } : {}),
    title:
      existingDoc?.title ||
      (projectName ? `เช็กลิสต์เตรียมงาน — ${projectName}` : `เช็กลิสต์เตรียมงาน — ${title || 'แบบ 3D'}`),
    project_id: projectId,
    notes: existingDoc?.notes ?? null,
    due_at: existingDoc?.due_at ?? null,
    status: existingDoc?.status || 'ACTIVE',
    metadata: {
      ...baseMeta,
      studio3d_scene_id: sceneId || '',
      studio3d_scene_code: String(sceneCode || '0001'),
      studio3d_synced_at: nowIso,
    },
    items: mergedItems,
  };

  const { data: savedData, error: saveError } = await supabase.rpc('checklist_save_document', {
    p_payload: savePayload,
    p_idempotency_key: generateUuid(),
  });

  if (saveError) {
    throw toFriendlyCloudError(saveError, 'ไม่สามารถบันทึกเช็กลิสต์งานได้ กรุณาลองใหม่อีกครั้ง');
  }

  const savedDocId =
    savedData?.document?.id || savedData?.document_id || savedData?.id || existingDoc?.id || null;

  return {
    ok: true,
    stats,
    documentId: savedDocId,
  };
}
