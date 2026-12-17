import { sanitizeUserError } from './sanitizeUserError.js';

const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const DRIVE_FILE_ID_RE = /^[\w-]{10,}$/;
const SAFE_DRIVE_ID_RE = /^[\w-]+$/;
const MAX_DIRECT_FILE_BYTES = 500 * 1024 * 1024; // 500 MB
const LEGACY_IMAGE_MAX_BYTES = 15 * 1024 * 1024; // 15 MB fallback limit
const RESUMABLE_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MB (aligned to 256 KB)
const ALLOWED_MEDIA_MIME_RE = /^(image\/|video\/|audio\/|application\/pdf$)/i;
const FORBIDDEN_FILENAME_CHARS_RE = /[\\/\r\n\0<>:"|?*]+/g;

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'image/avif': '.avif',
  'image/svg+xml': '.svg',
  'image/bmp': '.bmp',
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
  'video/x-matroska': '.mkv',
  'video/mpeg': '.mpeg',
  'video/3gpp': '.3gp',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/webm': '.webm',
  'application/pdf': '.pdf'
};

const EXT_TO_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mpeg': 'video/mpeg',
  '.3gp': 'video/3gpp',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.pdf': 'application/pdf'
};

function makeUniqueToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Extracts a lowercase file extension (e.g. `.png`, `.jpg`, `.mp4`) from fileName,
 * falling back to MIME type mapping if fileName has no extension.
 */
export function extractFileExtension(fileName = '', mimeType = '') {
  const cleanName = String(fileName || '').trim();
  if (cleanName) {
    const match = /^.+?(\.[a-zA-Z0-9]{1,10})$/.exec(cleanName);
    if (match) {
      return match[1].toLowerCase();
    }
  }
  const normalizedMime = String(mimeType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  return MIME_TO_EXT[normalizedMime] || '';
}

/**
 * Removes trailing file extension cleanly while preserving dots in base names or hidden names.
 */
export function stripFileExtension(fileName = '') {
  const cleanName = String(fileName || '').trim();
  if (!cleanName) return '';
  const match = /^(.+?)\.[a-zA-Z0-9]{1,10}$/.exec(cleanName);
  return match ? match[1] : cleanName;
}

/**
 * Formats byte count into a human-readable size label (e.g. '420 KB', '18.4 MB').
 */
export function formatFileSizeLabel(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function sanitizeSegment(raw, { maxLen = 50, joinWith = '_' } = {}) {
  const cleaned = String(raw || '')
    .replace(FORBIDDEN_FILENAME_CHARS_RE, ' ')
    .replace(/\s+/g, joinWith)
    .replace(joinWith === '_' ? /_+/g : / {2,}/g, joinWith)
    .replace(/^[_.\s]+|[_.\s]+$/g, '');
  if (!cleaned) return '';
  return cleaned.slice(0, maxLen).replace(/^[_.\s]+|[_.\s]+$/g, '');
}

function formatDateStamp(date) {
  const parsed =
    date instanceof Date && !Number.isNaN(date.getTime())
      ? date
      : new Date(date || Date.now());
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

/**
 * Builds a clean, readable Google Drive filename preserving Thai/Unicode and exact original extension.
 */
export function buildRenamedDriveFileName({
  prefix = 'F2U',
  label = '',
  customBaseName = '',
  stepOrder = null,
  index = null,
  originalName = '',
  mimeType = '',
  date = new Date()
} = {}) {
  const ext = extractFileExtension(originalName, mimeType);
  const rawCustom = String(customBaseName || '').trim();

  if (rawCustom) {
    let cleanCustom = rawCustom
      .replace(FORBIDDEN_FILENAME_CHARS_RE, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (ext) {
      const lowerExt = ext.toLowerCase();
      while (cleanCustom.toLowerCase().endsWith(lowerExt)) {
        cleanCustom = cleanCustom.slice(0, -ext.length).trim();
      }
    }

    cleanCustom = cleanCustom
      .replace(/^[.\s]+|[.\s]+$/g, '')
      .slice(0, 120)
      .replace(/[.\s]+$/g, '');

    if (cleanCustom) {
      return `${cleanCustom}${ext}`;
    }
  }

  const cleanPrefix = sanitizeSegment(prefix, { maxLen: 24, joinWith: '_' }) || 'F2U';
  const cleanLabel = sanitizeSegment(label, { maxLen: 50, joinWith: '_' });
  const numericStep = Number(stepOrder);
  const stepPart =
    stepOrder !== null &&
    stepOrder !== undefined &&
    stepOrder !== '' &&
    Number.isFinite(numericStep) &&
    numericStep > 0
      ? `_Step${Math.floor(numericStep)}`
      : '';
  const dateStamp = formatDateStamp(date);
  const indexPart =
    index !== null && index !== undefined && index !== ''
      ? `_${String(index).padStart(2, '0')}`
      : '';

  return `${cleanPrefix}${cleanLabel ? `_${cleanLabel}` : ''}${stepPart}_${dateStamp}${indexPart}${ext}`;
}

/**
 * Builds a clean Google Drive filename directly from generated IDs while preserving the exact original extension.
 */
export function buildIdDriveFileName({
  id = '',
  part = '',
  itemId = '',
  originalName = '',
  mimeType = ''
} = {}) {
  const ext = extractFileExtension(originalName, mimeType);
  const cleanId = sanitizeSegment(id, { maxLen: 64, joinWith: '_' });
  const cleanPart = sanitizeSegment(part, { maxLen: 64, joinWith: '_' });
  const cleanItemId = sanitizeSegment(itemId, { maxLen: 64, joinWith: '_' });
  const segments = [cleanId, cleanPart, cleanItemId].filter(Boolean);
  const baseName = segments.length > 0 ? segments.join('_') : makeUniqueToken();
  return `${baseName}${ext}`;
}

/**
 * Normalizes a raw Google Drive folder ID or Drive folder URL (`/folders/<id>`, `?id=<id>`) into a clean folder ID.
 */
export function extractDriveFolderId(raw = '') {
  const str = String(raw || '').trim();
  if (!str) return '';
  const folderMatch = /\/folders\/([-\w]{10,})/.exec(str);
  if (folderMatch) return folderMatch[1];
  const queryMatch = /[?&]id=([-\w]{10,})/.exec(str);
  if (queryMatch) return queryMatch[1];
  if (SAFE_DRIVE_ID_RE.test(str)) return str;
  return '';
}

/**
 * Converts a base64 Data URL (e.g. `data:image/png;base64,...`) into a raw binary Blob.
 */
export function dataUrlToBlob(dataUrl) {
  const raw = String(dataUrl || '').trim();
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(raw);
  if (!match) {
    throw new Error('รูปแบบไฟล์รูปภาพไม่ถูกต้อง กรุณาเลือกรูปภาพใหม่อีกครั้ง');
  }
  const mimeType = match[1].trim().toLowerCase();
  const base64 = match[2].replace(/\s+/g, '');
  let bytes;
  if (typeof atob === 'function') {
    const bin = atob(base64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
  } else if (typeof globalThis.Buffer !== 'undefined') {
    bytes = new Uint8Array(globalThis.Buffer.from(base64, 'base64'));
  } else {
    throw new Error('อุปกรณ์นี้ไม่รองรับการแปลงข้อมูลไฟล์');
  }
  return new Blob([bytes], { type: mimeType });
}

function resolveMediaMimeType(mimeType = '', fileName = '') {
  const normalized = String(mimeType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (normalized) return normalized;
  const ext = extractFileExtension(fileName, '');
  return EXT_TO_MIME[ext] || '';
}

function validateAppsScriptUrl(scriptUrl) {
  let endpoint;
  try {
    endpoint = new URL(String(scriptUrl || '').trim());
  } catch {
    throw new Error('ยังไม่ได้ตั้งค่าระบบอัปโหลดไฟล์ Google Drive');
  }

  if (
    endpoint.protocol !== 'https:' ||
    endpoint.hostname !== 'script.google.com' ||
    !endpoint.pathname.endsWith('/exec')
  ) {
    throw new Error('ลิงก์ระบบอัปโหลดไฟล์ Google Drive ไม่ถูกต้อง');
  }
  return endpoint;
}

/**
 * Parses common YouTube URL formats (watch, youtu.be, shorts, embed, m.youtube.com, live)
 * into standardized embed, thumbnail, and canonical URLs.
 */
export function parseYouTubeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const allowedHosts = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtu.be',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com'
  ]);
  if (!allowedHosts.has(host)) return null;

  let videoId = '';
  const pathParts = parsed.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') {
    videoId = pathParts[0] || '';
  } else if (parsed.pathname === '/watch') {
    videoId = parsed.searchParams.get('v') || '';
  } else if (
    pathParts.length >= 2 &&
    (pathParts[0] === 'shorts' || pathParts[0] === 'embed' || pathParts[0] === 'live')
  ) {
    videoId = pathParts[1] || '';
  }

  if (!YOUTUBE_VIDEO_ID_RE.test(videoId)) return null;

  return {
    videoId,
    embedUrl: `https://www.youtube.com/embed/${videoId}`,
    thumbnailUrl: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`
  };
}

/**
 * Extracts a Google Drive file ID from share/view/open/uc/preview links
 * and returns standardized preview, view, and thumbnail URLs.
 */
export function parseGoogleDriveVideoUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'drive.google.com' && host !== 'docs.google.com') {
    return null;
  }

  let fileId = '';
  const fileMatch = /\/file\/d\/([\w-]+)/.exec(parsed.pathname);
  if (fileMatch) {
    fileId = fileMatch[1];
  } else if (
    parsed.pathname === '/open' ||
    parsed.pathname === '/uc' ||
    parsed.pathname === '/thumbnail'
  ) {
    fileId = parsed.searchParams.get('id') || '';
  }

  if (!DRIVE_FILE_ID_RE.test(fileId)) return null;

  return {
    fileId,
    previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
    viewUrl: `https://drive.google.com/file/d/${fileId}/view`,
    thumbnailUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w800`
  };
}

/**
 * Compresses an image File/Blob in the browser via HTML5 Canvas to a JPEG data URL.
 */
export async function compressImageToJpegDataUrl(file, maxDim = 1400, quality = 0.85) {
  if (!file || typeof file !== 'object') {
    throw new Error('กรุณาเลือกไฟล์รูปภาพ');
  }
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('ไฟล์ที่เลือกไม่ใช่รูปภาพ กรุณาเลือกไฟล์รูปภาพเท่านั้น');
  }
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Image === 'undefined') {
    throw new Error('อุปกรณ์นี้ไม่รองรับการบีบอัดรูปภาพ');
  }

  const localUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้'));
      img.src = localUrl;
    });

    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error('ไม่สามารถอ่านขนาดไฟล์รูปภาพนี้ได้');
    }

    const safeMaxDim = Math.max(200, Number(maxDim) || 1400);
    const safeQuality = Math.min(0.95, Math.max(0.4, Number(quality) || 0.85));
    const maxDataUrlChars = 2.4 * 1024 * 1024;

    const renderAt = (edge, q) => {
      const ratio = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('ไม่สามารถเตรียมพื้นที่ประมวลผลรูปภาพได้');
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', q);
    };

    const attempts = [
      [safeMaxDim, safeQuality],
      [Math.min(safeMaxDim, 1280), Math.min(safeQuality, 0.8)],
      [Math.min(safeMaxDim, 1024), Math.min(safeQuality, 0.72)]
    ];

    let dataUrl = '';
    for (const [edge, q] of attempts) {
      dataUrl = renderAt(edge, q);
      if (dataUrl.startsWith('data:image/jpeg;base64,') && dataUrl.length <= maxDataUrlChars) {
        return dataUrl;
      }
    }

    if (!dataUrl.startsWith('data:image/jpeg;base64,')) {
      throw new Error('ไม่สามารถแปลงไฟล์รูปภาพนี้ได้ กรุณาลองไฟล์อื่น');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(localUrl);
  }
}

async function uploadTutorialImageLegacyFallback(file, folderId, scriptUrl, renamedFileName) {
  const cleanFolderId = extractDriveFolderId(folderId);
  const endpoint = validateAppsScriptUrl(scriptUrl);
  const fileData = await compressImageToJpegDataUrl(file);
  const fallbackFileName = renamedFileName || `tutorial_${makeUniqueToken()}.jpg`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);

  try {
    const response = await fetch(endpoint.href, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'uploadAsset',
        data: {
          fileData,
          mimeType: 'image/jpeg',
          fileName: fallbackFileName,
          folderId: cleanFolderId
        }
      })
    });

    if (!response.ok) {
      throw new Error('อัปโหลดรูปภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    }

    const result = await response.json();
    if (result?.status !== 'success') {
      throw new Error('อัปโหลดรูปภาพไปยัง Google Drive ไม่สำเร็จ');
    }

    const fileId = result.fileId && SAFE_DRIVE_ID_RE.test(result.fileId) ? result.fileId : null;
    if (!fileId) {
      throw new Error('ระบบไม่ได้รับรหัสไฟล์รูปภาพที่ใช้งานได้ กรุณาลองใหม่อีกครั้ง');
    }

    return {
      url: `https://lh3.googleusercontent.com/d/${fileId}`,
      fileId,
      fileName: fallbackFileName
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('การอัปโหลดรูปภาพใช้เวลานานเกินกำหนด กรุณาลองใหม่');
    }
    throw new Error(sanitizeUserError(err, 'อัปโหลดรูปภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'));
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Uploads an image directly to Google Drive as raw original binary (ZERO Base64 / ZERO Canvas compression)
 * with clean custom/auto renaming. Falls back silently to legacy upload only if the remote endpoint
 * has not yet been upgraded and the file is <= 15 MB.
 */
export async function uploadTutorialImageToDrive(
  file,
  folderId,
  scriptUrl,
  prefix = 'tutorial',
  options = {}
) {
  if (!file || typeof file !== 'object') {
    throw new Error('กรุณาเลือกไฟล์รูปภาพ');
  }
  const resolvedMime = resolveMediaMimeType(file.type, file.name);
  if (resolvedMime && !resolvedMime.startsWith('image/')) {
    throw new Error('ไฟล์ที่เลือกไม่ใช่รูปภาพ กรุณาเลือกไฟล์รูปภาพเท่านั้น');
  }

  const explicitFileName = String(options.fileName || '').trim();
  const renamedFileName = explicitFileName
    ? explicitFileName
    : options.entityId || options.itemId
      ? buildIdDriveFileName({
          id: options.entityId || '',
          part: options.part || '',
          itemId: options.itemId || '',
          originalName: file.name || '',
          mimeType: file.type || resolvedMime
        })
      : buildRenamedDriveFileName({
          prefix,
          label: options.label || '',
          customBaseName: options.customBaseName || '',
          stepOrder: options.stepOrder ?? null,
          index: options.index ?? null,
          originalName: file.name || '',
          mimeType: file.type || resolvedMime
        });

  try {
    const res = await uploadFileDirectToDrive({
      file,
      fileName: renamedFileName,
      folderId,
      scriptUrl,
      onProgress: options.onProgress,
      signal: options.signal
    });
    return {
      url: res.imageUrl,
      fileId: res.fileId,
      fileName: res.fileName
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    if (err?.code === 'LEGACY_APPS_SCRIPT' && Number(file.size || 0) <= LEGACY_IMAGE_MAX_BYTES) {
      return uploadTutorialImageLegacyFallback(file, folderId, scriptUrl, renamedFileName);
    }
    throw new Error(sanitizeUserError(err, 'อัปโหลดรูปภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'));
  }
}

/**
 * Best-effort silent deletion of an uploaded Google Drive file via Apps Script `deleteFile`.
 */
export function deleteDriveMediaSilently(fileId, scriptUrl) {
  const cleanFileId = String(fileId || '').trim();
  if (!cleanFileId || !SAFE_DRIVE_ID_RE.test(cleanFileId) || !scriptUrl) {
    return;
  }

  let endpoint;
  try {
    endpoint = validateAppsScriptUrl(scriptUrl);
  } catch {
    return;
  }

  fetch(endpoint.href, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'deleteFile', id: cleanFileId })
  }).catch(() => {});
}

function sendXhrPutChunk({ uploadUrl, body, contentType, contentRange, onChunkProgress, signal }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const abortErr = new Error('ยกเลิกการอัปโหลดไฟล์แล้ว');
      abortErr.name = 'AbortError';
      reject(abortErr);
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    if (contentType) {
      xhr.setRequestHeader('Content-Type', contentType);
    }
    if (contentRange) {
      xhr.setRequestHeader('Content-Range', contentRange);
    }

    const handleAbort = () => {
      try {
        xhr.abort();
      } catch {
        // Ignore abort errors
      }
    };

    if (signal) {
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    const cleanup = () => {
      if (signal) {
        signal.removeEventListener('abort', handleAbort);
      }
    };

    if (xhr.upload && typeof onChunkProgress === 'function') {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onChunkProgress(event.loaded);
        }
      };
    }

    xhr.onload = () => {
      cleanup();
      resolve({
        status: xhr.status,
        responseText: xhr.responseText || '',
        rangeHeader:
          typeof xhr.getResponseHeader === 'function' ? xhr.getResponseHeader('Range') || '' : ''
      });
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error('การเชื่อมต่อขาดหายระหว่างอัปโหลดไฟล์ กรุณาลองใหม่'));
    };

    xhr.onabort = () => {
      cleanup();
      const abortErr = new Error('ยกเลิกการอัปโหลดไฟล์แล้ว');
      abortErr.name = 'AbortError';
      reject(abortErr);
    };

    xhr.send(body);
  });
}

async function uploadBinaryToSessionUri({ file, mimeType, uploadUrl, onLoaded, signal }) {
  let finalResponseText = '';

  if (file.size <= RESUMABLE_CHUNK_BYTES) {
    const res = await sendXhrPutChunk({
      uploadUrl,
      body: file,
      contentType: mimeType,
      onChunkProgress: (loaded) => {
        onLoaded?.(loaded);
      },
      signal
    });

    if (res.status < 200 || res.status >= 300) {
      throw new Error('อัปโหลดไฟล์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    }
    finalResponseText = res.responseText;
  } else {
    let offset = 0;
    while (offset < file.size) {
      const end = Math.min(offset + RESUMABLE_CHUNK_BYTES, file.size);
      const chunk = file.slice(offset, end);
      const chunkStart = offset;
      const contentRange = `bytes ${chunkStart}-${end - 1}/${file.size}`;

      const res = await sendXhrPutChunk({
        uploadUrl,
        body: chunk,
        contentType: mimeType,
        contentRange,
        onChunkProgress: (loaded) => {
          onLoaded?.(chunkStart + loaded);
        },
        signal
      });

      if (res.status === 308) {
        const rangeMatch = /bytes=0-(\d+)/.exec(res.rangeHeader);
        offset = rangeMatch ? Number(rangeMatch[1]) + 1 : end;
        onLoaded?.(offset);
      } else if (res.status >= 200 && res.status < 300) {
        finalResponseText = res.responseText;
        offset = file.size;
      } else {
        throw new Error('อัปโหลดช่วงข้อมูลไฟล์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      }
    }
  }

  let driveJson;
  try {
    driveJson = JSON.parse(finalResponseText || '{}');
  } catch {
    driveJson = {};
  }

  const fileId = driveJson?.id && SAFE_DRIVE_ID_RE.test(driveJson.id) ? driveJson.id : null;
  if (!fileId) {
    throw new Error('อัปโหลดไฟล์ไม่สมบูรณ์ ไม่พบรหัสไฟล์ปลายทาง');
  }
  return fileId;
}

/**
 * Batch Direct Binary Resumable Upload to Google Drive (ZERO Base64, ZERO Canvas compression).
 * 1. Single batch POST `createUploadSessions` -> Drive resumable session URIs
 * 2. Direct browser XHR PUT of raw File/Blob binary (single PUT <= 8 MB, 8 MB chunks > 8 MB)
 * 3. Single batch POST `finalizeUploads` -> sets ANYONE_WITH_LINK VIEW permissions in parallel
 */
export async function uploadFilesDirectToDrive({
  files,
  folderId,
  scriptUrl,
  onFileProgress,
  onOverallProgress,
  concurrency = 4,
  signal
}) {
  const cleanFolderId = extractDriveFolderId(folderId);
  if (!cleanFolderId || !SAFE_DRIVE_ID_RE.test(cleanFolderId)) {
    throw new Error('กรุณาตั้งค่าโฟลเดอร์จัดเก็บไฟล์ในหน้าตั้งค่าก่อน');
  }

  const endpoint = validateAppsScriptUrl(scriptUrl);

  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('กรุณาเลือกไฟล์ที่ต้องการอัปโหลด');
  }

  const normalizedFiles = files.map((entry, idx) => {
    const file = entry?.file;
    if (!file || typeof file !== 'object') {
      throw new Error('พบไฟล์ที่ไม่ถูกต้อง กรุณาเลือกไฟล์ใหม่อีกครั้ง');
    }
    const mimeType = resolveMediaMimeType(file.type, file.name);
    if (!ALLOWED_MEDIA_MIME_RE.test(mimeType)) {
      throw new Error('รองรับเฉพาะไฟล์รูปภาพ วิดีโอ เสียง หรือ PDF เท่านั้น');
    }
    if (!Number.isFinite(file.size) || file.size <= 0) {
      throw new Error('ไฟล์ไม่ถูกต้องหรือมีขนาดเป็น 0 ไบต์');
    }
    if (file.size > MAX_DIRECT_FILE_BYTES) {
      throw new Error('ขนาดไฟล์แต่ละไฟล์ต้องไม่เกิน 500 MB');
    }
    const fileName =
      String(entry?.fileName || '').trim() ||
      buildIdDriveFileName({
        itemId: makeUniqueToken(),
        originalName: file.name || '',
        mimeType
      });
    return {
      clientId: `f_${idx}`,
      file,
      fileName,
      mimeType
    };
  });

  if (signal?.aborted) {
    const abortErr = new Error('ยกเลิกการอัปโหลดไฟล์แล้ว');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const emitFileProgress = (idx, pct) => {
    if (typeof onFileProgress === 'function') {
      onFileProgress(idx, Math.max(0, Math.min(100, Math.round(pct))));
    }
  };

  const emitOverallProgress = (pct) => {
    if (typeof onOverallProgress === 'function') {
      onOverallProgress(Math.max(0, Math.min(100, Math.round(pct))));
    }
  };

  const totalBytes = normalizedFiles.reduce((sum, item) => sum + item.file.size, 0) || 1;

  try {
    emitOverallProgress(0);

    // Step 1: Single batch POST to create Google Drive resumable upload sessions
    const origin =
      typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';

    const sessionResponse = await fetch(endpoint.href, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'createUploadSessions',
        origin,
        files: normalizedFiles.map((f) => ({
          clientId: f.clientId,
          folderId: cleanFolderId,
          fileName: f.fileName,
          mimeType: f.mimeType,
          fileSize: f.file.size
        }))
      })
    });

    if (!sessionResponse.ok) {
      throw new Error('ไม่สามารถเริ่มการอัปโหลดไฟล์ได้ กรุณาลองใหม่');
    }

    const sessionResult = await sessionResponse.json().catch(() => ({}));
    const rawErrMsg = String(sessionResult?.message || sessionResult?.error || '');
    const isLegacySessionResponse =
      !sessionResult ||
      typeof sessionResult !== 'object' ||
      (!sessionResult.status && !sessionResult.sessions) ||
      (sessionResult.status === 'error' &&
        /unknown action|invalid action|unsupported/i.test(rawErrMsg));
    if (isLegacySessionResponse) {
      const legacyErr = new Error('ระบบอัปโหลดยังไม่รองรับการส่งไฟล์แบบตรง');
      legacyErr.code = 'LEGACY_APPS_SCRIPT';
      throw legacyErr;
    }

    if (sessionResult?.status !== 'success' || !Array.isArray(sessionResult?.sessions)) {
      throw new Error('ไม่สามารถเชื่อมต่อพื้นที่จัดเก็บไฟล์ได้ กรุณาลองใหม่');
    }

    const sessionMap = new Map();
    for (const s of sessionResult.sessions) {
      if (s?.clientId) {
        sessionMap.set(s.clientId, s);
      }
    }

    const verifiedSessions = normalizedFiles.map((f, idx) => {
      const session = sessionMap.get(f.clientId) || sessionResult.sessions[idx];
      if (!session?.success || !session?.sessionUri) {
        throw new Error('ไม่สามารถสร้างช่องทางอัปโหลดไฟล์ได้ กรุณาลองใหม่');
      }
      let parsedUri;
      try {
        parsedUri = new URL(session.sessionUri);
      } catch {
        throw new Error('ลิงก์สำหรับอัปโหลดไฟล์ไม่ถูกต้อง');
      }
      if (parsedUri.protocol !== 'https:') {
        throw new Error('ลิงก์สำหรับอัปโหลดไฟล์ไม่ปลอดภัย');
      }
      return parsedUri.href;
    });

    // Step 2: Parallel direct raw binary PUT to Google Drive (up to `concurrency` files at once)
    const uploadedEntries = new Array(normalizedFiles.length);
    const loadedByIndex = new Array(normalizedFiles.length).fill(0);
    const workerCount = Math.max(1, Math.min(Number(concurrency) || 4, normalizedFiles.length));
    const batchController = new AbortController();

    const forwardAbort = () => batchController.abort();
    if (signal) {
      if (signal.aborted) {
        batchController.abort();
      } else {
        signal.addEventListener('abort', forwardAbort, { once: true });
      }
    }

    const emitSummedOverall = () => {
      let totalLoaded = 0;
      for (let i = 0; i < loadedByIndex.length; i += 1) {
        totalLoaded += loadedByIndex[i];
      }
      emitOverallProgress(Math.min(98, (totalLoaded / totalBytes) * 98));
    };

    let nextIdx = 0;
    let firstError = null;

    const runWorker = async () => {
      while (!firstError && !batchController.signal.aborted) {
        const idx = nextIdx;
        if (idx >= normalizedFiles.length) break;
        nextIdx += 1;

        const item = normalizedFiles[idx];
        const uploadUrl = verifiedSessions[idx];
        emitFileProgress(idx, 0);

        try {
          const fileId = await uploadBinaryToSessionUri({
            file: item.file,
            mimeType: item.mimeType,
            uploadUrl,
            signal: batchController.signal,
            onLoaded: (loaded) => {
              const clampedLoaded = Math.min(item.file.size, Math.max(0, loaded));
              loadedByIndex[idx] = clampedLoaded;
              emitFileProgress(idx, Math.min(98, (clampedLoaded / item.file.size) * 98));
              emitSummedOverall();
            }
          });

          loadedByIndex[idx] = item.file.size;
          emitFileProgress(idx, 99);
          emitSummedOverall();

          uploadedEntries[idx] = {
            fileId,
            fileName: item.fileName,
            mimeType: item.mimeType
          };
        } catch (err) {
          if (!firstError) {
            firstError = err;
            batchController.abort();
          }
          throw err;
        }
      }
    };

    try {
      await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    } finally {
      if (signal) {
        signal.removeEventListener('abort', forwardAbort);
      }
    }

    if (firstError) {
      throw firstError;
    }

    // Step 3: Single batch finalize to set ANYONE_WITH_LINK VIEW permissions
    const fileIds = uploadedEntries.map((entry) => entry.fileId);
    const finalizeResponse = await fetch(endpoint.href, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'finalizeUploads',
        fileIds
      })
    });

    if (!finalizeResponse.ok) {
      throw new Error('บันทึกสิทธิ์การเข้าถึงไฟล์ไม่สำเร็จ กรุณาลองใหม่');
    }

    const finalizeResult = await finalizeResponse.json().catch(() => ({}));
    if (finalizeResult?.status && finalizeResult.status !== 'success') {
      throw new Error('บันทึกสิทธิ์การเข้าถึงไฟล์ไม่สำเร็จ กรุณาลองใหม่');
    }

    for (let idx = 0; idx < uploadedEntries.length; idx += 1) {
      emitFileProgress(idx, 100);
    }
    emitOverallProgress(100);

    return uploadedEntries.map(({ fileId, fileName, mimeType }) => {
      const isVideo = mimeType.startsWith('video/');
      const imageUrl = `https://lh3.googleusercontent.com/d/${fileId}`;
      const previewUrl = `https://drive.google.com/file/d/${fileId}/preview`;
      const viewUrl = `https://drive.google.com/file/d/${fileId}/view`;
      const thumbnailUrl = `https://drive.google.com/thumbnail?id=${fileId}&sz=w800`;

      return {
        fileId,
        fileName,
        mimeType,
        isVideo,
        url: isVideo ? previewUrl : imageUrl,
        imageUrl,
        previewUrl,
        viewUrl,
        thumbnailUrl,
        isProcessing: isVideo
      };
    });
  } catch (err) {
    if (err?.name === 'AbortError' || err?.code === 'LEGACY_APPS_SCRIPT') {
      throw err;
    }
    throw new Error(sanitizeUserError(err, 'อัปโหลดไฟล์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'));
  }
}

/**
 * Single-file wrapper over uploadFilesDirectToDrive.
 */
export async function uploadFileDirectToDrive({
  file,
  fileName,
  folderId,
  scriptUrl,
  onProgress,
  signal
}) {
  const results = await uploadFilesDirectToDrive({
    files: [{ file, fileName }],
    folderId,
    scriptUrl,
    onFileProgress: (_idx, pct) => {
      if (typeof onProgress === 'function') {
        onProgress(pct);
      }
    },
    signal
  });
  return results[0];
}

async function uploadTutorialVideoLegacyFallback({
  file,
  resolvedName,
  mimeType,
  folderId,
  scriptUrl,
  onProgress,
  signal
}) {
  const cleanFolderId = extractDriveFolderId(folderId);
  const endpoint = validateAppsScriptUrl(scriptUrl);

  const emitProgress = (pct) => {
    if (typeof onProgress === 'function') {
      onProgress(Math.max(0, Math.min(100, Math.round(pct))));
    }
  };

  emitProgress(0);

  const initResponse = await fetch(endpoint.href, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'initResumableUpload',
      data: {
        folderId: cleanFolderId,
        fileName: resolvedName,
        mimeType,
        fileSize: file.size,
        origin:
          typeof window !== 'undefined' && window.location?.origin ? window.location.origin : ''
      }
    })
  });

  if (!initResponse.ok) {
    throw new Error('ไม่สามารถเริ่มการอัปโหลดวิดีโอได้ กรุณาลองใหม่');
  }

  const initResult = await initResponse.json().catch(() => ({}));
  if (initResult?.status !== 'success' || !initResult?.uploadUrl) {
    throw new Error('ไม่สามารถเชื่อมต่อพื้นที่จัดเก็บวิดีโอได้ กรุณาลองใหม่');
  }

  let parsedUploadUrl;
  try {
    parsedUploadUrl = new URL(initResult.uploadUrl);
  } catch {
    throw new Error('ลิงก์สำหรับอัปโหลดวิดีโอไม่ถูกต้อง');
  }
  if (parsedUploadUrl.protocol !== 'https:') {
    throw new Error('ลิงก์สำหรับอัปโหลดวิดีโอไม่ปลอดภัย');
  }

  const fileId = await uploadBinaryToSessionUri({
    file,
    mimeType,
    uploadUrl: parsedUploadUrl.href,
    signal,
    onLoaded: (loaded) => {
      emitProgress(Math.min(98, (loaded / file.size) * 98));
    }
  });

  const finalizeResponse = await fetch(endpoint.href, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'finalizeResumableUpload',
      data: { fileId }
    })
  });

  if (!finalizeResponse.ok) {
    throw new Error('บันทึกสิทธิ์การดูวิดีโอไม่สำเร็จ กรุณาลองใหม่');
  }

  const finalizeResult = await finalizeResponse.json().catch(() => ({}));
  if (finalizeResult?.status && finalizeResult.status !== 'success') {
    throw new Error('บันทึกสิทธิ์การดูวิดีโอไม่สำเร็จ กรุณาลองใหม่');
  }

  emitProgress(100);

  const previewUrl = `https://drive.google.com/file/d/${fileId}/preview`;
  const viewUrl = `https://drive.google.com/file/d/${fileId}/view`;
  const thumbnailUrl = `https://drive.google.com/thumbnail?id=${fileId}&sz=w800`;

  return {
    fileId,
    fileName: resolvedName,
    mimeType,
    isVideo: true,
    url: previewUrl,
    imageUrl: `https://lh3.googleusercontent.com/d/${fileId}`,
    previewUrl,
    viewUrl,
    thumbnailUrl,
    isProcessing: true
  };
}

/**
 * Uploads a tutorial video directly to Google Drive using Direct Binary Resumable Upload
 * with clean custom/auto renaming and graceful fallback to legacy resumable action.
 */
export async function uploadTutorialVideoResumable({
  file,
  fileName,
  label,
  customBaseName,
  folderId,
  scriptUrl,
  onProgress,
  signal
}) {
  if (!file || typeof file !== 'object') {
    throw new Error('กรุณาเลือกไฟล์วิดีโอ');
  }
  const resolvedMime = resolveMediaMimeType(file.type, file.name);
  if (!resolvedMime.startsWith('video/')) {
    throw new Error('รองรับเฉพาะไฟล์วิดีโอเท่านั้น (เช่น MP4, MOV, WebM)');
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new Error('ไฟล์วิดีโอไม่ถูกต้องหรือมีขนาดเป็น 0 ไบต์');
  }
  if (file.size > MAX_DIRECT_FILE_BYTES) {
    throw new Error('ขนาดไฟล์วิดีโอต้องไม่เกิน 500 MB');
  }

  const resolvedName =
    String(fileName || '').trim() ||
    buildRenamedDriveFileName({
      prefix: 'TUT',
      label: label || '',
      customBaseName: customBaseName || '',
      originalName: file.name || '',
      mimeType: resolvedMime
    });

  try {
    return await uploadFileDirectToDrive({
      file,
      fileName: resolvedName,
      folderId,
      scriptUrl,
      onProgress,
      signal
    });
  } catch (err) {
    if (err?.code === 'LEGACY_APPS_SCRIPT') {
      try {
        return await uploadTutorialVideoLegacyFallback({
          file,
          resolvedName,
          mimeType: resolvedMime,
          folderId,
          scriptUrl,
          onProgress,
          signal
        });
      } catch (legacyErr) {
        if (legacyErr?.name === 'AbortError') {
          throw legacyErr;
        }
        throw new Error(sanitizeUserError(legacyErr, 'อัปโหลดวิดีโอไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'));
      }
    }
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw new Error(sanitizeUserError(err, 'อัปโหลดวิดีโอไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'));
  }
}
