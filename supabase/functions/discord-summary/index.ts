import { corsPreflightResponse, jsonResponse } from '../_shared/cors.ts';
import {
  getSupabaseAdmin,
  getAppPublicUrl,
  verifyBearerRequest,
  getCronSecret,
} from '../_shared/supabaseAdmin.ts';
import { buildDailySummaryEmbed } from '../_shared/discordBuilder.ts';

const SUMMARY_TASK_SELECT = 'id,status,deadline_at,effective_amount,is_voided';
const DISCORD_WEBHOOK_SELECT = 'id,name,webhook_url,events,is_active';

const OVERDUE_ELIGIBLE_STATUSES = new Set([
  'open',
  'assigned',
  'in_progress',
  'pending_review',
  'revision_requested',
]);

export function aggregateDailySummaryStats(rows: any[] = [], nowDate: Date = new Date()) {
  const nowMs = nowDate.getTime();
  let openCount = 0;
  let inProgressCount = 0;
  let pendingReviewCount = 0;
  let rejectedCount = 0;
  let overdueCount = 0;
  let waitingPayoutCount = 0;
  let waitingPayoutSum = 0;

  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || row.is_voided) continue;

    const status = String(row.status || '').trim();
    if (status === 'open') openCount += 1;
    else if (status === 'in_progress') inProgressCount += 1;
    else if (status === 'pending_review') pendingReviewCount += 1;
    else if (status === 'rejected') rejectedCount += 1;
    else if (status === 'waiting_payout') {
      waitingPayoutCount += 1;
      waitingPayoutSum += Number(row.effective_amount || 0) || 0;
    }

    if (row.deadline_at && OVERDUE_ELIGIBLE_STATUSES.has(status)) {
      const deadlineMs = Date.parse(row.deadline_at);
      if (!Number.isNaN(deadlineMs) && deadlineMs < nowMs) {
        overdueCount += 1;
      }
    }
  }

  return {
    openCount,
    inProgressCount,
    pendingReviewCount,
    rejectedCount,
    overdueCount,
    waitingPayoutCount,
    waitingPayoutTotal: Math.round(waitingPayoutSum * 100) / 100,
  };
}

export function createDiscordSummaryHandler(deps: any = {}) {
  const getAdmin = deps.getAdmin || getSupabaseAdmin;
  const fetchImpl = deps.fetchImpl || fetch;
  const getAppUrl = deps.getAppUrl || getAppPublicUrl;
  const getNow = deps.now || (() => new Date());

  return async function discordSummaryHandler(req: Request): Promise<Response> {
    const method = String(req?.method || '').toUpperCase();
    if (method === 'OPTIONS') {
      return corsPreflightResponse();
    }
    if (method !== 'POST') {
      return jsonResponse(
        { ok: false, error: 'Method not allowed' },
        405,
        { Allow: 'POST, OPTIONS' }
      );
    }

    const admin = getAdmin();
    const cronSecret = String(
      deps.cronSecret !== undefined ? deps.cronSecret : getCronSecret() || ''
    ).trim();
    const requestCronSecret = String(req.headers.get('x-cron-secret') || '').trim();

    let actorStaffId: string | null = null;
    if (cronSecret && requestCronSecret === cronSecret) {
      actorStaffId = null;
    } else {
      const auth = await verifyBearerRequest(req, admin);
      if (!auth.ok) {
        return jsonResponse(
          {
            ok: false,
            error: auth.error || 'Unauthorized',
          },
          auth.status || 401
        );
      }

      if (!auth.isAdmin && !auth.canManageTasks) {
        return jsonResponse(
          {
            ok: false,
            error: 'Manager or Admin permission required',
          },
          403
        );
      }
      actorStaffId = auth.staff?.id || null;
    }

    const { data: taskRows, error: tasksError } = await admin
      .from('work_assignments')
      .select(SUMMARY_TASK_SELECT)
      .eq('is_voided', false);

    if (tasksError) {
      return jsonResponse(
        {
          ok: false,
          error: 'Failed to load work assignment summary',
        },
        500
      );
    }

    const stats = aggregateDailySummaryStats(taskRows || [], getNow());
    const appUrl = getAppUrl();
    const embedPayload = buildDailySummaryEmbed(stats, appUrl);

    const { data: webhooks, error: webhooksError } = await admin
      .from('discord_webhooks')
      .select(DISCORD_WEBHOOK_SELECT)
      .eq('is_active', true);

    if (webhooksError) {
      return jsonResponse(
        {
          ok: false,
          error: 'Failed to load Discord webhooks',
        },
        500
      );
    }

    const targets = (Array.isArray(webhooks) ? webhooks : []).filter(
      (wh: any) => wh?.is_active && wh?.webhook_url && wh.events?.daily_summary === true
    );

    let sentCount = 0;
    for (const wh of targets) {
      let ok = false;
      let errMsg = '';
      try {
        const response = await fetchImpl(wh.webhook_url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(embedPayload),
        });
        ok = Boolean(response?.ok);
        if (!ok) {
          errMsg = `Discord summary HTTP ${response?.status || 'unknown'}`;
        }
      } catch {
        errMsg = 'Discord summary network error';
      }

      if (ok) sentCount += 1;

      try {
        await admin.from('notification_logs').insert({
          channel: 'discord',
          recipient_staff_id: actorStaffId,
          event_type: 'daily_summary',
          status: ok ? 'sent' : 'failed',
          error_message: errMsg,
        });
      } catch {
        // Non-blocking audit log
      }
    }

    return jsonResponse(
      {
        ok: true,
        sentCount,
        stats,
      },
      200
    );
  };
}

const denoGlobal = (globalThis as any).Deno;
if (denoGlobal && typeof denoGlobal.serve === 'function') {
  denoGlobal.serve(createDiscordSummaryHandler());
}
