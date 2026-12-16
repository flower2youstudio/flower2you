import { getSupabaseAdmin, getAppPublicUrl } from '../../_lib/supabaseAdmin.js';
import { verifyLineSignature, readRawBody } from '../../_lib/lineCrypto.js';
import {
  attachQuickReply,
  buildQuickReplyMenu,
  buildClaimSuccessFlex,
  buildAlreadyClaimedFlex,
  buildSubmittedReviewFlex,
  buildTaskCarousel,
  buildWalletSummaryFlex,
} from '../../_lib/lineFlexBuilder.js';
import { buildTaskEventEmbed } from '../../_lib/discordBuilder.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

const LINE_REPLY_ENDPOINT = 'https://api.line.me/v2/bot/message/reply';

const LINE_BOT_SELECT =
  'id,name,channel_access_token,channel_secret,routing_mode,linked_staff_id,is_active';

const STAFF_BINDING_SELECT =
  'id,staff_id,bot_id,line_user_id,line_display_name,link_code,link_code_expires_at,linked_at,is_active';

const TASK_SUMMARY_SELECT =
  'id,task_code,project_id,tutorial_id,title,description,assignee_staff_id,assigned_date,deadline_at,quantity,unit_label,unit_rate,total_amount,effective_amount,status,revision_note,steps_snapshot,media_snapshot,is_voided';

const WALLET_TASK_SELECT =
  'id,status,effective_amount,total_amount,assigned_date,paid_at,is_voided';

const TUTORIAL_SELECT =
  'id,title,category,description,default_unit_rate,unit_label,is_active';

const STAFF_SUMMARY_SELECT = 'id,full_name,nickname,username';

const DISCORD_WEBHOOK_SELECT = 'id,name,webhook_url,events,is_active';

const ACCOUNT_LINK_REGEX = /^ผูกบัญชี\s+([A-Za-z0-9]{6})$/i;
const CHAT_ID_COMMAND_REGEX = /^\/?(chatid|chat_id|id)$/i;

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

function getHeader(req, name) {
  const headers = req?.headers || {};
  const lower = name.toLowerCase();
  for (const [key, val] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) {
      return Array.isArray(val) ? val[0] : val;
    }
  }
  return '';
}

function resolveBotId(req) {
  const fromQuery = req?.query?.botId;
  if (Array.isArray(fromQuery) && fromQuery[0]) {
    return String(fromQuery[0]).trim();
  }
  if (typeof fromQuery === 'string' && fromQuery.trim()) {
    return fromQuery.trim();
  }

  const rawUrl = String(req?.url || '');
  const pathname = rawUrl.split('?')[0].replace(/\/+$/, '');
  const match = pathname.match(/\/api\/line\/webhook\/([^/]+)$/i);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]).trim();
    } catch {
      return match[1].trim();
    }
  }
  return '';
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
    // Fallback to UTC ISO slice below
  }
  return nowDate.toISOString().slice(0, 7);
}

function getStaffDisplayName(staff) {
  if (!staff) return '';
  return String(staff.nickname || staff.full_name || staff.username || '').trim();
}

function withQuickReply(message) {
  if (!message || typeof message !== 'object') {
    return buildQuickReplyMenu();
  }
  if (message.quickReply) {
    return message;
  }
  return attachQuickReply(message);
}

async function sendLineReply({ fetchImpl, channelAccessToken, replyToken, messages }) {
  if (!replyToken || !channelAccessToken) {
    return { ok: false, error: 'Missing replyToken or bot credentials' };
  }

  const msgArray = (Array.isArray(messages) ? messages : [messages]).map(withQuickReply);
  try {
    const response = await fetchImpl(LINE_REPLY_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${channelAccessToken}`,
      },
      body: JSON.stringify({
        replyToken,
        messages: msgArray,
      }),
    });

    if (!response?.ok) {
      return {
        ok: false,
        error: `LINE reply failed with HTTP ${response?.status || 'unknown'}`,
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'LINE reply network error' };
  }
}

async function writeNotificationLog(admin, entry) {
  try {
    await admin.from('notification_logs').insert({
      channel: entry.channel,
      bot_id: entry.bot_id || null,
      assignment_id: entry.assignment_id || null,
      recipient_staff_id: entry.recipient_staff_id || null,
      event_type: entry.event_type,
      status: entry.status,
      error_message: entry.error_message || '',
    });
  } catch {
    // Non-blocking audit log
  }
}

async function fetchTaskSummary(admin, assignmentId) {
  if (!assignmentId) return null;
  const query = admin
    .from('work_assignments')
    .select(TASK_SUMMARY_SELECT)
    .eq('id', assignmentId);
  const { data } =
    typeof query.maybeSingle === 'function' ? await query.maybeSingle() : await query.single();
  return data || null;
}

async function fetchStaffSummary(admin, staffId) {
  if (!staffId) return null;
  const query = admin.from('staff_users').select(STAFF_SUMMARY_SELECT).eq('id', staffId);
  const { data } =
    typeof query.maybeSingle === 'function' ? await query.maybeSingle() : await query.single();
  return data || null;
}

async function forwardDiscordEvent({
  admin,
  fetchImpl,
  eventType,
  task,
  staff,
  note = '',
  appUrl,
}) {
  try {
    const { data: webhooks, error } = await admin
      .from('discord_webhooks')
      .select(DISCORD_WEBHOOK_SELECT)
      .eq('is_active', true);

    if (error || !Array.isArray(webhooks) || webhooks.length === 0) {
      return 0;
    }

    const embedPayload = buildTaskEventEmbed(
      eventType,
      {
        task: task || {},
        actor: staff || null,
        actorName: getStaffDisplayName(staff),
        source: 'line',
        note,
      },
      appUrl
    );

    let sent = 0;
    for (const wh of webhooks) {
      if (!wh?.is_active || !wh?.webhook_url) continue;
      if (wh.events?.[eventType] !== true) continue;

      let ok = false;
      let errMsg = '';
      try {
        const res = await fetchImpl(wh.webhook_url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(embedPayload),
        });
        ok = Boolean(res?.ok);
        if (!ok) {
          errMsg = `Discord webhook HTTP ${res?.status || 'unknown'}`;
        }
      } catch {
        errMsg = 'Discord webhook network error';
      }

      if (ok) sent += 1;
      await writeNotificationLog(admin, {
        channel: 'discord',
        assignment_id: task?.id || null,
        recipient_staff_id: staff?.id || null,
        event_type: eventType,
        status: ok ? 'sent' : 'failed',
        error_message: errMsg,
      });
    }

    return sent;
  } catch {
    return 0;
  }
}

async function handleAccountLink({
  admin,
  fetchImpl,
  bot,
  lineUserId,
  replyToken,
  code,
  nowDate,
}) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  const nowIso = nowDate.toISOString();

  const query = admin
    .from('staff_line_bindings')
    .select(STAFF_BINDING_SELECT)
    .eq('bot_id', bot.id)
    .eq('link_code', normalizedCode)
    .eq('is_active', true);

  const { data: bindingRow, error } =
    typeof query.maybeSingle === 'function' ? await query.maybeSingle() : await query.single();

  const expiresMs = bindingRow?.link_code_expires_at
    ? Date.parse(bindingRow.link_code_expires_at)
    : Number.NaN;
  const isExpired = !bindingRow || Number.isNaN(expiresMs) || expiresMs <= nowDate.getTime();

  if (error || isExpired) {
    const replyRes = await sendLineReply({
      fetchImpl,
      channelAccessToken: bot.channel_access_token,
      replyToken,
      messages: buildQuickReplyMenu(
        'รหัสผูกบัญชีไม่ถูกต้องหรือหมดอายุแล้วค่ะ กรุณาขอรหัสใหม่จากหน้าตั้งค่าระบบแล้วลองอีกครั้ง'
      ),
    });
    await writeNotificationLog(admin, {
      channel: 'line_reply',
      bot_id: bot.id,
      event_type: 'account_link_failed',
      status: replyRes.ok ? 'sent' : 'failed',
      error_message: replyRes.error || '',
    });
    return;
  }

  const { error: updateError } = await admin
    .from('staff_line_bindings')
    .update({
      line_user_id: lineUserId,
      linked_at: nowIso,
      link_code: null,
      link_code_expires_at: null,
      is_active: true,
    })
    .eq('id', bindingRow.id);

  if (updateError) {
    const replyRes = await sendLineReply({
      fetchImpl,
      channelAccessToken: bot.channel_access_token,
      replyToken,
      messages: buildQuickReplyMenu('ไม่สามารถผูกบัญชีได้ในขณะนี้ กรุณาลองใหม่อีกครั้งค่ะ'),
    });
    await writeNotificationLog(admin, {
      channel: 'line_reply',
      bot_id: bot.id,
      recipient_staff_id: bindingRow.staff_id,
      event_type: 'account_link_failed',
      status: replyRes.ok ? 'sent' : 'failed',
      error_message: replyRes.error || 'Failed to update binding',
    });
    return;
  }

  const staff = await fetchStaffSummary(admin, bindingRow.staff_id);
  const staffLabel = getStaffDisplayName(staff);
  const confirmText = staffLabel
    ? `ผูกบัญชีเรียบร้อยแล้วค่ะ คุณ${staffLabel} สามารถรับงาน ส่งตรวจ และเช็กยอดเงินผ่านแชทนี้ได้ทันที`
    : 'ผูกบัญชีเรียบร้อยแล้วค่ะ สามารถรับงาน ส่งตรวจ และเช็กยอดเงินผ่านแชทนี้ได้ทันที';

  const replyRes = await sendLineReply({
    fetchImpl,
    channelAccessToken: bot.channel_access_token,
    replyToken,
    messages: buildQuickReplyMenu(confirmText),
  });

  await writeNotificationLog(admin, {
    channel: 'line_reply',
    bot_id: bot.id,
    recipient_staff_id: bindingRow.staff_id,
    event_type: 'account_linked',
    status: replyRes.ok ? 'sent' : 'failed',
    error_message: replyRes.error || '',
  });
}

async function handlePostbackEvent({
  admin,
  fetchImpl,
  bot,
  binding,
  event,
  appUrl,
}) {
  const replyToken = event?.replyToken;
  const params = new URLSearchParams(String(event?.postback?.data || ''));
  const action = String(params.get('action') || '').trim().toLowerCase();
  const assignmentId = String(params.get('id') || '').trim();

  if (!action || !assignmentId) {
    const replyRes = await sendLineReply({
      fetchImpl,
      channelAccessToken: bot.channel_access_token,
      replyToken,
      messages: buildQuickReplyMenu('คำสั่งไม่สมบูรณ์ กรุณาเลือกเมนูด้านล่างค่ะ'),
    });
    await writeNotificationLog(admin, {
      channel: 'line_reply',
      bot_id: bot.id,
      recipient_staff_id: binding.staff_id,
      event_type: 'postback_invalid',
      status: replyRes.ok ? 'sent' : 'failed',
      error_message: replyRes.error || '',
    });
    return;
  }

  const staff = await fetchStaffSummary(admin, binding.staff_id);

  if (action === 'claim') {
    const { data: rpcData, error: rpcError } = await admin.rpc('claim_work_assignment', {
      p_assignment_id: assignmentId,
      p_staff_id: binding.staff_id,
      p_source: 'line',
    });

    if (!rpcError && rpcData?.ok) {
      const task = (await fetchTaskSummary(admin, assignmentId)) || { id: assignmentId };
      const replyRes = await sendLineReply({
        fetchImpl,
        channelAccessToken: bot.channel_access_token,
        replyToken,
        messages: buildClaimSuccessFlex(task, appUrl),
      });
      await writeNotificationLog(admin, {
        channel: 'line_reply',
        bot_id: bot.id,
        assignment_id: assignmentId,
        recipient_staff_id: binding.staff_id,
        event_type: 'claimed',
        status: replyRes.ok ? 'sent' : 'failed',
        error_message: replyRes.error || '',
      });
      await forwardDiscordEvent({
        admin,
        fetchImpl,
        eventType: 'claimed',
        task,
        staff,
        appUrl,
      });
      return;
    }

    // ZERO claimer ID or claimer name leakage
    const replyRes = await sendLineReply({
      fetchImpl,
      channelAccessToken: bot.channel_access_token,
      replyToken,
      messages: buildAlreadyClaimedFlex(),
    });
    await writeNotificationLog(admin, {
      channel: 'line_reply',
      bot_id: bot.id,
      assignment_id: assignmentId,
      recipient_staff_id: binding.staff_id,
      event_type: 'claim_already_claimed',
      status: replyRes.ok ? 'sent' : 'failed',
      error_message: replyRes.error || '',
    });
    return;
  }

  if (action === 'accept' || action === 'reject' || action === 'submit_review') {
    const note =
      action === 'reject'
        ? 'ปฏิเสธผ่าน LINE'
        : action === 'submit_review'
          ? 'ส่งตรวจผ่าน LINE'
          : '';

    const { error: rpcError } = await admin.rpc('transition_work_assignment', {
      p_assignment_id: assignmentId,
      p_action: action,
      p_note: note,
      p_images: [],
      p_new_assignee: null,
      p_source: 'line',
      p_actor_staff_id: binding.staff_id,
    });

    if (rpcError) {
      const replyRes = await sendLineReply({
        fetchImpl,
        channelAccessToken: bot.channel_access_token,
        replyToken,
        messages: buildQuickReplyMenu(
          'ไม่สามารถดำเนินการกับงานนี้ได้ งานอาจถูกเปลี่ยนสถานะไปแล้วค่ะ'
        ),
      });
      await writeNotificationLog(admin, {
        channel: 'line_reply',
        bot_id: bot.id,
        assignment_id: assignmentId,
        recipient_staff_id: binding.staff_id,
        event_type: `${action}_failed`,
        status: replyRes.ok ? 'sent' : 'failed',
        error_message: replyRes.error || '',
      });
      return;
    }

    const task = (await fetchTaskSummary(admin, assignmentId)) || { id: assignmentId };
    let replyMessage;
    let discordEventType;

    if (action === 'accept') {
      replyMessage = buildClaimSuccessFlex(task, appUrl);
      discordEventType = 'accepted';
    } else if (action === 'reject') {
      replyMessage = buildQuickReplyMenu(
        `บันทึกการปฏิเสธงาน "${task.title || 'งานที่ได้รับมอบหมาย'}" เรียบร้อยแล้วค่ะ`
      );
      discordEventType = 'rejected';
    } else {
      replyMessage = buildSubmittedReviewFlex(task);
      discordEventType = 'submitted';
    }

    const replyRes = await sendLineReply({
      fetchImpl,
      channelAccessToken: bot.channel_access_token,
      replyToken,
      messages: replyMessage,
    });

    await writeNotificationLog(admin, {
      channel: 'line_reply',
      bot_id: bot.id,
      assignment_id: assignmentId,
      recipient_staff_id: binding.staff_id,
      event_type: discordEventType,
      status: replyRes.ok ? 'sent' : 'failed',
      error_message: replyRes.error || '',
    });

    await forwardDiscordEvent({
      admin,
      fetchImpl,
      eventType: discordEventType,
      task,
      staff,
      note,
      appUrl,
    });
    return;
  }

  const replyRes = await sendLineReply({
    fetchImpl,
    channelAccessToken: bot.channel_access_token,
    replyToken,
    messages: buildQuickReplyMenu(),
  });
  await writeNotificationLog(admin, {
    channel: 'line_reply',
    bot_id: bot.id,
    recipient_staff_id: binding.staff_id,
    event_type: 'menu',
    status: replyRes.ok ? 'sent' : 'failed',
    error_message: replyRes.error || '',
  });
}

async function handleThaiTextCommand({
  admin,
  fetchImpl,
  bot,
  binding,
  text,
  replyToken,
  appUrl,
  nowDate,
}) {
  const cmd = String(text || '').trim();
  let replyMessage = null;
  let eventType = 'menu';

  if (cmd === 'งานใหม่' || cmd === 'งานว่าง') {
    eventType = 'cmd_open_tasks';
    const [openRes, assignedRes] = await Promise.all([
      admin
        .from('work_assignments')
        .select(TASK_SUMMARY_SELECT)
        .eq('status', 'open')
        .is('assignee_staff_id', null)
        .eq('is_voided', false)
        .order('deadline_at', { ascending: true })
        .limit(12),
      admin
        .from('work_assignments')
        .select(TASK_SUMMARY_SELECT)
        .eq('assignee_staff_id', binding.staff_id)
        .eq('status', 'assigned')
        .eq('is_voided', false)
        .order('deadline_at', { ascending: true })
        .limit(12),
    ]);

    const openTasks = Array.isArray(openRes?.data) ? openRes.data : [];
    const assignedTasks = Array.isArray(assignedRes?.data) ? assignedRes.data : [];
    const seen = new Set();
    const combined = [];
    for (const item of [...openTasks, ...assignedTasks]) {
      if (!item?.id || seen.has(item.id) || item.is_voided) continue;
      seen.add(item.id);
      combined.push(item);
      if (combined.length >= 12) break;
    }

    replyMessage = buildTaskCarousel(combined, 'open', appUrl);
  } else if (cmd === 'งานค้าง' || cmd === 'งานของฉัน') {
    eventType = 'cmd_active_tasks';
    const { data } = await admin
      .from('work_assignments')
      .select(TASK_SUMMARY_SELECT)
      .eq('assignee_staff_id', binding.staff_id)
      .in('status', ['in_progress', 'pending_review'])
      .eq('is_voided', false)
      .order('deadline_at', { ascending: true })
      .limit(12);

    const tasks = (Array.isArray(data) ? data : []).filter((item) => !item?.is_voided).slice(0, 12);
    replyMessage = buildTaskCarousel(tasks, 'active', appUrl);
  } else if (cmd === 'แก้ไข' || cmd === 'งานแก้') {
    eventType = 'cmd_revision_tasks';
    const { data } = await admin
      .from('work_assignments')
      .select(TASK_SUMMARY_SELECT)
      .eq('assignee_staff_id', binding.staff_id)
      .eq('status', 'revision_requested')
      .eq('is_voided', false)
      .order('deadline_at', { ascending: true })
      .limit(12);

    const tasks = (Array.isArray(data) ? data : []).filter((item) => !item?.is_voided).slice(0, 12);
    replyMessage = buildTaskCarousel(tasks, 'revision', appUrl);
  } else if (cmd === 'รอจ่าย' || cmd === 'ยอดเงิน' || cmd === 'ค่าจ้าง') {
    eventType = 'cmd_wallet_summary';
    const yearMonth = getCurrentYearMonth(nowDate);
    const monthStart = `${yearMonth}-01`;
    const monthEnd = `${yearMonth}-31`;

    const [walletRes, staff] = await Promise.all([
      admin
        .from('work_assignments')
        .select(WALLET_TASK_SELECT)
        .eq('assignee_staff_id', binding.staff_id)
        .in('status', ['waiting_payout', 'paid'])
        .eq('is_voided', false)
        .gte('assigned_date', monthStart)
        .lte('assigned_date', monthEnd),
      fetchStaffSummary(admin, binding.staff_id),
    ]);

    const rows = Array.isArray(walletRes?.data) ? walletRes.data : [];
    let waitingTotal = 0;
    let paidTotal = 0;
    let waitingCount = 0;
    let paidCount = 0;

    for (const row of rows) {
      if (row?.is_voided) continue;
      const amount = Number(row?.effective_amount ?? row?.total_amount ?? 0) || 0;
      if (row.status === 'waiting_payout') {
        waitingTotal += amount;
        waitingCount += 1;
      } else if (row.status === 'paid') {
        paidTotal += amount;
        paidCount += 1;
      }
    }

    replyMessage = buildWalletSummaryFlex({
      staffName: getStaffDisplayName(staff),
      yearMonth,
      waitingTotal: Math.round(waitingTotal * 100) / 100,
      paidTotal: Math.round(paidTotal * 100) / 100,
      waitingCount,
      paidCount,
    });
  } else if (cmd === 'วิธีทำ' || cmd === 'สอน') {
    eventType = 'cmd_tutorials';
    const { data } = await admin
      .from('work_assignments')
      .select(TASK_SUMMARY_SELECT)
      .eq('assignee_staff_id', binding.staff_id)
      .in('status', ['assigned', 'in_progress', 'revision_requested'])
      .eq('is_voided', false)
      .order('deadline_at', { ascending: true })
      .limit(12);

    const activeTasks = (Array.isArray(data) ? data : []).filter((task) => {
      if (task?.is_voided) return false;
      const hasTutorial = Boolean(task.tutorial_id);
      const hasSteps = Array.isArray(task.steps_snapshot) && task.steps_snapshot.length > 0;
      const hasMedia = Array.isArray(task.media_snapshot) && task.media_snapshot.length > 0;
      return hasTutorial || hasSteps || hasMedia;
    });

    const tutorialIds = [...new Set(activeTasks.map((t) => t.tutorial_id).filter(Boolean))];
    const tutorialMap = new Map();

    if (tutorialIds.length > 0) {
      const { data: tutRows } = await admin
        .from('tutorials')
        .select(TUTORIAL_SELECT)
        .in('id', tutorialIds)
        .eq('is_active', true);

      for (const tut of Array.isArray(tutRows) ? tutRows : []) {
        if (tut?.id) tutorialMap.set(tut.id, tut);
      }
    }

    const tutorialCards = activeTasks.slice(0, 12).map((task) => {
      const linked = task.tutorial_id ? tutorialMap.get(task.tutorial_id) : null;
      return {
        id: linked?.id || task.tutorial_id || '',
        title: linked?.title || task.title,
        category: linked?.category || 'วิธีทำ',
        description: linked?.description || task.description || '',
        default_unit_rate: linked?.default_unit_rate ?? task.unit_rate ?? 0,
        unit_label: linked?.unit_label || task.unit_label || 'ชิ้น',
      };
    });

    replyMessage = buildTaskCarousel(tutorialCards, 'tutorials', appUrl);
  } else {
    eventType = 'cmd_menu';
    replyMessage = buildQuickReplyMenu(
      'เลือกเมนูที่ต้องการจากด้านล่างได้เลยค่ะ\n• งานว่าง — ดูงานว่างและงานที่รอรับ\n• งานค้าง — ดูงานที่กำลังทำ\n• แก้ไข — ดูงานที่ต้องแก้ไข\n• ยอดเงิน — ดูยอดรอโอนและโอนแล้วเดือนนี้\n• วิธีทำ — เปิดคู่มือวิธีทำของงานที่รับอยู่'
    );
  }

  const replyRes = await sendLineReply({
    fetchImpl,
    channelAccessToken: bot.channel_access_token,
    replyToken,
    messages: replyMessage,
  });

  await writeNotificationLog(admin, {
    channel: 'line_reply',
    bot_id: bot.id,
    recipient_staff_id: binding.staff_id,
    event_type: eventType,
    status: replyRes.ok ? 'sent' : 'failed',
    error_message: replyRes.error || '',
  });
}

export function createLineWebhookHandler(deps = {}) {
  const getAdmin = deps.getAdmin || getSupabaseAdmin;
  const fetchImpl = deps.fetchImpl || fetch;
  const getAppUrl = deps.getAppUrl || getAppPublicUrl;
  const getNow = deps.now || (() => new Date());

  return async function lineWebhookHandler(req, res) {
    if (String(req?.method || '').toUpperCase() !== 'POST') {
      if (typeof res?.setHeader === 'function') {
        res.setHeader('Allow', 'POST');
      }
      return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    }

    const botId = resolveBotId(req);
    if (!botId) {
      return sendJson(res, 400, { ok: false, error: 'Missing botId' });
    }

    const admin = getAdmin();
    const botQuery = admin
      .from('line_bots')
      .select(LINE_BOT_SELECT)
      .eq('id', botId);

    const { data: bot, error: botError } =
      typeof botQuery.maybeSingle === 'function'
        ? await botQuery.maybeSingle()
        : await botQuery.single();

    if (botError || !bot || !bot.is_active) {
      return sendJson(res, 404, { ok: false, error: 'Bot not found or inactive' });
    }

    const rawBody = await readRawBody(req);
    const signature = getHeader(req, 'x-line-signature');

    if (!verifyLineSignature(rawBody, signature, bot.channel_secret)) {
      return sendJson(res, 401, { ok: false, error: 'Invalid signature' });
    }

    let payload;
    try {
      const bodyText = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
      payload = bodyText ? JSON.parse(bodyText) : {};
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Invalid JSON body' });
    }

    const events = Array.isArray(payload?.events) ? payload.events : [];
    if (events.length === 0) {
      return sendJson(res, 200, { ok: true, processed: 0 });
    }

    const appUrl = getAppUrl();
    const nowDate = getNow();
    let processed = 0;

    for (const event of events) {
      const replyToken = event?.replyToken;
      const lineUserId = String(event?.source?.userId || '').trim();

      if (!replyToken || !lineUserId) {
        continue;
      }

      if (event.type === 'message' && event.message?.type === 'text') {
        const text = String(event.message.text || '').trim();
        const linkMatch = text.match(ACCOUNT_LINK_REGEX);
        if (linkMatch) {
          await handleAccountLink({
            admin,
            fetchImpl,
            bot,
            lineUserId,
            replyToken,
            code: linkMatch[1],
            nowDate,
          });
          processed += 1;
          continue;
        }
        if (CHAT_ID_COMMAND_REGEX.test(text)) {
          const replyRes = await sendLineReply({
            fetchImpl,
            channelAccessToken: bot.channel_access_token,
            replyToken,
            messages: [
              {
                type: 'text',
                text: 'รหัส LINE User ID (Chat ID) ของคุณคือข้อความด้านล่างนี้ กดคัดลอกส่งให้ผู้ดูแลเพื่อผูกบัญชีได้เลยค่ะ:',
              },
              {
                type: 'text',
                text: lineUserId,
              },
            ],
          });
          await writeNotificationLog(admin, {
            channel: 'line_reply',
            bot_id: bot.id,
            event_type: 'cmd_chatid',
            status: replyRes.ok ? 'sent' : 'failed',
            error_message: replyRes.error || '',
          });
          processed += 1;
          continue;
        }
      }

      const bindingQuery = admin
        .from('staff_line_bindings')
        .select(STAFF_BINDING_SELECT)
        .eq('bot_id', bot.id)
        .eq('line_user_id', lineUserId)
        .eq('is_active', true);

      const { data: binding } =
        typeof bindingQuery.maybeSingle === 'function'
          ? await bindingQuery.maybeSingle()
          : await bindingQuery.single();

      if (!binding || !binding.staff_id) {
        const replyRes = await sendLineReply({
          fetchImpl,
          channelAccessToken: bot.channel_access_token,
          replyToken,
          messages: buildQuickReplyMenu(
            'ยังไม่ได้ผูกบัญชีพนักงานกับ LINE Bot นี้ค่ะ\n• วิธีที่ 1: พิมพ์ "ผูกบัญชี รหัส6หลัก" (ขอรหัสจากผู้ดูแล)\n• วิธีที่ 2: พิมพ์ /chatid เพื่อดูรหัส LINE User ID ส่งให้ผู้ดูแลตั้งค่า'
          ),
        });
        await writeNotificationLog(admin, {
          channel: 'line_reply',
          bot_id: bot.id,
          event_type: 'unlinked_prompt',
          status: replyRes.ok ? 'sent' : 'failed',
          error_message: replyRes.error || '',
        });
        processed += 1;
        continue;
      }

      if (event.type === 'postback') {
        await handlePostbackEvent({
          admin,
          fetchImpl,
          bot,
          binding,
          event,
          appUrl,
        });
        processed += 1;
        continue;
      }

      if (event.type === 'message' && event.message?.type === 'text') {
        await handleThaiTextCommand({
          admin,
          fetchImpl,
          bot,
          binding,
          text: event.message.text,
          replyToken,
          appUrl,
          nowDate,
        });
        processed += 1;
      }
    }

    return sendJson(res, 200, { ok: true, processed });
  };
}

export default createLineWebhookHandler();
