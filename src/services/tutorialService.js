import { supabase } from './supabaseClient.js';
import { db } from './db.js';
import { tutorialFormSchema } from '../schemas/workHubSchema.js';
import { sanitizeUserError } from '../utils/sanitizeUserError.js';
import { broadcastWorkHubSync } from '../utils/workHubBroadcast.js';

export const TUTORIAL_LEGACY_COLUMNS =
  'id,code,title,category,description,steps,banknote_per_unit,material_note,default_unit_rate,unit_label,media_items,is_active,created_by,created_at,updated_at';

export const TUTORIAL_COLUMNS =
  'id,code,title,category,item_type,expense_category,description,steps,banknote_per_unit,material_note,default_unit_rate,unit_label,media_items,is_active,created_by,created_at,updated_at';

const TUTORIALS_SYNC_META_KEY = 'tutorials_delta_sync';
const TUTORIALS_SYNC_TTL_MS = 60 * 1000;
let lastTutorialsMemorySyncAt = 0;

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

function isMissingTutorialColumnError(err) {
  if (!err) return false;
  const msg = `${err.message || ''} ${err.details || ''} ${err.hint || ''}`;
  return (
    err.code === '42703' ||
    err.code === 'PGRST204' ||
    /item_type|expense_category/i.test(msg)
  );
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
    return 'ข้อมูลคู่มือไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง';
  }
  return issues.map((issue) => issue.message).filter(Boolean).join(', ');
}

function sortTutorials(rows = []) {
  return [...rows].sort((a, b) => {
    const aActive = a?.is_active !== false ? 1 : 0;
    const bActive = b?.is_active !== false ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;
    return String(b?.updated_at || b?.created_at || '').localeCompare(
      String(a?.updated_at || a?.created_at || '')
    );
  });
}

function dispatchTutorialsUpdated(detail = {}) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('f2u_tutorials_updated', { detail }));
  }
}

async function advanceTutorialsSyncMeta(timestamp) {
  if (!timestamp || !db?.sync_meta) return;
  const incomingTs = String(timestamp).trim();
  const incomingMs = Date.parse(incomingTs);
  if (Number.isNaN(incomingMs)) return;

  try {
    const meta = await db.sync_meta.get(TUTORIALS_SYNC_META_KEY);
    const currentTs = meta?.value ? String(meta.value) : '';
    const currentMs = currentTs ? Date.parse(currentTs) || 0 : 0;
    if (!currentTs || incomingMs > currentMs || (incomingMs === currentMs && incomingTs > currentTs)) {
      await db.sync_meta.put({ key: TUTORIALS_SYNC_META_KEY, value: incomingTs });
    }
  } catch {
    // Ignore sync_meta update failures
  }
}

/**
 * Applies a Supabase Realtime postgres_changes payload directly to Dexie (0 bytes egress).
 */
export async function applyTutorialRealtimePayload(payload) {
  const eventType = payload?.eventType;
  if ((eventType === 'INSERT' || eventType === 'UPDATE') && payload?.new?.id) {
    if (db?.tutorials) {
      await db.tutorials.put(payload.new).catch(() => {});
    }
    await advanceTutorialsSyncMeta(payload.new.updated_at || payload.new.created_at);
    lastTutorialsMemorySyncAt = Date.now();
    dispatchTutorialsUpdated({
      source: 'realtime',
      localOnly: true,
      action: eventType,
      id: payload.new.id
    });
    broadcastWorkHubSync('tutorials', {
      action: eventType,
      id: payload.new.id,
      localOnly: true
    });
    return true;
  }

  if (eventType === 'DELETE' && payload?.old?.id) {
    if (db?.tutorials) {
      await db.tutorials.delete(payload.old.id).catch(() => {});
    }
    lastTutorialsMemorySyncAt = Date.now();
    dispatchTutorialsUpdated({
      source: 'realtime',
      localOnly: true,
      action: 'DELETE',
      id: payload.old.id
    });
    broadcastWorkHubSync('tutorials', {
      action: 'DELETE',
      id: payload.old.id,
      localOnly: true
    });
    return true;
  }

  return false;
}

/**
 * Loads tutorials from Dexie first, then runs a delta or full reconcile sync from Supabase.
 * Gracefully returns cached/empty array if the tutorials table is not yet provisioned.
 */
export async function loadTutorialsLocalFirst(onUpdate, { force = false, cacheOnly = false } = {}) {
  let cached = [];
  try {
    if (db?.tutorials) {
      cached = sortTutorials(await db.tutorials.toArray());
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

  if (!force && Date.now() - lastTutorialsMemorySyncAt < TUTORIALS_SYNC_TTL_MS && cached.length > 0) {
    return cached;
  }

  let lastSyncAt = '';
  if (!force && db?.sync_meta) {
    try {
      const meta = await db.sync_meta.get(TUTORIALS_SYNC_META_KEY);
      if (meta?.value) lastSyncAt = String(meta.value);
    } catch {
      lastSyncAt = '';
    }
  }

  try {
    const isDeltaSync = !force && Boolean(lastSyncAt);
    const runTutorialsQuery = async (columns) => {
      let query = supabase
        .from('tutorials')
        .select(columns)
        .order('updated_at', { ascending: false });

      if (isDeltaSync) {
        query = query.gt('updated_at', lastSyncAt);
      }

      return query.limit(1000);
    };

    let { data, error } = await runTutorialsQuery(TUTORIAL_COLUMNS);

    if (error && isMissingTutorialColumnError(error)) {
      const fallback = await runTutorialsQuery(TUTORIAL_LEGACY_COLUMNS);
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[tutorialService] sync warning:', error);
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

    if (db?.tutorials) {
      if (isDeltaSync) {
        if (rows.length > 0) {
          await db.tutorials.bulkPut(rows).catch(() => {});
        }
      } else {
        const fetchedIds = new Set(rows.map((r) => r.id));
        await db
          .transaction('rw', db.tutorials, async () => {
            const existing = await db.tutorials.toArray();
            const staleIds = existing.map((r) => r.id).filter((id) => !fetchedIds.has(id));
            if (staleIds.length > 0) {
              await db.tutorials.bulkDelete(staleIds);
            }
            if (rows.length > 0) {
              await db.tutorials.bulkPut(rows);
            }
          })
          .catch(() => {});
      }
    }

    if (db?.sync_meta) {
      await db.sync_meta
        .put({ key: TUTORIALS_SYNC_META_KEY, value: newestUpdatedAt })
        .catch(() => {});
    }

    lastTutorialsMemorySyncAt = Date.now();

    let freshList = sortTutorials(rows);
    if (db?.tutorials) {
      try {
        freshList = sortTutorials(await db.tutorials.toArray());
      } catch {
        freshList = sortTutorials(rows);
      }
    }

    if (typeof onUpdate === 'function') {
      onUpdate(freshList);
    }
    return freshList;
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.warn('[tutorialService] load warning:', err);
    }
    return cached;
  }
}

/**
 * Fetches a single tutorial by ID, checking Dexie first (0 bytes egress) before falling back to Supabase.
 */
export async function getTutorialById(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;

  try {
    if (db?.tutorials) {
      const local = await db.tutorials.get(cleanId);
      if (local) return local;
    }
  } catch {
    // Fall through to remote fetch
  }

  try {
    let { data, error } = await supabase
      .from('tutorials')
      .select(TUTORIAL_COLUMNS)
      .eq('id', cleanId)
      .maybeSingle();

    if (error && isMissingTutorialColumnError(error)) {
      const fallback = await supabase
        .from('tutorials')
        .select(TUTORIAL_LEGACY_COLUMNS)
        .eq('id', cleanId)
        .maybeSingle();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[tutorialService] getTutorialById warning:', error);
      }
      return null;
    }

    if (data && db?.tutorials) {
      await db.tutorials.put(data).catch(() => {});
    }
    return data || null;
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.warn('[tutorialService] getTutorialById error:', err);
    }
    return null;
  }
}

/**
 * Validates and upserts a tutorial into Supabase, updates Dexie, and dispatches `f2u_tutorials_updated`.
 */
export async function saveTutorial(payload) {
  const parsed = tutorialFormSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error(formatZodIssues(parsed.error));
  }

  const valid = parsed.data;
  const nowIso = new Date().toISOString();
  const record = {
    id: payload?.id ? String(payload.id).trim() : makeUuid(),
    code: valid.code || null,
    title: valid.title,
    category: valid.category,
    item_type: valid.item_type || 'work',
    expense_category: valid.expense_category || 'ค่าอุปกรณ์',
    description: valid.description,
    steps: valid.steps.map((step, idx) => ({
      order: step.order || idx + 1,
      title: step.title || '',
      detail: step.detail || '',
      image_url: step.image_url || ''
    })),
    banknote_per_unit: valid.banknote_per_unit ?? null,
    material_note: valid.material_note,
    default_unit_rate: valid.default_unit_rate,
    unit_label: valid.unit_label,
    media_items: valid.media_items,
    is_active: valid.is_active,
    updated_at: nowIso
  };

  if (payload?.created_by) {
    record.created_by = String(payload.created_by).trim();
  }

  try {
    let { data, error } = await supabase
      .from('tutorials')
      .upsert(record, { onConflict: 'id' })
      .select(TUTORIAL_COLUMNS)
      .single();

    if (error && isMissingTutorialColumnError(error)) {
      const legacyRecord = { ...record };
      delete legacyRecord.item_type;
      delete legacyRecord.expense_category;

      const fallback = await supabase
        .from('tutorials')
        .upsert(legacyRecord, { onConflict: 'id' })
        .select(TUTORIAL_LEGACY_COLUMNS)
        .single();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถบันทึกคู่มือได้ กรุณาลองใหม่อีกครั้ง'));
    }

    if (data && db?.tutorials) {
      await db.tutorials.put(data).catch(() => {});
    }
    if (data?.updated_at) {
      await advanceTutorialsSyncMeta(data.updated_at);
    }
    lastTutorialsMemorySyncAt = Date.now();
    const savedId = data?.id || record.id;
    dispatchTutorialsUpdated({ action: 'save', id: savedId, localOnly: true });
    broadcastWorkHubSync('tutorials', { action: 'save', id: savedId, localOnly: true });
    return data;
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถบันทึกคู่มือได้ กรุณาลองใหม่อีกครั้ง'));
  }
}

/**
 * Deletes a tutorial from Supabase and Dexie, then dispatches `f2u_tutorials_updated`.
 */
export async function deleteTutorial(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) {
    throw new Error('ไม่พบรหัสคู่มือที่ต้องการลบ');
  }

  try {
    const { error } = await supabase.from('tutorials').delete().eq('id', cleanId);
    if (error) {
      throw new Error(sanitizeUserError(error, 'ไม่สามารถลบคู่มือได้ กรุณาลองใหม่อีกครั้ง'));
    }

    if (db?.tutorials) {
      await db.tutorials.delete(cleanId).catch(() => {});
    }
    lastTutorialsMemorySyncAt = Date.now();
    dispatchTutorialsUpdated({ action: 'delete', id: cleanId, localOnly: true });
    broadcastWorkHubSync('tutorials', { action: 'delete', id: cleanId, localOnly: true });
    return { ok: true, id: cleanId };
  } catch (err) {
    throw new Error(sanitizeUserError(err, 'ไม่สามารถลบคู่มือได้ กรุณาลองใหม่อีกครั้ง'));
  }
}
