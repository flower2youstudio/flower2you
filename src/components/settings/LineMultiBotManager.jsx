import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Loader2,
  Maximize2,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Unlink,
  Upload,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import ModalShell from '../common/ModalShell.jsx';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import DbCombobox from '../common/DbCombobox.jsx';
import StatusDropdown from '../common/StatusDropdown.jsx';
import Toast from '../common/Toast.jsx';
import { useModalCloseGuard } from '../../hooks/useModalCloseGuard.jsx';
import {
  fetchLineBots,
  saveLineBot,
  deleteLineBot,
  fetchStaffLineBindings,
  generateStaffLineLinkCode,
  bindStaffLineUserId,
  unlinkStaffLineBinding,
  sendTestNotification,
  syncLineBotQuotas
} from '../../services/workAssignmentService.js';
import { db } from '../../services/db.js';
import { lineBotFormSchema } from '../../schemas/workHubSchema.js';
import { uploadTutorialImageToDrive } from '../../utils/tutorialMedia.js';
import { processImageUrl } from '../../utils/formatters.jsx';
import { sanitizeUserError } from '../../utils/sanitizeUserError.js';

const LINE_PUSH_EVENT_OPTIONS = [
  { key: 'new_assigned', label: 'งานระบุตัวใหม่' },
  { key: 'new_open', label: 'งานว่างใหม่' },
  { key: 'revision_requested', label: 'ส่งกลับแก้ไข' },
  { key: 'waiting_payout', label: 'ตรวจผ่านรอจ่าย' },
  { key: 'paid', label: 'โอนเงินสำเร็จ' }
];

const DEFAULT_PUSH_EVENTS = {
  new_assigned: true,
  new_open: true,
  revision_requested: true,
  waiting_payout: true,
  paid: true
};

const ROUTING_MODE_OPTIONS = [
  {
    value: 'assigned_staff',
    label: 'เฉพาะพนักงาน',
    color: 'bg-slate-100 text-slate-700 border-slate-200'
  },
  {
    value: 'shared_pool',
    label: 'บอทกลาง',
    color: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  }
];

const LINE_USER_ID_REGEX = /^[UCR][A-Za-z0-9_-]{8,63}$/;
const EMBEDDED_LINE_USER_ID_REGEX = /\b([UCR][0-9a-fA-F]{32})\b/;

function extractLineUserId(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const embedded = EMBEDDED_LINE_USER_ID_REGEX.exec(trimmed);
  if (embedded) return embedded[1];
  return LINE_USER_ID_REGEX.test(trimmed) ? trimmed : '';
}

function cleanPastedLineUserId(raw) {
  const text = String(raw || '');
  if (/\s/.test(text.trim())) {
    const embedded = EMBEDDED_LINE_USER_ID_REGEX.exec(text);
    if (embedded) return embedded[1];
  }
  return text;
}

function createEmptyBotForm() {
  return {
    id: null,
    name: '',
    line_official_id: '',
    qr_image_url: '',
    qr_drive_file_id: '',
    channel_access_token: '',
    channel_secret: '',
    routing_mode: 'shared_pool',
    linked_staff_id: '',
    initial_line_user_id: '',
    monthly_push_limit: 300,
    push_events: { ...DEFAULT_PUSH_EVENTS },
    is_active: true
  };
}

function getStaffId(staff) {
  if (!staff) return '';
  return String(staff.id || staff.staff_code || staff.staffCode || '').trim();
}

function getStaffLabel(staff) {
  if (!staff) return '';
  const base = String(staff.full_name || staff.name || staff.nickname || staff.username || '').trim();
  const nick = String(staff.nickname || '').trim();
  if (base && nick && nick !== base) return `${base} (${nick})`;
  return base || getStaffId(staff);
}

function resolvePushEvents(rawEvents) {
  const src = rawEvents && typeof rawEvents === 'object' ? rawEvents : {};
  const merged = { ...DEFAULT_PUSH_EVENTS };
  for (const item of LINE_PUSH_EVENT_OPTIONS) {
    if (typeof src[item.key] === 'boolean') {
      merged[item.key] = src[item.key];
    }
  }
  return merged;
}

function getQuotaTheme(count, limit) {
  const safeLimit = Math.max(1, Number(limit) || 300);
  const safeCount = Math.max(0, Number(count) || 0);
  const pct = Math.min(100, Math.round((safeCount / safeLimit) * 100));
  if (pct >= 95) {
    return {
      pct,
      barClass: 'bg-rose-500',
      textClass: 'text-rose-700',
      bgClass: 'bg-rose-50 border-rose-200/80'
    };
  }
  if (pct >= 80) {
    return {
      pct,
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700',
      bgClass: 'bg-amber-50 border-amber-200/80'
    };
  }
  return {
    pct,
    barClass: 'bg-emerald-500',
    textClass: 'text-emerald-700',
    bgClass: 'bg-emerald-50/70 border-emerald-200/80'
  };
}

export default function LineMultiBotManager({
  staffList = [],
  lineBotQrFolderId = '',
  driveUploadUrl = '',
  onToast = null
}) {
  const [bots, setBots] = useState([]);
  const [bindings, setBindings] = useState([]);
  const [fallbackStaff, setFallbackStaff] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [localToast, setLocalToast] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [savingEventsBotId, setSavingEventsBotId] = useState('');
  const [testingBotId, setTestingBotId] = useState('');
  const [liveQuotaByBot, setLiveQuotaByBot] = useState({});
  const [syncingQuotaBotId, setSyncingQuotaBotId] = useState('');

  // Account binding state per bot
  const [selectedBindStaffByBot, setSelectedBindStaffByBot] = useState({});
  const [bindStaffQueryByBot, setBindStaffQueryByBot] = useState({});
  const [generatingCodeBotId, setGeneratingCodeBotId] = useState('');
  const [generatedCodeByBot, setGeneratedCodeByBot] = useState({});
  const [manualLineIdByBot, setManualLineIdByBot] = useState({});
  const [bindingManualBotId, setBindingManualBotId] = useState('');
  const [expandedBindFormByBot, setExpandedBindFormByBot] = useState({});

  // Modals & confirm dialogs
  const [qrModalBot, setQrModalBot] = useState(null);
  const [deleteTargetBot, setDeleteTargetBot] = useState(null);
  const [isDeletingBot, setIsDeletingBot] = useState(false);
  const [unlinkTarget, setUnlinkTarget] = useState(null);
  const [isUnlinking, setIsUnlinking] = useState(false);

  // Add/Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formState, setFormState] = useState(createEmptyBotForm);
  const [linkedStaffQuery, setLinkedStaffQuery] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSavingForm, setIsSavingForm] = useState(false);
  const [isUploadingQr, setIsUploadingQr] = useState(false);

  const qrFileInputRef = useRef(null);
  const copyTimerRef = useRef(null);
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

  // Read-only staff fallback from local directory when prop is empty
  useEffect(() => {
    if (Array.isArray(staffList) && staffList.length > 0) return undefined;
    let cancelled = false;
    const loadLocalStaff = async () => {
      try {
        if (!db?.staff) return;
        const rows = await db.staff.toArray();
        if (!cancelled && Array.isArray(rows)) {
          setFallbackStaff(rows);
        }
      } catch {
        // Ignore unavailable local staff cache
      }
    };
    loadLocalStaff();
    return () => {
      cancelled = true;
    };
  }, [staffList]);

  const effectiveStaffList = useMemo(() => {
    const raw = Array.isArray(staffList) && staffList.length > 0 ? staffList : fallbackStaff;
    return raw.filter((s) => s && s.is_active !== false && getStaffId(s));
  }, [staffList, fallbackStaff]);

  const staffMap = useMemo(() => {
    const map = new Map();
    const raw = Array.isArray(staffList) && staffList.length > 0 ? staffList : fallbackStaff;
    for (const s of raw) {
      const id = getStaffId(s);
      if (id) map.set(id, s);
      if (s?.staff_code) map.set(String(s.staff_code).trim(), s);
      if (s?.staffCode) map.set(String(s.staffCode).trim(), s);
    }
    return map;
  }, [staffList, fallbackStaff]);

  const staffOptions = useMemo(
    () =>
      effectiveStaffList.map((s) => {
        const id = getStaffId(s);
        const label = getStaffLabel(s);
        return {
          id,
          value: label,
          label,
          badge: id,
          sublabel: s.phone || s.position || '',
          keywords: `${label} ${id} ${s.nickname || ''} ${s.username || ''} ${s.phone || ''}`,
          raw: s
        };
      }),
    [effectiveStaffList]
  );

  const resolveStaffName = useCallback(
    (staffId) => {
      const clean = String(staffId || '').trim();
      if (!clean) return '';
      const found = staffMap.get(clean);
      return found ? getStaffLabel(found) : clean;
    },
    [staffMap]
  );

  const syncLiveQuotas = useCallback(
    async (targetBotId = null, { showToastOnManual = false } = {}) => {
      setSyncingQuotaBotId(targetBotId || '__all__');
      try {
        const res = await syncLineBotQuotas(targetBotId);
        if (res?.ok && Array.isArray(res.quotas) && res.quotas.length > 0) {
          const byId = {};
          for (const q of res.quotas) {
            if (q?.botId) {
              byId[q.botId] = q;
            }
          }
          setLiveQuotaByBot((prev) => ({ ...prev, ...byId }));
          setBots((prev) =>
            prev.map((b) => {
              const q = byId[b.id];
              if (!q) return b;
              return {
                ...b,
                monthly_push_count: q.used,
                monthly_push_limit: q.limit ?? b.monthly_push_limit
              };
            })
          );
          if (showToastOnManual) {
            notify('อัปเดตโควต้าล่าสุดจาก LINE เรียบร้อยแล้ว', 'success');
          }
        } else if (showToastOnManual) {
          notify('ยังไม่สามารถดึงโควต้าสดจาก LINE ได้ในขณะนี้', 'warning');
        }
      } catch {
        if (showToastOnManual) {
          notify('ยังไม่สามารถดึงโควต้าสดจาก LINE ได้ในขณะนี้', 'warning');
        }
      } finally {
        setSyncingQuotaBotId('');
      }
    },
    [notify]
  );

  const loadAll = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent && !hasLoadedOnceRef.current) {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }
      try {
        const [botRows, bindingRows] = await Promise.all([
          fetchLineBots(),
          fetchStaffLineBindings()
        ]);
        const safeBots = Array.isArray(botRows) ? botRows : [];
        setBots(safeBots);
        setBindings(Array.isArray(bindingRows) ? bindingRows : []);
        if (safeBots.length > 0) {
          syncLiveQuotas(null).catch(() => {});
        }
      } catch (err) {
        notify(sanitizeUserError(err, 'ไม่สามารถโหลดรายการ LINE Bot ได้'), 'error');
      } finally {
        hasLoadedOnceRef.current = true;
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [notify, syncLiveQuotas]
  );

  useEffect(() => {
    loadAll({ silent: false });
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [loadAll]);

  const handleCopyText = useCallback(
    async (text, key, successMessage = 'คัดลอกเรียบร้อยแล้ว') => {
      if (!text) return;
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const textarea = document.createElement('textarea');
          textarea.value = text;
          textarea.setAttribute('readonly', '');
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.select();
          document.execCommand('copy');
          document.body.removeChild(textarea);
        }
        setCopiedKey(key);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedKey(''), 2000);
        notify(successMessage, 'success');
      } catch {
        notify('ไม่สามารถคัดลอกข้อความได้ กรุณาคัดลอกด้วยตนเอง', 'warning');
      }
    },
    [notify]
  );

  const closeFormDirect = useCallback(() => {
    setIsFormOpen(false);
    setFormError('');
    setShowToken(false);
    setShowSecret(false);
  }, []);

  const closeGuard = useModalCloseGuard({
    isOpen: isFormOpen,
    onClose: closeFormDirect,
    watch: formState,
    disabled: isSavingForm || isUploadingQr
  });

  const handleOpenAddModal = () => {
    setFormState(createEmptyBotForm());
    setLinkedStaffQuery('');
    setFormError('');
    setShowToken(false);
    setShowSecret(false);
    setIsFormOpen(true);
  };

  const handleOpenEditModal = (bot) => {
    const linkedId = String(bot?.linked_staff_id || '').trim();
    const matchedBinding = linkedId
      ? bindings.find(
          (b) =>
            String(b.bot_id) === String(bot.id) &&
            String(b.staff_id) === linkedId &&
            Boolean(String(b.line_user_id || '').trim())
        )
      : null;
    setFormState({
      id: bot.id,
      name: bot.name || '',
      line_official_id: bot.line_official_id || '',
      qr_image_url: bot.qr_image_url || '',
      qr_drive_file_id: bot.qr_drive_file_id || '',
      channel_access_token: bot.channel_access_token || '',
      channel_secret: bot.channel_secret || '',
      routing_mode: bot.routing_mode === 'shared_pool' ? 'shared_pool' : 'assigned_staff',
      linked_staff_id: linkedId,
      initial_line_user_id: String(matchedBinding?.line_user_id || '').trim(),
      monthly_push_limit: Number(bot.monthly_push_limit) || 300,
      push_events: resolvePushEvents(bot.push_events),
      is_active: bot.is_active !== false
    });
    setLinkedStaffQuery(linkedId ? resolveStaffName(linkedId) : '');
    setFormError('');
    setShowToken(false);
    setShowSecret(false);
    setIsFormOpen(true);
  };

  const handleQrFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!lineBotQrFolderId || !driveUploadUrl) {
      notify('กรุณาตั้งค่าโฟลเดอร์จัดเก็บรูป QR และลิงก์อัปโหลดไฟล์ก่อน', 'warning');
      return;
    }

    setIsUploadingQr(true);
    setFormError('');
    try {
      const shortId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 8)
          : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const uploaded = await uploadTutorialImageToDrive(
        file,
        lineBotQrFolderId,
        driveUploadUrl,
        'LINEQR',
        {
          entityId: formState.id || 'linebot',
          part: 'qr',
          itemId: shortId
        }
      );
      setFormState((prev) => ({
        ...prev,
        qr_image_url: uploaded.url,
        qr_drive_file_id: uploaded.fileId
      }));
      notify('อัปโหลดรูปภาพ QR Code เรียบร้อยแล้ว', 'success');
    } catch (err) {
      const msg = sanitizeUserError(err, 'อัปโหลดรูปภาพ QR Code ไม่สำเร็จ');
      setFormError(msg);
      notify(msg, 'error');
    } finally {
      setIsUploadingQr(false);
    }
  };

  const handleSaveBotForm = async (e) => {
    e.preventDefault();
    if (isSavingForm || isUploadingQr) return;
    setFormError('');

    const payload = {
      id: formState.id || undefined,
      name: formState.name,
      line_official_id: formState.line_official_id,
      qr_image_url: formState.qr_image_url,
      qr_drive_file_id: formState.qr_drive_file_id,
      channel_access_token: formState.channel_access_token,
      channel_secret: formState.channel_secret,
      routing_mode: formState.routing_mode,
      linked_staff_id:
        formState.routing_mode === 'assigned_staff' && formState.linked_staff_id
          ? formState.linked_staff_id
          : null,
      monthly_push_limit: Number(formState.monthly_push_limit) || 300,
      push_events: resolvePushEvents(formState.push_events),
      is_active: Boolean(formState.is_active)
    };

    const rawInitialLineUserId =
      formState.routing_mode === 'assigned_staff'
        ? String(formState.initial_line_user_id || '').trim()
        : '';
    const trimmedInitialLineUserId = rawInitialLineUserId
      ? extractLineUserId(rawInitialLineUserId)
      : '';

    if (rawInitialLineUserId) {
      if (!formState.linked_staff_id) {
        setFormError('กรุณาเลือกพนักงานก่อนใส่ LINE User ID');
        return;
      }
      if (!trimmedInitialLineUserId) {
        setFormError(
          'รูปแบบ LINE User ID ไม่ถูกต้อง (ต้องขึ้นต้นด้วย U, C หรือ R เช่น U1234567890abcdef...)'
        );
        return;
      }
    }

    const parsed = lineBotFormSchema.safeParse(payload);
    if (!parsed.success) {
      const msg =
        parsed.error.issues?.map((i) => i.message).filter(Boolean).join(', ') ||
        'กรุณาตรวจสอบข้อมูลให้ครบถ้วน';
      setFormError(msg);
      return;
    }

    setIsSavingForm(true);
    try {
      const savedBot = await saveLineBot(payload);
      if (savedBot?.id && !formState.id) {
        setFormState((prev) => ({ ...prev, id: savedBot.id }));
      }
      if (
        formState.routing_mode === 'assigned_staff' &&
        savedBot?.id &&
        formState.linked_staff_id &&
        trimmedInitialLineUserId
      ) {
        await bindStaffLineUserId({
          staffId: formState.linked_staff_id,
          botId: savedBot.id,
          lineUserId: trimmedInitialLineUserId
        });
      }
      notify(
        formState.id ? 'บันทึกการแก้ไข LINE Bot เรียบร้อยแล้ว' : 'เพิ่ม LINE Bot เรียบร้อยแล้ว',
        'success'
      );
      closeFormDirect();
      await loadAll({ silent: true });
    } catch (err) {
      const msg = sanitizeUserError(err, 'ไม่สามารถบันทึก LINE Bot ได้ กรุณาลองใหม่');
      setFormError(msg);
      notify(msg, 'error');
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleTogglePushEvent = async (bot, eventKey) => {
    if (!bot?.id || savingEventsBotId === bot.id) return;
    const currentEvents = resolvePushEvents(bot.push_events);
    const nextEvents = {
      ...currentEvents,
      [eventKey]: !currentEvents[eventKey]
    };

    setSavingEventsBotId(bot.id);
    setBots((prev) =>
      prev.map((item) => (item.id === bot.id ? { ...item, push_events: nextEvents } : item))
    );

    try {
      const updated = await saveLineBot({
        ...bot,
        push_events: nextEvents
      });
      if (updated) {
        setBots((prev) => prev.map((item) => (item.id === bot.id ? updated : item)));
      }
      notify('อัปเดตการตั้งค่าแจ้งเตือนแล้ว', 'success');
    } catch (err) {
      setBots((prev) =>
        prev.map((item) => (item.id === bot.id ? { ...item, push_events: currentEvents } : item))
      );
      notify(sanitizeUserError(err, 'ไม่สามารถบันทึกการตั้งค่าแจ้งเตือนได้'), 'error');
    } finally {
      setSavingEventsBotId('');
    }
  };

  const handleSendTest = async (bot) => {
    if (!bot?.id || testingBotId) return;
    setTestingBotId(bot.id);
    try {
      await sendTestNotification({ channel: 'line', botId: bot.id });
      notify(`ส่งข้อความทดสอบผ่าน "${bot.name}" เรียบร้อยแล้ว`, 'success');
      syncLiveQuotas(bot.id).catch(() => {});
    } catch (err) {
      notify(sanitizeUserError(err, 'ส่งข้อความทดสอบไม่สำเร็จ กรุณาตรวจสอบการตั้งค่า'), 'error');
    } finally {
      setTestingBotId('');
    }
  };

  const handleConfirmDeleteBot = async () => {
    if (!deleteTargetBot?.id || isDeletingBot) return;
    setIsDeletingBot(true);
    try {
      await deleteLineBot(deleteTargetBot.id);
      setBots((prev) => prev.filter((b) => b.id !== deleteTargetBot.id));
      setBindings((prev) => prev.filter((bind) => bind.bot_id !== deleteTargetBot.id));
      notify(`ลบ "${deleteTargetBot.name}" เรียบร้อยแล้ว`, 'success');
      setDeleteTargetBot(null);
    } catch (err) {
      notify(sanitizeUserError(err, 'ไม่สามารถลบ LINE Bot ได้'), 'error');
    } finally {
      setIsDeletingBot(false);
    }
  };

  const handleGenerateLinkCode = async (bot) => {
    if (!bot?.id || generatingCodeBotId) return;
    const isSharedPool = bot.routing_mode === 'shared_pool';
    const targetStaffId = isSharedPool
      ? String(selectedBindStaffByBot[bot.id] || '').trim()
      : String(selectedBindStaffByBot[bot.id] || bot.linked_staff_id || '').trim();

    if (!targetStaffId) {
      notify('กรุณาเลือกพนักงานที่ต้องการผูกบัญชีก่อนสร้างรหัส', 'warning');
      return;
    }

    setGeneratingCodeBotId(bot.id);
    try {
      const binding = await generateStaffLineLinkCode({
        staffId: targetStaffId,
        botId: bot.id
      });
      if (binding?.link_code) {
        setGeneratedCodeByBot((prev) => ({
          ...prev,
          [bot.id]: {
            code: binding.link_code,
            staffId: targetStaffId,
            staffName: resolveStaffName(targetStaffId),
            expiresAt: binding.link_code_expires_at
          }
        }));
      }
      await loadAll({ silent: true });
      notify('สร้างรหัสผูกบัญชี 6 หลักเรียบร้อยแล้ว (มีอายุ 15 นาที)', 'success');
    } catch (err) {
      notify(sanitizeUserError(err, 'ไม่สามารถสร้างรหัสผูกบัญชีได้'), 'error');
    } finally {
      setGeneratingCodeBotId('');
    }
  };

  const handleBindByLineUserId = async (bot) => {
    if (!bot?.id || bindingManualBotId) return;
    const isSharedPool = bot.routing_mode === 'shared_pool';
    const targetStaffId = isSharedPool
      ? String(selectedBindStaffByBot[bot.id] || '').trim()
      : String(selectedBindStaffByBot[bot.id] || bot.linked_staff_id || '').trim();

    if (!targetStaffId) {
      notify('กรุณาเลือกพนักงานที่ต้องการผูกบัญชีก่อน', 'warning');
      return;
    }

    const rawLineInput = String(manualLineIdByBot[bot.id] || '').trim();
    if (!rawLineInput) {
      notify('กรุณากรอก LINE User ID (Chat ID) ก่อนผูกบัญชี', 'warning');
      return;
    }

    const lineUserId = extractLineUserId(rawLineInput);
    if (!lineUserId) {
      notify(
        'รูปแบบ LINE User ID ไม่ถูกต้อง (ต้องขึ้นต้นด้วย U, C หรือ R เช่น U1234567890abcdef...)',
        'warning'
      );
      return;
    }

    setBindingManualBotId(bot.id);
    try {
      const savedBinding = await bindStaffLineUserId({
        staffId: targetStaffId,
        botId: bot.id,
        lineUserId
      });
      if (savedBinding && savedBinding.bot_id) {
        setBindings((prev) => {
          const filtered = prev.filter(
            (item) =>
              item.id !== savedBinding.id &&
              !(
                String(item.bot_id) === String(savedBinding.bot_id) &&
                String(item.staff_id) === String(savedBinding.staff_id)
              )
          );
          return [savedBinding, ...filtered];
        });
      }
      setManualLineIdByBot((prev) => ({ ...prev, [bot.id]: '' }));
      setExpandedBindFormByBot((prev) => ({ ...prev, [bot.id]: false }));
      await loadAll({ silent: true });
      notify('ผูกบัญชี LINE พนักงานด้วย Chat ID เรียบร้อยแล้ว', 'success');
    } catch (err) {
      notify(sanitizeUserError(err, 'ไม่สามารถผูกบัญชี LINE ด้วย Chat ID ได้'), 'error');
    } finally {
      setBindingManualBotId('');
    }
  };

  const handleConfirmUnlink = async () => {
    if (!unlinkTarget?.id || isUnlinking) return;
    setIsUnlinking(true);
    try {
      await unlinkStaffLineBinding(unlinkTarget.id);
      setBindings((prev) => prev.filter((b) => b.id !== unlinkTarget.id));
      notify('ยกเลิกการผูกบัญชี LINE เรียบร้อยแล้ว', 'success');
      setUnlinkTarget(null);
    } catch (err) {
      notify(sanitizeUserError(err, 'ไม่สามารถยกเลิกการผูกบัญชีได้'), 'error');
    } finally {
      setIsUnlinking(false);
    }
  };

  const webhookOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const supabaseBaseUrl = String(
    import.meta.env.VITE_SUPABASE_URL ||
      (typeof window !== 'undefined' && window.supabase?.supabaseUrl) ||
      ''
  )
    .trim()
    .replace(/\/+$/, '');

  return (
    <section className="bg-white p-4 sm:p-6 lg:p-7 rounded-2xl sm:rounded-[2rem] border border-slate-200/80 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 inline-flex items-center justify-center shrink-0">
              <Bot aria-hidden="true" className="w-5 h-5" />
            </span>
            <span className="leading-snug">จัดการ LINE Multi-Bot (แจ้งเตือนและรับงาน)</span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            ตั้งค่าบอท LINE สำหรับแจ้งเตือนงานและรับคำสั่งจากพนักงาน รองรับทั้งบอทเฉพาะบุคคลและบอทกลาง
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadAll({ silent: true })}
            disabled={isRefreshing || isLoading}
            aria-label="รีเฟรชรายการ LINE Bot"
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
            onClick={handleOpenAddModal}
            className="min-h-11 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-emerald-600/20 inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <span>+ เพิ่ม LINE Bot</span>
          </button>
        </div>
      </div>

      {/* Loading / Empty / List */}
      {isLoading ? (
        <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-slate-500">
          <Loader2 aria-hidden="true" className="w-6 h-6 animate-spin text-emerald-600" />
          <span className="text-sm font-medium">กำลังโหลดรายการ LINE Bot...</span>
        </div>
      ) : bots.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 sm:p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100 mx-auto flex items-center justify-center">
            <Bot aria-hidden="true" className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm sm:text-base font-bold text-slate-800">ยังไม่มี LINE Bot ในระบบ</p>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              เพิ่ม LINE Bot เพื่อส่งแจ้งเตือนงานใหม่ ตรวจงาน และให้พนักงานสแกน QR ผูกบัญชีได้ทันที
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="min-h-11 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-colors active:scale-[0.98] cursor-pointer"
          >
            <span>+ เพิ่ม LINE Bot</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {bots.map((bot) => {
            const isShared = bot.routing_mode === 'shared_pool';
            const assignedStaffName = bot.linked_staff_id
              ? resolveStaffName(bot.linked_staff_id)
              : '';
            const qrSrc = bot.qr_image_url ? processImageUrl(bot.qr_image_url) : '';
            const webhookUrl = supabaseBaseUrl
              ? `${supabaseBaseUrl}/functions/v1/line-webhook?botId=${bot.id}`
              : `${webhookOrigin}/functions/v1/line-webhook?botId=${bot.id}`;
            const liveQuota = liveQuotaByBot[bot.id] || null;
            const usedCount = liveQuota
              ? Number(liveQuota.used || 0)
              : Number(bot.monthly_push_count || 0);
            const limitCount =
              liveQuota?.limit != null
                ? Number(liveQuota.limit)
                : Number(bot.monthly_push_limit || 300);
            const isUnlimited = liveQuota?.quotaType === 'none';
            const remainingCount = isUnlimited ? null : Math.max(0, limitCount - usedCount);
            const quota = isUnlimited
              ? {
                  pct: 0,
                  barClass: 'bg-emerald-500',
                  textClass: 'text-emerald-700',
                  bgClass: 'bg-emerald-50/70 border-emerald-200/80'
                }
              : getQuotaTheme(usedCount, limitCount);
            const isSyncingThisQuota =
              syncingQuotaBotId === bot.id || syncingQuotaBotId === '__all__';
            const pushEvents = resolvePushEvents(bot.push_events);
            const botBindings = bindings.filter((b) => String(b.bot_id) === String(bot.id));
            const generatedInfo = generatedCodeByBot[bot.id] || null;
            const needsStaffPicker = isShared || !bot.linked_staff_id;
            const isAssignedAlreadyLinked =
              !isShared &&
              Boolean(bot.linked_staff_id) &&
              botBindings.some(
                (b) =>
                  String(b.staff_id) === String(bot.linked_staff_id) &&
                  Boolean(String(b.line_user_id || '').trim())
              );
            const showBindControls =
              !isAssignedAlreadyLinked || Boolean(expandedBindFormByBot[bot.id]);

            return (
              <article
                key={bot.id}
                className="rounded-2xl border border-slate-200/90 bg-slate-50/40 p-4 sm:p-5 space-y-4 transition-colors hover:border-slate-300/90"
              >
                {/* Top row: Bot identity + QR thumbnail */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-black text-slate-900 break-words">
                        {bot.name}
                      </h4>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          bot.is_active !== false
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${
                            bot.is_active !== false ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {bot.is_active !== false ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          isShared
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {isShared ? (
                          <Users aria-hidden="true" className="w-3 h-3" />
                        ) : (
                          <UserCheck aria-hidden="true" className="w-3 h-3" />
                        )}
                        {isShared ? 'บอทกลาง' : 'เฉพาะพนักงาน'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-600">
                      {bot.line_official_id ? (
                        <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-700 bg-emerald-50/80 px-2 py-0.5 rounded-lg border border-emerald-100">
                          {bot.line_official_id}
                        </span>
                      ) : (
                        <span className="text-slate-400">ยังไม่ระบุ LINE Official ID</span>
                      )}

                      {!isShared && (
                        <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                          <UserCheck aria-hidden="true" className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>
                            พนักงานประจำบอท:{' '}
                            <strong className="text-slate-900">
                              {assignedStaffName || 'ทุกคนที่ผูกบัญชีกับบอทนี้'}
                            </strong>
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* QR Code Thumbnail */}
                  {qrSrc && (
                    <div className="flex sm:flex-col items-center gap-2.5 shrink-0 bg-white p-2.5 rounded-2xl border border-slate-200/80 shadow-xs">
                      <button
                        type="button"
                        onClick={() => setQrModalBot(bot)}
                        className="relative group w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-slate-200 bg-white shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500"
                        aria-label={`ขยาย QR Code ของ ${bot.name}`}
                      >
                        <img
                          src={qrSrc}
                          alt={`QR Code ${bot.name}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain p-1"
                        />
                        <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/30 transition-colors flex items-center justify-center">
                          <Maximize2
                            aria-hidden="true"
                            className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                          />
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrModalBot(bot)}
                        className="min-h-11 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
                      >
                        <QrCode aria-hidden="true" className="w-3.5 h-3.5" />
                        <span>ขยาย QR ให้พนักงานสแกน</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Webhook URL Box */}
                <div className="bg-white rounded-xl border border-slate-200/80 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                      <Link2 aria-hidden="true" className="w-3.5 h-3.5 text-slate-400" />
                      <span>Webhook URL (นำไประบุในตั้งค่า LINE Developers)</span>
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <code className="flex-1 min-w-0 px-3 py-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-mono text-slate-700 break-all select-all">
                      {webhookUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(webhookUrl, `webhook-${bot.id}`, 'คัดลอก Webhook URL แล้ว')
                      }
                      className="min-h-11 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer shrink-0"
                    >
                      {copiedKey === `webhook-${bot.id}` ? (
                        <>
                          <Check aria-hidden="true" className="w-4 h-4 text-emerald-600" />
                          <span className="text-emerald-700">คัดลอกแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Copy aria-hidden="true" className="w-4 h-4" />
                          <span>คัดลอก</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Monthly Push Quota Bar */}
                <div className={`rounded-xl border p-3.5 space-y-2 ${quota.bgClass}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className={`font-bold ${quota.textClass}`}>
                        {isUnlimited
                          ? `ใช้ไป ${usedCount.toLocaleString('th-TH')} ข้อความเดือนนี้`
                          : `ใช้ไป ${usedCount.toLocaleString('th-TH')} / ${limitCount.toLocaleString('th-TH')} ข้อความเดือนนี้`}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border bg-white/90 ${quota.textClass} border-current/20`}
                      >
                        {isUnlimited
                          ? 'ไม่จำกัดโควต้า'
                          : `เหลือฟรี ${remainingCount.toLocaleString('th-TH')} ข้อความ`}
                      </span>
                      {liveQuota?.synced && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/80 text-emerald-700 border border-emerald-200/80">
                          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          อัปเดตสดจาก LINE
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!isUnlimited && (
                        <span className={`font-black tabular-nums ${quota.textClass}`}>
                          {quota.pct}%
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => syncLiveQuotas(bot.id, { showToastOnManual: true })}
                        disabled={Boolean(syncingQuotaBotId)}
                        className="min-h-8 px-2.5 py-1 rounded-lg bg-white/90 hover:bg-white text-slate-700 border border-slate-200/90 text-xs font-bold inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw
                          aria-hidden="true"
                          className={`w-3.5 h-3.5 ${isSyncingThisQuota ? 'animate-spin' : ''}`}
                        />
                        <span>เช็กโควต้าล่าสุด</span>
                      </button>
                    </div>
                  </div>
                  {!isUnlimited && (
                    <div className="w-full h-2.5 bg-white/90 rounded-full overflow-hidden border border-black/5">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${quota.barClass}`}
                        style={{ width: `${quota.pct}%` }}
                      />
                    </div>
                  )}
                  <p className="text-xs text-slate-600 font-medium">
                    การกดปุ่ม Flex และพิมพ์ถามบอทใช้ Reply ฟรี 0 โควต้า
                  </p>
                </div>

                {/* Per-Event Push Toggles */}
                <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">
                      เหตุการณ์ที่ส่งแจ้งเตือน Push อัตโนมัติ
                    </span>
                    {savingEventsBotId === bot.id && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                        <Loader2 aria-hidden="true" className="w-3.5 h-3.5 animate-spin" />
                        <span>กำลังบันทึก...</span>
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {LINE_PUSH_EVENT_OPTIONS.map((evt) => {
                      const checked = Boolean(pushEvents[evt.key]);
                      return (
                        <label
                          key={evt.key}
                          className={`min-h-11 px-3 py-2 rounded-xl border flex items-center gap-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer select-none ${
                            checked
                              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                              : 'bg-slate-50/70 border-slate-200 text-slate-600 hover:bg-slate-100/70'
                          } ${savingEventsBotId === bot.id ? 'opacity-60 pointer-events-none' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={savingEventsBotId === bot.id}
                            onChange={() => handleTogglePushEvent(bot, evt.key)}
                            className="w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                          />
                          <span className="leading-snug">{evt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Account Binding Section */}
                <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound aria-hidden="true" className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="text-xs sm:text-sm font-bold text-slate-800">
                        การผูกบัญชี LINE พนักงาน ({botBindings.length})
                      </span>
                    </div>
                    {isAssignedAlreadyLinked && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBindFormByBot((prev) => ({
                            ...prev,
                            [bot.id]: !prev[bot.id]
                          }))
                        }
                        className="self-start sm:self-auto min-h-9 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Link2 aria-hidden="true" className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          {expandedBindFormByBot[bot.id]
                            ? 'ซ่อนช่องผูกใหม่'
                            : 'เปลี่ยน Chat ID / ผูกใหม่'}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Linked bindings list */}
                  {botBindings.length > 0 ? (
                    <div className="space-y-2">
                      {botBindings.map((binding) => {
                        const isLinked = Boolean(binding.line_user_id);
                        const staffName = resolveStaffName(binding.staff_id);
                        return (
                          <div
                            key={binding.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                                  {staffName}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                    isLinked
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                  }`}
                                >
                                  {isLinked ? 'ผูกบัญชีแล้ว' : 'รอยืนยันรหัส'}
                                </span>
                              </div>
                              {isLinked ? (
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                  <span className="truncate">
                                    ชื่อ LINE: {binding.line_display_name || 'เชื่อมต่อแล้ว'}
                                  </span>
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white border border-slate-200/80 text-[11px] font-mono text-slate-600 select-all break-all">
                                    {binding.line_user_id}
                                  </span>
                                </div>
                              ) : (
                                <p className="text-xs text-slate-500 truncate">
                                  {binding.link_code
                                    ? `รหัสล่าสุด: ${binding.link_code}`
                                    : 'ยังไม่ได้ส่งรหัสยืนยันในแชต LINE'}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setUnlinkTarget({
                                  id: binding.id,
                                  staffName,
                                  botName: bot.name
                                })
                              }
                              className="min-h-11 px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer shrink-0"
                            >
                              <Unlink aria-hidden="true" className="w-3.5 h-3.5" />
                              <span>ยกเลิกการผูก</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      ยังไม่มีพนักงานผูกบัญชีกับบอทนี้ กดสร้างรหัส 6 หลักแล้วให้พนักงานส่งในแชต LINE
                    </p>
                  )}

                  {/* Generate 6-digit link code & direct Chat ID binding bars */}
                  {showBindControls && (
                    <>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                        {needsStaffPicker && (
                          <div className="flex-1 min-w-0">
                            <DbCombobox
                              value={bindStaffQueryByBot[bot.id] || ''}
                              selectedValue={
                                selectedBindStaffByBot[bot.id]
                                  ? resolveStaffName(selectedBindStaffByBot[bot.id])
                                  : ''
                              }
                              options={staffOptions}
                              placeholder="เลือกพนักงานเพื่อสร้างรหัสผูกบัญชี..."
                              ariaLabel={`เลือกพนักงานสำหรับ ${bot.name}`}
                              onChange={(val) => {
                                setBindStaffQueryByBot((prev) => ({ ...prev, [bot.id]: val }));
                                if (!val) {
                                  setSelectedBindStaffByBot((prev) => ({ ...prev, [bot.id]: '' }));
                                }
                              }}
                              onSelectOption={(opt) => {
                                setSelectedBindStaffByBot((prev) => ({
                                  ...prev,
                                  [bot.id]: opt?.id || ''
                                }));
                                setBindStaffQueryByBot((prev) => ({
                                  ...prev,
                                  [bot.id]: opt?.label || ''
                                }));
                              }}
                              inputClassName="w-full min-h-11 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                            />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => handleGenerateLinkCode(bot)}
                          disabled={generatingCodeBotId === bot.id}
                          className="min-h-11 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors active:scale-[0.98] disabled:opacity-60 cursor-pointer shrink-0"
                        >
                          {generatingCodeBotId === bot.id ? (
                            <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                          ) : (
                            <KeyRound aria-hidden="true" className="w-4 h-4" />
                          )}
                          <span>สร้างรหัสผูกบัญชี 6 หลัก</span>
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            aria-label={`LINE User ID สำหรับ ${bot.name}`}
                            value={manualLineIdByBot[bot.id] || ''}
                            onChange={(e) =>
                              setManualLineIdByBot((prev) => ({
                                ...prev,
                                [bot.id]: cleanPastedLineUserId(e.target.value)
                              }))
                            }
                            placeholder="หรือวาง LINE User ID จากคำสั่ง /chatid (เช่น U1234...)"
                            className="flex-1 min-w-0 min-h-11 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleBindByLineUserId(bot)}
                            disabled={bindingManualBotId === bot.id}
                            className="min-h-11 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors active:scale-[0.98] disabled:opacity-60 cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            {bindingManualBotId === bot.id ? (
                              <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                            ) : (
                              <Link2 aria-hidden="true" className="w-4 h-4" />
                            )}
                            <span>ผูกด้วย Chat ID</span>
                          </button>
                        </div>
                        <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed">
                          พิมพ์ /chatid ในแชตบอทแล้ววางข้อความหรือรหัส User ID ลงช่องนี้ได้เลย (ระบบดึงรหัส U... ให้อัตโนมัติ) · บอทไม่ส่งข้อความหาคนนอกที่ไม่ได้ผูกบัญชี
                        </p>
                      </div>
                    </>
                  )}

                  {/* Generated 6-digit code showcase */}
                  {generatedInfo && (
                    <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 p-3.5 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-emerald-800">
                            รหัสผูกบัญชีสำหรับ {generatedInfo.staffName}
                          </p>
                          <p className="text-2xl sm:text-3xl font-black tracking-[0.22em] font-mono text-slate-900 mt-0.5">
                            {generatedInfo.code}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              `ผูกบัญชี ${generatedInfo.code}`,
                              `code-${bot.id}`,
                              `คัดลอก "ผูกบัญชี ${generatedInfo.code}" แล้ว`
                            )
                          }
                          className="min-h-11 px-4 py-2 rounded-xl bg-white hover:bg-emerald-100/60 text-emerald-900 border border-emerald-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer shrink-0"
                        >
                          {copiedKey === `code-${bot.id}` ? (
                            <>
                              <Check aria-hidden="true" className="w-4 h-4 text-emerald-600" />
                              <span className="text-emerald-700">คัดลอกแล้ว</span>
                            </>
                          ) : (
                            <>
                              <Copy aria-hidden="true" className="w-4 h-4" />
                              <span>ผูกบัญชี {generatedInfo.code}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-emerald-800 font-medium">
                        รหัสมีอายุ 15 นาที ให้พนักงานส่งข้อความ &quot;ผูกบัญชี {generatedInfo.code}&quot;
                        ในแชต LINE Bot เพื่อยืนยันการเชื่อมต่อ
                      </p>
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => handleSendTest(bot)}
                    disabled={testingBotId === bot.id}
                    className="min-h-11 px-4 py-2 rounded-xl bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] disabled:opacity-60 cursor-pointer flex-1 sm:flex-none"
                  >
                    {testingBotId === bot.id ? (
                      <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send aria-hidden="true" className="w-4 h-4" />
                    )}
                    <span>ทดสอบส่งข้อความ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(bot)}
                    className="min-h-11 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer"
                  >
                    <Edit3 aria-hidden="true" className="w-4 h-4" />
                    <span>แก้ไข</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTargetBot(bot)}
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

      {/* QR Lightbox Modal */}
      <ModalShell
        isOpen={Boolean(qrModalBot)}
        onClose={() => setQrModalBot(null)}
        title={qrModalBot?.name || 'QR Code เพิ่มเพื่อน LINE Bot'}
        subtitle="ให้พนักงานสแกน QR Code เพื่อเพิ่มเพื่อนและรับแจ้งเตือนงาน"
        size="max-w-sm"
      >
        {qrModalBot && (
          <div className="flex flex-col items-center text-center space-y-4 py-2">
            <div className="w-60 h-60 sm:w-64 sm:h-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm flex items-center justify-center">
              <img
                src={processImageUrl(qrModalBot.qr_image_url)}
                alt={`QR Code ${qrModalBot.name}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="space-y-1.5 w-full">
              <p className="text-base font-black text-slate-900">{qrModalBot.name}</p>
              {qrModalBot.line_official_id && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-mono font-bold">
                  <span>{qrModalBot.line_official_id}</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        qrModalBot.line_official_id,
                        `qr-id-${qrModalBot.id}`,
                        'คัดลอก LINE Official ID แล้ว'
                      )
                    }
                    aria-label="คัดลอก LINE Official ID"
                    className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                  >
                    {copiedKey === `qr-id-${qrModalBot.id}` ? (
                      <Check aria-hidden="true" className="w-4 h-4" />
                    ) : (
                      <Copy aria-hidden="true" className="w-4 h-4" />
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </ModalShell>

      {/* Add/Edit LINE Bot Modal */}
      <ModalShell
        isOpen={isFormOpen}
        onClose={closeGuard.requestClose}
        closeOnBackdrop={false}
        title={formState.id ? 'แก้ไขการตั้งค่า LINE Bot' : 'เพิ่ม LINE Bot ใหม่'}
        subtitle="ระบุข้อมูลบอทและโควต้าส่งข้อความ ข้อมูลรหัสลับจะถูกจัดเก็บอย่างปลอดภัย"
        size="max-w-xl"
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={closeGuard.requestClose}
              disabled={isSavingForm || isUploadingQr}
              className="min-h-11 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              form="line-bot-editor-form"
              disabled={isSavingForm || isUploadingQr}
              className="min-h-11 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSavingForm && <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />}
              <span>{formState.id ? 'บันทึกการแก้ไข' : 'บันทึก LINE Bot'}</span>
            </button>
          </div>
        }
      >
        <form id="line-bot-editor-form" onSubmit={handleSaveBotForm} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-semibold"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="line-bot-name"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                ชื่อ LINE Bot <span className="text-rose-500">*</span>
              </label>
              <input
                id="line-bot-name"
                type="text"
                required
                value={formState.name}
                onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="เช่น บอทแจ้งเตือนงานทีมช่าง"
                className="w-full min-h-11 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="line-bot-official-id"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                LINE Official ID
              </label>
              <input
                id="line-bot-official-id"
                type="text"
                value={formState.line_official_id}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, line_official_id: e.target.value }))
                }
                placeholder="@flower2ubot"
                className="w-full min-h-11 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          {/* QR Code Image Upload */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <label className="block text-xs font-bold text-slate-700">
              รูปภาพ QR Code เพิ่มเพื่อนบอท
            </label>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <div className="w-20 h-20 rounded-xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                {formState.qr_image_url ? (
                  <img
                    src={processImageUrl(formState.qr_image_url)}
                    alt="ตัวอย่าง QR Code"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <ImageIcon aria-hidden="true" className="w-6 h-6 text-slate-300" />
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-2 w-full">
                <input
                  ref={qrFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleQrFileChange}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isUploadingQr || !lineBotQrFolderId || !driveUploadUrl}
                    onClick={() => qrFileInputRef.current?.click()}
                    className="min-h-11 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isUploadingQr ? (
                      <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin text-emerald-600" />
                    ) : (
                      <Upload aria-hidden="true" className="w-4 h-4 text-emerald-600" />
                    )}
                    <span>{isUploadingQr ? 'กำลังอัปโหลด...' : 'อัปโหลดรูป QR Code'}</span>
                  </button>
                  {formState.qr_image_url && (
                    <button
                      type="button"
                      onClick={() =>
                        setFormState((prev) => ({
                          ...prev,
                          qr_image_url: '',
                          qr_drive_file_id: ''
                        }))
                      }
                      className="min-h-11 px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <X aria-hidden="true" className="w-3.5 h-3.5" />
                      <span>ลบรูป</span>
                    </button>
                  )}
                </div>
                {(!lineBotQrFolderId || !driveUploadUrl) && (
                  <p className="text-[11px] text-amber-700 font-medium">
                    ยังไม่ได้ตั้งค่าโฟลเดอร์จัดเก็บรูป QR สามารถวางลิงก์รูปภาพโดยตรงด้านล่างได้
                  </p>
                )}
                <input
                  type="url"
                  value={formState.qr_image_url}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, qr_image_url: e.target.value }))
                  }
                  placeholder="หรือวางลิงก์รูปภาพ QR Code (https://...)"
                  className="w-full min-h-10 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Secrets */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="line-bot-token"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Channel Access Token <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="line-bot-token"
                  type={showToken ? 'text' : 'password'}
                  required
                  autoComplete="off"
                  value={formState.channel_access_token}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, channel_access_token: e.target.value }))
                  }
                  placeholder="วาง Channel Access Token"
                  className="w-full min-h-11 pl-3.5 pr-12 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? 'ซ่อน Channel Access Token' : 'แสดง Channel Access Token'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-10 min-h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {showToken ? (
                    <EyeOff aria-hidden="true" className="w-4 h-4" />
                  ) : (
                    <Eye aria-hidden="true" className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="line-bot-secret"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Channel Secret <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="line-bot-secret"
                  type={showSecret ? 'text' : 'password'}
                  required
                  autoComplete="off"
                  value={formState.channel_secret}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, channel_secret: e.target.value }))
                  }
                  placeholder="วาง Channel Secret"
                  className="w-full min-h-11 pl-3.5 pr-12 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((v) => !v)}
                  aria-label={showSecret ? 'ซ่อน Channel Secret' : 'แสดง Channel Secret'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-10 min-h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {showSecret ? (
                    <EyeOff aria-hidden="true" className="w-4 h-4" />
                  ) : (
                    <Eye aria-hidden="true" className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Routing Mode & Linked Staff */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                โหมดการส่งข้อความ
              </label>
              <StatusDropdown
                value={formState.routing_mode}
                options={ROUTING_MODE_OPTIONS}
                ariaLabel="โหมดการส่งข้อความ"
                onChange={(nextMode) => {
                  setFormState((prev) => ({
                    ...prev,
                    routing_mode: nextMode,
                    linked_staff_id: nextMode === 'shared_pool' ? '' : prev.linked_staff_id,
                    initial_line_user_id:
                      nextMode === 'shared_pool' ? '' : prev.initial_line_user_id
                  }));
                  if (nextMode === 'shared_pool') {
                    setLinkedStaffQuery('');
                  }
                }}
              />
            </div>

            <div>
              <label
                htmlFor="line-bot-limit"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                โควต้าข้อความ Push ต่อเดือน
              </label>
              <input
                id="line-bot-limit"
                type="number"
                min={1}
                max={100000}
                value={formState.monthly_push_limit}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    monthly_push_limit: e.target.value
                  }))
                }
                className="w-full min-h-11 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          {formState.routing_mode === 'assigned_staff' && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  พนักงานที่ผูกกับบอทนี้
                </label>
                <DbCombobox
                  value={linkedStaffQuery}
                  selectedValue={
                    formState.linked_staff_id ? resolveStaffName(formState.linked_staff_id) : ''
                  }
                  options={staffOptions}
                  placeholder="ค้นหาชื่อหรือรหัสพนักงาน..."
                  ariaLabel="พนักงานที่ผูกกับบอทนี้"
                  onChange={(val) => {
                    setLinkedStaffQuery(val);
                    if (!val) {
                      setFormState((prev) => ({ ...prev, linked_staff_id: '' }));
                    }
                  }}
                  onSelectOption={(opt) => {
                    setFormState((prev) => ({ ...prev, linked_staff_id: opt?.id || '' }));
                    setLinkedStaffQuery(opt?.label || '');
                  }}
                  inputClassName="w-full min-h-11 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="line-bot-initial-chat-id"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  LINE User ID (Chat ID) ของพนักงาน (ไม่บังคับ)
                </label>
                <input
                  id="line-bot-initial-chat-id"
                  type="text"
                  value={formState.initial_line_user_id}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      initial_line_user_id: cleanPastedLineUserId(e.target.value)
                    }))
                  }
                  placeholder="เช่น U1234567890abcdef... (ให้พนักงานพิมพ์ /chatid ในแชตบอท)"
                  className="w-full min-h-11 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                <p className="text-[11px] sm:text-xs text-slate-500 mt-1.5 leading-relaxed">
                  บอทจะส่งแจ้งเตือนเฉพาะพนักงานที่ผูกบัญชีเท่านั้น (ไม่ส่งหาคนอื่นที่แอดเพื่อน) · เว้นว่างไว้เพื่อผูกด้วยรหัส 6 หลักทีหลังได้
                </p>
              </div>
            </div>
          )}

          {/* Active toggle */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <ShieldCheck aria-hidden="true" className="w-4 h-4 text-emerald-600" />
                <span>เปิดใช้งาน LINE Bot นี้</span>
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                ปิดชั่วคราวหากไม่ต้องการให้ส่งแจ้งเตือนผ่านบอทนี้
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(formState.is_active)}
              aria-label="เปิดใช้งาน LINE Bot"
              onClick={() =>
                setFormState((prev) => ({ ...prev, is_active: !prev.is_active }))
              }
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                formState.is_active ? 'bg-emerald-600' : 'bg-slate-300'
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

      {/* Confirm Delete Bot */}
      <ConfirmDialog
        isOpen={Boolean(deleteTargetBot)}
        title="ยืนยันการลบ LINE Bot"
        message={
          deleteTargetBot
            ? `ต้องการลบ "${deleteTargetBot.name}" และการผูกบัญชีพนักงานที่เกี่ยวข้องทั้งหมดหรือไม่?`
            : ''
        }
        confirmText="ลบ LINE Bot"
        cancelText="ยกเลิก"
        type="danger"
        isLoading={isDeletingBot}
        onConfirm={handleConfirmDeleteBot}
        onCancel={() => !isDeletingBot && setDeleteTargetBot(null)}
      />

      {/* Confirm Unlink Binding */}
      <ConfirmDialog
        isOpen={Boolean(unlinkTarget)}
        title="ยืนยันการยกเลิกผูกบัญชี LINE"
        message={
          unlinkTarget
            ? `ต้องการยกเลิกการผูกบัญชีของ "${unlinkTarget.staffName}" จากบอท "${unlinkTarget.botName}" หรือไม่?`
            : ''
        }
        confirmText="ยกเลิกการผูก"
        cancelText="กลับ"
        type="danger"
        isLoading={isUnlinking}
        onConfirm={handleConfirmUnlink}
        onCancel={() => !isUnlinking && setUnlinkTarget(null)}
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
