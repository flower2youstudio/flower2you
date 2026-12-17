const DEFAULT_APP_URL = 'https://flower2youlukyee.vercel.app';

export const DISCORD_EVENT_COLORS: Record<string, number> = {
  created: 0x0EA5E9,
  new_open: 0x0EA5E9,
  new_assigned: 0x0EA5E9,
  claimed: 0x10B981,
  accepted: 0x10B981,
  rejected: 0xEF4444,
  submitted: 0xF59E0B,
  revision_requested: 0xF97316,
  waiting_payout: 0x22C55E,
  paid: 0x8B5CF6,
  daily_summary: 0x334155,
  quota_warning: 0xF59E0B,
};

const EVENT_TITLES: Record<string, string> = {
  created: '🆕 สร้างงานใหม่',
  new_open: '📢 เปิดงานว่างใหม่',
  new_assigned: '📌 มอบหมายงานใหม่',
  claimed: '🙋 พนักงานกดรับงานว่าง',
  accepted: '✅ พนักงานยืนยันรับงาน',
  rejected: '❌ พนักงานปฏิเสธงาน',
  submitted: '📤 ส่งตรวจงานแล้ว',
  revision_requested: '🔧 ขอแก้ไขงาน',
  waiting_payout: '💰 ตรวจผ่าน — รอโอนเงิน',
  paid: '🎉 โอนค่าตอบแทนเรียบร้อย',
};

function normalizeBaseUrl(appUrl?: string): string {
  const raw = String(appUrl || DEFAULT_APP_URL).trim();
  const base = raw || DEFAULT_APP_URL;
  return base.replace(/\/+$/, '');
}

function nonEmpty(value: unknown, fallback = '-'): string {
  const str = value == null ? '' : String(value).trim();
  return str || fallback;
}

function truncate(value: unknown, maxLen: number): string {
  const str = nonEmpty(value, '-');
  if (str.length <= maxLen) return str;
  return `${str.slice(0, Math.max(1, maxLen - 1))}…`;
}

function formatNumber(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  const hasFraction = Math.abs(num % 1) > 1e-9;
  return num.toLocaleString('en-US', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

function formatWage(task: any, { allowZero = false }: { allowZero?: boolean } = {}): string {
  const raw = task?.total_amount ?? task?.effective_amount ?? task?.amount ?? 0;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || (!allowZero && amount <= 0)) {
    return 'รอแจ้งค่าตอบแทน';
  }
  return `฿${formatNumber(amount)}`;
}

function formatDeadline(deadlineAt: unknown): string {
  if (!deadlineAt) return 'ไม่ระบุกำหนดส่ง';
  const date = new Date(String(deadlineAt));
  if (Number.isNaN(date.getTime())) {
    return nonEmpty(deadlineAt, 'ไม่ระบุกำหนดส่ง');
  }
  try {
    const formatted = new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      day: 'numeric',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
    return `${formatted} น.`;
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function getProjectLabel(task: any, payload: any): string {
  const proj = payload?.project || task?.projects || task?.project || null;
  const code = nonEmpty(
    payload?.projectCode ?? task?.project_code ?? proj?.project_code ?? proj?.code ?? '',
    ''
  );
  const name = nonEmpty(
    payload?.projectName ??
      task?.project_name ??
      proj?.project_name ??
      proj?.name ??
      proj?.title ??
      proj?.customer_name ??
      '',
    ''
  );

  if (code && name && code !== name) return `${code} · ${name}`;
  if (name) return name;
  if (code) return code;
  if (task?.project_id) return String(task.project_id);
  return 'ไม่ระบุโปรเจกต์';
}

function getPersonLabel(payload: any, task: any): string {
  const actor = payload?.actor || payload?.staff || payload?.assignee || null;
  const candidate =
    payload?.actorName ??
    payload?.staffName ??
    payload?.assigneeName ??
    actor?.nickname ??
    actor?.full_name ??
    actor?.username ??
    task?.assignee_name ??
    '';
  return String(candidate || '').trim();
}

export function buildTaskEventEmbed(eventType?: string, payload: any = {}, appUrl?: string) {
  const type = String(eventType || 'created').trim();
  const baseUrl = normalizeBaseUrl(appUrl);
  const task = payload?.task || payload || {};
  const taskId = String(task?.id || payload?.assignmentId || '').trim();
  const titleText = EVENT_TITLES[type] || `📋 อัปเดตงาน (${type})`;
  const color = DISCORD_EVENT_COLORS[type] ?? DISCORD_EVENT_COLORS.created;

  const taskTitle = nonEmpty(task?.title, 'ไม่ระบุชื่องาน');
  const projectLabel = getProjectLabel(task, payload);
  const personLabel = getPersonLabel(payload, task);
  const qty = Number(task?.quantity);
  const qtyText = `${Number.isFinite(qty) && qty > 0 ? formatNumber(qty) : '1'} ${nonEmpty(task?.unit_label, 'ชิ้น')}`;
  const wageText = formatWage(task, { allowZero: type === 'paid' });

  const descLines = [`**${truncate(taskTitle, 200)}**`];
  if (taskId) {
    descLines.push(`[เปิดดูงานบนระบบ](${baseUrl}/tasks?taskId=${encodeURIComponent(taskId)})`);
  }

  const fields = [
    { name: 'โปรเจกต์', value: truncate(projectLabel, 256), inline: true },
    { name: 'จำนวน', value: truncate(qtyText, 128), inline: true },
    { name: 'ค่าตอบแทน', value: wageText, inline: true },
  ];

  if (personLabel) {
    const personFieldLabel =
      type === 'new_assigned' || type === 'created'
        ? 'ผู้รับผิดชอบ'
        : type === 'rejected'
          ? 'ผู้ปฏิเสธ'
          : 'พนักงาน';
    fields.push({ name: personFieldLabel, value: truncate(personLabel, 128), inline: true });
  } else if (type === 'new_open') {
    fields.push({ name: 'ประเภทงาน', value: 'งานว่าง (Open Pool)', inline: true });
  }

  if (task?.deadline_at) {
    fields.push({ name: 'กำหนดส่ง', value: formatDeadline(task.deadline_at), inline: true });
  }

  if (payload?.source) {
    const sourceLabel = payload.source === 'line' ? 'LINE OA' : payload.source === 'web' ? 'Web App' : String(payload.source);
    fields.push({ name: 'ช่องทาง', value: sourceLabel, inline: true });
  }

  const note =
    payload?.note ??
    payload?.reason ??
    payload?.rejectionReason ??
    payload?.revisionNote ??
    (type === 'rejected' ? task?.rejection_reason : '') ??
    (type === 'revision_requested' ? task?.revision_note : '') ??
    (type === 'submitted' ? task?.submission_note : '') ??
    '';

  if (String(note || '').trim()) {
    const noteLabel =
      type === 'rejected'
        ? 'เหตุผลที่ปฏิเสธ'
        : type === 'revision_requested'
          ? 'รายละเอียดการแก้ไข'
          : 'หมายเหตุ';
    fields.push({ name: noteLabel, value: truncate(note, 1000), inline: false });
  }

  const voucherNumber =
    payload?.voucherNumber ??
    task?.voucher_number ??
    task?.voucher_no ??
    task?.settlement?.voucher_number ??
    '';

  if (type === 'paid' && String(voucherNumber || '').trim()) {
    fields.push({
      name: 'เลขที่ใบสำคัญจ่าย',
      value: truncate(voucherNumber, 128),
      inline: true,
    });
  }

  return {
    embeds: [
      {
        title: truncate(titleText, 256),
        description: truncate(descLines.join('\n'), 4096),
        color,
        fields,
        timestamp: new Date().toISOString(),
        footer: {
          text: 'Flower2U Work Hub',
        },
      },
    ],
  };
}

export function buildQuotaWarningEmbed(bot: any = {}) {
  const botName = nonEmpty(bot?.name, 'LINE Bot');
  const used = Math.max(0, Number(bot?.monthly_push_count ?? 0) || 0);
  const limit = Math.max(1, Number(bot?.monthly_push_limit ?? 300) || 300);
  const percent = Math.round((used / limit) * 100);
  const month = nonEmpty(bot?.monthly_push_month, 'เดือนปัจจุบัน');

  const fields = [
    { name: 'บอท LINE OA', value: truncate(botName, 256), inline: true },
    { name: 'รอบเดือน', value: truncate(month, 64), inline: true },
    { name: 'การใช้งาน Push', value: `${used} / ${limit} (${percent}%)`, inline: true },
  ];

  if (bot?.line_official_id) {
    fields.push({
      name: 'LINE Official ID',
      value: truncate(bot.line_official_id, 128),
      inline: true,
    });
  }

  return {
    embeds: [
      {
        title: '⚠️ แจ้งเตือนโควต้า LINE Push ใกล้เต็ม',
        description: `บอท **${truncate(botName, 120)}** ใช้โควต้า LINE Push ไปแล้ว **${used}/${limit} ข้อความ (${percent}%)** กรุณาตรวจสอบหรือสลับไปใช้โควต้าสำรอง`,
        color: DISCORD_EVENT_COLORS.quota_warning,
        fields,
        timestamp: new Date().toISOString(),
        footer: {
          text: 'Flower2U LINE Quota Monitor',
        },
      },
    ],
  };
}

export function buildDailySummaryEmbed(stats: any = {}, appUrl?: string) {
  const baseUrl = normalizeBaseUrl(appUrl);
  const openCount = Number(stats?.openCount ?? 0) || 0;
  const inProgressCount = Number(stats?.inProgressCount ?? 0) || 0;
  const pendingReviewCount = Number(stats?.pendingReviewCount ?? 0) || 0;
  const rejectedCount = Number(stats?.rejectedCount ?? 0) || 0;
  const overdueCount = Number(stats?.overdueCount ?? 0) || 0;
  const waitingPayoutCount = Number(stats?.waitingPayoutCount ?? 0) || 0;
  const waitingPayoutTotal = Number(stats?.waitingPayoutTotal ?? 0) || 0;

  return {
    embeds: [
      {
        title: '📊 สรุปสถานะงานประจำวัน — Flower2U',
        description: `ภาพรวมสถานะงานทั้งหมดในระบบ • [เปิดหน้าจัดการงาน](${baseUrl}/tasks)`,
        color: DISCORD_EVENT_COLORS.daily_summary,
        fields: [
          { name: '📢 งานว่าง', value: `${openCount} งาน`, inline: true },
          { name: '🛠️ กำลังทำ', value: `${inProgressCount} งาน`, inline: true },
          { name: '📤 รอตรวจ', value: `${pendingReviewCount} งาน`, inline: true },
          { name: '❌ ปฏิเสธงาน', value: `${rejectedCount} งาน`, inline: true },
          { name: '⏰ เกินกำหนด', value: `${overdueCount} งาน`, inline: true },
          {
            name: '💰 รอโอนเงิน',
            value: `${waitingPayoutCount} งาน (฿${formatNumber(waitingPayoutTotal)})`,
            inline: true,
          },
        ],
        timestamp: new Date().toISOString(),
        footer: {
          text: 'Flower2U Daily Summary',
        },
      },
    ],
  };
}
