import { supabase } from './supabaseClient.js';
import { db } from './db.js';
import { productFormSchema } from '../schemas/workHubSchema.js';
import { sanitizeUserError } from '../utils/sanitizeUserError.js';
import { broadcastWorkHubSync } from '../utils/workHubBroadcast.js';

export const PRODUCT_COLUMNS =
  'id,code,name,category,description,cover_image_url,cover_drive_file_id,default_sell_price,unit_label,sub_items,is_active,created_by,created_at,updated_at';

const PRODUCTS_SYNC_META_KEY = 'products_delta_sync';
const PRODUCTS_SYNC_TTL_MS = 60 * 1000;
let lastProductsMemorySyncAt = 0;

function makeUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isMissingTableError(err) {
  if (!err) return false;
  const msg = `${err.message || ''} ${err.details || ''} ${err.hint || ''}`.toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function formatZodIssues(error) {
  const issues = error?.issues || error?.errors || [];
  if (!Array.isArray(issues) || issues.length === 0) {
    return 'ข้อมูลสินค้าไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง';
  }
  return issues.map((issue) => issue.message).filter(Boolean).join(', ');
}

function sortProducts(rows = []) {
  return [...rows].sort((a, b) => {
    const aActive = a?.is_active !== false ? 1 : 0;
    const bActive = b?.is_active !== false ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;
    return String(b?.updated_at || b?.created_at || '').localeCompare(
      String(a?.updated_at || a?.created_at || '')
    );
  });
}

function dispatchProductsUpdated(detail = {}) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('f2u_products_updated', { detail }));
  }
}

async function advanceProductsSyncMeta(timestamp) {
  if (!timestamp || !db?.sync_meta) return;
  const incomingTs = String(timestamp).trim();
  const incomingMs = Date.parse(incomingTs);
  if (Number.isNaN(incomingMs)) return;

  try {
    const meta = await db.sync_meta.get(PRODUCTS_SYNC_META_KEY);
    const currentTs = meta?.value ? String(meta.value) : '';
    const currentMs = currentTs ? Date.parse(currentTs) || 0 : 0;
    if (!currentTs || incomingMs > currentMs || (incomingMs === currentMs && incomingTs > currentTs)) {
      await db.sync_meta.put({ key: PRODUCTS_SYNC_META_KEY, value: incomingTs });
    }
  } catch {
    // Ignore sync_meta update failures
  }
}

/**
 * Applies a Supabase Realtime postgres_changes payload directly to Dexie (0 bytes egress).
 */
export async function applyProductRealtimePayload(payload) {
  const eventType = payload?.eventType;
  if ((eventType === 'INSERT' || eventType === 'UPDATE') && payload?.new?.id) {
    if (db?.products) {
      await db.products.put(payload.new).catch(() => {});
    }
    await advanceProductsSyncMeta(payload.new.updated_at || payload.new.created_at);
    lastProductsMemorySyncAt = Date.now();
    dispatchProductsUpdated({
      source: 'realtime',
      localOnly: true,
      action: eventType,
      id: payload.new.id
    });
    broadcastWorkHubSync('products', {
      action: eventType,
      id: payload.new.id,
      localOnly: true
    });
    return true;
  }

  if (eventType === 'DELETE' && payload?.old?.id) {
    if (db?.products) {
      await db.products.delete(payload.old.id).catch(() => {});
    }
    lastProductsMemorySyncAt = Date.now();
    dispatchProductsUpdated({
      source: 'realtime',
      localOnly: true,
      action: 'DELETE',
      id: payload.old.id
    });
    broadcastWorkHubSync('products', {
      action: 'DELETE',
      id: payload.old.id,
      localOnly: true
    });
    return true;
  }

  return false;
}

/**
 * Loads products from Dexie v12 first, then runs a 60s delta sync or full reconcile on `force`.
 * Gracefully returns cached/empty array if the products table is not yet provisioned.
 */
export async function loadProductsLocalFirst(onUpdate, { force = false, cacheOnly = false } = {}) {
  let cached = [];
  try {
    if (db?.products) {
      cached = sortProducts(await db.products.toArray());
    }
  } catch {
    cached = [];
  }

  if (typeof onUpdate === 'function') {
    onUpdate(cached);
  }

  if (cacheOnly) {
    return cached;
  }

  if (!force && Date.now() - lastProductsMemorySyncAt < PRODUCTS_SYNC_TTL_MS && cached.length > 0) {
    return cached;
  }

  let lastSyncAt = '';
  if (!force && db?.sync_meta) {
    try {
      const meta = await db.sync_meta.get(PRODUCTS_SYNC_META_KEY);
      if (meta?.value) lastSyncAt = String(meta.value);
    } catch {
      lastSyncAt = '';
    }
  }

  try {
    const isDeltaSync = !force && Boolean(lastSyncAt);
    let query = supabase
      .from('products')
      .select(PRODUCT_COLUMNS)
      .order('updated_at', { ascending: false });

    if (isDeltaSync) {
      query = query.gt('updated_at', lastSyncAt);
    }

    const { data, error } = await query.limit(1000);

    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[productService] sync warning:', error);
      }
      return cached;
    }

    const rows = Array.isArray(data) ? data : [];

    let newestUpdatedAt = lastSyncAt || '';
    let newestMs = newestUpdatedAt ? Date.parse(newestUpdatedAt) || 0 : 0;
    for (const row of rows) {
      const ts = row?.updated_at || row?.created_at || '';
      if (!ts) continue;
      const ms = Date.parse(ts);
      if (!Number.isNaN(ms) && (ms > newestMs || (ms === newestMs && ts > newestUpdatedAt))) {
        newestMs = ms;
        newestUpdatedAt = ts;
      }
    }
    if (!newestUpdatedAt) {
      newestUpdatedAt = new Date().toISOString();
    }

    if (db?.products) {
      if (isDeltaSync) {
        if (rows.length > 0) {
          await db.products.bulkPut(rows).catch(() => {});
        }
      } else {
        const fetchedIds = new Set(rows.map((r) => r.id));
        await db
          .transaction('rw', db.products, async () => {
            const existing = await db.products.toArray();
            const staleIds = existing.map((r) => r.id).filter((id) => !fetchedIds.has(id));
            if (staleIds.length > 0) {
              await db.products.bulkDelete(staleIds);
            }
            if (rows.length > 0) {
              await db.products.bulkPut(rows);
            }
          })
          .catch(() => {});
      }
    }

    if (db?.sync_meta) {
      await db.sync_meta
        .put({ key: PRODUCTS_SYNC_META_KEY, value: newestUpdatedAt })
        .catch(() => {});
    }

    lastProductsMemorySyncAt = Date.now();

    let freshList = sortProducts(rows);
    if (db?.products) {
      try {
        freshList = sortProducts(await db.products.toArray());
      } catch {
        freshList = sortProducts(rows);
      }
    }

    if (typeof onUpdate === 'function') {
      onUpdate(freshList);
    }
    return freshList;
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.warn('[productService] load warning:', err);
    }
    return cached;
  }
}

/**
 * Fetches a single product by ID from Dexie first before falling back to Supabase.
 */
export async function getProductById(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;

  try {
    if (db?.products) {
      const local = await db.products.get(cleanId);
      if (local) return local;
    }
  } catch {
    // Fall through to remote fetch
  }

  try {
    const { data, error } = await supabase
      .from('products')
      .select(PRODUCT_COLUMNS)
      .eq('id', cleanId)
      .maybeSingle();

    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[productService] getProductById warning:', error);
      }
      return null;
    }

    if (data && db?.products) {
      await db.products.put(data).catch(() => {});
    }
    return data || null;
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.warn('[productService] getProductById error:', err);
    }
    return null;
  }
}

/**
 * Validates and upserts a product into Supabase, updates Dexie, and dispatches `f2u_products_updated`.
 */
export async function saveProduct(payload) {
  const parsed = productFormSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error(formatZodIssues(parsed.error));
  }

  const valid = parsed.data;
  const nowIso = new Date().toISOString();
  const record = {
    id: payload?.id ? String(payload.id).trim() : makeUuid(),
    code: valid.code || null,
    name: valid.name,
    category: valid.category,
    description: valid.description,
    cover_image_url: valid.cover_image_url || '',
    cover_drive_file_id: valid.cover_drive_file_id || '',
    default_sell_price: valid.default_sell_price,
    unit_label: valid.unit_label,
    sub_items: valid.sub_items.map((item) => ({
      id: item.id || makeUuid(),
      tutorial_id: item.tutorial_id ?? null,
      name: item.name,
      item_type: item.item_type || 'work',
      quantity: item.quantity,
      unit_label: item.unit_label || 'ชิ้น',
      unit_cost: item.unit_cost,
      expense_category: item.expense_category || 'ค่าอุปกรณ์',
      banknote_per_unit: item.banknote_per_unit ?? null,
      note: item.note || ''
    })),
    is_active: valid.is_active,
    updated_at: nowIso
  };

  if (payload?.created_by) {
    record.created_by = String(payload.created_by).trim();
  }

  try {
    const { data, error } = await supabase
      .from('products')
      .upsert(record, { onConflict: 'id' })
      .select(PRODUCT_COLUMNS)
      .single();

    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถบันทึกสินค้าได้ กรุณาลองใหม่อีกครั้ง'));
    }

    if (data && db?.products) {
      await db.products.put(data).catch(() => {});
    }
    if (data?.updated_at) {
      await advanceProductsSyncMeta(data.updated_at);
    }
    lastProductsMemorySyncAt = Date.now();
    const savedId = data?.id || record.id;
    dispatchProductsUpdated({ action: 'save', id: savedId, localOnly: true });
    broadcastWorkHubSync('products', { action: 'save', id: savedId, localOnly: true });
    return data;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถบันทึกสินค้าได้ กรุณาลองใหม่อีกครั้ง'));
  }
}

/**
 * Deletes a product from Supabase and Dexie, then dispatches `f2u_products_updated`.
 */
export async function deleteProduct(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) {
    throw new Error('ไม่พบรหัสสินค้าที่ต้องการลบ');
  }

  try {
    const { error } = await supabase.from('products').delete().eq('id', cleanId);
    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถลบสินค้าได้ กรุณาลองใหม่อีกครั้ง'));
    }

    if (db?.products) {
      await db.products.delete(cleanId).catch(() => {});
    }
    lastProductsMemorySyncAt = Date.now();
    dispatchProductsUpdated({ action: 'delete', id: cleanId, localOnly: true });
    broadcastWorkHubSync('products', { action: 'delete', id: cleanId, localOnly: true });
    return { ok: true, id: cleanId };
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถลบสินค้าได้ กรุณาลองใหม่อีกครั้ง'));
  }
}
