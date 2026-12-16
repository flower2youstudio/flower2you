import { db } from './db.js';
import { getActiveClient } from './supabaseClient.js';
import {
  sanitizeRemoteImageUrl,
  fetchProjectDetailOnDemand
} from './syncService.js';
import {
  loadWarehouseUnits,
  createIssue,
  subscribeWarehouseInventoryDocuments,
  generateIdempotencyKey
} from './warehouseService.js';
import { resolveWarehousePerson } from './productionService.js';
import { uploadTutorialImageToDrive } from '../utils/tutorialMedia.js';

const CHECKLIST_BROADCAST_CHANNEL = 'flower2u_global_sync';
const CHECKLIST_REALTIME_TOPIC = 'flower2u_checklist_sync';
const CHECKLIST_WINDOW_EVENT = 'f2u:checklist-sync';
const CHECKLIST_UPDATED_EVENT = 'CHECKLIST_UPDATED';

let checklistBroadcastChannel = null;
const checklistChannelSubscribers = new Set();
let sharedRealtimeChannel = null;
const checklistRealtimeSubscribers = new Set();

function getChecklistBroadcastChannel() {
  if (checklistBroadcastChannel) return checklistBroadcastChannel;
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    const ch = new BroadcastChannel(CHECKLIST_BROADCAST_CHANNEL);
    ch.onmessage = (event) => {
      const msg = event?.data;
      const isChecklistMsg =
        msg === CHECKLIST_UPDATED_EVENT ||
        (msg && typeof msg === 'object' && msg.type === CHECKLIST_UPDATED_EVENT);
      if (!isChecklistMsg) return;
      const normalized =
        typeof msg === 'string'
          ? { type: CHECKLIST_UPDATED_EVENT, source: 'broadcast_channel' }
          : { ...msg, source: 'broadcast_channel' };
      for (const listener of checklistChannelSubscribers) {
        try {
          listener(normalized);
        } catch (_) {}
      }
    };
    checklistBroadcastChannel = ch;
    return ch;
  } catch (_) {
    return null;
  }
}

function broadcastChecklistUpdated(meta = {}) {
  const payload = {
    type: CHECKLIST_UPDATED_EVENT,
    timestamp: Date.now(),
    ...meta
  };

  try {
    const bc = getChecklistBroadcastChannel();
    if (bc) {
      bc.postMessage(payload);
    }
  } catch (_) {}

  try {
    if (
      typeof window !== 'undefined' &&
      typeof window.dispatchEvent === 'function' &&
      typeof CustomEvent !== 'undefined'
    ) {
      window.dispatchEvent(
        new CustomEvent(CHECKLIST_WINDOW_EVENT, { detail: payload })
      );
    }
  } catch (_) {}

  try {
    const client = getActiveClient();
    if (client && typeof client.channel === 'function') {
      const ch = sharedRealtimeChannel || client.channel(CHECKLIST_REALTIME_TOPIC);
      if (typeof ch?.send === 'function') {
        ch.send({
          type: 'broadcast',
          event: CHECKLIST_UPDATED_EVENT,
          payload
        }).catch(() => {});
      }
    }
  } catch (_) {}
}

// =============================================================================
// PURE HELPERS (Unit-testable without network / IndexedDB)
// =============================================================================

function isItemReadyFlag(item) {
  if (!item) return false;
  if (typeof item.status === 'string') {
    return item.status.trim().toLowerCase() === 'ready';
  }
  return Boolean(item.is_checked);
}

function deriveReadinessStatus(summary) {
  if (!summary || summary.totalMain <= 0) return 'pending';
  if (summary.missingMain === 0) return 'ready';
  if (summary.readyMain > 0 || summary.progressPct > 0) return 'in_progress';
  return 'pending';
}

/**
 * Compute readiness summary across active checklist items.
 * - Each top-level item has equal weight (1.0).
 * - A top-level item with sub-items contributes (readyChildren / totalChildren)
 *   to overall progressPct so checking any sub-item updates the % immediately,
 *   and is marked fully ready (readyMain) iff ALL active children are ready.
 */
export function computeChecklistSummary(items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      totalMain: 0,
      readyMain: 0,
      missingMain: 0,
      progressPct: 0
    };
  }

  const activeItems = items.filter((item) => item && !item.is_deleted);
  const childrenByParent = new Map();

  for (const item of activeItems) {
    if (item.parent_id) {
      const list = childrenByParent.get(item.parent_id);
      if (list) list.push(item);
      else childrenByParent.set(item.parent_id, [item]);
    }
  }

  const topLevelItems = activeItems.filter((item) => !item.parent_id);
  const totalMain = topLevelItems.length;
  let readyMain = 0;
  let completedUnits = 0;

  for (const mainItem of topLevelItems) {
    const children = childrenByParent.get(mainItem.id);
    if (children && children.length > 0) {
      const readyChildren = children.filter((child) => isItemReadyFlag(child)).length;
      completedUnits += readyChildren / children.length;
      if (readyChildren === children.length) readyMain += 1;
    } else if (isItemReadyFlag(mainItem)) {
      completedUnits += 1;
      readyMain += 1;
    }
  }

  const missingMain = Math.max(0, totalMain - readyMain);
  let progressPct = 0;
  if (totalMain > 0) {
    if (missingMain === 0) {
      progressPct = 100;
    } else if (completedUnits > 0) {
      progressPct = Math.min(99, Math.max(1, Math.round((completedUnits / totalMain) * 100)));
    }
  }

  return {
    totalMain,
    readyMain,
    missingMain,
    progressPct
  };
}

/**
 * Pure 2-way Parent <-> Sub cascade toggle helper.
 * - Toggling a parent cascades immediately to all its descendants.
 * - Toggling a child recomputes its parent (and ancestors) automatically.
 */
export function applyLocalToggleCascade(items = [], lineId, isReady, actorName = '') {
  if (!Array.isArray(items)) return [];
  const target = items.find((item) => item && item.id === lineId);
  if (!target) return items.map((item) => (item ? { ...item } : item));

  const nextReady = Boolean(isReady);
  const nowIso = new Date().toISOString();
  const cleanActor = typeof actorName === 'string' ? actorName.trim() : '';

  const withReadyState = (item, ready) => ({
    ...item,
    status: ready ? 'ready' : 'todo',
    is_checked: ready,
    checked_by: ready ? cleanActor || item.checked_by || null : null,
    checked_at: ready ? nowIso : null,
    updated_at: nowIso
  });

  // Collect all descendants if toggling a parent
  const descendantIds = new Set();
  const queue = [target.id];
  while (queue.length > 0) {
    const currentId = queue.shift();
    for (const candidate of items) {
      if (
        candidate &&
        !candidate.is_deleted &&
        candidate.parent_id === currentId &&
        !descendantIds.has(candidate.id)
      ) {
        descendantIds.add(candidate.id);
        queue.push(candidate.id);
      }
    }
  }

  let updated = items.map((item) => {
    if (!item) return item;
    if (item.id === target.id || descendantIds.has(item.id)) {
      return withReadyState(item, nextReady);
    }
    return { ...item };
  });

  // Bubble up parent readiness when toggling a child
  let parentId = target.parent_id || null;
  const visitedParents = new Set();
  while (parentId && !visitedParents.has(parentId)) {
    visitedParents.add(parentId);
    const siblings = updated.filter(
      (item) => item && !item.is_deleted && item.parent_id === parentId
    );
    const parentIndex = updated.findIndex((item) => item && item.id === parentId);
    if (parentIndex === -1) break;

    const allChildrenReady =
      siblings.length > 0 && siblings.every((child) => isItemReadyFlag(child));
    const currentParent = updated[parentIndex];
    updated[parentIndex] = withReadyState(currentParent, allChildrenReady);
    parentId = currentParent.parent_id || null;
  }

  return updated;
}

/**
 * Compute banknote sub-item bill allocation vs parent banknote requirement.
 */
export function computeBanknoteSubAllocation(parentItem, subItems = []) {
  const totalBills = Math.max(
    0,
    Number(
      parentItem?.required_qty ??
        parentItem?.quantity ??
        parentItem?.total_bills ??
        0
    ) || 0
  );

  const children = Array.isArray(subItems)
    ? subItems.filter((item) => {
        if (!item || item.is_deleted) return false;
        if (parentItem?.id && item.id === parentItem.id) return false;
        if (parentItem?.id && Object.prototype.hasOwnProperty.call(item, 'parent_id')) {
          return item.parent_id === parentItem.id;
        }
        return true;
      })
    : [];

  let allocatedBills = 0;
  let readySubCount = 0;

  for (const child of children) {
    const qty = Math.max(
      0,
      Number(child.required_qty ?? child.quantity ?? child.bill_count ?? 0) || 0
    );
    allocatedBills += qty;
    if (isItemReadyFlag(child)) {
      readySubCount += 1;
    }
  }

  const remainingBills = totalBills - allocatedBills;
  const isExact = allocatedBills === totalBills;
  const isOver = allocatedBills > totalBills;
  const totalSubCount = children.length;

  return {
    totalBills,
    allocatedBills,
    remainingBills,
    isExact,
    isOver,
    readySubCount,
    totalSubCount
  };
}

// =============================================================================
// INTERNAL SANITIZATION & NORMALIZATION HELPERS
// =============================================================================

function sanitizeItemImageUrls(urls) {
  if (!Array.isArray(urls)) return [];
  const seen = new Set();
  const clean = [];
  for (const entry of urls) {
    const sanitized = sanitizeRemoteImageUrl(entry);
    if (sanitized && !seen.has(sanitized)) {
      seen.add(sanitized);
      clean.push(sanitized);
    }
  }
  return clean;
}

function normalizeChecklistDocRow(raw = {}, computedSummary = null) {
  if (!raw || typeof raw !== 'object') return null;
  const { items: _items, lines: _lines, ...rest } = raw;

  const totalMain =
    computedSummary?.totalMain ??
    Number(raw.total_main_items ?? raw.total_items ?? 0);
  const readyMain =
    computedSummary?.readyMain ??
    Number(raw.ready_main_items ?? raw.ready_items ?? 0);
  const missingMain =
    computedSummary?.missingMain ??
    Number(raw.missing_main_items ?? Math.max(0, totalMain - readyMain));
  const progressPct =
    computedSummary?.progressPct ??
    Number(
      raw.progress_pct ??
        (totalMain > 0 ? Math.round((readyMain / totalMain) * 100) : 0)
    );
  const readinessStatus =
    computedSummary
      ? deriveReadinessStatus(computedSummary)
      : raw.readiness_status ||
        deriveReadinessStatus({ totalMain, readyMain, missingMain, progressPct });

  return {
    ...rest,
    id: raw.id,
    doc_number: raw.doc_number || '',
    project_id: raw.project_id ?? null,
    version: Number(raw.version) || 1,
    total_main_items: totalMain,
    ready_main_items: readyMain,
    missing_main_items: missingMain,
    progress_pct: progressPct,
    readiness_status: readinessStatus,
    updated_at: raw.updated_at || raw.created_at || new Date().toISOString()
  };
}

function normalizeChecklistItemRow(raw = {}, fallbackDocumentId = null, fallbackProjectId = null) {
  if (!raw || typeof raw !== 'object') return null;
  const isReady = isItemReadyFlag(raw);
  const cleanUrls = sanitizeItemImageUrls(
    Array.isArray(raw.image_urls) ? raw.image_urls : raw.metadata?.image_urls
  );
  const cleanSingleUrl = sanitizeRemoteImageUrl(raw.image_url);
  const rawDenom = raw.denomination ?? raw.metadata?.denomination;

  return {
    ...raw,
    id: raw.id,
    document_id: raw.document_id || fallbackDocumentId || null,
    project_id: raw.project_id ?? fallbackProjectId ?? null,
    parent_id: raw.parent_id ?? null,
    section: raw.section || raw.metadata?.section || 'production',
    status: raw.status || (isReady ? 'ready' : 'todo'),
    is_checked: isReady,
    sort_order: Number(raw.sort_order ?? raw.metadata?.sort_order ?? 0) || 0,
    denomination: rawDenom != null && Number(rawDenom) > 0 ? Number(rawDenom) : null,
    unit_code: raw.unit_code || raw.metadata?.unit_code || null,
    image_urls: cleanUrls,
    ...(raw.image_url !== undefined ? { image_url: cleanSingleUrl || null } : {}),
    updated_at: raw.updated_at || raw.created_at || new Date().toISOString()
  };
}

function sortDocumentsDesc(docs = []) {
  return [...docs].sort((a, b) => {
    const aTime = new Date(a?.updated_at || a?.created_at || 0).getTime();
    const bTime = new Date(b?.updated_at || b?.created_at || 0).getTime();
    return bTime - aTime;
  });
}

function sortChecklistItems(items = []) {
  return [...items].sort((a, b) => {
    const orderDiff = (Number(a?.sort_order) || 0) - (Number(b?.sort_order) || 0);
    if (orderDiff !== 0) return orderDiff;
    const aTime = new Date(a?.created_at || 0).getTime();
    const bTime = new Date(b?.created_at || 0).getTime();
    return aTime - bTime;
  });
}

function isMissingRpcError(error) {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`.toLowerCase();
  return (
    code === '42883' ||
    code === 'PGRST202' ||
    msg.includes('could not find the function') ||
    (msg.includes('function') && msg.includes('does not exist'))
  );
}

function toFriendlyChecklistError(error, fallbackMessage) {
  const rawMessage = typeof error === 'string' ? error : error?.message || '';
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('version') ||
    lower.includes('conflict') ||
    lower.includes('stale')
  ) {
    return new Error(
      'ข้อมูลเอกสารมีการแก้ไขจากอุปกรณ์อื่น กรุณารีเฟรชแล้วลองใหม่อีกครั้ง'
    );
  }

  if (
    lower.includes('unauthorized') ||
    lower.includes('permission') ||
    lower.includes('forbidden') ||
    lower.includes('authentication') ||
    lower.includes('row-level security')
  ) {
    return new Error('คุณไม่มีสิทธิ์ดำเนินการในรายการนี้ กรุณาตรวจสอบสิทธิ์ผู้ใช้งาน');
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('offline') ||
    lower.includes('unavailable')
  ) {
    return new Error(
      'ไม่สามารถเชื่อมต่อระบบได้ในขณะนี้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่'
    );
  }

  if (String(error?.code || '') === '23505' || lower.includes('duplicate key')) {
    return new Error('รหัสงาน/เช็กลิสต์นี้ถูกใช้งานแล้ว กรุณาใช้รหัสอื่น');
  }

  const containsTechnicalTokens =
    /(pgrst|postgres|sql|supabase|schema cache|rpc|relation|column|constraint|42p01|42883|23505|jwt)/i.test(
      rawMessage
    );
  const containsThai = /[\u0E00-\u0E7F]/.test(rawMessage);

  if (containsThai && !containsTechnicalTokens) {
    return new Error(rawMessage.trim());
  }

  return new Error(fallbackMessage);
}

function extractDetailFromRpcResponse(data, fallbackDocumentId = null) {
  if (!data || typeof data !== 'object') {
    return { rawDoc: null, rawItems: [] };
  }
  const rawDoc =
    data.document ||
    data.header ||
    (data.id || data.document_id ? data : null);
  const rawItems = Array.isArray(data.items)
    ? data.items
    : Array.isArray(data.lines)
      ? data.lines
      : [];

  if (rawDoc && !rawDoc.id && (rawDoc.document_id || fallbackDocumentId)) {
    return {
      rawDoc: { ...rawDoc, id: rawDoc.document_id || fallbackDocumentId },
      rawItems
    };
  }
  return { rawDoc, rawItems };
}

function stripFinancialFieldsFromPreview(preview) {
  if (!preview || typeof preview !== 'object') return preview;
  const forbidden = new Set([
    'wage',
    'delivery_fee',
    'deposit_amount',
    'total_revenue',
    'total_expenses',
    'net_profit',
    'customer_support_total',
    'price',
    'unitPrice',
    'unit_price',
    'unit_cost',
    'cost',
    'total_cost',
    'final_price',
    'markup_percent',
    'profit',
    'margin',
    'slips',
    'payment_status',
    'payment_date',
    'expenses'
  ]);

  const cleanObject = (val) => {
    if (Array.isArray(val)) return val.map(cleanObject);
    if (!val || typeof val !== 'object') return val;
    const out = {};
    for (const [key, value] of Object.entries(val)) {
      if (forbidden.has(key)) continue;
      out[key] = cleanObject(value);
    }
    return out;
  };

  return cleanObject(preview);
}

// =============================================================================
// LOCAL-FIRST INDEXEDDB + SUPABASE SYNC FUNCTIONS
// =============================================================================

/**
 * Load all checklist document headers (0ms IndexedDB first, then authoritative Supabase sync).
 */
export async function loadChecklistDocumentsLocalFirst(
  onUpdate,
  { force = false, onMeta } = {}
) {
  let cached = [];
  try {
    const localRows = await db.checklist_documents.toArray();
    cached = sortDocumentsDesc(localRows);
    if (typeof onUpdate === 'function') {
      onUpdate(cached);
    }
  } catch (err) {
    console.warn('Checklist local cache read failed:', err);
  }

  const client = getActiveClient();
  if (!client) return cached;

  try {
    const { data, error } = await client.rpc('checklist_list_documents', {
      p_limit: 100,
      p_offset: 0
    });
    if (error) {
      throw toFriendlyChecklistError(
        error,
        'ไม่สามารถโหลดรายการเช็กลิสต์ได้ กรุณาลองใหม่อีกครั้ง'
      );
    }

    const rawList = Array.isArray(data)
      ? data
      : Array.isArray(data?.documents)
        ? data.documents
        : Array.isArray(data?.items)
          ? data.items
          : [];

    const fresh = sortDocumentsDesc(
      rawList
        .map((row) => normalizeChecklistDocRow(row))
        .filter((row) => row && row.id)
    );

    const hasMore =
      data && typeof data === 'object' && typeof data.has_more === 'boolean'
        ? data.has_more
        : fresh.length >= 100;
    const totalCount =
      data && typeof data === 'object' && data.total_count != null
        ? Number(data.total_count)
        : fresh.length;

    await db.transaction('rw', db.checklist_documents, async () => {
      await db.checklist_documents.clear();
      if (fresh.length > 0) {
        await db.checklist_documents.bulkPut(fresh);
      }
    });

    if (typeof onMeta === 'function') {
      onMeta({ total_count: totalCount, has_more: hasMore });
    }
    if (typeof onUpdate === 'function') {
      onUpdate(fresh);
    }
    return fresh;
  } catch (err) {
    if (force || cached.length === 0) {
      throw toFriendlyChecklistError(
        err,
        'ไม่สามารถโหลดรายการเช็กลิสต์ได้ กรุณาลองใหม่อีกครั้ง'
      );
    }
    console.warn('Checklist remote refresh failed, keeping cached list:', err);
    return cached;
  }
}

/**
 * Load a paginated slice of checklist document headers from Supabase and upsert into IndexedDB.
 */
export async function loadChecklistDocumentsPage({ limit = 20, offset = 0 } = {}) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 20));
  const safeOffset = Math.max(0, Number(offset) || 0);

  const client = getActiveClient();
  if (!client) {
    return {
      documents: [],
      total_count: 0,
      has_more: false,
      limit: safeLimit,
      offset: safeOffset
    };
  }

  const { data, error } = await client.rpc('checklist_list_documents', {
    p_limit: safeLimit,
    p_offset: safeOffset
  });

  if (error) {
    throw toFriendlyChecklistError(
      error,
      'ไม่สามารถโหลดรายการเช็กลิสต์เพิ่มเติมได้ กรุณาลองใหม่อีกครั้ง'
    );
  }

  const rawList = Array.isArray(data)
    ? data
    : Array.isArray(data?.documents)
      ? data.documents
      : Array.isArray(data?.items)
        ? data.items
        : [];

  const documents = sortDocumentsDesc(
    rawList
      .map((row) => normalizeChecklistDocRow(row))
      .filter((row) => row && row.id)
  );

  if (documents.length > 0) {
    try {
      await db.checklist_documents.bulkPut(documents);
    } catch (err) {
      console.warn('Checklist page cache upsert failed:', err);
    }
  }

  const totalCount =
    data && typeof data === 'object' && data.total_count != null
      ? Number(data.total_count)
      : safeOffset + documents.length;

  const hasMore =
    data && typeof data === 'object' && typeof data.has_more === 'boolean'
      ? data.has_more
      : documents.length >= safeLimit;

  return {
    documents,
    total_count: totalCount,
    has_more: hasMore,
    limit: safeLimit,
    offset: safeOffset
  };
}

/**
 * Load single checklist document detail & lines (0ms IndexedDB first, then authoritative Supabase sync).
 */
export async function loadChecklistDetailLocalFirst(
  documentId,
  onUpdate,
  { force = false } = {}
) {
  if (!documentId) return null;

  let cachedPayload = null;
  try {
    const [cachedDoc, cachedItemsRaw] = await Promise.all([
      db.checklist_documents.get(documentId),
      db.project_checklist_items
        .where('document_id')
        .equals(documentId)
        .toArray()
    ]);

    const cachedItems = sortChecklistItems(cachedItemsRaw);
    if (cachedDoc || cachedItems.length > 0) {
      cachedPayload = {
        document: cachedDoc || null,
        items: cachedItems,
        summary: computeChecklistSummary(cachedItems),
        fromCache: true
      };
      if (typeof onUpdate === 'function') {
        onUpdate(cachedPayload);
      }
    }
  } catch (err) {
    console.warn('Checklist detail local cache read failed:', err);
  }

  const client = getActiveClient();
  if (!client) return cachedPayload;

  try {
    const { data, error } = await client.rpc('checklist_get_document_detail', {
      p_document_id: documentId
    });
    if (error) {
      throw toFriendlyChecklistError(
        error,
        'ไม่สามารถโหลดรายละเอียดเช็กลิสต์ได้ กรุณาลองใหม่อีกครั้ง'
      );
    }

    if (!data) {
      await db.transaction(
        'rw',
        db.checklist_documents,
        db.project_checklist_items,
        async () => {
          await db.checklist_documents.delete(documentId);
          await db.project_checklist_items
            .where('document_id')
            .equals(documentId)
            .delete();
        }
      );
      if (typeof onUpdate === 'function') {
        onUpdate(null);
      }
      return null;
    }

    const { rawDoc, rawItems } = extractDetailFromRpcResponse(data, documentId);
    const freshItems = sortChecklistItems(
      rawItems
        .map((item) =>
          normalizeChecklistItemRow(
            item,
            documentId,
            rawDoc?.project_id ?? null
          )
        )
        .filter((item) => item && item.id)
    );

    const summary = computeChecklistSummary(freshItems);
    const headerSummary = rawDoc
      ? normalizeChecklistDocRow({ ...rawDoc, id: rawDoc.id || documentId }, summary)
      : null;

    await db.transaction(
      'rw',
      db.checklist_documents,
      db.project_checklist_items,
      async () => {
        if (headerSummary?.id) {
          await db.checklist_documents.put(headerSummary);
        }
        await db.project_checklist_items
          .where('document_id')
          .equals(documentId)
          .delete();
        if (freshItems.length > 0) {
          await db.project_checklist_items.bulkPut(freshItems);
        }
      }
    );

    const serverPayload = {
      ...(data && typeof data === 'object' ? data : {}),
      document: headerSummary,
      items: freshItems,
      summary,
      fromCache: false
    };

    if (typeof onUpdate === 'function') {
      onUpdate(serverPayload);
    }
    return serverPayload;
  } catch (err) {
    if (force || !cachedPayload) {
      throw toFriendlyChecklistError(
        err,
        'ไม่สามารถโหลดรายละเอียดเช็กลิสต์ได้ กรุณาลองใหม่อีกครั้ง'
      );
    }
    console.warn('Checklist detail remote refresh failed, keeping cache:', err);
    return cachedPayload;
  }
}

/**
 * Load non-financial project preview for importing into a checklist.
 * Strictly strips all financial fields even in dev fallback mode.
 */
export async function loadProjectImportPreview(projectId) {
  if (!projectId) return null;

  const client = getActiveClient();
  if (client) {
    const { data, error } = await client.rpc(
      'checklist_get_project_import_preview',
      { p_project_id: projectId }
    );
    if (!error && data) {
      return stripFinancialFieldsFromPreview(data);
    }
    if (error && !isMissingRpcError(error)) {
      throw toFriendlyChecklistError(
        error,
        'ไม่สามารถดึงข้อมูลโปรเจกต์เพื่อนำเข้าได้ กรุณาลองใหม่'
      );
    }
  }

  // Safe dev fallback when RPC is not yet available: strictly strip all financial fields
  let project = null;
  try {
    project = await fetchProjectDetailOnDemand(projectId);
  } catch (_) {}
  if (!project) {
    try {
      project = await db.projects.get(projectId);
    } catch (_) {}
  }
  if (!project) return null;

  const rawImages = Array.isArray(project.images)
    ? project.images
    : project.image
      ? [project.image]
      : [];
  const referenceImages = sanitizeItemImageUrls(rawImages);

  const quotationItems = (
    Array.isArray(project.quotationItems) ? project.quotationItems : []
  )
    .filter((q) => q && !q.is_voided && !q.isVoided)
    .map((q, idx) => ({
      id: q.id || `q-${idx}`,
      category: q.category || '',
      detail: q.detail || '',
      quantity: Math.max(1, Number(q.quantity) || 1),
      sort_order: idx
    }));

  const denomTotals = new Map();
  (Array.isArray(project.customerSupport) ? project.customerSupport : []).forEach((cs) => {
    const denom = Number(cs?.denomination) || 0;
    const qty = Number(cs?.quantity) || 0;
    if (denom > 0 && qty > 0) {
      denomTotals.set(denom, (denomTotals.get(denom) || 0) + qty);
    }
  });
  const supportBanknotes = Array.from(denomTotals.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([denomination, total_qty], idx) => ({
      id: `cs-${denomination}`,
      denomination,
      total_qty,
      quantity: total_qty,
      sort_order: idx
    }));

  return {
    project: {
      id: project.id,
      name: project.name || '',
      category: project.category || '',
      artist_name: project.artist_name || project.artist || '',
      customer_name: project.customer_name || project.customerName || '',
      recipient_name: project.recipient_name || project.recipientName || '',
      location_name: project.location_name || project.location || '',
      map_link: project.map_link || project.mapLink || '',
      project_datetime: project.project_datetime || project.date || '',
      delivery_date_display: project.delivery_date_display || project.deliveryDate || '',
      note: project.note || '',
      primary_image_url: referenceImages[0] || null,
      images: referenceImages
    },
    reference_images: referenceImages,
    quotation_items: quotationItems,
    quotation_specs: { backdrop_items: [], floral_items: [] },
    support_banknotes: supportBanknotes,
    banknote_requirements: supportBanknotes
  };
}

/**
 * Create or update a checklist document atomically with strict remote URL sanitization.
 */
export async function saveChecklistDocumentSync(
  payload,
  { idempotencyKey } = {}
) {
  const client = getActiveClient();
  if (!client) {
    throw new Error('ไม่สามารถเชื่อมต่อระบบได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง');
  }

  const rawItems = Array.isArray(payload?.items)
    ? payload.items
    : Array.isArray(payload?.lines)
      ? payload.lines
      : [];

  const sanitizedItems = rawItems.map((item, idx) => {
    const cleanUrls = sanitizeItemImageUrls(
      Array.isArray(item?.image_urls) ? item.image_urls : item?.metadata?.image_urls
    );
    const cleanSingle =
      item?.image_url !== undefined
        ? sanitizeRemoteImageUrl(item.image_url) || null
        : undefined;
    const mergedMeta = {
      ...(item?.metadata && typeof item.metadata === 'object' ? item.metadata : {}),
      image_urls: cleanUrls
    };

    return {
      ...item,
      sort_order: item?.sort_order ?? idx,
      image_urls: cleanUrls,
      metadata: mergedMeta,
      ...(cleanSingle !== undefined ? { image_url: cleanSingle } : {})
    };
  });

  const sanitizedPayload = {
    ...payload,
    ...(payload?.reference_images !== undefined
      ? { reference_images: sanitizeItemImageUrls(payload.reference_images) }
      : {}),
    ...(payload?.image_urls !== undefined
      ? { image_urls: sanitizeItemImageUrls(payload.image_urls) }
      : {}),
    ...(payload?.lines !== undefined && payload?.items === undefined
      ? { lines: sanitizedItems }
      : { items: sanitizedItems })
  };

  const key = idempotencyKey || generateIdempotencyKey();

  const { data, error } = await client.rpc('checklist_save_document', {
    p_payload: sanitizedPayload,
    p_idempotency_key: key
  });

  if (error) {
    throw toFriendlyChecklistError(
      error,
      'ไม่สามารถบันทึกเช็กลิสต์ได้ กรุณาลองใหม่อีกครั้ง'
    );
  }

  const { rawDoc, rawItems: serverRawItems } = extractDetailFromRpcResponse(
    data,
    payload?.id || payload?.document_id || null
  );

  const savedDocId =
    rawDoc?.id || data?.document_id || data?.id || payload?.id || null;

  // If server returned only document id without items, hydrate from sanitized items
  const effectiveRawItems =
    serverRawItems.length > 0 || rawItems.length === 0
      ? serverRawItems
      : sanitizedItems;

  const freshItems = sortChecklistItems(
    effectiveRawItems
      .map((item) =>
        normalizeChecklistItemRow(
          item,
          savedDocId,
          rawDoc?.project_id ?? payload?.project_id ?? null
        )
      )
      .filter((item) => item && item.id)
  );

  const summary = computeChecklistSummary(freshItems);
  const headerSummary = savedDocId
    ? normalizeChecklistDocRow(
        {
          ...(rawDoc || payload || {}),
          id: savedDocId,
          version: Number(rawDoc?.version ?? data?.version ?? payload?.version ?? 1)
        },
        summary
      )
    : null;

  if (savedDocId) {
    await db.transaction(
      'rw',
      db.checklist_documents,
      db.project_checklist_items,
      async () => {
        if (headerSummary?.id) {
          await db.checklist_documents.put(headerSummary);
        }
        await db.project_checklist_items
          .where('document_id')
          .equals(savedDocId)
          .delete();
        if (freshItems.length > 0) {
          await db.project_checklist_items.bulkPut(freshItems);
        }
      }
    );
  }

  broadcastChecklistUpdated({
    action: 'save',
    documentId: savedDocId
  });

  return {
    ...(data && typeof data === 'object' ? data : {}),
    document: headerSummary,
    items: freshItems,
    summary
  };
}

/**
 * Optimistic 0ms Local-First item ready toggle with 2-way Parent <-> Sub cascade and clean rollback.
 */
export async function toggleChecklistItemReadySync(
  documentId,
  lineId,
  isReady,
  { actorName = '' } = {}
) {
  if (!documentId || !lineId) {
    throw new Error('ข้อมูลรายการไม่ครบถ้วน กรุณาลองใหม่อีกครั้ง');
  }

  const prevDoc = (await db.checklist_documents.get(documentId)) || null;
  const prevItems = sortChecklistItems(
    await db.project_checklist_items
      .where('document_id')
      .equals(documentId)
      .toArray()
  );

  const optimisticItems = applyLocalToggleCascade(
    prevItems,
    lineId,
    isReady,
    actorName
  );
  const optimisticSummary = computeChecklistSummary(optimisticItems);
  const optimisticDoc = prevDoc
    ? normalizeChecklistDocRow(
        {
          ...prevDoc,
          updated_at: new Date().toISOString()
        },
        optimisticSummary
      )
    : null;

  // 1. Optimistic 0ms write to IndexedDB
  await db.transaction(
    'rw',
    db.checklist_documents,
    db.project_checklist_items,
    async () => {
      if (optimisticDoc?.id) {
        await db.checklist_documents.put(optimisticDoc);
      }
      if (optimisticItems.length > 0) {
        await db.project_checklist_items.bulkPut(optimisticItems);
      }
    }
  );

  broadcastChecklistUpdated({
    action: 'toggle_optimistic',
    documentId,
    lineId,
    isReady: Boolean(isReady)
  });

  const client = getActiveClient();
  if (!client) {
    await rollbackChecklistToggle(documentId, prevDoc, prevItems);
    throw new Error('ไม่สามารถเชื่อมต่อระบบได้ในขณะนี้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
  }

  try {
    const { data, error } = await client.rpc('checklist_toggle_ready', {
      p_line_id: lineId,
      p_is_ready: Boolean(isReady)
    });

    if (error) {
      throw error;
    }

    // Merge server-confirmed version and updated lines into IndexedDB
    const serverUpdatedLines = Array.isArray(data?.updated_lines)
      ? data.updated_lines
      : Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.lines)
          ? data.lines
          : [data?.line, data?.parent_line].filter(Boolean);

    const serverPatchMap = new Map();
    for (const rawLine of serverUpdatedLines) {
      if (!rawLine || typeof rawLine !== 'object' || !rawLine.id) continue;
      const readyFlag = isItemReadyFlag(rawLine);
      serverPatchMap.set(rawLine.id, {
        status: rawLine.status || (readyFlag ? 'ready' : 'todo'),
        is_checked: readyFlag,
        ...(rawLine.metadata && typeof rawLine.metadata === 'object'
          ? { metadata: rawLine.metadata }
          : {}),
        ...(rawLine.updated_at ? { updated_at: rawLine.updated_at } : {})
      });
    }

    // Re-read latest IndexedDB rows inside transaction so concurrent rapid toggles on other lines never get overwritten
    let mergedItems = [];
    let mergedSummary = null;
    let mergedDoc = null;

    await db.transaction(
      'rw',
      db.checklist_documents,
      db.project_checklist_items,
      async () => {
        const latestItems = sortChecklistItems(
          await db.project_checklist_items
            .where('document_id')
            .equals(documentId)
            .toArray()
        );
        const baseItems = latestItems.length > 0 ? latestItems : optimisticItems;

        mergedItems = sortChecklistItems(
          baseItems.map((item) => {
            const patch = serverPatchMap.get(item.id);
            if (!patch) return item;
            return {
              ...item,
              status: patch.status,
              is_checked: patch.is_checked,
              ...(patch.updated_at ? { updated_at: patch.updated_at } : {}),
              metadata: patch.metadata
                ? { ...(item.metadata || {}), ...patch.metadata }
                : item.metadata
            };
          })
        );
        mergedSummary = computeChecklistSummary(mergedItems);

        const latestDoc = (await db.checklist_documents.get(documentId)) || optimisticDoc;
        const serverDocPatch =
          data?.document && typeof data.document === 'object' ? data.document : {};
        const serverVersion =
          serverDocPatch.version ??
          data?.version ??
          data?.document_version ??
          latestDoc?.version;

        mergedDoc =
          latestDoc || serverDocPatch.id
            ? normalizeChecklistDocRow(
                {
                  ...(latestDoc || {}),
                  ...serverDocPatch,
                  id: documentId,
                  ...(serverVersion !== undefined
                    ? { version: Number(serverVersion) || 1 }
                    : {})
                },
                mergedSummary
              )
            : null;

        if (mergedDoc?.id) {
          await db.checklist_documents.put(mergedDoc);
        }
        if (mergedItems.length > 0) {
          await db.project_checklist_items.bulkPut(mergedItems);
        }
      }
    );

    broadcastChecklistUpdated({
      action: 'toggle_confirmed',
      documentId,
      lineId,
      isReady: Boolean(isReady)
    });

    return {
      document: mergedDoc,
      items: mergedItems,
      summary: mergedSummary,
      serverData: data
    };
  } catch (err) {
    await rollbackChecklistToggle(documentId, prevDoc, prevItems);
    throw toFriendlyChecklistError(
      err,
      'ไม่สามารถอัปเดตสถานะรายการได้ กรุณาลองใหม่อีกครั้ง'
    );
  }
}

async function rollbackChecklistToggle(documentId, prevDoc, prevItems) {
  try {
    await db.transaction(
      'rw',
      db.checklist_documents,
      db.project_checklist_items,
      async () => {
        if (prevDoc?.id) {
          await db.checklist_documents.put(prevDoc);
        }
        await db.project_checklist_items
          .where('document_id')
          .equals(documentId)
          .delete();
        if (Array.isArray(prevItems) && prevItems.length > 0) {
          await db.project_checklist_items.bulkPut(prevItems);
        }
      }
    );
  } catch (rollbackErr) {
    console.warn('Checklist optimistic rollback failed:', rollbackErr);
  }

  broadcastChecklistUpdated({
    action: 'rollback',
    documentId
  });
}

/**
 * Delete a checklist document on Supabase and purge both header and lines from IndexedDB.
 */
export async function deleteChecklistDocumentSync(documentId) {
  if (!documentId) {
    throw new Error('ไม่พบรหัสเอกสารเช็กลิสต์ที่ต้องการลบ');
  }

  const client = getActiveClient();
  if (!client) {
    throw new Error('ไม่สามารถเชื่อมต่อระบบได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง');
  }

  const { data, error } = await client.rpc('checklist_delete_document', {
    p_document_id: documentId
  });

  if (error) {
    throw toFriendlyChecklistError(
      error,
      'ไม่สามารถลบเช็กลิสต์ได้ กรุณาลองใหม่อีกครั้ง'
    );
  }

  await db.transaction(
    'rw',
    db.checklist_documents,
    db.project_checklist_items,
    async () => {
      await db.checklist_documents.delete(documentId);
      await db.project_checklist_items
        .where('document_id')
        .equals(documentId)
        .delete();
    }
  );

  broadcastChecklistUpdated({
    action: 'delete',
    documentId
  });

  return {
    success: true,
    documentId,
    serverData: data
  };
}

// =============================================================================
// WAREHOUSE TOOL QR SCAN & BORROW INTEGRATION
// =============================================================================

/**
 * Scan a serialized tool unit code and borrow it directly into the project or standalone checklist.
 */
export async function scanAndBorrowToolForChecklist({
  documentId,
  docNumber = '',
  checklistTitle = '',
  projectId = null,
  unitCode,
  userProfile = {}
}) {
  const cleanCode = String(unitCode || '').trim();
  if (!cleanCode) {
    throw new Error('กรุณาสแกนหรือกรอกรหัสอุปกรณ์ก่อนดำเนินการ');
  }

  let unitRes;
  try {
    unitRes = await loadWarehouseUnits({ unit_code: cleanCode, limit: 1 });
  } catch (err) {
    throw toFriendlyChecklistError(
      err,
      'ไม่สามารถตรวจสอบรหัสอุปกรณ์ในคลังพัสดุได้ กรุณาลองใหม่'
    );
  }

  const unit = Array.isArray(unitRes?.units) ? unitRes.units[0] : null;
  if (!unit) {
    throw new Error('ไม่พบรหัสอุปกรณ์นี้ในระบบคลังพัสดุ');
  }

  const unitStatus = String(unit.status || '').trim().toUpperCase();

  if (unitStatus === 'BORROWED') {
    if (projectId && unit.project_id === projectId) {
      return {
        status: 'already_in_project',
        unit
      };
    }
    throw new Error(
      'อุปกรณ์นี้ถูกยืมอยู่แล้ว (โดย ' +
        (unit.borrowed_by || 'ผู้อื่น') +
        (unit.project_id ? ' • งาน ' + unit.project_id : '') +
        ')'
    );
  }

  if (unitStatus !== 'AVAILABLE') {
    throw new Error(
      'อุปกรณ์นี้ไม่อยู่ในสถานะพร้อมยืม (' + (unit.status || 'ไม่ทราบสถานะ') + ')'
    );
  }

  // Resolve borrower automatically from userProfile (graceful fallback)
  let recipientId = null;
  let recipientName =
    userProfile?.name ||
    userProfile?.full_name ||
    userProfile?.username ||
    'พนักงาน';

  const staffKeys = [];
  if (userProfile?.staffCode) staffKeys.push(`staff:${userProfile.staffCode}`);
  if (
    userProfile?.id &&
    String(userProfile.id) !== String(userProfile.staffCode || '')
  ) {
    staffKeys.push(`staff:${userProfile.id}`);
  }

  for (const personKey of staffKeys) {
    try {
      const resolved = await resolveWarehousePerson({ personKey });
      if (resolved) {
        recipientId = resolved.recipient_id || null;
        recipientName = resolved.name || recipientName;
        break;
      }
    } catch (_) {
      // Try next key or gracefully fall back
    }
  }

  const cleanTitle = String(checklistTitle || docNumber || '').trim();
  let result;
  try {
    if (projectId) {
      result = await createIssue({
        issueType: 'PRODUCTION_ISSUE',
        projectId,
        recipientId,
        recipientName,
        toolUnits: [unit.unit_code],
        notes: 'ยืมผ่านเช็กลิสต์: ' + cleanTitle
      });
    } else {
      result = await createIssue({
        issueType: 'FIELD_ISSUE',
        projectIds: [],
        roundCode:
          docNumber || 'CHK-' + String(documentId || '').slice(0, 6),
        roundTitle: cleanTitle || 'เช็กลิสต์ทั่วไป',
        recipientId,
        recipientName,
        toolUnits: [unit.unit_code],
        notes: 'ยืมผ่านเช็กลิสต์ทั่วไป: ' + cleanTitle
      });
    }
  } catch (err) {
    throw toFriendlyChecklistError(
      err,
      'ไม่สามารถบันทึกการยืมอุปกรณ์ได้ กรุณาลองใหม่อีกครั้ง'
    );
  }

  broadcastChecklistUpdated({
    action: 'tool_borrowed',
    documentId,
    projectId,
    unitCode: unit.unit_code
  });

  return {
    status: 'borrowed',
    unit,
    borrowerName: recipientName,
    result
  };
}

// =============================================================================
// GOOGLE DRIVE PHOTO UPLOAD & SILENT CLEANUP (NEVER BASE64 IN SUPABASE)
// =============================================================================

/**
 * Upload checklist photo directly to Google Drive as raw binary (ZERO Base64 / ZERO Canvas compression).
 * Strictly returns `{ url, fileId }` with a remote Drive URL — NEVER returns base64.
 */
export async function uploadChecklistPhotoToDrive(file, folderId, scriptUrl) {
  const cleanFolderId = String(folderId || '').trim();
  if (!cleanFolderId || !/^[\w-]+$/.test(cleanFolderId)) {
    throw new Error('กรุณาตั้งค่าโฟลเดอร์จัดเก็บรูปภาพในหน้าตั้งค่าก่อน');
  }

  let endpoint;
  try {
    endpoint = new URL(scriptUrl);
  } catch {
    throw new Error('ยังไม่ได้ตั้งค่าระบบอัปโหลดรูปภาพ Google Drive');
  }

  if (
    endpoint.protocol !== 'https:' ||
    endpoint.hostname !== 'script.google.com' ||
    !endpoint.pathname.endsWith('/exec')
  ) {
    throw new Error('ลิงก์ระบบอัปโหลดรูปภาพ Google Drive ไม่ถูกต้อง');
  }

  try {
    const uploaded = await uploadTutorialImageToDrive(
      file,
      cleanFolderId,
      endpoint.href,
      'checklist',
      {
        entityId: 'checklist',
        itemId: generateIdempotencyKey()
      }
    );

    const safeUrl = sanitizeRemoteImageUrl(uploaded?.url);
    if (!safeUrl) {
      throw new Error('ระบบไม่ได้รับลิงก์รูปภาพที่ใช้งานได้ กรุณาลองใหม่อีกครั้ง');
    }

    return {
      url: safeUrl,
      fileId: uploaded.fileId || null
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('การอัปโหลดรูปภาพใช้เวลานานเกินกำหนด กรุณาลองใหม่');
    }
    throw toFriendlyChecklistError(
      err,
      'อัปโหลดรูปภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
    );
  }
}

/**
 * Silently delete a photo file from Google Drive.
 * IMPORTANT: Call ONLY for photos uploaded inside Checklist — NEVER for project album images.
 */
export function deleteChecklistDrivePhotoSilently(fileId, scriptUrl) {
  const cleanFileId = String(fileId || '').trim();
  if (!cleanFileId || !/^[\w-]+$/.test(cleanFileId) || !scriptUrl) {
    return;
  }

  let endpoint;
  try {
    endpoint = new URL(scriptUrl);
  } catch {
    return;
  }

  if (
    endpoint.protocol !== 'https:' ||
    endpoint.hostname !== 'script.google.com' ||
    !endpoint.pathname.endsWith('/exec')
  ) {
    return;
  }

  fetch(endpoint.href, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'deleteFile', id: cleanFileId })
  }).catch(() => {});
}

// =============================================================================
// REALTIME SUBSCRIPTION (Cross-Tab + Cross-Device + Warehouse Returns)
// =============================================================================

/**
 * Subscribe to live checklist updates across tabs, across devices, and warehouse tool return/borrow events.
 */
export function subscribeChecklistRealtime(onUpdate) {
  if (typeof onUpdate !== 'function') return () => {};

  const safeNotify = (event) => {
    try {
      onUpdate(event);
    } catch (err) {
      console.error('Error in subscribeChecklistRealtime callback:', err);
    }
  };

  // 1. Cross-tab BroadcastChannel('flower2u_global_sync')
  getChecklistBroadcastChannel();
  checklistChannelSubscribers.add(safeNotify);

  // 2. Same-tab CustomEvent listener
  const handleWindowEvent = (event) => {
    if (event?.detail) {
      safeNotify({ ...event.detail, source: 'window' });
    }
  };
  if (
    typeof window !== 'undefined' &&
    typeof window.addEventListener === 'function'
  ) {
    window.addEventListener(CHECKLIST_WINDOW_EVENT, handleWindowEvent);
  }

  // 3. Warehouse inventory_documents realtime (e.g. tool returned at Inventory live-refreshes Checklist)
  const unsubscribeWarehouse = subscribeWarehouseInventoryDocuments(() => {
    safeNotify({
      type: 'WAREHOUSE_INVENTORY_UPDATED',
      source: 'warehouse_realtime',
      timestamp: Date.now()
    });
  });

  // 4. Cross-device Supabase Realtime broadcast (ref-counted shared channel)
  checklistRealtimeSubscribers.add(safeNotify);
  const client = getActiveClient();
  if (!sharedRealtimeChannel && client && typeof client.channel === 'function') {
    try {
      sharedRealtimeChannel = client
        .channel(CHECKLIST_REALTIME_TOPIC)
        .on('broadcast', { event: CHECKLIST_UPDATED_EVENT }, ({ payload }) => {
          const eventPayload = {
            ...(payload && typeof payload === 'object' ? payload : {}),
            type: CHECKLIST_UPDATED_EVENT,
            source: 'supabase_realtime'
          };
          for (const listener of checklistRealtimeSubscribers) {
            listener(eventPayload);
          }
        })
        .subscribe();
    } catch (_) {
      sharedRealtimeChannel = null;
    }
  }

  return () => {
    checklistChannelSubscribers.delete(safeNotify);
    checklistRealtimeSubscribers.delete(safeNotify);
    if (
      typeof window !== 'undefined' &&
      typeof window.removeEventListener === 'function'
    ) {
      window.removeEventListener(CHECKLIST_WINDOW_EVENT, handleWindowEvent);
    }
    try {
      unsubscribeWarehouse();
    } catch (_) {}
    if (checklistRealtimeSubscribers.size === 0 && sharedRealtimeChannel && client) {
      const chToRemove = sharedRealtimeChannel;
      sharedRealtimeChannel = null;
      try {
        if (typeof client.removeChannel === 'function') {
          client.removeChannel(chToRemove);
        } else if (typeof chToRemove.unsubscribe === 'function') {
          chToRemove.unsubscribe();
        }
      } catch (_) {}
    }
  };
}
