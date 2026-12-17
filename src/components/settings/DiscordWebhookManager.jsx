import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Edit3,
  Eye,
  EyeOff,
  FileBarChart2,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import ModalShell from '../common/ModalShell.jsx';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import Toast from '../common/Toast.jsx';
import { useModalCloseGuard } from '../../hooks/useModalCloseGuard.jsx';
import {
  fetchDiscordWebhooks,
  saveDiscordWebhook,
  deleteDiscordWebhook,
  sendTestNotification,
  triggerDiscordDailySummary
} from '../../services/workAssignmentService.js';
import { discordWebhookFormSchema } from '../../schemas/workHubSchema.js';
import { sanitizeUserError } from '../../utils/sanitizeUserError.js';

const DISCORD_EVENT_OPTIONS = [
  { key: 'created', label: 'สร้างงานใหม่' },
  { key: 'claimed', label: 'กดรับงานว่าง' },
  { key: 'accepted', label: 'ตอบรับงานแล้ว' },
  { key: 'rejected', label: 'ปฏิเสธงาน' },
  { key: 'submitted', label: 'ส่งงานรอตรวจ' },
  { key: 'revision_requested', label: 'ส่งกลับแก้ไข' },
  { key: 'waiting_payout', label: 'ตรวจผ่านรอจ่าย' },
  { key: 'paid', label: 'โอนเงินสำเร็จ' },
  { key: 'daily_summary', label: 'สรุปภาพรวมงานประจำวัน' }
];

const DEFAULT_DISCORD_EVENTS = {
  created: true,
  claimed: true,
  accepted: true,
  rejected: true,
  submitted: true,
  revision_requested: true,
  waiting_payout: true,
  paid: true,
  daily_summary: true
};

function createEmptyWebhookForm() {
  return {
    id: null,
    name: '',
    webhook_url: '',
    events: { ...DEFAULT_DISCORD_EVENTS },
    is_active: true
  };
}

function resolveWebhookEvents(rawEvents) {
  const src = rawEvents && typeof rawEvents === 'object' ? rawEvents : {};
  const merged = { ...DEFAULT_DISCORD_EVENTS };
  for (const item of DISCORD_EVENT_OPTIONS) {
    if (typeof src[item.key] === 'boolean') {
      merged[item.key] = src[item.key];
    }
  }
  return merged;
}

function maskDiscordWebhookUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return 'https://discord.com/api/webhooks/••••••';
  const match = /^(https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/)/i.exec(raw);
  if (match) {
    return `${match[1]}••••••`;
  }
  return 'https://discord.com/api/webhooks/••••••';
}

export default function DiscordWebhookManager({ onToast = null }) {
  const [webhooks, setWebhooks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [localToast, setLocalToast] = useState(null);

  const [revealedCardUrls, setRevealedCardUrls] = useState({});
  const [busyWebhookId, setBusyWebhookId] = useState('');
  const [testingWebhookId, setTestingWebhookId] = useState('');
  const [isSendingDailySummary, setIsSendingDailySummary] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Add/Edit Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formState, setFormState] = useState(createEmptyWebhookForm);
  const [showModalUrl, setShowModalUrl] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSavingForm, setIsSavingForm] = useState(false);

  const onToastRef = useRef(onToast);
  const hasLoadedOnceRef = useRef(false);

  useEffect(() => {
    onToastRef.current = onToast;
  }, [onToast]);

  const notify = useCallback((message, type = 'info') => {
    if (typeof onToastRef.current === 'function') {
      onToastRef.current(message, type);
    } else {
      setLocalToast({ message, type });
    }
  }, []);

  const loadWebhooks = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent && !hasLoadedOnceRef.current) {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }
      try {
        const rows = await fetchDiscordWebhooks();
        setWebhooks(Array.isArray(rows) ? rows : []);
      } catch (err) {
        notify(sanitizeUserError(err, 'ไม่สามารถโหลดรายการ Discord Webhook ได้'), 'error');
      } finally {
        hasLoadedOnceRef.current = true;
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    loadWebhooks({ silent: false });
  }, [loadWebhooks]);

  const closeFormDirect = useCallback(() => {
    setIsFormOpen(false);
    setFormError('');
    setShowModalUrl(false);
  }, []);

  const closeGuard = useModalCloseGuard({
    isOpen: isFormOpen,
    onClose: closeFormDirect,
    watch: formState,
    disabled: isSavingForm
  });

  const handleOpenAddModal = () => {
    setFormState(createEmptyWebhookForm());
    setFormError('');
    setShowModalUrl(false);
    setIsFormOpen(true);
  };

  const handleOpenEditModal = (wh) => {
    setFormState({
      id: wh.id,
      name: wh.name || '',
      webhook_url: wh.webhook_url || '',
      events: resolveWebhookEvents(wh.events),
      is_active: wh.is_active !== false
    });
    setFormError('');
    setShowModalUrl(false);
    setIsFormOpen(true);
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    if (isSavingForm) return;
    setFormError('');

    const payload = {
      id: formState.id || undefined,
      name: formState.name,
      webhook_url: formState.webhook_url,
      events: resolveWebhookEvents(formState.events),
      is_active: Boolean(formState.is_active)
    };

    const parsed = discordWebhookFormSchema.safeParse(payload);
    if (!parsed.success) {
      const msg =
        parsed.error.issues?.map((i) => i.message).filter(Boolean).join(', ') ||
        'กรุณาตรวจสอบข้อมูล Discord Webhook ให้ถูกต้อง';
      setFormError(msg);
      return;
    }

    setIsSavingForm(true);
    try {
      await saveDiscordWebhook(payload);
      notify(
        formState.id
          ? 'บันทึกการแก้ไข Discord Webhook เรียบร้อยแล้ว'
          : 'เพิ่ม Discord Webhook เรียบร้อยแล้ว',
        'success'
      );
      closeFormDirect();
      await loadWebhooks({ silent: true });
    } catch (err) {
      const msg = sanitizeUserError(err, 'ไม่สามารถบันทึก Discord Webhook ได้');
      setFormError(msg);
      notify(msg, 'error');
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleToggleWebhookActive = async (wh) => {
    if (!wh?.id || busyWebhookId === wh.id) return;
    const prevActive = wh.is_active !== false;
    const nextActive = !prevActive;

    setBusyWebhookId(wh.id);
    setWebhooks((prev) =>
      prev.map((item) => (item.id === wh.id ? { ...item, is_active: nextActive } : item))
    );

    try {
      const updated = await saveDiscordWebhook({
        ...wh,
        events: resolveWebhookEvents(wh.events),
        is_active: nextActive
      });
      if (updated) {
        setWebhooks((prev) => prev.map((item) => (item.id === wh.id ? updated : item)));
      }
      notify(nextActive ? 'เปิดใช้งานการแจ้งเตือน Discord แล้ว' : 'ปิดใช้งานชั่วคราวแล้ว', 'success');
    } catch (err) {
      setWebhooks((prev) =>
        prev.map((item) => (item.id === wh.id ? { ...item, is_active: prevActive } : item))
      );
      notify(sanitizeUserError(err, 'ไม่สามารถเปลี่ยนสถานะ Discord Webhook ได้'), 'error');
    } finally {
      setBusyWebhookId('');
    }
  };

  const handleToggleWebhookEvent = async (wh, eventKey) => {
    if (!wh?.id || busyWebhookId === wh.id) return;
    const prevEvents = resolveWebhookEvents(wh.events);
    const nextEvents = {
      ...prevEvents,
      [eventKey]: !prevEvents[eventKey]
    };

    setBusyWebhookId(wh.id);
    setWebhooks((prev) =>
      prev.map((item) => (item.id === wh.id ? { ...item, events: nextEvents } : item))
    );

    try {
      const updated = await saveDiscordWebhook({
        ...wh,
        events: nextEvents
      });
      if (updated) {
        setWebhooks((prev) => prev.map((item) => (item.id === wh.id ? updated : item)));
      }
      notify('อัปเดตรายการเหตุการณ์แจ้งเตือนแล้ว', 'success');
    } catch (err) {
      setWebhooks((prev) =>
        prev.map((item) => (item.id === wh.id ? { ...item, events: prevEvents } : item))
      );
      notify(sanitizeUserError(err, 'ไม่สามารถบันทึกเหตุการณ์แจ้งเตือนได้'), 'error');
    } finally {
      setBusyWebhookId('');
    }
  };

  const handleSendTest = async (wh) => {
    if (!wh?.id || testingWebhookId) return;
    setTestingWebhookId(wh.id);
    try {
      await sendTestNotification({ channel: 'discord', webhookId: wh.id });
      notify(`ส่งข้อความทดสอบเข้า Discord "${wh.name}" เรียบร้อยแล้ว`, 'success');
    } catch (err) {
      notify(
        sanitizeUserError(err, 'ส่งข้อความทดสอบเข้า Discord ไม่สำเร็จ กรุณาตรวจสอบลิงก์'),
        'error'
      );
    } finally {
      setTestingWebhookId('');
    }
  };

  const handleTriggerDailySummary = async () => {
    if (isSendingDailySummary) return;
    setIsSendingDailySummary(true);
    try {
      await triggerDiscordDailySummary();
      notify('ส่งสรุปภาพรวมงานวันนี้ไปยัง Discord เรียบร้อยแล้ว', 'success');
    } catch (err) {
      notify(sanitizeUserError(err, 'ไม่สามารถส่งสรุปภาพรวมงานวันนี้ไปยัง Discord ได้'), 'error');
    } finally {
      setIsSendingDailySummary(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteDiscordWebhook(deleteTarget.id);
      setWebhooks((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      notify(`ลบ "${deleteTarget.name}" เรียบร้อยแล้ว`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      notify(sanitizeUserError(err, 'ไม่สามารถลบ Discord Webhook ได้'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const setAllModalEvents = (value) => {
    const next = {};
    for (const evt of DISCORD_EVENT_OPTIONS) {
      next[evt.key] = value;
    }
    setFormState((prev) => ({ ...prev, events: next }));
  };

  return (
    <section className="bg-white p-4 sm:p-6 lg:p-7 rounded-2xl sm:rounded-[2rem] border border-slate-200/80 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 inline-flex items-center justify-center shrink-0">
              <Bell aria-hidden="true" className="w-5 h-5" />
            </span>
            <span className="leading-snug">การแจ้งเตือน Discord ผู้บริหาร &amp; หัวหน้างาน</span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            ส่งรายงานความคืบหน้างาน การตรวจงาน และสรุปภาพรวมประจำวันเข้าห้อง Discord อัตโนมัติ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadWebhooks({ silent: true })}
            disabled={isRefreshing || isLoading}
            aria-label="รีเฟรชรายการ Discord Webhook"
            title="รีเฟรช"
            className="min-w-11 min-h-11 px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 inline-flex items-center justify-center transition-colors active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              aria-hidden="true"
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`}
            />
          </button>
          <button
            type="button"
            onClick={handleTriggerDailySummary}
            disabled={isSendingDailySummary || webhooks.length === 0}
            className="min-h-11 px-4 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {isSendingDailySummary ? (
              <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
            ) : (
              <FileBarChart2 aria-hidden="true" className="w-4 h-4" />
            )}
            <span>ส่งสรุปภาพรวมงานวันนี้</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="min-h-11 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-indigo-600/20 inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <span>+ เพิ่ม Discord Webhook</span>
          </button>
        </div>
      </div>

      {/* Loading / Empty / List */}
      {isLoading ? (
        <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-slate-500">
          <Loader2 aria-hidden="true" className="w-6 h-6 animate-spin text-indigo-600" />
          <span className="text-sm font-medium">กำลังโหลดรายการ Discord Webhook...</span>
        </div>
      ) : webhooks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 sm:p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 mx-auto flex items-center justify-center">
            <Bell aria-hidden="true" className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm sm:text-base font-bold text-slate-800">
              ยังไม่มี Discord Webhook ในระบบ
            </p>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              เพิ่มลิงก์ Webhook จากห้อง Discord เพื่อรับแจ้งเตือนทุกสถานะงานและสรุปภาพรวมประจำวัน
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="min-h-11 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-colors active:scale-[0.98] cursor-pointer"
          >
            <span>+ เพิ่ม Discord Webhook</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {webhooks.map((wh) => {
            const events = resolveWebhookEvents(wh.events);
            const isActive = wh.is_active !== false;
            const isRevealed = Boolean(revealedCardUrls[wh.id]);
            const isBusy = busyWebhookId === wh.id;

            return (
              <article
                key={wh.id}
                className="rounded-2xl border border-slate-200/90 bg-slate-50/40 p-4 sm:p-5 space-y-4 transition-colors hover:border-slate-300/90"
              >
                {/* Top row: Name + Active Switch */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-black text-slate-900 break-words">
                        {wh.name}
                      </h4>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${
                            isActive ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {isActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                      </span>
                    </div>

                    {/* Masked URL preview with eye toggle */}
                    <div className="flex items-center gap-2">
                      <code className="text-xs font-mono text-slate-600 bg-white border border-slate-200/80 px-2.5 py-1.5 rounded-lg break-all">
                        {isRevealed ? wh.webhook_url : maskDiscordWebhookUrl(wh.webhook_url)}
                      </code>
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedCardUrls((prev) => ({ ...prev, [wh.id]: !prev[wh.id] }))
                        }
                        aria-label={isRevealed ? 'ซ่อนลิงก์ Webhook' : 'แสดงลิงก์ Webhook'}
                        title={isRevealed ? 'ซ่อนลิงก์' : 'แสดงลิงก์'}
                        className="min-w-10 min-h-10 rounded-xl bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-800 border border-slate-200 inline-flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        {isRevealed ? (
                          <EyeOff aria-hidden="true" className="w-4 h-4" />
                        ) : (
                          <Eye aria-hidden="true" className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Active switch */}
                  <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center">
                    <span className="text-xs font-bold text-slate-600">
                      {isActive ? 'เปิดรับแจ้งเตือน' : 'พักชั่วคราว'}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isActive}
                      aria-label={`สลับสถานะการใช้งาน ${wh.name}`}
                      disabled={isBusy}
                      onClick={() => handleToggleWebhookActive(wh)}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 cursor-pointer ${
                        isActive ? 'bg-indigo-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                          isActive ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* 9 Event Checkboxes */}
                <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">
                      เลือกเหตุการณ์ที่ต้องการส่งเข้าห้องนี้
                    </span>
                    {isBusy && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
                        <Loader2 aria-hidden="true" className="w-3.5 h-3.5 animate-spin" />
                        <span>กำลังบันทึก...</span>
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {DISCORD_EVENT_OPTIONS.map((evt) => {
                      const checked = Boolean(events[evt.key]);
                      return (
                        <label
                          key={evt.key}
                          className={`min-h-11 px-3 py-2 rounded-xl border flex items-center gap-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer select-none ${
                            checked
                              ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
                              : 'bg-slate-50/70 border-slate-200 text-slate-600 hover:bg-slate-100/70'
                          } ${isBusy ? 'opacity-60 pointer-events-none' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isBusy}
                            onChange={() => handleToggleWebhookEvent(wh, evt.key)}
                            className="w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                          />
                          <span className="leading-snug">{evt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => handleSendTest(wh)}
                    disabled={testingWebhookId === wh.id}
                    className="min-h-11 px-4 py-2 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] disabled:opacity-60 cursor-pointer flex-1 sm:flex-none"
                  >
                    {testingWebhookId === wh.id ? (
                      <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send aria-hidden="true" className="w-4 h-4" />
                    )}
                    <span>ทดสอบส่งเข้า Discord</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(wh)}
                    className="min-h-11 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer"
                  >
                    <Edit3 aria-hidden="true" className="w-4 h-4" />
                    <span>แก้ไข</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(wh)}
                    className="min-h-11 px-4 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer"
                  >
                    <Trash2 aria-hidden="true" className="w-4 h-4" />
                    <span>ลบ</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add/Edit Discord Webhook Modal */}
      <ModalShell
        isOpen={isFormOpen}
        onClose={closeGuard.requestClose}
        closeOnBackdrop={false}
        title={formState.id ? 'แก้ไข Discord Webhook' : 'เพิ่ม Discord Webhook ใหม่'}
        subtitle="เชื่อมต่อห้อง Discord เพื่อรับแจ้งเตือนความคืบหน้างานแบบเรียลไทม์"
        size="max-w-xl"
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={closeGuard.requestClose}
              disabled={isSavingForm}
              className="min-h-11 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              form="discord-webhook-editor-form"
              disabled={isSavingForm}
              className="min-h-11 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSavingForm && <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />}
              <span>{formState.id ? 'บันทึกการแก้ไข' : 'บันทึก Webhook'}</span>
            </button>
          </div>
        }
      >
        <form id="discord-webhook-editor-form" onSubmit={handleSaveForm} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-semibold"
            >
              {formError}
            </div>
          )}

          <div>
            <label
              htmlFor="discord-wh-name"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              ชื่อช่องแจ้งเตือน Discord <span className="text-rose-500">*</span>
            </label>
            <input
              id="discord-wh-name"
              type="text"
              required
              value={formState.name}
              onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="เช่น ห้องแจ้งเตือนผู้บริหาร / ห้องตรวจงาน"
              className="w-full min-h-11 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="discord-wh-url"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Discord Webhook URL <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                id="discord-wh-url"
                type={showModalUrl ? 'text' : 'password'}
                required
                autoComplete="off"
                value={formState.webhook_url}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, webhook_url: e.target.value }))
                }
                placeholder="https://discord.com/api/webhooks/..."
                className="w-full min-h-11 pl-3.5 pr-12 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => setShowModalUrl((v) => !v)}
                aria-label={showModalUrl ? 'ซ่อนลิงก์ Webhook' : 'แสดงลิงก์ Webhook'}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-10 min-h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {showModalUrl ? (
                  <EyeOff aria-hidden="true" className="w-4 h-4" />
                ) : (
                  <Eye aria-hidden="true" className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              คัดลอกลิงก์จากตั้งค่าห้อง Discord → Integrations → Webhooks
            </p>
          </div>

          {/* Event checkboxes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">เหตุการณ์ที่ต้องการแจ้งเตือน</span>
              <div className="flex items-center gap-3 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setAllModalEvents(true)}
                  className="text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  เลือกทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => setAllModalEvents(false)}
                  className="text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  ล้างทั้งหมด
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DISCORD_EVENT_OPTIONS.map((evt) => {
                const checked = Boolean(formState.events?.[evt.key]);
                return (
                  <label
                    key={evt.key}
                    className={`min-h-11 px-3 py-2 rounded-xl border flex items-center gap-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer select-none ${
                      checked
                        ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100/70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setFormState((prev) => ({
                          ...prev,
                          events: {
                            ...resolveWebhookEvents(prev.events),
                            [evt.key]: !checked
                          }
                        }))
                      }
                      className="w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                    />
                    <span className="leading-snug">{evt.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Active toggle */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <ShieldCheck aria-hidden="true" className="w-4 h-4 text-indigo-600" />
                <span>เปิดใช้งาน Webhook นี้</span>
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                ปิดชั่วคราวหากยังไม่ต้องการส่งแจ้งเตือนไปยังห้องนี้
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(formState.is_active)}
              aria-label="เปิดใช้งาน Discord Webhook"
              onClick={() =>
                setFormState((prev) => ({ ...prev, is_active: !prev.is_active }))
              }
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                formState.is_active ? 'bg-indigo-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  formState.is_active ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </form>
      </ModalShell>

      {closeGuard.closeConfirmDialog}

      {/* Confirm Delete Webhook */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="ยืนยันการลบ Discord Webhook"
        message={
          deleteTarget
            ? `ต้องการลบการเชื่อมต่อ "${deleteTarget.name}" ออกจากระบบหรือไม่?`
            : ''
        }
        confirmText="ลบ Webhook"
        cancelText="ยกเลิก"
        type="danger"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !isDeleting && setDeleteTarget(null)}
      />

      {localToast && (
        <Toast
          message={localToast.message}
          type={localToast.type}
          onClose={() => setLocalToast(null)}
        />
      )}
    </section>
  );
}
