const DEFAULT_APP_URL = 'https://flower2youlukyee.vercel.app';

export const QUICK_REPLY_ITEMS = [
  { type: 'action', action: { type: 'message', label: 'งานว่าง', text: 'งานว่าง' } },
  { type: 'action', action: { type: 'message', label: 'งานค้าง', text: 'งานค้าง' } },
  { type: 'action', action: { type: 'message', label: 'แก้ไข', text: 'แก้ไข' } },
  { type: 'action', action: { type: 'message', label: 'ยอดเงิน', text: 'ยอดเงิน' } },
  { type: 'action', action: { type: 'message', label: 'วิธีทำ', text: 'วิธีทำ' } },
];

export function attachQuickReply(messageObj: Record<string, any>) {
  return {
    ...messageObj,
    quickReply: {
      items: QUICK_REPLY_ITEMS,
    },
  };
}

export function buildQuickReplyMenu(text?: string) {
  return attachQuickReply({
    type: 'text',
    text: nonEmptyText(text, 'เลือกเมนูที่ต้องการจากด้านล่างได้เลยค่ะ'),
  });
}

function normalizeBaseUrl(appUrl?: string): string {
  const raw = String(appUrl || DEFAULT_APP_URL).trim();
  const base = raw || DEFAULT_APP_URL;
  return base.replace(/\/+$/, '');
}

function nonEmptyText(value: unknown, fallback = '-'): string {
  const str = value == null ? '' : String(value).trim();
  return str || fallback;
}

function truncateText(value: unknown, maxLen: number): string {
  const str = nonEmptyText(value, '-');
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

function formatBaht(amount: unknown): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '฿0';
  return `฿${formatNumber(num)}`;
}

function formatQuantity(task: any): string {
  const qty = Number(task?.quantity);
  const qtyText = Number.isFinite(qty) && qty > 0 ? formatNumber(qty) : '1';
  const unit = nonEmptyText(task?.unit_label, 'ชิ้น');
  return `${qtyText} ${unit}`;
}

function formatDeadline(deadlineAt: unknown): string {
  if (!deadlineAt) return 'ไม่ระบุกำหนดส่ง';
  const date = new Date(String(deadlineAt));
  if (Number.isNaN(date.getTime())) {
    return nonEmptyText(deadlineAt, 'ไม่ระบุกำหนดส่ง');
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

function getProjectLabel(task: any): string {
  const proj = task?.projects || task?.project || null;
  const code = nonEmptyText(
    task?.project_code ?? proj?.project_code ?? proj?.code ?? '',
    ''
  );
  const name = nonEmptyText(
    task?.project_name ?? proj?.project_name ?? proj?.name ?? proj?.title ?? proj?.customer_name ?? '',
    ''
  );

  if (code && name && code !== name) {
    return `${code} · ${name}`;
  }
  if (name) return name;
  if (code) return code;
  if (task?.project_id) return String(task.project_id);
  return 'ไม่ระบุโปรเจกต์';
}

function getVoucherNumber(task: any): string {
  const raw =
    task?.voucher_number ??
    task?.voucher_no ??
    task?.payout_voucher_no ??
    task?.settlement?.voucher_number ??
    task?.settlement?.voucher_no ??
    '';
  return String(raw || '').trim();
}

function createHeader(bgColor: string, badgeText: string, titleText: string) {
  return {
    type: 'box',
    layout: 'vertical',
    backgroundColor: bgColor,
    paddingAll: '14px',
    spacing: 'xs',
    contents: [
      {
        type: 'text',
        text: nonEmptyText(badgeText, 'งาน'),
        color: '#FFFFFFCC',
        size: 'xs',
        weight: 'bold',
      },
      {
        type: 'text',
        text: truncateText(titleText, 120),
        color: '#FFFFFF',
        size: 'md',
        weight: 'bold',
        wrap: true,
      },
    ],
  };
}

function createInfoRow(label: string, value: unknown, valueColor = '#0F172A', bold = false) {
  return {
    type: 'box',
    layout: 'baseline',
    spacing: 'sm',
    contents: [
      {
        type: 'text',
        text: nonEmptyText(label, '-'),
        color: '#64748B',
        size: 'xs',
        flex: 3,
      },
      {
        type: 'text',
        text: truncateText(value, 240),
        color: valueColor,
        size: 'sm',
        weight: bold ? 'bold' : 'regular',
        flex: 7,
        wrap: true,
      },
    ],
  };
}

function createTaskDetailRows(task: any) {
  return [
    createInfoRow('โปรเจกต์', getProjectLabel(task)),
    createInfoRow('จำนวน', formatQuantity(task)),
    createInfoRow('กำหนดส่ง', formatDeadline(task?.deadline_at)),
    createInfoRow('ค่าตอบแทน', formatWage(task), '#0F766E', true),
  ];
}

function buildOpenTaskBubble(task: any, _appUrl?: string) {
  const title = nonEmptyText(task?.title, 'งานว่างใหม่');
  const taskId = nonEmptyText(task?.id, '');

  return {
    type: 'bubble',
    header: createHeader('#0284C7', 'งานว่างใหม่', title),
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '14px',
      contents: createTaskDetailRows(task),
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '12px',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#0284C7',
          height: 'sm',
          action: {
            type: 'postback',
            label: 'รับงานนี้',
            data: `action=claim&id=${taskId}`,
            displayText: 'รับงานนี้',
          },
        },
      ],
    },
  };
}

function buildAssignedTaskBubble(task: any, _appUrl?: string) {
  const title = nonEmptyText(task?.title, 'งานที่ได้รับมอบหมาย');
  const taskId = nonEmptyText(task?.id, '');

  return {
    type: 'bubble',
    header: createHeader('#4F46E5', 'งานที่ได้รับมอบหมาย', title),
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '14px',
      contents: createTaskDetailRows(task),
    },
    footer: {
      type: 'box',
      layout: 'horizontal',
      spacing: 'sm',
      paddingAll: '12px',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#4F46E5',
          height: 'sm',
          action: {
            type: 'postback',
            label: 'รับงาน',
            data: `action=accept&id=${taskId}`,
            displayText: 'รับงาน',
          },
        },
        {
          type: 'button',
          style: 'secondary',
          height: 'sm',
          action: {
            type: 'postback',
            label: 'ปฏิเสธ',
            data: `action=reject&id=${taskId}`,
            displayText: 'ปฏิเสธ',
          },
        },
      ],
    },
  };
}

function buildActiveTaskBubble(task: any, appUrl?: string) {
  if (task?.status === 'assigned') {
    return buildAssignedTaskBubble(task);
  }

  const baseUrl = normalizeBaseUrl(appUrl);
  const title = nonEmptyText(task?.title, 'งานค้าง');
  const taskId = nonEmptyText(task?.id, '');
  const taskUrl = `${baseUrl}/tasks?taskId=${encodeURIComponent(taskId)}`;
  const isPendingReview = task?.status === 'pending_review';

  const footerButtons: any[] = [
    {
      type: 'button',
      style: 'link',
      height: 'sm',
      action: {
        type: 'uri',
        label: 'เปิดดูวิธีทำ (เว็บ)',
        uri: taskUrl,
      },
    },
  ];

  if (!isPendingReview) {
    footerButtons.push({
      type: 'button',
      style: 'primary',
      color: '#059669',
      height: 'sm',
      action: {
        type: 'postback',
        label: 'ส่งตรวจงาน',
        data: `action=submit_review&id=${taskId}`,
        displayText: 'ส่งตรวจงาน',
      },
    });
  }

  return {
    type: 'bubble',
    header: createHeader(
      isPendingReview ? '#D97706' : '#059669',
      isPendingReview ? 'รอตรวจสอบ' : 'กำลังดำเนินการ',
      title
    ),
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '14px',
      contents: createTaskDetailRows(task),
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'xs',
      paddingAll: '12px',
      contents: footerButtons,
    },
  };
}

function buildRevisionBubble(task: any, appUrl?: string) {
  const baseUrl = normalizeBaseUrl(appUrl);
  const title = nonEmptyText(task?.title, 'งานที่ต้องแก้ไข');
  const taskId = nonEmptyText(task?.id, '');
  const taskUrl = `${baseUrl}/tasks?taskId=${encodeURIComponent(taskId)}`;
  const revisionNote = nonEmptyText(
    task?.revision_note,
    'กรุณาตรวจสอบรายละเอียดการแก้ไขบนเว็บ'
  );

  return {
    type: 'bubble',
    header: createHeader('#EA580C', 'แจ้งแก้ไขงาน', title),
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '14px',
      contents: [
        createInfoRow('โปรเจกต์', getProjectLabel(task)),
        createInfoRow('กำหนดส่ง', formatDeadline(task?.deadline_at)),
        {
          type: 'separator',
          margin: 'sm',
        },
        {
          type: 'text',
          text: 'รายละเอียดที่ต้องแก้ไข',
          color: '#EA580C',
          size: 'xs',
          weight: 'bold',
          margin: 'sm',
        },
        {
          type: 'text',
          text: truncateText(revisionNote, 500),
          color: '#1E293B',
          size: 'sm',
          wrap: true,
        },
      ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'xs',
      paddingAll: '12px',
      contents: [
        {
          type: 'button',
          style: 'link',
          height: 'sm',
          action: {
            type: 'uri',
            label: 'ดูรายละเอียดบนเว็บ',
            uri: taskUrl,
          },
        },
        {
          type: 'button',
          style: 'primary',
          color: '#EA580C',
          height: 'sm',
          action: {
            type: 'postback',
            label: 'ส่งตรวจใหม่',
            data: `action=submit_review&id=${taskId}`,
            displayText: 'ส่งตรวจใหม่',
          },
        },
      ],
    },
  };
}

function buildTutorialBubble(tutorial: any, appUrl?: string) {
  const baseUrl = normalizeBaseUrl(appUrl);
  const title = nonEmptyText(tutorial?.title, 'คู่มือวิธีทำ');
  const category = nonEmptyText(tutorial?.category, 'ทั่วไป');
  const tutorialId = nonEmptyText(tutorial?.id, '');
  const tutorialUrl = tutorialId
    ? `${baseUrl}/tutorials?tutorialId=${encodeURIComponent(tutorialId)}`
    : `${baseUrl}/tutorials`;

  const rate = Number(tutorial?.default_unit_rate ?? 0);
  const unit = nonEmptyText(tutorial?.unit_label, 'ชิ้น');
  const rateText = Number.isFinite(rate) && rate > 0
    ? `฿${formatNumber(rate)} / ${unit}`
    : 'ตามที่มอบหมาย';

  const bodyContents: any[] = [
    createInfoRow('หมวดหมู่', category),
    createInfoRow('ค่าแรงอ้างอิง', rateText, '#0F766E', true),
  ];

  if (tutorial?.description) {
    bodyContents.push({
      type: 'text',
      text: truncateText(tutorial.description, 160),
      color: '#475569',
      size: 'xs',
      wrap: true,
      margin: 'sm',
    });
  }

  return {
    type: 'bubble',
    header: createHeader('#0284C7', `วิธีทำ · ${category}`, title),
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '14px',
      contents: bodyContents,
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '12px',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#0284C7',
          height: 'sm',
          action: {
            type: 'uri',
            label: 'เปิดดูวิธีทำ',
            uri: tutorialUrl,
          },
        },
      ],
    },
  };
}

export function buildOpenTaskFlex(task: any, appUrl?: string) {
  const title = nonEmptyText(task?.title, 'งานว่างใหม่');
  return {
    type: 'flex',
    altText: truncateText(`งานว่างใหม่: ${title}`, 400),
    contents: buildOpenTaskBubble(task, appUrl),
  };
}

export function buildAssignedTaskFlex(task: any, appUrl?: string) {
  const title = nonEmptyText(task?.title, 'งานที่ได้รับมอบหมาย');
  return {
    type: 'flex',
    altText: truncateText(`งานใหม่: ${title}`, 400),
    contents: buildAssignedTaskBubble(task, appUrl),
  };
}

export function buildClaimSuccessFlex(task: any, appUrl?: string) {
  const baseUrl = normalizeBaseUrl(appUrl);
  const title = nonEmptyText(task?.title, 'งานของคุณ');
  const taskId = nonEmptyText(task?.id, '');
  const taskUrl = `${baseUrl}/tasks?taskId=${encodeURIComponent(taskId)}`;

  return {
    type: 'flex',
    altText: truncateText(`คุณได้รับงานนี้แล้ว: ${title}`, 400),
    contents: {
      type: 'bubble',
      header: createHeader('#059669', 'คุณได้รับงานนี้แล้ว', title),
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '14px',
        contents: createTaskDetailRows(task),
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        spacing: 'xs',
        paddingAll: '12px',
        contents: [
          {
            type: 'button',
            style: 'link',
            height: 'sm',
            action: {
              type: 'uri',
              label: 'เปิดดูวิธีทำ (เว็บ)',
              uri: taskUrl,
            },
          },
          {
            type: 'button',
            style: 'primary',
            color: '#059669',
            height: 'sm',
            action: {
              type: 'postback',
              label: 'ส่งตรวจงาน',
              data: `action=submit_review&id=${taskId}`,
              displayText: 'ส่งตรวจงาน',
            },
          },
        ],
      },
    },
  };
}

export function buildAlreadyClaimedFlex() {
  const message = 'งานนี้มีผู้รับดำเนินการเรียบร้อยแล้ว';
  return {
    type: 'flex',
    altText: message,
    contents: {
      type: 'bubble',
      header: createHeader('#64748B', 'แจ้งเตือนสถานะงาน', 'งานถูกรับไปแล้ว'),
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '14px',
        contents: [
          {
            type: 'text',
            text: message,
            color: '#334155',
            size: 'sm',
            wrap: true,
          },
        ],
      },
    },
  };
}

export function buildSubmittedReviewFlex(task: any) {
  const title = nonEmptyText(task?.title, 'งานที่ส่งตรวจ');
  const statusHeadline = 'ส่งตรวจงานแล้ว — สถานะ: รอตรวจสอบ';

  return {
    type: 'flex',
    altText: truncateText(`${statusHeadline} (${title})`, 400),
    contents: {
      type: 'bubble',
      header: createHeader('#D97706', 'รอตรวจสอบ', statusHeadline),
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '14px',
        contents: [
          createInfoRow('ชื่องาน', title, '#0F172A', true),
          createInfoRow('โปรเจกต์', getProjectLabel(task)),
          createInfoRow('จำนวน', formatQuantity(task)),
        ],
      },
    },
  };
}

export function buildRevisionFlex(task: any, appUrl?: string) {
  const title = nonEmptyText(task?.title, 'งานที่ต้องแก้ไข');
  return {
    type: 'flex',
    altText: truncateText(`ขอแก้ไขงาน: ${title}`, 400),
    contents: buildRevisionBubble(task, appUrl),
  };
}

export function buildPaidFlex(task: any) {
  const title = nonEmptyText(task?.title, 'งานที่ได้รับค่าตอบแทน');
  const amountText = formatWage(task, { allowZero: true });
  const voucherNumber = getVoucherNumber(task);

  const bodyContents: any[] = [
    createInfoRow('ชื่องาน', title, '#0F172A', true),
    createInfoRow('โปรเจกต์', getProjectLabel(task)),
    createInfoRow('ยอดโอน', amountText, '#0D9488', true),
  ];

  if (voucherNumber) {
    bodyContents.push(createInfoRow('เลขที่ใบสำคัญจ่าย', voucherNumber));
  }

  return {
    type: 'flex',
    altText: truncateText(`โอนเงินสำเร็จ ${amountText} — ${title}`, 400),
    contents: {
      type: 'bubble',
      header: createHeader('#0D9488', 'แจ้งโอนค่าตอบแทน', 'โอนเงินสำเร็จ'),
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '14px',
        contents: bodyContents,
      },
    },
  };
}

export function buildTaskCarousel(tasks: any[], mode?: string, appUrl?: string) {
  const emptyMessages: Record<string, string> = {
    open: 'ขณะนี้ยังไม่มีงานว่างในระบบค่ะ',
    active: 'ขณะนี้คุณยังไม่มีงานค้างที่ต้องทำค่ะ',
    revision: 'ไม่มีงานที่ต้องแก้ไขในขณะนี้ค่ะ',
    tutorials: 'ยังไม่มีคู่มือวิธีทำในระบบค่ะ',
  };

  if (!Array.isArray(tasks) || tasks.length === 0) {
    return buildQuickReplyMenu(emptyMessages[String(mode || '')] || 'ไม่พบรายการในขณะนี้ค่ะ');
  }

  const sliced = tasks.slice(0, 12);
  const bubbles = sliced.map((item) => {
    switch (mode) {
      case 'open':
        return buildOpenTaskBubble(item);
      case 'revision':
        return buildRevisionBubble(item, appUrl);
      case 'tutorials':
        return buildTutorialBubble(item, appUrl);
      case 'active':
      default:
        return buildActiveTaskBubble(item, appUrl);
    }
  });

  const altLabels: Record<string, string> = {
    open: `รายการงานว่าง (${bubbles.length} งาน)`,
    active: `รายการงานค้างของคุณ (${bubbles.length} งาน)`,
    revision: `รายการงานที่ต้องแก้ไข (${bubbles.length} งาน)`,
    tutorials: `คู่มือวิธีทำ (${bubbles.length} รายการ)`,
  };

  return {
    type: 'flex',
    altText: altLabels[String(mode || '')] || `รายการงาน (${bubbles.length} รายการ)`,
    contents: {
      type: 'carousel',
      contents: bubbles,
    },
  };
}

export function buildWalletSummaryFlex({
  staffName = '',
  yearMonth = '',
  waitingTotal = 0,
  paidTotal = 0,
  waitingCount = 0,
  paidCount = 0,
}: {
  staffName?: string;
  yearMonth?: string;
  waitingTotal?: number;
  paidTotal?: number;
  waitingCount?: number;
  paidCount?: number;
} = {}) {
  const safeWaiting = Number(waitingTotal) || 0;
  const safePaid = Number(paidTotal) || 0;
  const safeWaitingCount = Number(waitingCount) || 0;
  const safePaidCount = Number(paidCount) || 0;
  const grandTotal = safeWaiting + safePaid;

  const periodLabel = nonEmptyText(yearMonth, 'เดือนปัจจุบัน');
  const subtitle = staffName ? `${staffName} · ${periodLabel}` : periodLabel;

  return {
    type: 'flex',
    altText: truncateText(
      `สรุปยอดเงิน ${periodLabel}: รอโอน ${formatBaht(safeWaiting)} | โอนแล้ว ${formatBaht(safePaid)}`,
      400
    ),
    contents: {
      type: 'bubble',
      header: createHeader('#0D9488', 'สรุปยอดค่าตอบแทน', subtitle),
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '14px',
        contents: [
          createInfoRow(
            `รอโอน (${safeWaitingCount} งาน)`,
            formatBaht(safeWaiting),
            '#D97706',
            true
          ),
          createInfoRow(
            `โอนแล้ว (${safePaidCount} งาน)`,
            formatBaht(safePaid),
            '#0D9488',
            true
          ),
          {
            type: 'separator',
            margin: 'md',
          },
          createInfoRow(
            'รวมเดือนนี้',
            formatBaht(grandTotal),
            '#0F172A',
            true
          ),
        ],
      },
    },
  };
}
