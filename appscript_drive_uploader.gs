/**
 * Flower2U — Google Drive Media Uploader (Google Apps Script Web App)
 *
 * รองรับการอัปโหลดและลบไฟล์จากทุกหน้าในแอป Flower2U:
 * - รูปโปรไฟล์พนักงาน (Staff), รูปศิลปิน (Artists), โลโก้ร้าน / รูปงาน / สลิปโอนเงิน (App / Finance), รูปสินค้า (Inventory)
 * - Direct Binary Resumable Upload ทั้งรูปภาพและวิดีโอ (Zero Base64, รองรับการตั้งชื่อไฟล์ใหม่รวมถึงภาษาไทย):
 *   - `createUploadSessions`: สร้าง Resumable Upload Session URL แบบขนาน (UrlFetchApp.fetchAll)
 *   - `finalizeUploads`: ตั้งสิทธิ์สาธารณะแบบขนาน (Drive v3 REST + fallback DriveApp) และคืน imageUrl / previewUrl / viewUrl / thumbnailUrl
 * - รองรับ legacy actions (`uploadAsset`, `deleteFile`, `initResumableUpload`, `finalizeResumableUpload`) อย่างสมบูรณ์
 * - ความปลอดภัย: ไม่ส่งคืน OAuth Token กลับไปยัง Browser เด็ดขาด (คืนเฉพาะ sessionUri / uploadUrl รายไฟล์)
 *
 * Required OAuth Scopes (appsscript.json หรืออนุญาตอัตโนมัติตอน Deploy):
 *   - https://www.googleapis.com/auth/drive (หรือ https://www.googleapis.com/auth/drive.file)
 *   - https://www.googleapis.com/auth/script.external_request (สำหรับ UrlFetchApp)
 *
 * การตั้งค่า Deploy:
 *   Deploy -> New deployment -> Web app
 *   - Execute as: Me
 *   - Who has access: Anyone
 */

function doGet() {
  return createJsonResponse({ status: 'ok', service: 'Flower2U Drive Uploader' });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse({ status: 'error', message: 'Empty request body' });
    }

    var payload = JSON.parse(e.postData.contents);
    var action = payload.action;

    // 1. อัปโหลดรูป / ไฟล์เข้า Google Drive
    if (action === 'uploadAsset') {
      var data = payload.data || {};
      var folderId = String(data.folderId || '').trim();
      var rawFileData = String(data.fileData || '').trim();
      var fileName = String(data.fileName || ('asset_' + Date.now() + '.jpg')).trim();
      var mimeType = String(data.mimeType || 'image/jpeg').trim();

      if (!folderId || !rawFileData) {
        return createJsonResponse({ status: 'error', message: 'Missing folderId or fileData' });
      }

      // รองรับทั้งแบบมี prefix "data:image/...;base64," และแบบ base64 ล้วน
      var base64Body = rawFileData;
      var dataUriMatch = rawFileData.match(/^data:([^;]+);base64,(.*)$/s);
      if (dataUriMatch) {
        if (!data.mimeType) mimeType = dataUriMatch[1];
        base64Body = dataUriMatch[2];
      }

      var folder = DriveApp.getFolderById(folderId);
      var bytes = Utilities.base64Decode(base64Body);
      var blob = Utilities.newBlob(bytes, mimeType, fileName);
      var file = folder.createFile(blob);

      // เปิดสิทธิ์ให้ดูผ่านลิงก์ได้ (เพื่อให้หน้าเว็บโหลดรูปได้)
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

      var fileId = file.getId();
      var directUrl = 'https://lh3.googleusercontent.com/d/' + fileId;

      return createJsonResponse({
        status: 'success',
        fileId: fileId,
        url: directUrl
      });
    }

    // 2. ลบไฟล์ (ย้ายลงถังขยะ Google Drive)
    if (action === 'deleteFile') {
      var targetId = String(payload.id || '').trim();
      if (!targetId) {
        return createJsonResponse({ status: 'error', message: 'Missing file id' });
      }
      DriveApp.getFileById(targetId).setTrashed(true);
      return createJsonResponse({ status: 'success', message: 'File moved to trash' });
    }

    // 3. เริ่มเซสชันอัปโหลดวิดีโอแบบ Resumable ไปยัง Google Drive v3 (คืนเฉพาะ single-file uploadUrl)
    if (action === 'initResumableUpload') {
      var initData = payload.data || {};
      var resFolderId = String(initData.folderId || '').trim();
      var resMimeType = String(initData.mimeType || '').trim();
      var resFileSize = Number(initData.fileSize);
      var resOrigin = String(initData.origin || '').trim();
      var maxVideoBytes = 500 * 1024 * 1024;

      if (!resFolderId || !/^[a-zA-Z0-9_-]+$/.test(resFolderId)) {
        return createJsonResponse({ status: 'error', message: 'Invalid or missing folderId' });
      }
      if (!isAllowedDirectUploadMime(resMimeType)) {
        return createJsonResponse({ status: 'error', message: 'Unsupported MIME type: ' + resMimeType });
      }
      if (!isFinite(resFileSize) || resFileSize <= 0 || resFileSize > maxVideoBytes) {
        return createJsonResponse({ status: 'error', message: 'Invalid fileSize (must be > 0 and <= 500 MB)' });
      }

      // ตรวจสอบว่าโฟลเดอร์ปลายทางมีอยู่จริง
      DriveApp.getFolderById(resFolderId);

      var rawName = String(initData.fileName || '').replace(/[\\\/\r\n\0<>:"|?*]+/g, '_').trim();
      var resFileName = rawName || ('tutorial_video_' + Date.now() + '.mp4');

      var reqHeaders = {
        Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
        'X-Upload-Content-Type': resMimeType,
        'X-Upload-Content-Length': String(Math.floor(resFileSize))
      };
      if (resOrigin && /^https?:\/\/[^\/\s]+$/i.test(resOrigin)) {
        reqHeaders.Origin = resOrigin;
      }

      var resp = UrlFetchApp.fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true',
        {
          method: 'post',
          contentType: 'application/json; charset=UTF-8',
          headers: reqHeaders,
          payload: JSON.stringify({
            name: resFileName,
            parents: [resFolderId],
            mimeType: resMimeType
          }),
          muteHttpExceptions: true
        }
      );

      var statusCode = resp.getResponseCode();
      if (statusCode !== 200 && statusCode !== 201) {
        return createJsonResponse({
          status: 'error',
          message: 'Drive resumable init failed with HTTP ' + statusCode
        });
      }

      var headers = resp.getHeaders() || {};
      var locationUrl = headers['Location'] || headers['location'] || '';
      if (!locationUrl) {
        var headerKeys = Object.keys(headers);
        for (var i = 0; i < headerKeys.length; i++) {
          if (headerKeys[i].toLowerCase() === 'location') {
            locationUrl = headers[headerKeys[i]];
            break;
          }
        }
      }

      if (!locationUrl) {
        return createJsonResponse({ status: 'error', message: 'Missing Location header from Drive API' });
      }

      return createJsonResponse({
        status: 'success',
        uploadUrl: locationUrl
      });
    }

    // 4. ตั้งสิทธิ์การเข้าถึงหลังอัปโหลดวิดีโอแบบ Resumable เสร็จสมบูรณ์
    if (action === 'finalizeResumableUpload') {
      var finalizeData = payload.data || {};
      var rawFinalizeId = finalizeData.fileId !== undefined ? finalizeData.fileId : payload.fileId;
      var finalizeFileId = String(rawFinalizeId || '').trim();

      if (!finalizeFileId || !/^[a-zA-Z0-9_-]+$/.test(finalizeFileId)) {
        return createJsonResponse({ status: 'error', message: 'Invalid or missing fileId' });
      }

      var uploadedFile = DriveApp.getFileById(finalizeFileId);
      uploadedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

      return createJsonResponse({
        status: 'success',
        fileId: finalizeFileId,
        previewUrl: 'https://drive.google.com/file/d/' + finalizeFileId + '/preview',
        viewUrl: 'https://drive.google.com/file/d/' + finalizeFileId + '/view',
        thumbnailUrl: 'https://drive.google.com/thumbnail?id=' + finalizeFileId + '&sz=w800'
      });
    }

    // 5. สร้าง Google Drive Resumable Upload Session แบบขนาน (รองรับทั้งรูปภาพและวิดีโอ, Zero Base64, ไม่ส่งคืน OAuth Token)
    if (action === 'createUploadSessions') {
      return createJsonResponse(handleCreateUploadSessions(payload));
    }

    // 6. ตั้งสิทธิ์สาธารณะหลังอัปโหลดแบบขนาน (Drive v3 REST + fallback DriveApp)
    if (action === 'finalizeUploads') {
      return createJsonResponse(handleFinalizeUploads(payload));
    }

    return createJsonResponse({ status: 'error', message: 'Unknown action: ' + action });
  } catch (err) {
    return createJsonResponse({ status: 'error', message: err.toString() });
  }
}

/**
 * ดึง Google Drive Folder ID จาก URL หรือ ID ดิบ
 */
function extractFolderId(urlOrId) {
  var str = String(urlOrId || '').trim();
  if (!str) return '';
  var folderMatch = str.match(/\/folders\/([-\w]{10,})/);
  if (folderMatch) return folderMatch[1];
  var queryMatch = str.match(/[?&]id=([-\w]{10,})/);
  if (queryMatch) return queryMatch[1];
  if (/^[-\w]{10,}$/.test(str)) return str;
  return '';
}

/**
 * อ่านค่า Header แบบไม่สนตัวพิมพ์เล็ก-ใหญ่ (รองรับทั้ง getAllHeaders และ getHeaders รวมถึงค่าแบบ Array)
 */
function getHeaderCaseInsensitive(headersObj, targetName) {
  if (!headersObj || !targetName) return '';
  var lowerTarget = String(targetName).toLowerCase();
  var keys = Object.keys(headersObj);
  for (var i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === lowerTarget) {
      var val = headersObj[keys[i]];
      return Array.isArray(val) ? String(val[0] || '') : String(val || '');
    }
  }
  return '';
}

/**
 * แปลข้อความ Error จาก Google Drive API เป็นภาษาไทยที่เข้าใจง่าย
 */
function translateDriveUploadSessionError(statusCode, bodyText) {
  var rawMessage = '';
  var reason = '';
  try {
    var parsed = JSON.parse(bodyText || '{}');
    if (parsed && parsed.error) {
      rawMessage = parsed.error.message || '';
      if (Array.isArray(parsed.error.errors) && parsed.error.errors.length > 0) {
        reason = parsed.error.errors[0].reason || '';
      }
    }
  } catch (e) {}

  var combined = (reason + ' ' + rawMessage + ' ' + (bodyText || '')).toLowerCase();
  if (combined.indexOf('storagequotaexceeded') !== -1 || combined.indexOf('quota') !== -1) {
    return 'พื้นที่ Google Drive ของบัญชีที่ Deploy Apps Script เต็มแล้ว';
  }
  if (statusCode === 403 || statusCode === 404 || combined.indexOf('notfound') !== -1 || combined.indexOf('insufficient') !== -1) {
    return 'ไม่มีสิทธิ์เข้าถึงหรือหาโฟลเดอร์ปลายทางไม่พบ';
  }
  if (statusCode === 401) {
    return 'สิทธิ์ OAuth ของ Apps Script หมดอายุหรือไม่ครบ (กรุณาเปิดสิทธิ์ Drive ใหม่ใน Apps Script)';
  }
  if (rawMessage) {
    return 'Google Drive แจ้งข้อผิดพลาด (' + statusCode + '): ' + rawMessage;
  }
  return 'ไม่สามารถสร้าง Upload Session ได้ (HTTP ' + statusCode + ')';
}

/**
 * ทำความสะอาดชื่อไฟล์สำหรับ Google Drive (ลบอักขระต้องห้าม, ยุบช่องว่างซ้ำ, คงภาษาไทย/Unicode และนามสกุลไฟล์)
 */
function sanitizeDriveFileName(rawName, fallbackName) {
  var cleaned = String(rawName || '')
    .replace(/[\\\/\r\n\0<>:"|?*]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || /^\.+$/.test(cleaned)) {
    return String(fallbackName || ('file_' + Date.now())).trim();
  }
  return cleaned;
}

/**
 * ตรวจสอบ MIME Type ที่อนุญาตสำหรับการอัปโหลดตรง (ปฏิเสธสคริปต์/ไฟล์ปฏิบัติการ เช่น text/html, application/javascript)
 */
function isAllowedDirectUploadMime(mimeType) {
  var normalized = String(mimeType || '').split(';')[0].trim().toLowerCase();
  if (!normalized) return false;
  return (
    normalized.indexOf('image/') === 0 ||
    normalized.indexOf('video/') === 0 ||
    normalized.indexOf('audio/') === 0 ||
    normalized === 'application/pdf' ||
    normalized === 'application/octet-stream'
  );
}

/**
 * สร้าง Google Drive Resumable Upload Session URL แบบขนานผ่าน UrlFetchApp.fetchAll
 */
function handleCreateUploadSessions(payload) {
  var files = (payload && Array.isArray(payload.files))
    ? payload.files
    : (payload && payload.data && Array.isArray(payload.data.files) ? payload.data.files : []);

  if (!files || files.length === 0) {
    return {
      status: 'error',
      success: false,
      message: 'ไม่มีรายการไฟล์สำหรับสร้าง Upload Session',
      sessions: []
    };
  }

  var rawOrigin = String((payload && payload.origin) || (payload && payload.data && payload.data.origin) || '').trim();
  var validOrigin = (rawOrigin && /^https?:\/\/[^\/\s]+$/i.test(rawOrigin)) ? rawOrigin : '';
  var token = ScriptApp.getOAuthToken();
  var createEndpoint = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true';
  var maxFileBytes = 500 * 1024 * 1024;

  var results = new Array(files.length);
  var fetchRequests = [];
  var fetchMeta = [];

  for (var i = 0; i < files.length; i++) {
    var item = files[i] || {};
    var clientId = String(item.clientId || ('file_' + i));
    var cleanFolderId = extractFolderId(item.folderId || item.folderUrl || '');
    var cleanName = sanitizeDriveFileName(item.fileName, 'file_' + Date.now());
    var mimeType = String(item.mimeType || 'application/octet-stream').trim() || 'application/octet-stream';
    var fileSize = Number(item.fileSize);

    if (!cleanFolderId) {
      results[i] = {
        clientId: clientId,
        success: false,
        sessionUri: '',
        fileName: cleanName,
        corsOriginEchoed: '',
        error: 'ไม่พบ Folder ID ปลายทางที่ถูกต้อง'
      };
      continue;
    }

    if (!cleanName) {
      results[i] = {
        clientId: clientId,
        success: false,
        sessionUri: '',
        fileName: '',
        corsOriginEchoed: '',
        error: 'ชื่อไฟล์ว่างเปล่า'
      };
      continue;
    }

    if (!isAllowedDirectUploadMime(mimeType)) {
      results[i] = {
        clientId: clientId,
        success: false,
        sessionUri: '',
        fileName: cleanName,
        corsOriginEchoed: '',
        error: 'ไม่รองรับประเภทไฟล์นี้ (' + mimeType + ')'
      };
      continue;
    }

    if (!isFinite(fileSize) || fileSize <= 0 || fileSize > maxFileBytes) {
      results[i] = {
        clientId: clientId,
        success: false,
        sessionUri: '',
        fileName: cleanName,
        corsOriginEchoed: '',
        error: 'ขนาดไฟล์ไม่ถูกต้อง (ต้องมากกว่า 0 และไม่เกิน 500 MB)'
      };
      continue;
    }

    var reqHeaders = {
      Authorization: 'Bearer ' + token,
      'X-Upload-Content-Type': mimeType,
      'X-Upload-Content-Length': String(Math.floor(fileSize))
    };
    if (validOrigin) {
      reqHeaders.Origin = validOrigin;
    }

    fetchRequests.push({
      url: createEndpoint,
      method: 'post',
      contentType: 'application/json; charset=UTF-8',
      headers: reqHeaders,
      payload: JSON.stringify({
        name: cleanName,
        parents: [cleanFolderId],
        mimeType: mimeType
      }),
      muteHttpExceptions: true
    });
    fetchMeta.push({ index: i, clientId: clientId, fileName: cleanName });
  }

  if (fetchRequests.length > 0) {
    var responses = UrlFetchApp.fetchAll(fetchRequests);
    for (var r = 0; r < responses.length; r++) {
      var meta = fetchMeta[r];
      var res = responses[r];
      var statusCode = res.getResponseCode();
      var resHeaders = res.getAllHeaders ? res.getAllHeaders() : res.getHeaders();
      var sessionUri = getHeaderCaseInsensitive(resHeaders, 'location');
      var corsOriginEchoed = getHeaderCaseInsensitive(resHeaders, 'access-control-allow-origin');

      if (statusCode >= 200 && statusCode < 300 && sessionUri) {
        results[meta.index] = {
          clientId: meta.clientId,
          success: true,
          sessionUri: sessionUri,
          fileName: meta.fileName,
          corsOriginEchoed: corsOriginEchoed,
          error: ''
        };
      } else {
        var bodyText = res.getContentText ? res.getContentText() : '';
        results[meta.index] = {
          clientId: meta.clientId,
          success: false,
          sessionUri: '',
          fileName: meta.fileName,
          corsOriginEchoed: corsOriginEchoed,
          error: translateDriveUploadSessionError(statusCode, bodyText)
        };
      }
    }
  }

  return {
    status: 'success',
    success: true,
    sessions: results
  };
}

/**
 * ตั้งสิทธิ์สาธารณะ (Anyone with link: Viewer) แบบขนานผ่าน UrlFetchApp.fetchAll
 * พร้อม fallback ไปยัง DriveApp หาก Drive v3 REST API ส่งสถานะไม่สำเร็จ
 */
function handleFinalizeUploads(payload) {
  var rawFileIds = [];
  if (payload && Array.isArray(payload.fileIds)) {
    rawFileIds = payload.fileIds;
  } else if (payload && payload.data && Array.isArray(payload.data.fileIds)) {
    rawFileIds = payload.data.fileIds;
  } else if (payload && payload.fileId) {
    rawFileIds = [payload.fileId];
  } else if (payload && payload.data && payload.data.fileId) {
    rawFileIds = [payload.data.fileId];
  }

  if (!rawFileIds || rawFileIds.length === 0) {
    return {
      status: 'error',
      success: false,
      message: 'ไม่มีรายการ fileIds สำหรับตั้งสิทธิ์ไฟล์',
      files: []
    };
  }

  var token = ScriptApp.getOAuthToken();
  var out = new Array(rawFileIds.length);
  var permRequests = [];
  var permMeta = [];

  for (var i = 0; i < rawFileIds.length; i++) {
    var fid = String(rawFileIds[i] || '').trim();
    if (!fid || !/^[a-zA-Z0-9_-]{10,}$/.test(fid)) {
      out[i] = {
        fileId: fid,
        success: false,
        imageUrl: '',
        previewUrl: '',
        viewUrl: '',
        thumbnailUrl: '',
        error: 'Invalid or missing fileId'
      };
      continue;
    }

    permRequests.push({
      url: 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fid) + '/permissions?supportsAllDrives=true',
      method: 'post',
      contentType: 'application/json; charset=UTF-8',
      headers: {
        Authorization: 'Bearer ' + token
      },
      payload: JSON.stringify({
        role: 'reader',
        type: 'anyone'
      }),
      muteHttpExceptions: true
    });
    permMeta.push({ index: i, fileId: fid });
  }

  if (permRequests.length > 0) {
    var responses = UrlFetchApp.fetchAll(permRequests);
    for (var r = 0; r < responses.length; r++) {
      var meta = permMeta[r];
      var fidItem = meta.fileId;
      var res = responses[r];
      var statusCode = res.getResponseCode();
      var ok = statusCode >= 200 && statusCode < 300;
      var errMsg = '';

      if (!ok) {
        try {
          DriveApp.getFileById(fidItem).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          ok = true;
        } catch (fallbackErr) {
          var bodyText = res.getContentText ? res.getContentText() : '';
          errMsg = fallbackErr ? fallbackErr.toString() : translateDriveUploadSessionError(statusCode, bodyText);
        }
      }

      if (ok) {
        out[meta.index] = {
          fileId: fidItem,
          success: true,
          imageUrl: 'https://lh3.googleusercontent.com/d/' + fidItem,
          previewUrl: 'https://drive.google.com/file/d/' + fidItem + '/preview',
          viewUrl: 'https://drive.google.com/file/d/' + fidItem + '/view',
          thumbnailUrl: 'https://drive.google.com/thumbnail?id=' + fidItem + '&sz=w800',
          error: ''
        };
      } else {
        out[meta.index] = {
          fileId: fidItem,
          success: false,
          imageUrl: '',
          previewUrl: '',
          viewUrl: '',
          thumbnailUrl: '',
          error: errMsg || ('Permission update failed with HTTP ' + statusCode)
        };
      }
    }
  }

  return {
    status: 'success',
    success: true,
    files: out
  };
}

function createJsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
