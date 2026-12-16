import {
  getSupabaseAdmin,
  getAppPublicUrl,
  verifyBearerRequest,
} from '../_lib/supabaseAdmin.js';
import {
  attachQuickReply,
  buildOpenTaskFlex,
  buildAssignedTaskFlex,
  buildRevisionFlex,
  buildPaidFlex,
} from '../_lib/lineFlexBuilder.js';
import {
  buildTaskEventEmbed,
  buildQuotaWarningEmbed,
} from '../_lib/discordBuilder.js';

const LINE_PUSH_ENDPOINT = 'https://api.line.me/v2/bot/message/push';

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

function sendJson(res, statusCode, payload) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(statusCode).json(payload);
  }
  res.statusCode = statusCode;
  if (typeof res.setHeader === 'function') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
  }
  res.end(JSON.stringify(payload));
  return res;
}

async function parseJsonBody(req) {
  if (req?.body && typeof req.body === 'object' && !(req.body instanceof Uint8Array)) {
    return req.body;
  }
  if (typeof req?.body === 'string') {
    return req.body.trim() ? JSON.parse(req.body) : {};
  }
  if (req?.body instanceof Uint8Array) {
    const text = new TextDecoder().decode(req.body);
    return text.trim() ? JSON.parse(text) : {};
  }
  if (typeof req?.[Symbol.asyncIterator] === 'function') {
    const parts = [];
    for await (const chunk of req) {
      parts.push(typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk));
    }
    const raw = parts.join('');
    return raw.trim() ? JSON.parse(raw) : {};
  }
  return {};
}

function getCurrentYearMonth(nowDate = new Date()) {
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

function getStaffDisplayName(staff) {
  if (!staff) return '';
  return String(staff.nickname || staff.full_name || staff.username || '').trim();
}

function mapDiscordEventKey(eventType) {
  if (eventType === 'new_assigned' || eventType === 'new_open') {
    return 'created';
  }
  return eventType;
}

function buildLineEventMessage(eventType, task, appUrl) {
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

async function sendLinePush({ fetchImpl, channelAccessToken, to, messages }) {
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
      return {
        ok: false,
        error: `LINE push failed with HTTP ${response?.status || 'unknown'}`,
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'LINE push network error' };
  }
}

async function sendDiscordWebhook({ fetchImpl, webhookUrl, payload }) {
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

function createIdempotencyTracker(idempotencyKey) {
  let consumed = false;
  const cleanKey = String(idempotencyKey || '').trim();
  return () => {
    if (!cleanKey || consumed) return null;
    consumed = true;
    return cleanKey;
  };
}

async function insertNotificationLog(admin, entry) {
  try {
    const row = {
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

async function notifyDiscordQuotaWarning({ admin, fetchImpl, bot }) {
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

  const prevCount = count;
  const nextCount = count + 1;
  bot.monthly_push_count = nextCount;
  bot.monthly_push_month = currentMonth;

  await admin
    .from('line_bots')
    .update({
      monthly_push_count: nextCount,
      monthly_push_month: currentMonth,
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
  const threshold90 = Math.ceil(limit * 0.9);
  if (prevCount < threshold90 && nextCount >= threshold90) {
    quotaWarningSent = await notifyDiscordQuotaWarning({
      admin,
      fetchImpl,
      bot: {
        id: bot.id,
        name: bot.name,
        line_official_id: bot.line_official_id,
        monthly_push_count: nextCount,
        monthly_push_limit: limit,
        monthly_push_month: currentMonth,
      },
    });
  }

  return { sent: 1, skippedQuota: 0, quotaWarningSent };
}

export function createDispatchHandler(deps = {}) {
  const getAdmin = deps.getAdmin || getSupabaseAdmin;
  const fetchImpl = deps.fetchImpl || fetch;
  const getAppUrl = deps.getAppUrl || getAppPublicUrl;
  const getNow = deps.now || (() => new Date());

  return async function dispatchHandler(req, res) {
    if (String(req?.method || '').toUpperCase() !== 'POST') {
      if (typeof res?.setHeader === 'function') {
        res.setHeader('Allow', 'POST');
      }
      return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    }

    const admin = getAdmin();
    const auth = await verifyBearerRequest(req, admin);
    if (!auth.ok) {
      return sendJson(res, auth.status || 401, {
        ok: false,
        error: auth.error || 'Unauthorized',
      });
    }

    let body;
    try {
      body = await parseJsonBody(req);
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Invalid JSON body' });
    }

    const eventType = String(body?.eventType || '').trim();
    if (!SUPPORTED_EVENTS.has(eventType)) {
      return sendJson(res, 400, { ok: false, error: 'Unsupported eventType' });
    }

    if ((eventType === 'test_line' || eventType === 'test_discord') && !auth.isAdmin) {
      return sendJson(res, 403, { ok: false, error: 'Admin permission required' });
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
        return sendJson(res, 200, {
          ok: true,
          skipped: 'duplicate',
          lineSent: 0,
          lineSkippedQuota: 0,
          discordSent: 0,
        });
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
        return sendJson(res, 404, { ok: false, error: 'ไม่พบ LINE Bot ที่เปิดใช้งาน' });
      }

      const { data: bindings } = await admin
        .from('staff_line_bindings')
        .select(STAFF_BINDING_SELECT)
        .eq('bot_id', bot.id)
        .eq('is_active', true);

      const linkedBindings = (Array.isArray(bindings) ? bindings : []).filter(
        (b) => b?.is_active && b?.line_user_id
      );

      if (linkedBindings.length === 0) {
        return sendJson(res, 400, {
          ok: false,
          error: 'ยังไม่มีบัญชีพนักงานที่ผูกกับ LINE Bot นี้ กรุณาผูกบัญชีก่อนทดสอบส่ง',
        });
      }

      const testMsg = attachQuickReply({
        type: 'text',
        text: `✅ ทดสอบการแจ้งเตือนจาก Flower2U (${bot.name || 'LINE Bot'}) สำเร็จ พร้อมใช้งานแล้วค่ะ`,
      });

      let lineSent = 0;
      let lineSkippedQuota = 0;
      const seenUsers = new Set();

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

      return sendJson(res, 200, {
        ok: true,
        lineSent,
        lineSkippedQuota,
        discordSent: 0,
      });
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
      const activeList = (Array.isArray(webhooks) ? webhooks : webhooks ? [webhooks] : []).filter(
        (wh) => wh?.is_active && wh?.webhook_url
      );

      if (activeList.length === 0) {
        return sendJson(res, 404, { ok: false, error: 'ไม่พบ Discord Webhook ที่เปิดใช้งาน' });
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

      return sendJson(res, 200, {
        ok: true,
        lineSent: 0,
        lineSkippedQuota: 0,
        discordSent,
      });
    }

    // Standard task notification event
    const assignmentId = String(body?.assignmentId || '').trim();
    let task = null;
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

    const recipientStaffId =
      task?.assignee_staff_id ||
      (auth.canManageTasks
        ? String(body?.recipientStaffId || body?.assigneeStaffId || body?.newAssignee || '').trim()
        : '') ||
      null;

    let assigneeStaff = null;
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
      const lineMessage = buildLineEventMessage(eventType, task || { id: assignmentId }, appUrl);

      if (lineMessage) {
        const [botsRes, bindingsRes] = await Promise.all([
          admin.from('line_bots').select(LINE_BOT_SELECT).eq('is_active', true),
          admin.from('staff_line_bindings').select(STAFF_BINDING_SELECT).eq('is_active', true),
        ]);

        const activeBots = (Array.isArray(botsRes?.data) ? botsRes.data : []).filter(
          (b) => b?.is_active && b?.channel_access_token
        );
        const activeBindings = (Array.isArray(bindingsRes?.data) ? bindingsRes.data : []).filter(
          (b) => b?.is_active && b?.line_user_id
        );

        const bindingsByBot = new Map();
        for (const binding of activeBindings) {
          const list = bindingsByBot.get(binding.bot_id) || [];
          list.push(binding);
          bindingsByBot.set(binding.bot_id, list);
        }

        for (const bot of activeBots) {
          const botBindings = bindingsByBot.get(bot.id) || [];
          let targetBindings = [];

          if (eventType === 'new_open') {
            targetBindings = botBindings;
          } else if (recipientStaffId) {
            const isAssignedBot =
              bot.routing_mode === 'assigned_staff' &&
              String(bot.linked_staff_id || '') === String(recipientStaffId);
            const isSharedPoolBot = bot.routing_mode === 'shared_pool';

            if (isAssignedBot || isSharedPoolBot) {
              targetBindings = botBindings.filter(
                (b) => String(b.staff_id) === String(recipientStaffId)
              );
            }
          }

          if (targetBindings.length === 0) continue;

          if (bot.push_events?.[eventType] !== true) {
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

          const seenLineUsers = new Set();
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
      (wh) => wh?.is_active && wh?.webhook_url && wh.events?.[discordEventKey] === true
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
          task: task || { id: assignmentId },
          assignmentId: task?.id || assignmentId,
          actor: auth.staff,
          actorName: personName,
          assigneeName: getStaffDisplayName(assigneeStaff),
          source: 'web',
          note: String(body?.note || ''),
          voucherNumber: String(body?.voucherNumber || ''),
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

    return sendJson(res, 200, {
      ok: true,
      lineSent,
      lineSkippedQuota,
      discordSent,
    });
  };
}

export default createDispatchHandler();
