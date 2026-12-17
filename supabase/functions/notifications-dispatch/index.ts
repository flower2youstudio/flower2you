import { corsPreflightResponse, jsonResponse } from '../_shared/cors.ts';
import {
  getSupabaseAdmin,
  getAppPublicUrl,
  verifyBearerRequest,
} from '../_shared/supabaseAdmin.ts';
import {
  attachQuickReply,
  buildOpenTaskFlex,
  buildAssignedTaskFlex,
  buildRevisionFlex,
  buildPaidFlex,
} from '../_shared/lineFlexBuilder.ts';
import {
  buildTaskEventEmbed,
  buildQuotaWarningEmbed,
} from '../_shared/discordBuilder.ts';

const LINE_PUSH_ENDPOINT = 'https://api.line.me/v2/bot/message/push';
const LINE_QUOTA_ENDPOINT = 'https://api.line.me/v2/bot/message/quota';
const LINE_QUOTA_CONSUMPTION_ENDPOINT = 'https://api.line.me/v2/bot/message/quota/consumption';

const SUPPORTED_EVENTS = new Set([
  'new_assigned',
  'new_open',
  'revision_requested',
  'waiting_payout',
  'paid',
  'claimed',
  'accepted',
  'rejected',
  'submitted',
  'test_line',
  'test_discord',
  'sync_line_quota',
]);

const LINE_PUSH_EVENT_TYPES = new Set([
  'new_assigned',
  'new_open',
  'revision_requested',
  'waiting_payout',
  'paid',
]);

const LINE_BOT_SELECT =
  'id,name,line_official_id,channel_access_token,routing_mode,linked_staff_id,push_events,monthly_push_count,monthly_push_month,monthly_push_limit,is_active';

const STAFF_BINDING_SELECT =
  'id,staff_id,bot_id,line_user_id,line_display_name,is_active';

const TASK_SELECT =
  'id,task_code,project_id,tutorial_id,title,description,assignee_staff_id,assigned_date,deadline_at,quantity,unit_label,unit_rate,total_amount,effective_amount,status,revision_note,rejection_reason,submission_note,is_voided';

const STAFF_SUMMARY_SELECT = 'id,full_name,nickname,username';

const DISCORD_WEBHOOK_SELECT = 'id,name,webhook_url,events,is_active';

async function parseJsonBody(req: Request): Promise<Record<string, any>> {
  if (typeof req.text === 'function') {
    const raw = await req.text();
    if (!raw || !raw.trim()) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  }
  if (typeof req.json === 'function') {
    const parsed = await req.json();
    return parsed && typeof parsed === 'object' ? parsed : {};
  }
  return {};
}

function getCurrentYearMonth(nowDate: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(nowDate);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    if (year && month) {
      return `${year}-${month}`;
    }
  } catch {
    // Fallback below
  }
  return nowDate.toISOString().slice(0, 7);
}

function getStaffDisplayName(staff: any): string {
  if (!staff) return '';
  return String(staff.nickname || staff.full_name || staff.username || '').trim();
}

function mapDiscordEventKey(eventType: string): string {
  if (eventType === 'new_assigned' || eventType === 'new_open') {
    return 'created';
  }
  return eventType;
}

function buildLineEventMessage(eventType: string, task: any, appUrl: string) {
  switch (eventType) {
    case 'new_open':
      return attachQuickReply(buildOpenTaskFlex(task, appUrl));
    case 'new_assigned':
      return attachQuickReply(buildAssignedTaskFlex(task, appUrl));
    case 'revision_requested':
      return attachQuickReply(buildRevisionFlex(task, appUrl));
    case 'paid':
      return attachQuickReply(buildPaidFlex(task));
    case 'waiting_payout':
      return attachQuickReply({
        type: 'text',
        text: `✅ งาน "${task?.title || 'งานของคุณ'}" ตรวจผ่านแล้ว สถานะรอโอนค่าตอบแทนค่ะ`,
      });
    default:
      return null;
  }
}

async function sendLinePush({
  fetchImpl,
  channelAccessToken,
  to,
  messages,
}: {
  fetchImpl: typeof fetch;
  channelAccessToken: string;
  to: string;
  messages: any;
}) {
  if (!channelAccessToken || !to) {
    return { ok: false, error: 'Missing LINE push target or bot credentials' };
  }

  try {
    const response = await fetchImpl(LINE_PUSH_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${channelAccessToken}`,
      },
      body: JSON.stringify({
        to,
        messages: Array.isArray(messages) ? messages : [messages],
      }),
    });

    if (!response?.ok) {
      const rawText =
        typeof response?.text === 'function' ? await response.text().catch(() => '') : '';
      const snippet = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 160);
      return {
        ok: false,
        error: `LINE push failed with HTTP ${response?.status || 'unknown'}${snippet ? `: ${snippet}` : ''}`,
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'LINE push network error' };
  }
}

async function fetchLiveLineQuota({
  fetchImpl,
  channelAccessToken,
}: {
  fetchImpl: typeof fetch;
  channelAccessToken: string;
}): Promise<{
  ok: boolean;
  used?: number;
  limit?: number | null;
  quotaType?: 'limited' | 'none';
  remaining?: number | null;
}> {
  if (!channelAccessToken) {
    return { ok: false };
  }

  try {
    const headers = { Authorization: `Bearer ${channelAccessToken}` };
    const [quotaRes, consumptionRes] = await Promise.all([
      fetchImpl(LINE_QUOTA_ENDPOINT, { method: 'GET', headers }),
      fetchImpl(LINE_QUOTA_CONSUMPTION_ENDPOINT, { method: 'GET', headers }),
    ]);

    const quotaJson =
      quotaRes && typeof quotaRes.json === 'function'
        ? await quotaRes.json().catch(() => null)
        : null;
    const consumptionJson =
      consumptionRes && typeof consumptionRes.json === 'function'
        ? await consumptionRes.json().catch(() => null)
        : null;

    if (
      !consumptionRes?.ok ||
      typeof consumptionJson?.totalUsage !== 'number' ||
      !Number.isFinite(consumptionJson.totalUsage) ||
      consumptionJson.totalUsage < 0
    ) {
      return { ok: false };
    }

    const used = Math.max(0, Math.floor(consumptionJson.totalUsage));
    const quotaType: 'limited' | 'none' =
      quotaRes?.ok && quotaJson?.type === 'none' ? 'none' : 'limited';
    const limit =
      quotaType === 'limited' &&
      quotaRes?.ok &&
      typeof quotaJson?.value === 'number' &&
      Number.isFinite(quotaJson.value) &&
      quotaJson.value > 0
        ? Math.floor(quotaJson.value)
        : null;
    const remaining =
      quotaType === 'limited' && limit != null ? Math.max(0, limit - used) : null;

    return { ok: true, used, limit, quotaType, remaining };
  } catch {
    return { ok: false };
  }
}

async function sendDiscordWebhook({
  fetchImpl,
  webhookUrl,
  payload,
}: {
  fetchImpl: typeof fetch;
  webhookUrl: string;
  payload: any;
}) {
  if (!webhookUrl) {
    return { ok: false, error: 'Missing Discord webhook configuration' };
  }
  try {
    const response = await fetchImpl(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response?.ok) {
      return {
        ok: false,
        error: `Discord webhook failed with HTTP ${response?.status || 'unknown'}`,
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Discord webhook network error' };
  }
}

function createIdempotencyTracker(idempotencyKey: string) {
  let consumed = false;
  const cleanKey = String(idempotencyKey || '').trim();
  return (): string | null => {
    if (!cleanKey || consumed) return null;
    consumed = true;
    return cleanKey;
  };
}

async function insertNotificationLog(admin: any, entry: Record<string, any>) {
  try {
    const row: Record<string, any> = {
      channel: entry.channel,
      bot_id: entry.bot_id || null,
      assignment_id: entry.assignment_id || null,
      recipient_staff_id: entry.recipient_staff_id || null,
      event_type: entry.event_type,
      status: entry.status,
      error_message: entry.error_message || '',
    };
    if (entry.idempotency_key) {
      row.idempotency_key = entry.idempotency_key;
    }
    await admin.from('notification_logs').insert(row);
  } catch {
    // Non-blocking audit log
  }
}

async function notifyDiscordQuotaWarning({
  admin,
  fetchImpl,
  bot,
}: {
  admin: any;
  fetchImpl: typeof fetch;
  bot: any;
}) {
  const { data: webhooks, error } = await admin
    .from('discord_webhooks')
    .select(DISCORD_WEBHOOK_SELECT)
    .eq('is_active', true);

  if (error || !Array.isArray(webhooks) || webhooks.length === 0) {
    return 0;
  }

  const embedPayload = buildQuotaWarningEmbed(bot);
  let sent = 0;

  for (const wh of webhooks) {
    if (!wh?.is_active || !wh?.webhook_url) continue;
    const res = await sendDiscordWebhook({
      fetchImpl,
      webhookUrl: wh.webhook_url,
      payload: embedPayload,
    });
    if (res.ok) sent += 1;
    await insertNotificationLog(admin, {
      channel: 'discord',
      bot_id: bot.id,
      event_type: 'quota_warning',
      status: res.ok ? 'sent' : 'failed',
      error_message: res.error || '',
    });
  }

  return sent;
}

async function sendLinePushWithQuotaGuard({
  admin,
  fetchImpl,
  bot,
  lineUserId,
  recipientStaffId,
  assignmentId,
  eventType,
  message,
  currentMonth,
  takeIdempotencyKey,
}: {
  admin: any;
  fetchImpl: typeof fetch;
  bot: any;
  lineUserId: string;
  recipientStaffId: string | null;
  assignmentId: string | null;
  eventType: string;
  message: any;
  currentMonth: string;
  takeIdempotencyKey: () => string | null;
}) {
  const limit = Math.max(1, Number(bot.monthly_push_limit) || 300);
  let count = Math.max(0, Number(bot.monthly_push_count) || 0);

  if (bot.monthly_push_month !== currentMonth) {
    count = 0;
    bot.monthly_push_count = 0;
    bot.monthly_push_month = currentMonth;
    await admin
      .from('line_bots')
      .update({
        monthly_push_count: 0,
        monthly_push_month: currentMonth,
      })
      .eq('id', bot.id);
  }

  if (count >= limit) {
    await insertNotificationLog(admin, {
      channel: 'line_push',
      bot_id: bot.id,
      assignment_id: assignmentId || null,
      recipient_staff_id: recipientStaffId || null,
      event_type: eventType,
      idempotency_key: takeIdempotencyKey(),
      status: 'skipped_quota',
      error_message: `Monthly push quota reached (${count}/${limit})`,
    });
    return { sent: 0, skippedQuota: 1, quotaWarningSent: 0 };
  }

  const pushRes = await sendLinePush({
    fetchImpl,
    channelAccessToken: bot.channel_access_token,
    to: lineUserId,
    messages: message,
  });

  if (!pushRes.ok) {
    await insertNotificationLog(admin, {
      channel: 'line_push',
      bot_id: bot.id,
      assignment_id: assignmentId || null,
      recipient_staff_id: recipientStaffId || null,
      event_type: eventType,
      idempotency_key: takeIdempotencyKey(),
      status: 'failed',
      error_message: pushRes.error || 'LINE push failed',
    });
    return { sent: 0, skippedQuota: 0, quotaWarningSent: 0 };
  }

  const liveQuota = await fetchLiveLineQuota({
    fetchImpl,
    channelAccessToken: bot.channel_access_token,
  });

  const prevCount = count;
  const nextCount = liveQuota.ok ? Number(liveQuota.used) : count + 1;
  const effectiveLimit = liveQuota.ok && liveQuota.limit != null ? liveQuota.limit : limit;
  bot.monthly_push_count = nextCount;
  bot.monthly_push_month = currentMonth;
  if (liveQuota.ok && liveQuota.limit != null) {
    bot.monthly_push_limit = effectiveLimit;
  }

  await admin
    .from('line_bots')
    .update({
      monthly_push_count: nextCount,
      monthly_push_month: currentMonth,
      ...(liveQuota.ok && liveQuota.limit != null
        ? { monthly_push_limit: effectiveLimit }
        : {}),
    })
    .eq('id', bot.id);

  await insertNotificationLog(admin, {
    channel: 'line_push',
    bot_id: bot.id,
    assignment_id: assignmentId || null,
    recipient_staff_id: recipientStaffId || null,
    event_type: eventType,
    idempotency_key: takeIdempotencyKey(),
    status: 'sent',
  });

  let quotaWarningSent = 0;
  const threshold90 = Math.ceil(effectiveLimit * 0.9);
  if (prevCount < threshold90 && nextCount >= threshold90) {
    quotaWarningSent = await notifyDiscordQuotaWarning({
      admin,
      fetchImpl,
      bot: {
        id: bot.id,
        name: bot.name,
        line_official_id: bot.line_official_id,
        monthly_push_count: nextCount,
        monthly_push_limit: effectiveLimit,
        monthly_push_month: currentMonth,
      },
    });
  }

  return {
    sent: 1,
    skippedQuota: 0,
    quotaWarningSent,
    liveQuota: liveQuota.ok
      ? {
          used: nextCount,
          limit: effectiveLimit,
          remaining: liveQuota.remaining,
          quotaType: liveQuota.quotaType,
        }
      : null,
  };
}

export function createDispatchHandler(deps: any = {}) {
  const getAdmin = deps.getAdmin || getSupabaseAdmin;
  const fetchImpl = deps.fetchImpl || fetch;
  const getAppUrl = deps.getAppUrl || getAppPublicUrl;
  const getNow = deps.now || (() => new Date());

  return async function dispatchHandler(req: Request): Promise<Response> {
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

    let body: Record<string, any>;
    try {
      body = await parseJsonBody(req);
    } catch {
      return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
    }

    const eventType = String(body?.eventType || '').trim();
    if (!SUPPORTED_EVENTS.has(eventType)) {
      return jsonResponse({ ok: false, error: 'Unsupported eventType' }, 400);
    }

    if (
      (eventType === 'test_line' ||
        eventType === 'test_discord' ||
        eventType === 'sync_line_quota') &&
      !auth.isAdmin
    ) {
      return jsonResponse({ ok: false, error: 'Admin permission required' }, 403);
    }

    const idempotencyKey = String(body?.idempotencyKey || '').trim();
    if (idempotencyKey) {
      const existingQuery = admin
        .from('notification_logs')
        .select('id,status')
        .eq('idempotency_key', idempotencyKey);
      const { data: existingLog } =
        typeof existingQuery.maybeSingle === 'function'
          ? await existingQuery.maybeSingle()
          : await existingQuery.single();

      if (existingLog) {
        return jsonResponse(
          {
            ok: true,
            skipped: 'duplicate',
            lineSent: 0,
            lineSkippedQuota: 0,
            discordSent: 0,
          },
          200
        );
      }
    }

    const takeIdempotencyKey = createIdempotencyTracker(idempotencyKey);
    const nowDate = getNow();
    const currentMonth = getCurrentYearMonth(nowDate);
    const appUrl = getAppUrl();

    // Admin test: LINE Push
    if (eventType === 'test_line') {
      const targetBotId = String(body?.botId || '').trim();
      let botQuery = admin.from('line_bots').select(LINE_BOT_SELECT).eq('is_active', true);
      if (targetBotId) {
        botQuery = botQuery.eq('id', targetBotId);
      }
      const { data: bots } = await botQuery;
      const bot = Array.isArray(bots) ? bots[0] : bots;

      if (!bot) {
        return jsonResponse({ ok: false, error: 'ไม่พบ LINE Bot ที่เปิดใช้งาน' }, 404);
      }

      const { data: bindings } = await admin
        .from('staff_line_bindings')
        .select(STAFF_BINDING_SELECT)
        .eq('bot_id', bot.id)
        .eq('is_active', true);

      const linkedBindings = (Array.isArray(bindings) ? bindings : []).filter(
        (b: any) => b?.is_active && b?.line_user_id
      );

      if (linkedBindings.length === 0) {
        return jsonResponse(
          {
            ok: false,
            error: 'ยังไม่มีบัญชีพนักงานที่ผูกกับ LINE Bot นี้ กรุณาผูกบัญชีก่อนทดสอบส่ง',
          },
          400
        );
      }

      const testMsg = attachQuickReply({
        type: 'text',
        text: `✅ ทดสอบการแจ้งเตือนจาก Flower2U (${bot.name || 'LINE Bot'}) สำเร็จ พร้อมใช้งานแล้วค่ะ`,
      });

      let lineSent = 0;
      let lineSkippedQuota = 0;
      const seenUsers = new Set<string>();

      for (const binding of linkedBindings) {
        if (seenUsers.has(binding.line_user_id)) continue;
        seenUsers.add(binding.line_user_id);
        const result = await sendLinePushWithQuotaGuard({
          admin,
          fetchImpl,
          bot,
          lineUserId: binding.line_user_id,
          recipientStaffId: binding.staff_id,
          assignmentId: null,
          eventType: 'test_line',
          message: testMsg,
          currentMonth,
          takeIdempotencyKey,
        });
        lineSent += result.sent;
        lineSkippedQuota += result.skippedQuota;
      }

      return jsonResponse(
        {
          ok: true,
          lineSent,
          lineSkippedQuota,
          discordSent: 0,
        },
        200
      );
    }

    // Admin test: Discord Webhook
    if (eventType === 'test_discord') {
      const targetWebhookId = String(body?.webhookId || '').trim();
      let whQuery = admin
        .from('discord_webhooks')
        .select(DISCORD_WEBHOOK_SELECT)
        .eq('is_active', true);
      if (targetWebhookId) {
        whQuery = whQuery.eq('id', targetWebhookId);
      }
      const { data: webhooks } = await whQuery;
      const activeList = (
        Array.isArray(webhooks) ? webhooks : webhooks ? [webhooks] : []
      ).filter((wh: any) => wh?.is_active && wh?.webhook_url);

      if (activeList.length === 0) {
        return jsonResponse({ ok: false, error: 'ไม่พบ Discord Webhook ที่เปิดใช้งาน' }, 404);
      }

      const testPayload = {
        embeds: [
          {
            title: '✅ ทดสอบการเชื่อมต่อ Discord — Flower2U',
            description: `การแจ้งเตือนระบบงานพร้อมใช้งานแล้ว • [เปิดหน้าจัดการงาน](${appUrl}/tasks)`,
            color: 0x10b981,
            timestamp: nowDate.toISOString(),
            footer: { text: 'Flower2U Work Hub' },
          },
        ],
      };

      let discordSent = 0;
      for (const wh of activeList) {
        const resDiscord = await sendDiscordWebhook({
          fetchImpl,
          webhookUrl: wh.webhook_url,
          payload: testPayload,
        });
        if (resDiscord.ok) discordSent += 1;
        await insertNotificationLog(admin, {
          channel: 'discord',
          recipient_staff_id: auth.staff.id,
          event_type: 'test_discord',
          idempotency_key: takeIdempotencyKey(),
          status: resDiscord.ok ? 'sent' : 'failed',
          error_message: resDiscord.error || '',
        });
      }

      return jsonResponse(
        {
          ok: true,
          lineSent: 0,
          lineSkippedQuota: 0,
          discordSent,
        },
        200
      );
    }

    // Admin sync: Live LINE Messaging API Quota
    if (eventType === 'sync_line_quota') {
      const targetBotId = String(body?.botId || '').trim();
      let botQuery = admin.from('line_bots').select(LINE_BOT_SELECT).eq('is_active', true);
      if (targetBotId) {
        botQuery = botQuery.eq('id', targetBotId);
      }
      const { data: bots } = await botQuery;
      const botList = Array.isArray(bots) ? bots : bots ? [bots] : [];
      const quotas: Array<Record<string, any>> = [];

      for (const bot of botList) {
        if (!bot?.id) continue;
        const live = bot.channel_access_token
          ? await fetchLiveLineQuota({
              fetchImpl,
              channelAccessToken: bot.channel_access_token,
            })
          : { ok: false };

        if (live.ok) {
          const updatePatch: Record<string, any> = {
            monthly_push_count: live.used,
            monthly_push_month: currentMonth,
          };
          if (live.limit != null) {
            updatePatch.monthly_push_limit = live.limit;
          }
          await admin.from('line_bots').update(updatePatch).eq('id', bot.id);
        }

        const fallbackUsed = Number(bot.monthly_push_count || 0);
        const fallbackLimit = Number(bot.monthly_push_limit || 300);
        quotas.push({
          botId: bot.id,
          used: live.ok ? live.used : fallbackUsed,
          limit: live.ok && live.limit != null ? live.limit : fallbackLimit,
          remaining: live.ok ? live.remaining : Math.max(0, fallbackLimit - fallbackUsed),
          quotaType: live.ok ? live.quotaType : 'limited',
          synced: Boolean(live.ok),
          checkedAt: nowDate.toISOString(),
        });
      }

      return jsonResponse({ ok: true, quotas }, 200);
    }

    // Standard task notification event (including batch payroll settlement via assignmentIds)
    let assignmentId = String(body?.assignmentId || '').trim();
    const assignmentIds = Array.isArray(body?.assignmentIds) ? body.assignmentIds : [];
    if (!assignmentId && assignmentIds.length > 0) {
      assignmentId = String(assignmentIds[0] || '').trim();
    }

    const voucherNumber = String(body?.voucherNumber || body?.voucherNo || '').trim();
    const bodyAmount =
      body?.amount != null && body.amount !== '' && Number.isFinite(Number(body.amount))
        ? Number(body.amount)
        : null;

    let task: Record<string, any> | null = null;
    if (assignmentId) {
      const taskQuery = admin
        .from('work_assignments')
        .select(TASK_SELECT)
        .eq('id', assignmentId);
      const { data: taskRow } =
        typeof taskQuery.maybeSingle === 'function'
          ? await taskQuery.maybeSingle()
          : await taskQuery.single();
      task = taskRow || null;
    }

    let projectName = '';
    if (task?.project_id) {
      try {
        const projQuery = admin
          .from('projects')
          .select('id,name')
          .eq('id', task.project_id);
        const { data: projRow } =
          typeof projQuery.maybeSingle === 'function'
            ? await projQuery.maybeSingle()
            : await projQuery.single();
        projectName = String(projRow?.name || '').trim();
      } catch {
        // Non-blocking enrichment
      }
    }

    const taskPayload: Record<string, any> = task
      ? {
          ...task,
          ...(projectName ? { project_code: task.project_id, project_name: projectName } : {}),
          ...(voucherNumber && !task.voucher_number ? { voucher_number: voucherNumber } : {}),
          ...(assignmentIds.length > 1 && bodyAmount != null
            ? { total_amount: bodyAmount, effective_amount: bodyAmount, amount: bodyAmount }
            : {}),
        }
      : {
          id: assignmentId,
          ...(bodyAmount != null
            ? { amount: bodyAmount, total_amount: bodyAmount, effective_amount: bodyAmount }
            : {}),
          ...(voucherNumber ? { voucher_number: voucherNumber } : {}),
          ...(body?.title ? { title: String(body.title) } : {}),
        };

    const recipientStaffId =
      task?.assignee_staff_id ||
      (auth.canManageTasks
        ? String(body?.recipientStaffId || body?.assigneeStaffId || body?.newAssignee || '').trim()
        : '') ||
      null;

    let assigneeStaff: any = null;
    if (recipientStaffId) {
      const staffQuery = admin
        .from('staff_users')
        .select(STAFF_SUMMARY_SELECT)
        .eq('id', recipientStaffId);
      const { data: staffRow } =
        typeof staffQuery.maybeSingle === 'function'
          ? await staffQuery.maybeSingle()
          : await staffQuery.single();
      assigneeStaff = staffRow || null;
    }

    let lineSent = 0;
    let lineSkippedQuota = 0;
    let discordSent = 0;

    // 1) LINE Push routing + 300/mo quota guard
    if (LINE_PUSH_EVENT_TYPES.has(eventType)) {
      const lineMessage = buildLineEventMessage(eventType, taskPayload, appUrl);

      if (lineMessage) {
        const [botsRes, bindingsRes] = await Promise.all([
          admin.from('line_bots').select(LINE_BOT_SELECT).eq('is_active', true),
          admin.from('staff_line_bindings').select(STAFF_BINDING_SELECT).eq('is_active', true),
        ]);

        const activeBots = (Array.isArray(botsRes?.data) ? botsRes.data : []).filter(
          (b: any) => b?.is_active && b?.channel_access_token
        );
        const activeBindings = (Array.isArray(bindingsRes?.data) ? bindingsRes.data : []).filter(
          (b: any) => b?.is_active && b?.line_user_id
        );

        const bindingsByBot = new Map<string, any[]>();
        for (const binding of activeBindings) {
          const list = bindingsByBot.get(binding.bot_id) || [];
          list.push(binding);
          bindingsByBot.set(binding.bot_id, list);
        }

        for (const bot of activeBots) {
          const botBindings = bindingsByBot.get(bot.id) || [];
          let targetBindings: any[] = [];

          if (eventType === 'new_open') {
            targetBindings = botBindings;
          } else if (recipientStaffId) {
            const cleanRecipientId = String(recipientStaffId).trim();
            const linkedStaffId = String(bot.linked_staff_id || '').trim();
            const isAssignedBot =
              bot.routing_mode === 'assigned_staff' &&
              (!linkedStaffId || linkedStaffId === cleanRecipientId);
            const isSharedPoolBot = bot.routing_mode === 'shared_pool';

            if (isAssignedBot || isSharedPoolBot) {
              targetBindings = botBindings.filter(
                (b: any) => String(b.staff_id || '').trim() === cleanRecipientId
              );
            }
          }

          if (targetBindings.length === 0) continue;

          const hasExplicitPushFlag =
            bot.push_events &&
            typeof bot.push_events === 'object' &&
            Object.prototype.hasOwnProperty.call(bot.push_events, eventType);
          const isEventEnabled = hasExplicitPushFlag ? bot.push_events[eventType] === true : true;

          if (!isEventEnabled) {
            await insertNotificationLog(admin, {
              channel: 'line_push',
              bot_id: bot.id,
              assignment_id: task?.id || assignmentId || null,
              recipient_staff_id: recipientStaffId,
              event_type: eventType,
              idempotency_key: takeIdempotencyKey(),
              status: 'skipped_disabled',
            });
            continue;
          }

          const seenLineUsers = new Set<string>();
          for (const binding of targetBindings) {
            if (seenLineUsers.has(binding.line_user_id)) continue;
            seenLineUsers.add(binding.line_user_id);

            const pushOutcome = await sendLinePushWithQuotaGuard({
              admin,
              fetchImpl,
              bot,
              lineUserId: binding.line_user_id,
              recipientStaffId: binding.staff_id,
              assignmentId: task?.id || assignmentId || null,
              eventType,
              message: lineMessage,
              currentMonth,
              takeIdempotencyKey,
            });
            lineSent += pushOutcome.sent;
            lineSkippedQuota += pushOutcome.skippedQuota;
          }
        }
      }
    }

    // 2) Discord forwarding
    const discordEventKey = mapDiscordEventKey(eventType);
    const { data: discordWebhooks } = await admin
      .from('discord_webhooks')
      .select(DISCORD_WEBHOOK_SELECT)
      .eq('is_active', true);

    const matchingWebhooks = (Array.isArray(discordWebhooks) ? discordWebhooks : []).filter(
      (wh: any) => wh?.is_active && wh?.webhook_url && wh.events?.[discordEventKey] === true
    );

    if (matchingWebhooks.length > 0) {
      const personName =
        eventType === 'new_assigned' ||
        eventType === 'revision_requested' ||
        eventType === 'waiting_payout' ||
        eventType === 'paid'
          ? getStaffDisplayName(assigneeStaff) || getStaffDisplayName(auth.staff)
          : getStaffDisplayName(auth.staff) || getStaffDisplayName(assigneeStaff);

      const embedPayload = buildTaskEventEmbed(
        eventType,
        {
          task: taskPayload,
          assignmentId: task?.id || assignmentId,
          actor: auth.staff,
          actorName: personName,
          assigneeName: getStaffDisplayName(assigneeStaff),
          source: 'web',
          note: String(body?.note || ''),
          voucherNumber,
        },
        appUrl
      );

      for (const wh of matchingWebhooks) {
        const resDiscord = await sendDiscordWebhook({
          fetchImpl,
          webhookUrl: wh.webhook_url,
          payload: embedPayload,
        });
        if (resDiscord.ok) discordSent += 1;
        await insertNotificationLog(admin, {
          channel: 'discord',
          assignment_id: task?.id || assignmentId || null,
          recipient_staff_id: recipientStaffId || auth.staff.id,
          event_type: discordEventKey,
          idempotency_key: takeIdempotencyKey(),
          status: resDiscord.ok ? 'sent' : 'failed',
          error_message: resDiscord.error || '',
        });
      }
    }

    return jsonResponse(
      {
        ok: true,
        lineSent,
        lineSkippedQuota,
        discordSent,
      },
      200
    );
  };
}

const denoGlobal = (globalThis as any).Deno;
if (denoGlobal && typeof denoGlobal.serve === 'function') {
  denoGlobal.serve(createDispatchHandler());
}
