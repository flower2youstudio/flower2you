import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ExternalLink,
  FolderKanban,
  Image as ImageIcon,
  Images,
  Layers,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  User,
  Wrench,
  X
} from 'lucide-react';
import ImageViewer from '../common/ImageViewer';
import StatusDropdown from '../common/StatusDropdown';
import ConfirmDialog from '../common/ConfirmDialog';
import ChecklistPhotoPickerModal from '../checklists/ChecklistPhotoPickerModal';
import { printChecklistSheet } from '../checklists/ChecklistPrintSheet';
import { useModalCloseGuard } from '../../hooks/useModalCloseGuard';
import { processImageUrl } from '../../utils/formatters';
import { fetchLatest30ProjectsFromSupabase } from '../../services/syncService';
import { db } from '../../services/db';
import {
  loadWarehouseStock,
  loadWarehouseUnits
} from '../../services/warehouseService';
import {
  computeChecklistSummary,
  applyLocalToggleCascade,
  computeBanknoteSubAllocation,
  loadChecklistDetailLocalFirst,
  loadProjectImportPreview,
  saveChecklistDocumentSync,
  toggleChecklistItemReadySync,
  scanAndBorrowToolForChecklist,
  subscribeChecklistRealtime
} from '../../services/checklistService';

const QrScanner = lazy(() => import('../inventory/QrScanner'));

const DENOMINATION_OPTIONS = [
  { value: '1000', label: '1,000 บาท', color: 'bg-white text-slate-800 border-slate-200', dotColor: 'bg-amber-500' },
  { value: '500', label: '500 บาท', color: 'bg-white text-slate-800 border-slate-200', dotColor: 'bg-violet-500' },
  { value: '100', label: '100 บาท', color: 'bg-white text-slate-800 border-slate-200', dotColor: 'bg-rose-500' },
  { value: '50', label: '50 บาท', color: 'bg-white text-slate-800 border-slate-200', dotColor: 'bg-sky-500' },
  { value: '20', label: '20 บาท', color: 'bg-white text-slate-800 border-slate-200', dotColor: 'bg-emerald-500' }
];

const BANKNOTE_THEMES = {
  1000: {
    cardBorder: 'border-amber-300/80',
    badgeCls: 'bg-amber-50 border-amber-200/90 text-amber-800',
    inputFocus: 'focus:border-amber-500'
  },
  500: {
    cardBorder: 'border-violet-300/80',
    badgeCls: 'bg-violet-50 border-violet-200/90 text-violet-700',
    inputFocus: 'focus:border-violet-500'
  },
  100: {
    cardBorder: 'border-rose-300/80',
    badgeCls: 'bg-rose-50 border-rose-200/90 text-rose-700',
    inputFocus: 'focus:border-rose-500'
  },
  50: {
    cardBorder: 'border-sky-300/80',
    badgeCls: 'bg-sky-50 border-sky-200/90 text-sky-700',
    inputFocus: 'focus:border-sky-500'
  },
  20: {
    cardBorder: 'border-emerald-300/80',
    badgeCls: 'bg-emerald-50 border-emerald-200/90 text-emerald-700',
    inputFocus: 'focus:border-emerald-500'
  }
};

function getBanknoteTheme(denom) {
  return BANKNOTE_THEMES[Number(denom)] || BANKNOTE_THEMES[20];
}

const UNDO_SNACKBAR_DURATION_MS = 9000;

function generateDefaultDocNumber() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `CHK-${yy}${mm}${dd}-${suffix}`;
}

let tempIdCounter = 0;
function makeTempId(prefix = 'tmp') {
  tempIdCounter += 1;
  return `${prefix}-${Date.now()}-${tempIdCounter}`;
}

function getItemImages(item) {
  const urls = [];
  const add = (u) => {
    if (typeof u === 'string' && u.trim() && !urls.includes(u.trim())) {
      urls.push(u.trim());
    }
  };
  if (Array.isArray(item?.image_urls)) item.image_urls.forEach(add);
  if (Array.isArray(item?.metadata?.image_urls)) item.metadata.image_urls.forEach(add);
  if (item?.image_url) add(item.image_url);
  return urls;
}

function getItemSection(item) {
  const sec = String(item?.section || item?.metadata?.section || 'production').toLowerCase();
  return sec === 'tools' ? 'tools' : 'production';
}

function isBanknoteItem(item) {
  const kind = String(item?.item_kind || item?.metadata?.item_kind || '').toLowerCase();
  const denom = Number(item?.denomination ?? item?.metadata?.denomination ?? 0);
  return kind === 'banknote' || denom > 0;
}

function isItemReady(item) {
  if (!item) return false;
  if (typeof item.status === 'string') {
    return item.status.trim().toLowerCase() === 'ready';
  }
  return Boolean(item.is_checked);
}

function getActorName(userProfile) {
  return (
    userProfile?.name ||
    userProfile?.full_name ||
    userProfile?.username ||
    'พนักงาน'
  );
}

/**
 * Extracts normalized importable work items from projectPreview
 * (supports both array of quotation_specs from SQL RPC and single object from dev fallback).
 */
function buildImportableProjectWorkItems(projectPreview) {
  if (!projectPreview) return [];
  const results = [];

  const qItems = Array.isArray(projectPreview.quotation_items)
    ? projectPreview.quotation_items
    : [];
  qItems.forEach((qi, idx) => {
    const title = [qi.category, qi.detail].filter(Boolean).join(' — ').trim();
    if (!title) return;
    results.push({
      refId: `qitem:${qi.id || idx}`,
      groupLabel: 'รายการใบเสนอราคา',
      description: title,
      notes: '',
      quantity: Math.max(1, Number(qi.quantity) || 1),
      unit: 'ชุด'
    });
  });

  const rawSpecs = projectPreview.quotation_specs;
  const specList = Array.isArray(rawSpecs)
    ? rawSpecs
    : rawSpecs && typeof rawSpecs === 'object'
      ? [rawSpecs]
      : [];

  specList.forEach((spec, sIdx) => {
    const backdrops = Array.isArray(spec?.backdrop_items) ? spec.backdrop_items : [];
    backdrops.forEach((bd, bIdx) => {
      const name = String(bd?.materialName || bd?.material_name || bd?.detail || '').trim();
      if (!name) return;
      const w = Number(bd?.width) || 0;
      const h = Number(bd?.height) || 0;
      const sizeText = w > 0 && h > 0 ? `ขนาด ${w} × ${h}` : '';
      const detailText =
        bd?.detail && bd.detail !== name
          ? [sizeText, bd.detail].filter(Boolean).join(' • ')
          : sizeText;
      results.push({
        refId: `backdrop:${spec.id || sIdx}:${bd.id || bIdx}`,
        groupLabel: 'ฉาก / โครงสร้าง',
        description: name,
        notes: detailText,
        quantity: Math.max(1, Number(bd?.qty ?? bd?.quantity) || 1),
        unit: 'ชิ้น'
      });
    });

    const florals = Array.isArray(spec?.floral_items) ? spec.floral_items : [];
    florals.forEach((fl, fIdx) => {
      const name = String(fl?.name || '').trim();
      if (!name) return;
      results.push({
        refId: `floral:${spec.id || sIdx}:${fl.id || fIdx}`,
        groupLabel: 'ดอกไม้ / ตกแต่ง',
        description: name,
        notes: '',
        quantity: Math.max(1, Number(fl?.qty ?? fl?.quantity) || 1),
        unit: String(fl?.unit || 'ชุด').trim() || 'ชุด'
      });
    });
  });

  return results;
}

function getProjectAlbumImages(projectPreview) {
  const imgs = [];
  const push = (u) => {
    if (typeof u === 'string' && u.trim() && !imgs.includes(u.trim())) {
      imgs.push(u.trim());
    }
  };
  const proj = projectPreview?.project;
  if (proj?.primary_image_url) push(proj.primary_image_url);
  if (Array.isArray(proj?.images)) proj.images.forEach(push);
  if (Array.isArray(projectPreview?.reference_images)) {
    projectPreview.reference_images.forEach(push);
  }
  return imgs;
}

const SWIPE_REVEAL_PX = 84;
const SWIPE_FULL_DELETE_PX = 152;

/**
 * Smooth Touch & Mouse Swipe-Left-to-Delete container.
 * - Partial left swipe snaps open at -84px to reveal a red "ลบ" action button.
 * - Full left swipe (<= -152px) deletes immediately.
 * - Ignores pointer gestures starting inside inputs/textareas/selects so typing is never interrupted.
 */
function SwipeToDeleteRow({ enabled, onDelete, roundedClass = 'rounded-2xl', children }) {
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef({
    active: false,
    locked: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    baseOffset: 0,
    didMove: false
  });
  const offsetRef = useRef(0);
  offsetRef.current = offsetX;

  useEffect(() => {
    if (!enabled && offsetRef.current !== 0) {
      setOffsetX(0);
      setIsDragging(false);
    }
  }, [enabled]);

  if (!enabled) {
    return children;
  }

  const handlePointerDown = (e) => {
    e.stopPropagation();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target;
    if (
      target?.closest?.('input, textarea, select, [role="listbox"], [data-no-swipe="true"]')
    ) {
      return;
    }
    dragRef.current = {
      active: true,
      locked: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseOffset: offsetRef.current,
      didMove: false
    };
  };

  const handlePointerMove = (e) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (!state.locked) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        state.active = false;
        return;
      }
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        state.locked = true;
        state.didMove = true;
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch (_) {}
      } else {
        return;
      }
    }

    let next = state.baseOffset + dx;
    if (next > 0) next = 0;
    if (next < -SWIPE_FULL_DELETE_PX - 28) {
      next = -SWIPE_FULL_DELETE_PX - 28;
    }
    setOffsetX(next);
  };

  const finishDrag = (e) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const wasLocked = state.locked;
    state.active = false;
    state.locked = false;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}

    if (!wasLocked) return;

    const current = offsetRef.current;
    if (current <= -SWIPE_FULL_DELETE_PX) {
      setOffsetX(0);
      onDelete?.();
    } else if (current <= -42) {
      setOffsetX(-SWIPE_REVEAL_PX);
    } else {
      setOffsetX(0);
    }
  };

  const handleContentClickCapture = (e) => {
    if (dragRef.current.didMove) {
      dragRef.current.didMove = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (offsetRef.current < 0 && !e.target?.closest?.('[data-swipe-delete-btn="true"]')) {
      e.preventDefault();
      e.stopPropagation();
      setOffsetX(0);
    }
  };

  return (
    <div className={`relative overflow-hidden ${roundedClass}`}>
      {/* Revealed Red Delete Action Layer (Right) — mounted ONLY while swiping left so it never flashes on Edit/Save */}
      {offsetX < -2 && (
        <div
          className="absolute inset-y-0 right-0 flex items-stretch justify-end bg-rose-500"
          style={{ width: `${Math.max(SWIPE_REVEAL_PX, Math.abs(offsetX) + 8)}px` }}
        >
          <button
            type="button"
            data-swipe-delete-btn="true"
            data-no-swipe="true"
            onClick={(e) => {
              e.stopPropagation();
              setOffsetX(0);
              onDelete?.();
            }}
            className="w-[84px] h-full flex flex-col items-center justify-center gap-1 text-white font-bold text-xs hover:bg-rose-600 active:bg-rose-700 transition-colors cursor-pointer shrink-0"
            aria-label="ลบรายการนี้"
          >
            <Trash2 className="w-4 h-4" />
            <span>ลบ</span>
          </button>
        </div>
      )}

      {/* Foreground Draggable Content */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClickCapture={handleContentClickCapture}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          touchAction: 'pan-y'
        }}
        className="relative z-10"
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Searchable Warehouse Materials & Serialized Tools Combobox for Tab 2.
 * - Shows live stock quantity for materials/consumables and live availability ("ว่าง" / "กำลังใช้งานอยู่") for serialized tools.
 * - Renders dropdown in a fixed Portal (z-300) so it never clips inside the scrollable modal body.
 */
function WarehouseToolCombobox({
  inputRef,
  value,
  boundUnitCode,
  boundItemCode,
  boundStatus,
  onChangeText,
  onSelectWarehouseEntry,
  onUnbindWarehouse,
  onEnterNext
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [unitsList, setUnitsList] = useState([]);
  const [stockList, setStockList] = useState([]);
  const [dropdownRect, setDropdownRect] = useState(null);
  const anchorRef = useRef(null);
  const menuRef = useRef(null);
  const reqIdRef = useRef(0);

  const updatePosition = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const preferTop = spaceBelow < 260 && rect.top > 280;
    setDropdownRect({
      left: Math.max(12, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 320) - 12)),
      width: Math.max(rect.width, 320),
      top: preferTop ? undefined : rect.bottom + 6,
      bottom: preferTop ? window.innerHeight - rect.top + 6 : undefined,
      maxHeight: Math.min(320, preferTop ? rect.top - 24 : spaceBelow - 24)
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    updatePosition();
    const handleReposition = () => updatePosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleOutside = (e) => {
      if (
        anchorRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [isOpen]);

  // Debounced warehouse search (online Supabase cached RPC + IndexedDB fallback)
  useEffect(() => {
    if (!isOpen) return undefined;
    const q = String(value || '').trim();
    const myReqId = ++reqIdRef.current;

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const [unitsRes, stockRes] = await Promise.allSettled([
          loadWarehouseUnits({ search: q, limit: 20 }),
          loadWarehouseStock({ search: q, limit: 25 })
        ]);
        if (myReqId !== reqIdRef.current) return;

        const nextUnits =
          unitsRes.status === 'fulfilled' && Array.isArray(unitsRes.value?.units)
            ? unitsRes.value.units
            : [];
        let nextStock =
          stockRes.status === 'fulfilled' && Array.isArray(stockRes.value?.items)
            ? stockRes.value.items
            : [];

        // Offline / IndexedDB catalog fallback when server RPC is unavailable
        if (nextStock.length === 0 && nextUnits.length === 0) {
          try {
            const localItems = await db.inventory_items.toArray();
            const qLower = q.toLowerCase();
            nextStock = localItems
              .filter((it) => String(it?.item_type || '').toLowerCase() !== 'banknote')
              .filter((it) => {
                if (!qLower) return true;
                return (
                  String(it?.name || '').toLowerCase().includes(qLower) ||
                  String(it?.code || '').toLowerCase().includes(qLower)
                );
              })
              .slice(0, 25);
          } catch (_) {}
        }

        if (myReqId !== reqIdRef.current) return;
        setUnitsList(nextUnits);
        setStockList(nextStock);
      } finally {
        if (myReqId === reqIdRef.current) {
          setIsSearching(false);
        }
      }
    }, q ? 180 : 0);

    return () => clearTimeout(timer);
  }, [isOpen, value]);

  const getUnitStatusMeta = (unit) => {
    const st = String(unit?.status || 'AVAILABLE').toUpperCase();
    if (st === 'AVAILABLE') {
      return {
        label: 'ว่าง • พร้อมใช้งาน',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200'
      };
    }
    if (st === 'BORROWED') {
      const holder = [unit?.borrowed_by, unit?.project_id].filter(Boolean).join(' • ');
      return {
        label: holder ? `กำลังใช้งานอยู่ (${holder})` : 'กำลังใช้งานอยู่',
        cls: 'bg-amber-50 text-amber-800 border-amber-200'
      };
    }
    if (st === 'BROKEN' || st === 'MAINTENANCE') {
      return {
        label: 'ชำรุด / ซ่อมบำรุง',
        cls: 'bg-rose-50 text-rose-700 border-rose-200'
      };
    }
    return {
      label: 'ไม่พร้อมใช้งาน',
      cls: 'bg-slate-100 text-slate-600 border-slate-200'
    };
  };

  const displayCode = boundUnitCode || boundItemCode || '';

  return (
    <div ref={anchorRef} className="flex-1 min-w-[170px] space-y-1">
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={value || ''}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChangeText(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
              return;
            }
            if (
              e.key === 'Enter' &&
              !e.nativeEvent?.isComposing &&
              String(value || '').trim()
            ) {
              e.preventDefault();
              setIsOpen(false);
              onEnterNext?.();
            }
          }}
          placeholder="ค้นหาเครื่องมือ/วัสดุจากคลัง หรือพิมพ์เอง..."
          className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 focus:border-violet-500 text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
        />
      </div>

      {displayCode && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 border border-violet-200/80 text-violet-700 font-mono text-[11px] font-bold">
            <span>{displayCode}</span>
            <button
              type="button"
              data-no-swipe="true"
              onClick={onUnbindWarehouse}
              className="text-violet-400 hover:text-violet-700 ml-0.5 cursor-pointer"
              title="ยกเลิกการผูกรหัสคลัง"
              aria-label="ยกเลิกการผูกรหัสคลัง"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
          {boundStatus && (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
                boundStatus === 'BORROWED'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : boundStatus === 'AVAILABLE'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {boundStatus === 'BORROWED'
                ? 'กำลังใช้งานอยู่'
                : boundStatus === 'AVAILABLE'
                  ? 'ว่าง • พร้อมใช้'
                  : boundStatus}
            </span>
          )}
        </div>
      )}

      {isOpen &&
        dropdownRect &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            data-no-swipe="true"
            style={{
              position: 'fixed',
              left: `${dropdownRect.left}px`,
              width: `${dropdownRect.width}px`,
              top: dropdownRect.top !== undefined ? `${dropdownRect.top}px` : undefined,
              bottom: dropdownRect.bottom !== undefined ? `${dropdownRect.bottom}px` : undefined,
              maxHeight: `${Math.max(160, dropdownRect.maxHeight)}px`,
              zIndex: 300
            }}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-y-auto divide-y divide-slate-100 animate-in fade-in duration-100"
          >
            {isSearching && unitsList.length === 0 && stockList.length === 0 ? (
              <div className="px-4 py-5 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-violet-500" />
                <span>กำลังค้นหาในคลังสินค้า...</span>
              </div>
            ) : unitsList.length === 0 && stockList.length === 0 ? (
              <div className="px-4 py-4 text-center text-xs text-slate-400">
                ไม่พบรายการในคลังสินค้า — พิมพ์ชื่อเองเพื่อบันทึกได้ทันที
              </div>
            ) : (
              <>
                {/* Serialized Tools (individual unit codes + live in-use status) */}
                {unitsList.length > 0 && (
                  <div>
                    <div className="px-3 py-1.5 bg-slate-50 text-xs font-extrabold text-slate-500 sticky top-0 z-10 border-b border-slate-100">
                      เครื่องมือรายชิ้น (ผูกรหัสเครื่องมือ)
                    </div>
                    <div className="divide-y divide-slate-100/80">
                      {unitsList.map((u) => {
                        const st = getUnitStatusMeta(u);
                        const thumb = u.image_url ? processImageUrl(u.image_url) : null;
                        return (
                          <button
                            key={`unit-${u.id || u.unit_code}`}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              onSelectWarehouseEntry({
                                kind: 'unit',
                                description: u.item_name || u.name || u.unit_code,
                                unit: u.unit || 'ตัว',
                                unit_code: u.unit_code,
                                item_id: u.item_id || null,
                                item_code: u.item_code || u.unit_code,
                                item_type: 'tool',
                                status: String(u.status || 'AVAILABLE').toUpperCase(),
                                image_url: u.image_url || null
                              });
                              setIsOpen(false);
                            }}
                            className="w-full px-3 py-2.5 text-left flex items-center gap-2.5 hover:bg-violet-50/50 transition-colors cursor-pointer"
                          >
                            {thumb ? (
                              <img
                                src={thumb}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                                <Wrench className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-slate-800 truncate">
                                  {u.item_name || u.name || 'เครื่องมือ'}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-xs font-bold shrink-0">
                                  {u.unit_code}
                                </span>
                              </div>
                              <div className="mt-1">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border ${st.cls}`}
                                >
                                  {st.label}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Warehouse Stock Items (materials / equipment / tool groups with stock counts) */}
                {stockList.length > 0 && (
                  <div>
                    <div className="px-3 py-1.5 bg-slate-50 text-xs font-extrabold text-slate-500 sticky top-0 z-10 border-b border-slate-100">
                      วัสดุ / อุปกรณ์ในคลังสินค้า
                    </div>
                    <div className="divide-y divide-slate-100/80">
                      {stockList.map((it) => {
                        const type = String(it.item_type || 'consumable').toLowerCase();
                        const isToolType = type === 'tool';
                        const totalTools = Number(it.tool_total ?? it.current_stock) || 0;
                        const availTools = Number(it.tool_available ?? it.current_stock) || 0;
                        const stockQty = Number(it.current_stock) || 0;
                        const unitLabel = it.unit || (isToolType ? 'ตัว' : 'ชิ้น');
                        const thumb = it.image_url ? processImageUrl(it.image_url) : null;

                        let stockBadgeLabel = '';
                        let stockBadgeCls = '';
                        if (isToolType) {
                          if (totalTools === 0) {
                            stockBadgeLabel = 'ยังไม่มีรหัสเครื่องมือ';
                            stockBadgeCls = 'bg-slate-100 text-slate-500 border-slate-200';
                          } else if (availTools > 0) {
                            stockBadgeLabel = `ว่างพร้อมใช้ ${availTools}/${totalTools} ${unitLabel}`;
                            stockBadgeCls = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                          } else {
                            stockBadgeLabel = `กำลังใช้งานอยู่ทั้งหมด (0/${totalTools})`;
                            stockBadgeCls = 'bg-amber-50 text-amber-800 border-amber-200';
                          }
                        } else if (stockQty > 0) {
                          stockBadgeLabel = `คงเหลือ ${stockQty.toLocaleString('th-TH')} ${unitLabel}`;
                          stockBadgeCls = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                        } else {
                          stockBadgeLabel = `หมดสต็อก (0 ${unitLabel})`;
                          stockBadgeCls = 'bg-rose-50 text-rose-700 border-rose-200';
                        }

                        return (
                          <button
                            key={`stock-${it.id}`}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              onSelectWarehouseEntry({
                                kind: 'stock',
                                description: it.name || it.code || 'อุปกรณ์',
                                unit: unitLabel,
                                unit_code: null,
                                item_id: it.id,
                                item_code: it.code || null,
                                item_type: type,
                                status: isToolType
                                  ? availTools > 0
                                    ? 'AVAILABLE'
                                    : 'BORROWED'
                                  : null,
                                image_url: it.image_url || null
                              });
                              setIsOpen(false);
                            }}
                            className="w-full px-3 py-2.5 text-left flex items-center gap-2.5 hover:bg-violet-50/50 transition-colors cursor-pointer"
                          >
                            {thumb ? (
                              <img
                                src={thumb}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                                <Package className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-slate-800 truncate">
                                  {it.name}
                                </span>
                                {it.code && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-xs font-bold shrink-0">
                                    {it.code}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border tabular-nums ${stockBadgeCls}`}
                                >
                                  {stockBadgeLabel}
                                </span>
                                {it.storage_location && (
                                  <span className="text-xs text-slate-500 truncate">
                                    {it.storage_location}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

export default function ProjectChecklistModal({
  isOpen,
  onClose,
  documentId = null,
  initialMode = 'view', // 'view' | 'edit'
  allProjects = [],
  activities = [],
  userProfile = null,
  checklistDriveFolderId = '',
  driveUploadUrl = '',
  showToast,
  shopInfo = {},
  onSaved
}) {
  const [activeDocId, setActiveDocId] = useState(documentId);
  const [isEditing, setIsEditing] = useState(() => !documentId || initialMode === 'edit');
  const [isEditMetaExpanded, setIsEditMetaExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState('production'); // 'production' | 'tools'
  const [onlyMissing, setOnlyMissing] = useState(false);

  // Loaded / authoritative state
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [docData, setDocData] = useState(null);
  const [items, setItems] = useState([]);
  const [projectPreview, setProjectPreview] = useState(null);
  const [toolsCustody, setToolsCustody] = useState([]);

  // Editable draft fields
  const [draftTitle, setDraftTitle] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [draftProjectId, setDraftProjectId] = useState(null);
  const [draftNotes, setDraftNotes] = useState('');
  const [draftCoverImage, setDraftCoverImage] = useState('');
  const [draftCoverDriveIds, setDraftCoverDriveIds] = useState([]);
  const [draftItems, setDraftItems] = useState([]);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  // Project combobox state
  const [directProjects, setDirectProjects] = useState([]);
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [projectSearchQuery, setProjectSearchQuery] = useState('');
  const projectMenuRef = useRef(null);

  // Single "+ เพิ่มรายการ" menu & Project import picker (Tab 1)
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const addMenuRef = useRef(null);
  const [projectImportTab, setProjectImportTab] = useState(null); // null | 'items' | 'banknotes'
  const [selectedImportRefs, setSelectedImportRefs] = useState([]);

  // Instant-row auto-focus tracking
  const [pendingFocusId, setPendingFocusId] = useState(null);
  const itemInputRefs = useRef(new Map());

  // Child overlays & modals
  const [photoPickerTargetId, setPhotoPickerTargetId] = useState(null);
  const [viewerState, setViewerState] = useState(null); // { images: [], initialIndex: 0, title: '' }
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scanFeedback, setScanFeedback] = useState(null); // { type, message, count }
  const [scanSessionCount, setScanSessionCount] = useState(0);
  const [isCancelEditConfirmOpen, setIsCancelEditConfirmOpen] = useState(false);
  const [pendingDeleteItem, setPendingDeleteItem] = useState(null);

  // Bottom Undo Snackbar stack for Swipe-to-Delete in Edit Mode
  const [undoStack, setUndoStack] = useState([]);
  const undoTimerRef = useRef(null);
  const activeUndo = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;

  const isEditingRef = useRef(isEditing);
  isEditingRef.current = isEditing;
  const activeDocIdRef = useRef(activeDocId);
  activeDocIdRef.current = activeDocId;
  const draftItemsRef = useRef(draftItems);
  draftItemsRef.current = draftItems;
  const lastLinkedProjectNameRef = useRef('');

  const clearUndoStack = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoStack([]);
  }, []);

  // Auto-dismiss Bottom Undo Snackbar after 9 seconds (resets whenever top item changes)
  useEffect(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    if (!activeUndo || !isEditing || !isOpen) return undefined;

    undoTimerRef.current = setTimeout(() => {
      undoTimerRef.current = null;
      setUndoStack([]);
    }, UNDO_SNACKBAR_DURATION_MS);

    return () => {
      if (undoTimerRef.current) {
        clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
    };
  }, [activeUndo?.id, isEditing, isOpen]);

  // Auto-focus & smoothly scroll newly appended instant rows into view
  useEffect(() => {
    if (!pendingFocusId) return;
    const el = itemInputRefs.current.get(pendingFocusId);
    if (el) {
      el.focus();
      if (el.type === 'number' && typeof el.select === 'function') {
        el.select();
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      setPendingFocusId(null);
    }
  }, [pendingFocusId, draftItems]);

  useEffect(() => {
    if (!isAddMenuOpen) return;
    addMenuRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [isAddMenuOpen]);

  // Hydrate modal whenever opened or documentId changes
  useEffect(() => {
    if (!isOpen) {
      setPendingDeleteItem(null);
      return undefined;
    }

    let cancelled = false;
    setActiveDocId(documentId || null);
    setActiveTab('production');
    setOnlyMissing(false);
    setIsAddMenuOpen(false);
    setProjectImportTab(null);
    setSelectedImportRefs([]);
    setPendingFocusId(null);
    setIsProjectMenuOpen(false);
    setProjectSearchQuery('');
    setPhotoPickerTargetId(null);
    setViewerState(null);
    setIsScannerOpen(false);
    setScanFeedback(null);
    setScanSessionCount(0);
    setPendingDeleteItem(null);
    clearUndoStack();

    if (!documentId) {
      setIsEditing(true);
      setIsEditMetaExpanded(true);
      setIsLoading(false);
      setDocData(null);
      setItems([]);
      setProjectPreview(null);
      setToolsCustody([]);
      setDraftTitle('');
      setDocNumber(generateDefaultDocNumber());
      setDraftProjectId(null);
      setDraftNotes('');
      setDraftCoverImage('');
      setDraftCoverDriveIds([]);
      setDraftItems([]);
      lastLinkedProjectNameRef.current = '';
      return undefined;
    }

    setIsEditing(initialMode === 'edit');
    setIsEditMetaExpanded(false);
    setIsLoading(true);

    loadChecklistDetailLocalFirst(documentId, (payload) => {
      if (cancelled || !payload) return;
      const loadedDoc = payload.document || null;
      const loadedItems = Array.isArray(payload.items) ? payload.items : [];
      setDocData(loadedDoc);
      setItems(loadedItems);
      if (payload.project_preview !== undefined) {
        setProjectPreview(payload.project_preview);
        if (payload.project_preview?.project?.name) {
          lastLinkedProjectNameRef.current = payload.project_preview.project.name;
        }
      }
      if (Array.isArray(payload.tools_custody)) {
        setToolsCustody(payload.tools_custody);
      }

      if (!isEditingRef.current || initialMode === 'edit') {
        setDraftTitle(loadedDoc?.title || '');
        setDocNumber(loadedDoc?.doc_number || '');
        setDraftProjectId(loadedDoc?.project_id || null);
        setDraftNotes(loadedDoc?.notes || '');
        setDraftCoverImage(loadedDoc?.metadata?.cover_image_url || '');
        setDraftCoverDriveIds(
          Array.isArray(loadedDoc?.metadata?.cover_uploaded_drive_ids)
            ? loadedDoc.metadata.cover_uploaded_drive_ids
            : []
        );
        setDraftItems(loadedItems);
      }
      if (!payload.fromCache) {
        setIsLoading(false);
      }
    })
      .then((res) => {
        if (cancelled) return;
        setIsLoading(false);
        // Ensure preview is fetched if linked doc came from cache without preview
        const pid = res?.document?.project_id;
        if (pid && !res?.project_preview) {
          loadProjectImportPreview(pid)
            .then((pv) => {
              if (!cancelled && pv) setProjectPreview(pv);
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setIsLoading(false);
        showToast?.(err?.message || 'ไม่สามารถโหลดรายละเอียดเช็กลิสต์ได้', 'error');
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, documentId, initialMode]);

  const pendingToggleCountRef = useRef(0);

  // Realtime refresh while modal is open in View Mode (multi-staff ticking + inventory tool returns)
  useEffect(() => {
    if (!isOpen || !activeDocId) return undefined;
    let timer = null;
    const unsubscribe = subscribeChecklistRealtime((evt) => {
      if (isEditingRef.current) return;
      if (pendingToggleCountRef.current > 0) return;
      if (
        evt?.documentId &&
        evt.documentId !== activeDocIdRef.current &&
        evt.type !== 'WAREHOUSE_INVENTORY_UPDATED'
      ) {
        return;
      }
      if (
        evt?.action === 'toggle_optimistic' ||
        (evt?.action === 'toggle_confirmed' && evt?.source === 'window_event')
      ) {
        return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (!activeDocIdRef.current || isEditingRef.current || pendingToggleCountRef.current > 0) return;
        loadChecklistDetailLocalFirst(activeDocIdRef.current, (payload) => {
          if (!payload || isEditingRef.current || pendingToggleCountRef.current > 0) return;
          if (payload.document) setDocData(payload.document);
          if (Array.isArray(payload.items)) setItems(payload.items);
          if (payload.project_preview !== undefined) setProjectPreview(payload.project_preview);
          if (Array.isArray(payload.tools_custody)) setToolsCustody(payload.tools_custody);
        }).catch(() => {});
      }, 280);
    });

    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [isOpen, activeDocId]);

  // Fetch latest 30 projects from cloud when entering Edit/Create mode
  useEffect(() => {
    if (!isOpen || !isEditing) return undefined;
    let mounted = true;
    fetchLatest30ProjectsFromSupabase()
      .then((res) => {
        if (mounted && Array.isArray(res) && res.length > 0) {
          setDirectProjects(res);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isOpen, isEditing]);

  // Close project dropdown on outside click
  useEffect(() => {
    if (!isProjectMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (projectMenuRef.current && !projectMenuRef.current.contains(e.target)) {
        setIsProjectMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isProjectMenuOpen]);

  // Sorted projects newest-first (P-XXXX descending) matching Quotations.jsx:303-332
  const sortedProjects = useMemo(() => {
    const local = allProjects.length > 0 ? allProjects : activities;
    const map = new Map();
    local.forEach((p) => {
      if (p && p.id) map.set(p.id, p);
    });
    directProjects.forEach((p) => {
      if (p && p.id) map.set(p.id, { ...map.get(p.id), ...p });
    });
    return Array.from(map.values()).sort((a, b) => {
      const numA = parseInt(String(a.id || '').replace(/\D/g, '') || '0', 10);
      const numB = parseInt(String(b.id || '').replace(/\D/g, '') || '0', 10);
      if (numB !== numA) return numB - numA;
      return String(b.id || '').localeCompare(String(a.id || ''), undefined, { numeric: true });
    });
  }, [allProjects, activities, directProjects]);

  const filteredProjectOptions = useMemo(() => {
    const q = projectSearchQuery.toLowerCase().trim();
    if (!q) return sortedProjects.slice(0, 30);
    return sortedProjects
      .filter(
        (p) =>
          (p.id && String(p.id).toLowerCase().includes(q)) ||
          (p.name && String(p.name).toLowerCase().includes(q)) ||
          (p.artist && String(p.artist).toLowerCase().includes(q)) ||
          (p.artist_name && String(p.artist_name).toLowerCase().includes(q))
      )
      .slice(0, 30);
  }, [sortedProjects, projectSearchQuery]);

  // Watch snapshot for useModalCloseGuard
  const editWatchSnapshot = useMemo(() => {
    if (!isEditing) return null;
    return {
      title: draftTitle,
      docNumber,
      projectId: draftProjectId,
      notes: draftNotes,
      coverImage: draftCoverImage,
      items: draftItems.map((it) => ({
        id: it.id,
        parent_id: it.parent_id || null,
        section: getItemSection(it),
        description: it.description || '',
        notes: it.notes || '',
        required_qty: Number(it.required_qty ?? it.quantity ?? 0),
        unit: it.unit || '',
        denomination: it.denomination || null,
        status: isItemReady(it) ? 'ready' : 'todo',
        images: getItemImages(it)
      }))
    };
  }, [isEditing, draftTitle, docNumber, draftProjectId, draftNotes, draftItems]);

  const {
    requestClose,
    hasUnsavedChanges,
    markClean,
    closeConfirmDialog
  } = useModalCloseGuard({
    isOpen,
    onClose,
    shouldConfirm: isEditing,
    watch: editWatchSnapshot,
    disabled: isSaving,
    listenEscape:
      !photoPickerTargetId &&
      !isScannerOpen &&
      !viewerState &&
      !isCancelEditConfirmOpen &&
      !pendingDeleteItem &&
      !isProjectMenuOpen
  });

  // Active working list depending on mode
  const displayItems = isEditing ? draftItems : items;
  const activeItems = useMemo(
    () => (Array.isArray(displayItems) ? displayItems.filter((it) => it && !it.is_deleted) : []),
    [displayItems]
  );

  const summary = useMemo(() => computeChecklistSummary(activeItems), [activeItems]);

  const childrenByParent = useMemo(() => {
    const map = new Map();
    activeItems.forEach((it) => {
      if (it.parent_id) {
        const list = map.get(it.parent_id) || [];
        list.push(it);
        map.set(it.parent_id, list);
      }
    });
    return map;
  }, [activeItems]);

  const productionParents = useMemo(
    () => activeItems.filter((it) => !it.parent_id && getItemSection(it) === 'production'),
    [activeItems]
  );

  const toolParents = useMemo(
    () => activeItems.filter((it) => !it.parent_id && getItemSection(it) === 'tools'),
    [activeItems]
  );

  const productionReadyCount = useMemo(() => {
    return productionParents.reduce((acc, parent) => {
      const subs = childrenByParent.get(parent.id) || [];
      const ready = subs.length > 0 ? subs.every((s) => isItemReady(s)) : isItemReady(parent);
      return acc + (ready ? 1 : 0);
    }, 0);
  }, [productionParents, childrenByParent]);

  const visibleProductionParents = useMemo(() => {
    if (!onlyMissing || isEditing) return productionParents;
    return productionParents.filter((parent) => {
      const subs = childrenByParent.get(parent.id) || [];
      const ready = subs.length > 0 ? subs.every((s) => isItemReady(s)) : isItemReady(parent);
      return !ready;
    });
  }, [productionParents, childrenByParent, onlyMissing, isEditing]);

  const activeBorrowedToolsCount = useMemo(
    () =>
      toolsCustody.filter((t) => String(t?.status || '').toUpperCase() === 'BORROWED').length,
    [toolsCustody]
  );

  const projectAlbumImages = useMemo(
    () => getProjectAlbumImages(projectPreview),
    [projectPreview]
  );

  const importableWorkItems = useMemo(
    () => buildImportableProjectWorkItems(projectPreview),
    [projectPreview]
  );

  const projectSupportBanknotes = useMemo(() => {
    const raw = projectPreview?.support_banknotes || projectPreview?.banknote_requirements || [];
    return Array.isArray(raw)
      ? raw.filter((b) => Number(b?.denomination) > 0 && Number(b?.total_qty ?? b?.quantity) > 0)
      : [];
  }, [projectPreview]);

  const linkedProjectInfo = projectPreview?.project || null;
  const effectiveProjectId = isEditing ? draftProjectId : docData?.project_id || null;
  const effectiveTitle = isEditing ? draftTitle : docData?.title || linkedProjectInfo?.name || 'เช็กลิสต์เตรียมงาน';

  // Enter Edit Mode
  const handleEnterEditMode = () => {
    setDraftTitle(docData?.title || linkedProjectInfo?.name || '');
    setDocNumber(docData?.doc_number || '');
    setDraftProjectId(docData?.project_id || null);
    setDraftNotes(docData?.notes || '');
    setDraftCoverImage(docData?.metadata?.cover_image_url || '');
    setDraftCoverDriveIds(
      Array.isArray(docData?.metadata?.cover_uploaded_drive_ids)
        ? docData.metadata.cover_uploaded_drive_ids
        : []
    );
    setDraftItems(items.map((it) => ({ ...it, metadata: { ...(it.metadata || {}) } })));
    setOnlyMissing(false);
    setIsAddMenuOpen(false);
    setProjectImportTab(null);
    setPendingFocusId(null);
    clearUndoStack();
    setIsEditMetaExpanded(!activeDocId);
    setIsEditing(true);
  };

  // Cancel Edit Mode
  const handleCancelEdit = () => {
    if (!activeDocId) {
      requestClose();
      return;
    }
    if (hasUnsavedChanges) {
      setIsCancelEditConfirmOpen(true);
      return;
    }
    revertToViewMode();
  };

  const revertToViewMode = () => {
    setIsCancelEditConfirmOpen(false);
    setPendingDeleteItem(null);
    setDraftTitle(docData?.title || '');
    setDocNumber(docData?.doc_number || '');
    setDraftProjectId(docData?.project_id || null);
    setDraftNotes(docData?.notes || '');
    setDraftCoverImage(docData?.metadata?.cover_image_url || '');
    setDraftCoverDriveIds(
      Array.isArray(docData?.metadata?.cover_uploaded_drive_ids)
        ? docData.metadata.cover_uploaded_drive_ids
        : []
    );
    setDraftItems(items);
    setIsAddMenuOpen(false);
    setProjectImportTab(null);
    setPendingFocusId(null);
    clearUndoStack();
    setIsEditing(false);
    if (docData?.project_id && docData.project_id !== projectPreview?.project?.id) {
      loadProjectImportPreview(docData.project_id)
        .then((pv) => setProjectPreview(pv))
        .catch(() => {});
    } else if (!docData?.project_id) {
      setProjectPreview(null);
    }
  };

  // Select / Unlink Project in Edit Mode
  const handleSelectProject = async (projectObj) => {
    setIsProjectMenuOpen(false);
    setProjectSearchQuery('');

    if (!projectObj) {
      setDraftProjectId(null);
      setProjectPreview(null);
      setProjectImportTab(null);
      setSelectedImportRefs([]);
      lastLinkedProjectNameRef.current = '';
      return;
    }

    const nextId = projectObj.id;
    setDraftProjectId(nextId);

    const candidateName = projectObj.name || '';
    setDraftTitle((prev) => {
      const trimmed = String(prev || '').trim();
      if (!trimmed || trimmed === lastLinkedProjectNameRef.current) {
        return candidateName;
      }
      return prev;
    });
    lastLinkedProjectNameRef.current = candidateName;

    setIsLoadingPreview(true);
    try {
      const pv = await loadProjectImportPreview(nextId);
      setProjectPreview(pv);
      if (pv?.project?.name) {
        setDraftTitle((prev) => {
          const trimmed = String(prev || '').trim();
          if (!trimmed || trimmed === candidateName) {
            return pv.project.name;
          }
          return prev;
        });
        lastLinkedProjectNameRef.current = pv.project.name;
      }
    } catch (err) {
      showToast?.(err?.message || 'ไม่สามารถดึงข้อมูลโปรเจกต์ได้', 'error');
    } finally {
      setIsLoadingPreview(false);
    }
  };

  // 1-Click pull all project items & banknotes into new empty checklist
  const handleQuickImportAllFromProject = () => {
    const newItems = [];
    let order = draftItems.length;

    importableWorkItems.forEach((wi) => {
      newItems.push({
        id: makeTempId('work'),
        parent_id: null,
        section: 'production',
        item_kind: 'task',
        description: wi.description,
        notes: wi.notes || '',
        quantity: wi.quantity,
        required_qty: wi.quantity,
        unit: wi.unit || 'ชิ้น',
        denomination: null,
        status: 'todo',
        is_checked: false,
        sort_order: order++,
        image_urls: [],
        metadata: {
          section: 'production',
          item_kind: 'task',
          source_type: 'project_import',
          source_ref_id: wi.refId,
          image_urls: [],
          uploaded_drive_ids: []
        }
      });
    });

    projectSupportBanknotes.forEach((bn) => {
      const denom = Number(bn.denomination);
      const qty = Number(bn.total_qty ?? bn.quantity);
      newItems.push({
        id: makeTempId('bn'),
        parent_id: null,
        section: 'production',
        item_kind: 'banknote',
        description: `ธนบัตร ${denom} บาท`,
        notes: '',
        quantity: qty,
        required_qty: qty,
        unit: 'ใบ',
        denomination: denom,
        status: 'todo',
        is_checked: false,
        sort_order: order++,
        image_urls: [],
        metadata: {
          section: 'production',
          item_kind: 'banknote',
          source_type: 'project_support',
          denomination: denom,
          image_urls: [],
          uploaded_drive_ids: []
        }
      });
    });

    if (newItems.length > 0) {
      setDraftItems((prev) => [...prev, ...newItems]);
      showToast?.(`ดึงรายการจากโปรเจกต์ลงลิสต์แล้ว ${newItems.length} รายการ`, 'success');
    }
  };

  // Live Toggle Ready (View Mode = 0ms optimistic RPC; Edit Mode = local draft cascade)
  const handleToggleReady = async (targetItem) => {
    if (!targetItem) return;
    const actorName = getActorName(userProfile);

    const subs = childrenByParent.get(targetItem.id) || [];
    const currentReady =
      subs.length > 0 ? subs.every((s) => isItemReady(s)) : isItemReady(targetItem);
    const nextReady = !currentReady;

    if (isEditing) {
      setDraftItems((prev) => applyLocalToggleCascade(prev, targetItem.id, nextReady, actorName));
      return;
    }

    if (!activeDocId) return;
    pendingToggleCountRef.current += 1;
    setItems((prev) => applyLocalToggleCascade(prev, targetItem.id, nextReady, actorName));

    try {
      const res = await toggleChecklistItemReadySync(activeDocId, targetItem.id, nextReady, {
        actorName
      });
      // Only adopt full snapshot once no newer rapid toggles are in flight
      if (pendingToggleCountRef.current <= 1 && Array.isArray(res?.items)) {
        setItems(res.items);
      }
      if (res?.document) setDocData((prev) => ({ ...(prev || {}), ...res.document }));
      onSaved?.(res);
    } catch (err) {
      setItems((prev) => applyLocalToggleCascade(prev, targetItem.id, !nextReady, actorName));
      showToast?.(err?.message || 'ไม่สามารถอัปเดตสถานะได้ กรุณาลองใหม่', 'error');
    } finally {
      pendingToggleCountRef.current = Math.max(0, pendingToggleCountRef.current - 1);
    }
  };

  // Instant-Row Add: Workpiece Item (Apple Reminders / Google Tasks style)
  const handleInstantAddWorkItem = () => {
    const newId = makeTempId('task');
    setDraftItems((prev) => [
      ...prev,
      {
        id: newId,
        parent_id: null,
        section: 'production',
        item_kind: 'task',
        description: '',
        notes: '',
        quantity: 1,
        required_qty: 1,
        unit: 'ชิ้น',
        denomination: null,
        status: 'todo',
        is_checked: false,
        sort_order: prev.length,
        image_urls: [],
        metadata: {
          section: 'production',
          item_kind: 'task',
          source_type: 'manual',
          image_urls: [],
          uploaded_drive_ids: []
        }
      }
    ]);
    setIsAddMenuOpen(false);
    setProjectImportTab(null);
    setPendingFocusId(newId);
  };

  // Instant-Row Add: Banknote Item (inline denomination dropdown + bill count)
  const handleInstantAddBanknote = () => {
    const newId = makeTempId('bn');
    const defaultDenom = 100;
    const defaultBills = 10;
    setDraftItems((prev) => [
      ...prev,
      {
        id: newId,
        parent_id: null,
        section: 'production',
        item_kind: 'banknote',
        description: `ธนบัตร ${defaultDenom} บาท`,
        notes: '',
        quantity: defaultBills,
        required_qty: defaultBills,
        unit: 'ใบ',
        denomination: defaultDenom,
        status: 'todo',
        is_checked: false,
        sort_order: prev.length,
        image_urls: [],
        metadata: {
          section: 'production',
          item_kind: 'banknote',
          source_type: 'manual_banknote',
          denomination: defaultDenom,
          image_urls: [],
          uploaded_drive_ids: []
        }
      }
    ]);
    setIsAddMenuOpen(false);
    setProjectImportTab(null);
    setPendingFocusId(newId);
  };

  // Inline toggle parent card between normal Workpiece <-> Banknote (cascades to children)
  const handleToggleItemKind = (targetItem) => {
    const currentlyBanknote = isBanknoteItem(targetItem);
    const nextDenom = currentlyBanknote ? null : 100;
    const nextQty = currentlyBanknote
      ? Math.max(1, Number(targetItem.required_qty ?? targetItem.quantity) || 1)
      : Math.max(1, Number(targetItem.required_qty ?? targetItem.quantity) === 1 ? 10 : Number(targetItem.required_qty ?? targetItem.quantity) || 10);

    setDraftItems((prev) =>
      prev.map((it) => {
        if (it.id === targetItem.id) {
          return {
            ...it,
            item_kind: currentlyBanknote ? 'task' : 'banknote',
            denomination: nextDenom,
            description: currentlyBanknote ? '' : `ธนบัตร ${nextDenom} บาท`,
            quantity: nextQty,
            required_qty: nextQty,
            unit: currentlyBanknote ? 'ชิ้น' : 'ใบ',
            metadata: {
              ...(it.metadata || {}),
              item_kind: currentlyBanknote ? 'task' : 'banknote',
              denomination: nextDenom,
              source_type: currentlyBanknote ? 'manual' : 'manual_banknote'
            }
          };
        }
        if (it.parent_id === targetItem.id) {
          return {
            ...it,
            item_kind: currentlyBanknote ? 'subtask' : 'banknote',
            denomination: nextDenom,
            unit: currentlyBanknote ? 'ชิ้น' : 'ใบ',
            metadata: {
              ...(it.metadata || {}),
              item_kind: currentlyBanknote ? 'subtask' : 'banknote',
              denomination: nextDenom
            }
          };
        }
        return it;
      })
    );
    setPendingFocusId(targetItem.id);
  };

  // Inline change denomination on any Banknote card (cascades denomination to sub-items)
  const handleChangeBanknoteDenomination = (itemId, nextDenomRaw) => {
    const nextDenom = Number(nextDenomRaw) || 100;
    setDraftItems((prev) =>
      prev.map((it) => {
        if (it.id === itemId) {
          return {
            ...it,
            denomination: nextDenom,
            description: `ธนบัตร ${nextDenom} บาท`,
            metadata: {
              ...(it.metadata || {}),
              denomination: nextDenom
            }
          };
        }
        if (it.parent_id === itemId) {
          return {
            ...it,
            denomination: nextDenom,
            metadata: {
              ...(it.metadata || {}),
              denomination: nextDenom
            }
          };
        }
        return it;
      })
    );
  };

  // Import selected project work items
  const handleConfirmImportWorkItems = () => {
    if (selectedImportRefs.length === 0) return;
    const chosen = importableWorkItems.filter((w) => selectedImportRefs.includes(w.refId));
    if (chosen.length === 0) return;

    setDraftItems((prev) => {
      let order = prev.length;
      const additions = chosen.map((wi) => ({
        id: makeTempId('work'),
        parent_id: null,
        section: 'production',
        item_kind: 'task',
        description: wi.description,
        notes: wi.notes || '',
        quantity: wi.quantity,
        required_qty: wi.quantity,
        unit: wi.unit || 'ชิ้น',
        denomination: null,
        status: 'todo',
        is_checked: false,
        sort_order: order++,
        image_urls: [],
        metadata: {
          section: 'production',
          item_kind: 'task',
          source_type: 'project_import',
          source_ref_id: wi.refId,
          image_urls: [],
          uploaded_drive_ids: []
        }
      }));
      return [...prev, ...additions];
    });
    setSelectedImportRefs([]);
    setProjectImportTab(null);
    showToast?.(`เพิ่มรายการจากโปรเจกต์แล้ว ${chosen.length} รายการ`, 'success');
  };

  // Add project support banknote (auto-sync source_type = 'project_support')
  const handleAddProjectBanknote = (bn) => {
    const denom = Number(bn.denomination);
    const qty = Number(bn.total_qty ?? bn.quantity);
    const exists = draftItems.some(
      (it) =>
        !it.parent_id &&
        isBanknoteItem(it) &&
        Number(it.denomination ?? it.metadata?.denomination) === denom &&
        String(it.metadata?.source_type || '') === 'project_support'
    );
    if (exists) return;

    setDraftItems((prev) => [
      ...prev,
      {
        id: makeTempId('bn-sup'),
        parent_id: null,
        section: 'production',
        item_kind: 'banknote',
        description: `ธนบัตร ${denom} บาท`,
        notes: '',
        quantity: qty,
        required_qty: qty,
        unit: 'ใบ',
        denomination: denom,
        status: 'todo',
        is_checked: false,
        sort_order: prev.length,
        image_urls: [],
        metadata: {
          section: 'production',
          item_kind: 'banknote',
          source_type: 'project_support',
          denomination: denom,
          image_urls: [],
          uploaded_drive_ids: []
        }
      }
    ]);
  };

  // Instant-Row Add: Sub-item under any parent (Banknote or Normal Workpiece)
  const handleInstantAddSubItem = (parentItem) => {
    const isBnParent = isBanknoteItem(parentItem);
    const newSubId = makeTempId('sub');
    const defaultQty = isBnParent ? 10 : 1;
    const newSub = {
      id: newSubId,
      parent_id: parentItem.id,
      section: getItemSection(parentItem),
      item_kind: isBnParent ? 'banknote' : 'subtask',
      description: '',
      notes: '',
      quantity: defaultQty,
      required_qty: defaultQty,
      unit: isBnParent ? 'ใบ' : 'ชิ้น',
      denomination: isBnParent
        ? Number(parentItem.denomination ?? parentItem.metadata?.denomination ?? 0) || null
        : null,
      status: 'todo',
      is_checked: false,
      sort_order: draftItems.length,
      image_urls: [],
      metadata: {
        section: getItemSection(parentItem),
        item_kind: isBnParent ? 'banknote' : 'subtask',
        image_urls: [],
        uploaded_drive_ids: []
      }
    };

    // Adding an incomplete sub-item makes parent pending
    setDraftItems((prev) =>
      [...prev, newSub].map((it) =>
        it.id === parentItem.id ? { ...it, status: 'todo', is_checked: false } : it
      )
    );
    setPendingFocusId(newSubId);
  };

  // Instant-Row Add: Planned Tool Reminder (Tab 2)
  const handleInstantAddTool = () => {
    const newId = makeTempId('tool');
    setDraftItems((prev) => [
      ...prev,
      {
        id: newId,
        parent_id: null,
        section: 'tools',
        item_kind: 'tool',
        description: '',
        notes: '',
        quantity: 1,
        required_qty: 1,
        unit: 'ตัว',
        denomination: null,
        status: 'todo',
        is_checked: false,
        sort_order: prev.length,
        image_urls: [],
        metadata: {
          section: 'tools',
          item_kind: 'tool',
          source_type: 'manual_tool',
          image_urls: [],
          uploaded_drive_ids: []
        }
      }
    ]);
    setPendingFocusId(newId);
  };

  // Update item field inline in Edit Mode
  const updateDraftItem = (itemId, patch) => {
    setDraftItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const nextMeta =
          patch.metadata !== undefined
            ? { ...(it.metadata || {}), ...patch.metadata }
            : it.metadata;
        return { ...it, ...patch, ...(nextMeta ? { metadata: nextMeta } : {}) };
      })
    );
  };

  // Open confirmation dialog before removing an item (and its children if parent) in Edit Mode
  const requestRemoveDraftItem = (itemId) => {
    const current = draftItemsRef.current;
    const target = current.find((it) => it.id === itemId);
    if (!target) return;

    const childCount = current.filter((it) => it.parent_id === itemId).length;
    const denom = Number(target.denomination ?? target.metadata?.denomination ?? 0);
    const name =
      isBanknoteItem(target) && !target.parent_id && denom > 0
        ? `ธนบัตร ${denom.toLocaleString('th-TH')} บาท`
        : String(target.description || '').trim() || 'รายการนี้';

    setPendingDeleteItem({ id: itemId, name, childCount });
  };

  // Delete item (and its children if parent) in Edit Mode with Undo support
  const handleRemoveDraftItem = (itemId) => {
    const current = draftItemsRef.current;
    const removedEntries = [];
    let target = null;

    current.forEach((it, index) => {
      if (it.id === itemId || it.parent_id === itemId) {
        removedEntries.push({ index, item: it });
        if (it.id === itemId) target = it;
      }
    });

    if (!target || removedEntries.length === 0) return;

    const childCount = removedEntries.length - 1;
    const denom = Number(target.denomination ?? target.metadata?.denomination ?? 0);
    const rawName =
      isBanknoteItem(target) && !target.parent_id && denom > 0
        ? `ธนบัตร ${denom.toLocaleString('th-TH')} บาท`
        : String(target.description || '').trim();
    const subSuffix = childCount > 0 ? ` (+${childCount} รายการย่อย)` : '';
    const label = rawName
      ? `ลบ "${rawName}"${subSuffix} แล้ว`
      : childCount > 0
        ? `ลบรายการ${subSuffix} แล้ว`
        : 'ลบรายการแล้ว';

    const nextDraft = current.filter((it) => it.id !== itemId && it.parent_id !== itemId);
    draftItemsRef.current = nextDraft;
    setDraftItems(nextDraft);
    setUndoStack((prev) => [
      ...prev.slice(-19),
      {
        id: makeTempId('undo'),
        label,
        removedEntries,
        restoredParentId: target.parent_id || null
      }
    ]);
  };

  // Restore the most recently deleted item(s) back to their original indices
  const handleUndoRemove = () => {
    if (undoStack.length === 0) return;
    const entry = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));

    setDraftItems((prev) => {
      const existingIds = new Set(prev.map((it) => it.id));
      const next = [...prev];
      entry.removedEntries.forEach(({ index, item }) => {
        if (existingIds.has(item.id)) return;
        const insertAt = Math.max(0, Math.min(index, next.length));
        next.splice(insertAt, 0, item);
        existingIds.add(item.id);
      });

      if (entry.restoredParentId) {
        const hasTodoRestoredChild = entry.removedEntries.some(
          ({ item }) => item.parent_id === entry.restoredParentId && !isItemReady(item)
        );
        if (hasTodoRestoredChild) {
          return next.map((it) =>
            it.id === entry.restoredParentId && isItemReady(it)
              ? { ...it, status: 'todo', is_checked: false }
              : it
          );
        }
      }
      return next;
    });
  };

  // Update item photos from ChecklistPhotoPickerModal
  const handleUpdateItemPhotos = (itemId, nextUrls, nextUploadedDriveIds) => {
    setDraftItems((prev) =>
      prev.map((it) =>
        it.id === itemId
          ? {
              ...it,
              image_urls: nextUrls,
              metadata: {
                ...(it.metadata || {}),
                image_urls: nextUrls,
                uploaded_drive_ids: nextUploadedDriveIds
              }
            }
          : it
      )
    );
  };

  // Save Document (Create or Update)
  const handleSaveDocument = async () => {
    const cleanTitle = draftTitle.trim();
    if (!cleanTitle) {
      showToast?.('กรุณาระบุชื่อลิสรายการเช็กลิสต์', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const parentIdsWithChildren = new Set(
        draftItems.map((it) => it?.parent_id).filter(Boolean)
      );
      const nonEmptyDraftItems = draftItems.filter((it) => {
        if (!it || it.is_deleted) return false;
        if (isBanknoteItem(it) && !it.parent_id) return true;
        if (String(it.description || '').trim()) return true;
        if (String(it.notes || '').trim()) return true;
        if (getItemImages(it).length > 0) return true;
        if (parentIdsWithChildren.has(it.id)) return true;
        return false;
      });

      const normalizedPayloadItems = nonEmptyDraftItems.map((it, idx) => {
        const imgs = getItemImages(it);
        const sec = getItemSection(it);
        const isBn = isBanknoteItem(it);
        const denom = isBn ? Number(it.denomination ?? it.metadata?.denomination ?? 0) || null : null;
        const reqQty = Math.max(1, Number(it.required_qty ?? it.quantity) || 1);
        const cleanedMeta = { ...(it.metadata || {}) };
        delete cleanedMeta.project_added_delta;
        cleanedMeta.section = sec;
        cleanedMeta.item_kind = isBn ? 'banknote' : it.parent_id ? 'subtask' : sec === 'tools' ? 'tool' : 'task';
        cleanedMeta.sort_order = idx;
        cleanedMeta.image_urls = imgs;
        if (denom) cleanedMeta.denomination = denom;

        return {
          id: it.id,
          parent_id: it.parent_id || null,
          section: sec,
          item_kind: cleanedMeta.item_kind,
          description: isBn && !it.parent_id && denom ? `ธนบัตร ${denom} บาท` : (it.description || '').trim() || 'รายการ',
          quantity: reqQty,
          required_qty: reqQty,
          unit: isBn ? 'ใบ' : (it.unit || 'ชิ้น'),
          denomination: denom,
          unit_code: it.unit_code || it.metadata?.unit_code || null,
          status: isItemReady(it) ? 'ready' : 'todo',
          notes: it.notes || '',
          image_urls: imgs,
          sort_order: idx,
          metadata: cleanedMeta
        };
      });

      const payload = {
        ...(activeDocId ? { id: activeDocId } : {}),
        doc_number: docNumber.trim() || undefined,
        title: cleanTitle,
        project_id: draftProjectId || null,
        notes: draftNotes || '',
        status: 'ACTIVE',
        metadata: {
          ...(docData?.metadata || {}),
          auto_sync_support: true,
          cover_image_url: draftCoverImage.trim() || null,
          cover_uploaded_drive_ids: draftCoverDriveIds
        },
        items: normalizedPayloadItems
      };

      const res = await saveChecklistDocumentSync(payload);
      const savedDoc = res?.document || null;
      const savedItems = Array.isArray(res?.items) ? res.items : [];

      if (savedDoc?.id) {
        setActiveDocId(savedDoc.id);
        setDocData(savedDoc);
      }
      setItems(savedItems);
      setDraftItems(savedItems);
      setDraftTitle(savedDoc?.title || cleanTitle);
      setDocNumber(savedDoc?.doc_number || docNumber.trim());
      setDraftProjectId(savedDoc?.project_id ?? draftProjectId ?? null);
      if (res?.project_preview !== undefined) {
        setProjectPreview(res.project_preview);
      }
      if (Array.isArray(res?.tools_custody)) {
        setToolsCustody(res.tools_custody);
      }

      markClean();
      clearUndoStack();
      setIsEditing(false);
      setIsAddMenuOpen(false);
      setProjectImportTab(null);
      setPendingFocusId(null);
      showToast?.('บันทึกเช็กลิสต์เรียบร้อยแล้ว', 'success');
      onSaved?.(res);
    } catch (err) {
      showToast?.(err?.message || 'ไม่สามารถบันทึกเช็กลิสต์ได้ กรุณาลองใหม่', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Continuous QR/Barcode Tool Borrowing Handler
  const handleOpenToolScanner = () => {
    if (!activeDocId) {
      showToast?.('กรุณากด "บันทึก" เช็กลิสต์ก่อนเริ่มสแกนยืมเครื่องมือ', 'info');
      return;
    }
    setActiveTab('tools');
    setScanFeedback(null);
    setScanSessionCount(0);
    setIsScannerOpen(true);
  };

  const handleQrToolScanned = useCallback(
    async (unitCode) => {
      if (!activeDocIdRef.current) return;
      try {
        const res = await scanAndBorrowToolForChecklist({
          documentId: activeDocIdRef.current,
          docNumber: docData?.doc_number || docNumber.trim() || '',
          checklistTitle: docData?.title || draftTitle || '',
          projectId: docData?.project_id || draftProjectId || null,
          unitCode,
          userProfile
        });

        const unitName =
          res?.unit?.item_name ||
          res?.unit?.inventory_items?.name ||
          res?.unit?.name ||
          unitCode;

        if (res?.status === 'already_in_project') {
          setScanFeedback({
            type: 'warning',
            message: `${unitName} (${unitCode}) ถูกยืมอยู่ในงานนี้แล้ว`
          });
          return;
        }

        const borrower = res?.borrowerName || getActorName(userProfile);
        setScanSessionCount((c) => c + 1);
        setScanFeedback({
          type: 'success',
          message: `บันทึกยืม ${unitName} (${unitCode}) ในชื่อ ${borrower} แล้ว`
        });

        // Optimistically add to toolsCustody immediately, then sync from server
        setToolsCustody((prev) => {
          const filtered = prev.filter((t) => t.unit_code !== unitCode);
          return [
            {
              unit_code: unitCode,
              item_id: res?.unit?.item_id || null,
              item_name: unitName,
              item_code: res?.unit?.item_code || '',
              image_url: res?.unit?.image_url || null,
              status: 'BORROWED',
              borrowed_by: borrower,
              borrowed_at: new Date().toISOString(),
              returned_at: null
            },
            ...filtered
          ];
        });

        loadChecklistDetailLocalFirst(activeDocIdRef.current, (payload) => {
          if (payload && Array.isArray(payload.tools_custody)) {
            setToolsCustody(payload.tools_custody);
          }
        }).catch(() => {});
        onSaved?.();
      } catch (err) {
        setScanFeedback({
          type: 'error',
          message: err?.message || 'ไม่สามารถยืมอุปกรณ์รหัสนี้ได้'
        });
      }
    },
    [docData, docNumber, draftTitle, draftProjectId, userProfile, onSaved]
  );

  // Print A4 Handler
  const handlePrintA4 = () => {
    const effectiveCoverUrl = isEditing
      ? draftCoverImage.trim() || null
      : docData?.metadata?.cover_image_url || null;
    const ok = printChecklistSheet({
      documentData: {
        ...(docData || {}),
        doc_number: docData?.doc_number || docNumber.trim() || '',
        title: effectiveTitle,
        project_id: effectiveProjectId,
        metadata: {
          ...(docData?.metadata || {}),
          cover_image_url: effectiveCoverUrl
        }
      },
      items: activeItems,
      projectPreview,
      toolsCustody,
      shopInfo
    });
    if (!ok) {
      showToast?.('ไม่สามารถเปิดหน้าต่างพิมพ์เอกสารได้ กรุณาลองใหม่', 'error');
    }
  };

  if (!isOpen) return null;

  const isCoverPhotoPicker = photoPickerTargetId === '__COVER__';
  const photoPickerTargetItem =
    photoPickerTargetId && !isCoverPhotoPicker
      ? draftItems.find((it) => it.id === photoPickerTargetId) || null
      : null;
  const effectiveCoverImage = isEditing
    ? draftCoverImage
    : docData?.metadata?.cover_image_url || '';

  const alreadyImportedRefSet = new Set(
    draftItems.map((it) => it.metadata?.source_ref_id).filter(Boolean)
  );
  const alreadyLinkedSupportDenoms = new Set(
    draftItems
      .filter(
        (it) =>
          !it.parent_id &&
          isBanknoteItem(it) &&
          String(it.metadata?.source_type || '') === 'project_support'
      )
      .map((it) => Number(it.denomination ?? it.metadata?.denomination))
  );

  const showQuickImportBanner =
    isEditing &&
    !activeDocId &&
    Boolean(draftProjectId) &&
    draftItems.length === 0 &&
    !isLoadingPreview &&
    (importableWorkItems.length > 0 || projectSupportBanknotes.length > 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-checklist-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm backdrop-animate-in"
        aria-hidden="true"
      />
      <div className="relative z-10 w-full h-[100dvh] sm:h-[86dvh] sm:max-h-[840px] sm:max-w-3xl lg:max-w-4xl bg-white sm:rounded-3xl shadow-2xl border border-slate-200/80 flex flex-col overflow-hidden modal-animate-in">
        {/* ======================== MODAL HEADER (ULTRA-COMPACT <= 94px MOBILE) ======================== */}
        <div className="relative px-3 sm:px-6 pt-[calc(0.625rem+env(safe-area-inset-top,0px))] sm:pt-3.5 pb-2 sm:pb-3 border-b border-slate-100 bg-white shrink-0 space-y-2">
          {/* Row 1: Unified Compact 1-Row Top Bar (View & Edit Mode) */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                {isEditing && (
                  <span
                    className="w-5 h-5 rounded-md bg-violet-100 text-violet-700 inline-flex items-center justify-center shrink-0"
                    title={activeDocId ? 'โหมดแก้ไข' : 'สร้างลิสรายการใหม่'}
                    aria-label={activeDocId ? 'โหมดแก้ไข' : 'สร้างลิสรายการใหม่'}
                  >
                    <Pencil className="w-3 h-3" />
                  </span>
                )}
                <h2 id="project-checklist-modal-title" className="text-[15px] sm:text-lg font-extrabold text-slate-900 tracking-tight leading-tight truncate">
                  {isEditing ? (draftTitle.trim() || 'ลิสรายการใหม่') : effectiveTitle}
                </h2>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 min-w-0">
                {(isEditing ? draftProjectId : effectiveProjectId) ? (
                  <span className="font-extrabold text-violet-700 shrink-0">
                    {isEditing ? draftProjectId : effectiveProjectId}
                  </span>
                ) : (
                  <span className="font-semibold text-slate-500 shrink-0">ลิสต์ทั่วไป</span>
                )}
                {(isEditing ? docNumber : docData?.doc_number) && (
                  <>
                    <span className="text-slate-300 shrink-0">•</span>
                    <span className="font-mono font-semibold text-slate-500 truncate">
                      {isEditing ? docNumber : docData.doc_number}
                    </span>
                  </>
                )}
                {isEditing && isLoadingPreview && (
                  <Loader2 className="w-3 h-3 animate-spin text-violet-500 shrink-0" />
                )}
              </div>

              {!isEditing &&
                (linkedProjectInfo?.delivery_date_display ||
                  linkedProjectInfo?.artist_name ||
                  linkedProjectInfo?.location_name) && (
                  <div className="hidden sm:flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-xs text-slate-500 mt-1">
                    {linkedProjectInfo.delivery_date_display && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{linkedProjectInfo.delivery_date_display}</span>
                      </span>
                    )}
                    {linkedProjectInfo.artist_name && (
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{linkedProjectInfo.artist_name}</span>
                      </span>
                    )}
                    {linkedProjectInfo.location_name && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate max-w-xs">
                          {linkedProjectInfo.location_name}
                        </span>
                        {linkedProjectInfo.map_link && (
                          <a
                            href={linkedProjectInfo.map_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-violet-600 hover:text-violet-700 inline-flex items-center ml-0.5"
                            title="เปิดแผนที่"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </span>
                    )}
                  </div>
                )}
            </div>

            {/* Right Action Icons (Compact 32px mobile / 36px sm+, zero clipping) */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {!isEditing ? (
                <>
                  {effectiveCoverImage && (
                    <button
                      type="button"
                      onClick={() =>
                        setViewerState({
                          images: [effectiveCoverImage],
                          initialIndex: 0,
                          title: `รูปหลักใบพิมพ์ • ${effectiveTitle}`
                        })
                      }
                      className="w-8 h-8 sm:w-auto sm:h-9 sm:pl-1.5 sm:pr-2.5 rounded-lg sm:rounded-xl bg-violet-50 hover:bg-violet-100/80 border border-violet-200/80 text-violet-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                      title="ดูรูปหลักสำหรับหน้าพิมพ์"
                    >
                      <img
                        src={processImageUrl(effectiveCoverImage)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-md sm:rounded-lg object-cover border border-violet-200 shrink-0"
                      />
                      <span className="hidden sm:inline">รูปหลัก</span>
                    </button>
                  )}
                  {projectAlbumImages.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setViewerState({
                          images: projectAlbumImages,
                          initialIndex: 0,
                          title: `อัลบั้มรูปโปรเจกต์ ${effectiveProjectId || ''}`
                        })
                      }
                      className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg sm:rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                      title="ดูรูปอ้างอิงทั้งหมดของโปรเจกต์"
                    >
                      <Images className="w-4 h-4 text-violet-600 shrink-0" />
                      <span className="hidden sm:inline">รูปโปรเจกต์</span>
                      <span className="tabular-nums text-[11px] sm:text-xs">({projectAlbumImages.length})</span>
                    </button>
                  )}
                </>
              ) : draftCoverImage ? (
                <div className="h-8 sm:h-9 p-1 sm:pl-1.5 sm:pr-1.5 rounded-lg sm:rounded-xl bg-violet-50 border border-violet-200/80 text-violet-800 text-xs font-bold inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPhotoPickerTargetId('__COVER__')}
                    className="inline-flex items-center gap-1.5 hover:opacity-85 cursor-pointer"
                    title="เปลี่ยนรูปหลักสำหรับหน้าพิมพ์ (178×127mm)"
                  >
                    <img
                      src={processImageUrl(draftCoverImage)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-md sm:rounded-lg object-cover border border-violet-200 shrink-0"
                    />
                    <span className="hidden sm:inline">รูปหลักใบพิมพ์</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftCoverImage('')}
                    className="w-5 h-5 rounded-md text-violet-400 hover:text-rose-600 hover:bg-white/80 flex items-center justify-center cursor-pointer"
                    title="เอารูปหลักออก"
                    aria-label="เอารูปหลักออก"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPhotoPickerTargetId('__COVER__')}
                  className="w-8 h-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-lg sm:rounded-xl bg-slate-100 hover:bg-violet-50 hover:text-violet-700 border border-slate-200/80 hover:border-violet-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  title="เลือกรูปหลัก 1 รูปสำหรับหน้าพิมพ์ (178×127mm)"
                >
                  <ImageIcon className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">+ รูปหลักใบพิมพ์</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenToolScanner}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 active:scale-95 transition flex items-center justify-center cursor-pointer shrink-0"
                title="สแกน QR / Barcode เครื่องมือเข้างาน"
                aria-label="สแกน QR / Barcode เครื่องมือเข้างาน"
              >
                <QrCode className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                type="button"
                onClick={requestClose}
                disabled={isEditing && isSaving}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>

          {/* Row 2: Ultra-Slim 1-Line Tabs + Progress % + Missing Filter */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 sm:flex-none grid grid-cols-2 sm:inline-grid p-0.5 rounded-xl bg-slate-100 gap-0.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveTab('production')}
                className={`h-7 sm:h-8 px-2 sm:px-3 rounded-[10px] text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === 'production'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Package className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">ชิ้นงาน</span>
                <span className="hidden sm:inline">เตรียมชิ้นงาน &amp; ธนบัตร</span>
                <span className="px-1.5 py-px rounded-full text-xs font-extrabold bg-slate-200/70 text-slate-700 tabular-nums">
                  {productionReadyCount}/{productionParents.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('tools')}
                className={`h-7 sm:h-8 px-2 sm:px-3 rounded-[10px] text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === 'tools'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">อุปกรณ์</span>
                <span className="hidden sm:inline">เครื่องมือ / อุปกรณ์</span>
                <span
                  className={`px-1.5 py-px rounded-full text-xs font-extrabold tabular-nums ${
                    activeBorrowedToolsCount > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-200/70 text-slate-700'
                  }`}
                >
                  {toolsCustody.length + toolParents.length}
                </span>
              </button>
            </div>

            {activeTab === 'production' && (
              <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                <div className="hidden sm:flex items-center gap-2">
                  <div className="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        summary.progressPct === 100 && summary.totalMain > 0
                          ? 'bg-emerald-500'
                          : 'theme-logo-bg'
                      }`}
                      style={{ width: `${summary.progressPct}%` }}
                    />
                  </div>
                  <span className="text-xs font-extrabold text-slate-700 tabular-nums">
                    สำเร็จ {summary.progressPct}%
                  </span>
                </div>

                <span
                  className={`sm:hidden text-[11px] font-extrabold tabular-nums ${
                    summary.progressPct === 100 && summary.totalMain > 0
                      ? 'text-emerald-600'
                      : 'text-violet-700'
                  }`}
                >
                  {summary.progressPct}%
                </span>

                {!isEditing && productionParents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOnlyMissing((v) => !v)}
                    className={`h-7 sm:h-8 px-2 sm:px-2.5 rounded-lg text-[11px] font-bold border whitespace-nowrap transition-colors cursor-pointer ${
                      onlyMissing
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="sm:hidden">ยังขาด</span>
                    <span className="hidden sm:inline">ดูเฉพาะที่ยังขาด</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Edge-to-Edge 2.5px Progress Hairline */}
          {activeTab === 'production' && (
            <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-slate-100 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  summary.progressPct === 100 && summary.totalMain > 0
                    ? 'bg-emerald-500'
                    : 'theme-logo-bg'
                }`}
                style={{ width: `${summary.progressPct}%` }}
              />
            </div>
          )}
        </div>

        {/* ======================== MODAL BODY ======================== */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-[#F8FAFC] px-3 sm:px-6 py-3 sm:py-4 space-y-2.5 sm:space-y-3">
          {/* Mobile-only Linked Project Info Strip (scrolls with body) */}
          {!isEditing &&
            !isLoading &&
            (linkedProjectInfo?.delivery_date_display ||
              linkedProjectInfo?.artist_name ||
              linkedProjectInfo?.location_name) && (
              <div className="sm:hidden px-3 py-2 rounded-xl bg-white border border-slate-200/80 text-[11px] text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                {linkedProjectInfo.delivery_date_display && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>{linkedProjectInfo.delivery_date_display}</span>
                  </span>
                )}
                {linkedProjectInfo.artist_name && (
                  <span className="inline-flex items-center gap-1">
                    <User className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>{linkedProjectInfo.artist_name}</span>
                  </span>
                )}
                {linkedProjectInfo.location_name && (
                  <span className="inline-flex items-center gap-1 min-w-0">
                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate max-w-[200px]">{linkedProjectInfo.location_name}</span>
                    {linkedProjectInfo.map_link && (
                      <a
                        href={linkedProjectInfo.map_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-violet-600 inline-flex items-center"
                        title="เปิดแผนที่"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </span>
                )}
              </div>
            )}

          {/* Collapsible Edit Metadata Card (scrolls with body — collapsed by default on Edit so list gets ~80% of screen!) */}
          {isEditing && !isLoading && (
            <div className="rounded-2xl bg-white border border-slate-200/80 shadow-2xs overflow-visible">
              <button
                type="button"
                onClick={() => setIsEditMetaExpanded((v) => !v)}
                className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 rounded-2xl transition-colors cursor-pointer"
              >
                <div className="min-w-0 flex-1 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                    <Pencil className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-xs font-extrabold text-slate-800 shrink-0">ข้อมูลลิสต์</span>
                  <span className="text-slate-300 shrink-0">•</span>
                  <span className="text-xs font-semibold text-slate-600 truncate">
                    {draftTitle.trim() || 'ยังไม่ระบุชื่อ'}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-600 shrink-0">
                  <span>{isEditMetaExpanded ? 'ซ่อน' : 'แก้ไขหัวข้อ/รหัส'}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      isEditMetaExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              {isEditMetaExpanded && (
                <div className="px-3 pb-3 pt-2.5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3">
                  {/* Editable Checklist Title */}
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      ชื่อลิสรายการ <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      placeholder="เช่น เตรียมชิ้นงานคอนเสิร์ต หรือ ของออกงานทั่วไป..."
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>

                  {/* Searchable Project Dropdown */}
                  <div className="sm:col-span-4 relative" ref={projectMenuRef}>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      ผูกโปรเจกต์ (ไม่บังคับ)
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsProjectMenuOpen((v) => !v)}
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 hover:border-slate-300 bg-slate-50/70 hover:bg-white text-left flex items-center justify-between gap-2 text-xs font-bold text-slate-800 transition-colors cursor-pointer"
                    >
                      <span className="truncate flex items-center gap-1.5">
                        <FolderKanban className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                        {draftProjectId ? (
                          <span className="truncate">
                            {draftProjectId}
                            {linkedProjectInfo?.name ? ` • ${linkedProjectInfo.name}` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-500 font-semibold">
                            ไม่ผูกโปรเจกต์ (ลิสต์ทั่วไป)
                          </span>
                        )}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                          isProjectMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isProjectMenuOpen && (
                      <div className="absolute left-0 right-0 sm:w-[360px] mt-1.5 bg-white rounded-2xl shadow-xl border border-slate-200 z-30 overflow-hidden">
                        <div className="p-2 border-b border-slate-100">
                          <div className="relative flex items-center">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                            <input
                              type="text"
                              value={projectSearchQuery}
                              onChange={(e) => setProjectSearchQuery(e.target.value)}
                              placeholder="ค้นหารหัส P-XXXX หรือชื่อโปรเจกต์..."
                              autoFocus
                              className="w-full h-9 pl-8 pr-3 rounded-xl bg-slate-100 focus:bg-white border border-transparent focus:border-violet-400 text-xs font-medium text-slate-800 focus:outline-none"
                            />
                          </div>
                        </div>
                        <div className="max-h-60 overflow-y-auto divide-y divide-slate-100/80">
                          <button
                            type="button"
                            onClick={() => handleSelectProject(null)}
                            className={`w-full px-3.5 py-2.5 text-left text-xs font-bold flex items-center justify-between hover:bg-slate-50 cursor-pointer ${
                              !draftProjectId ? 'bg-violet-50/70 text-violet-800' : 'text-slate-600'
                            }`}
                          >
                            <span>ไม่ผูกโปรเจกต์ (ลิสต์ทั่วไป)</span>
                            {!draftProjectId && <Check className="w-3.5 h-3.5 text-violet-600" />}
                          </button>
                          {filteredProjectOptions.map((proj) => {
                            const isSelected = draftProjectId === proj.id;
                            return (
                              <button
                                key={proj.id}
                                type="button"
                                onClick={() => handleSelectProject(proj)}
                                className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-slate-50 cursor-pointer ${
                                  isSelected ? 'bg-violet-50/70' : ''
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] font-extrabold text-violet-700 bg-violet-50 px-1.5 py-0.5 rounded-md">
                                      {proj.id}
                                    </span>
                                    <span className="text-xs font-bold text-slate-800 truncate">
                                      {proj.name || '-'}
                                    </span>
                                  </div>
                                  {(proj.deliveryDate || proj.delivery_date_display || proj.artist || proj.artist_name) && (
                                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                      {[
                                        proj.deliveryDate || proj.delivery_date_display,
                                        proj.artist || proj.artist_name
                                      ]
                                        .filter(Boolean)
                                        .join(' • ')}
                                    </p>
                                  )}
                                </div>
                                {isSelected && <Check className="w-3.5 h-3.5 text-violet-600 shrink-0" />}
                              </button>
                            );
                          })}
                          {filteredProjectOptions.length === 0 && (
                            <div className="px-4 py-4 text-center text-xs text-slate-400">
                              ไม่พบโปรเจกต์ที่ค้นหา
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Editable Job / Checklist Code (doc_number) */}
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      รหัสงาน / เช็กลิสต์
                    </label>
                    <input
                      type="text"
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value)}
                      placeholder="CHK-261130-A1B2"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 font-mono text-xs sm:text-sm font-bold text-slate-800 placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-violet-600" />
              <p className="text-xs font-semibold">กำลังโหลดรายการเช็กลิสต์...</p>
            </div>
          ) : activeTab === 'production' ? (
            /* ==================== TAB 1: WORKPIECES & BANKNOTES ==================== */
            <>
              {/* 1-Click Pull Banner when linking a project on a new empty checklist */}
              {showQuickImportBanner && (
                <div className="p-3.5 rounded-2xl bg-violet-50 border border-violet-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-violet-950">
                        พบข้อมูลบนโปรเจกต์ {draftProjectId}
                      </p>
                      <p className="text-xs text-violet-700 mt-0.5">
                        รายการชิ้นงาน {importableWorkItems.length} รายการ
                        {projectSupportBanknotes.length > 0
                          ? ` และธนบัตรซัพพอร์ต ${projectSupportBanknotes.length} ชนิด`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleQuickImportAllFromProject}
                    className="theme-logo-bg text-white px-4 py-2 rounded-xl text-xs font-bold shrink-0 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    ดึงลงลิสต์ทันที
                  </button>
                </div>
              )}

              {/* Unified Single-Column List of Workpieces & Banknotes */}
              {visibleProductionParents.length === 0 ? (
                <div className="py-12 px-4 rounded-2xl bg-white border border-slate-200/70 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    {onlyMissing ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                    ) : (
                      <Layers className="w-5 h-5" />
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-700">
                    {onlyMissing
                      ? 'ครบทุกรายการแล้ว ไม่มีรายการที่ยังขาด'
                      : 'ยังไม่มีรายการชิ้นงานหรือธนบัตรในลิสต์นี้'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {onlyMissing
                      ? 'สามารถปิดตัวกรองเพื่อดูรายการทั้งหมดได้'
                      : isEditing
                        ? 'กดปุ่ม "เพิ่มรายการ" ด้านล่างเพื่อเพิ่มชิ้นงาน ดึงจากโปรเจกต์ หรือเพิ่มธนบัตรซัพพอร์ต'
                        : 'กดปุ่ม "แก้ไข" ด้านล่างขวาเพื่อเพิ่มรายการเตรียมของ'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleProductionParents.map((item) => {
                    const subItems = childrenByParent.get(item.id) || [];
                    const isBanknote = isBanknoteItem(item);
                    const denom = Number(item.denomination ?? item.metadata?.denomination ?? 0);
                    const banknoteTheme = isBanknote ? getBanknoteTheme(denom) : null;
                    const reqQty = Number(item.required_qty ?? item.quantity ?? 0);
                    const addedDelta = Number(item.metadata?.project_added_delta ?? 0);
                    const itemReady =
                      subItems.length > 0
                        ? subItems.every((s) => isItemReady(s))
                        : isItemReady(item);
                    const imgs = getItemImages(item);
                    const thumbUrl = imgs[0] ? processImageUrl(imgs[0]) : null;
                    const allocation =
                      isBanknote && subItems.length > 0
                        ? computeBanknoteSubAllocation(item, subItems)
                        : null;

                    return (
                      <SwipeToDeleteRow
                        key={item.id}
                        enabled={isEditing}
                        onDelete={() => requestRemoveDraftItem(item.id)}
                        roundedClass="rounded-2xl"
                      >
                      <div
                        className={`rounded-2xl bg-white border transition-colors ${
                          itemReady
                            ? 'border-emerald-200/80 bg-emerald-50/15'
                            : isBanknote
                              ? banknoteTheme.cardBorder
                              : 'border-slate-200/80'
                        }`}
                      >
                        {/* Parent Row */}
                        <div className="p-2.5 sm:p-4 flex items-start gap-2.5 sm:gap-3.5">
                          {/* Large 1:1 Square Thumbnail or Banknote Icon Badge (Left) */}
                          {isBanknote ? (
                            <div
                              className={`w-16 h-16 sm:w-24 sm:h-24 aspect-square rounded-xl sm:rounded-2xl border transition-colors flex flex-col items-center justify-center shrink-0 ${banknoteTheme.badgeCls}`}
                            >
                              <Banknote className="w-5 h-5 sm:w-7 sm:h-7" />
                              {denom > 0 && (
                                <span className="text-xs sm:text-sm font-extrabold leading-none mt-1 sm:mt-1.5 tabular-nums">
                                  {denom}
                                </span>
                              )}
                            </div>
                          ) : thumbUrl ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setPhotoPickerTargetId(item.id);
                                } else {
                                  setViewerState({
                                    images: imgs,
                                    initialIndex: 0,
                                    title: item.description || 'รูปภาพรายการ'
                                  });
                                }
                              }}
                              className="relative w-16 h-16 sm:w-24 sm:h-24 aspect-square rounded-xl sm:rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 cursor-pointer group"
                              title={isEditing ? 'เปลี่ยนหรือเพิ่มรูปภาพ' : 'แตะเพื่อขยายรูปภาพ'}
                            >
                              <img
                                src={thumbUrl}
                                alt={item.description || 'รูปอ้างอิง'}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              />
                              {imgs.length > 1 && (
                                <span className="absolute bottom-1 right-1 sm:bottom-1.5 sm:right-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-xs font-bold tabular-nums">
                                  +{imgs.length - 1}
                                </span>
                              )}
                            </button>
                          ) : isEditing ? (
                            <button
                              type="button"
                              onClick={() => setPhotoPickerTargetId(item.id)}
                              className="w-16 h-16 sm:w-24 sm:h-24 aspect-square rounded-xl sm:rounded-2xl border border-dashed border-slate-300 hover:border-violet-400 hover:bg-violet-50/40 text-slate-400 hover:text-violet-600 flex flex-col items-center justify-center gap-1 shrink-0 transition-colors cursor-pointer"
                              title="แนบรูปภาพอ้างอิง"
                            >
                              <ImageIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                              <span className="text-[11px] sm:text-xs font-bold">+ รูป</span>
                            </button>
                          ) : (
                            <div
                              className="w-16 h-16 sm:w-24 sm:h-24 aspect-square rounded-xl sm:rounded-2xl border border-slate-200/80 bg-slate-50 text-slate-300 flex items-center justify-center shrink-0"
                              aria-hidden="true"
                            >
                              <ImageIcon className="w-5 h-5 sm:w-7 sm:h-7" />
                            </div>
                          )}

                          {/* Center Content */}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            {isEditing ? (
                              /* EDIT MODE INLINE FIELDS */
                              <div className="space-y-2">
                                {isBanknote ? (
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-extrabold text-slate-900">
                                      ธนบัตร
                                    </span>
                                    <div className="w-32 shrink-0">
                                      <StatusDropdown
                                        value={String(denom || 100)}
                                        onChange={(val) =>
                                          handleChangeBanknoteDenomination(item.id, val)
                                        }
                                        options={DENOMINATION_OPTIONS}
                                        size="sm"
                                        ariaLabel="ชนิดธนบัตร"
                                        className="!h-9 !py-0 !rounded-xl"
                                      />
                                    </div>
                                    <span className="text-sm font-bold text-slate-700">
                                      จำนวน
                                    </span>
                                    <input
                                      ref={(el) => {
                                        if (el) itemInputRefs.current.set(item.id, el);
                                        else itemInputRefs.current.delete(item.id);
                                      }}
                                      type="number"
                                      inputMode="numeric"
                                      min="1"
                                      value={item.required_qty === '' ? '' : (reqQty || '')}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        if (raw === '') {
                                          updateDraftItem(item.id, { required_qty: '', quantity: '' });
                                          return;
                                        }
                                        const val = parseInt(raw, 10);
                                        if (Number.isFinite(val) && val >= 0) {
                                          updateDraftItem(item.id, { required_qty: val, quantity: val });
                                        }
                                      }}
                                      onBlur={() => {
                                        const safe = Math.max(1, parseInt(item.required_qty, 10) || 1);
                                        if (item.required_qty !== safe) {
                                          updateDraftItem(item.id, { required_qty: safe, quantity: safe });
                                        }
                                      }}
                                      className={`w-16 sm:w-20 h-9 px-2 rounded-xl border border-slate-200 text-sm font-extrabold text-slate-900 text-center tabular-nums focus:outline-none ${banknoteTheme.inputFocus}`}
                                    />
                                    <span className="text-sm font-bold text-slate-700">ใบ</span>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1.5 sm:gap-2">
                                    <input
                                      ref={(el) => {
                                        if (el) itemInputRefs.current.set(item.id, el);
                                        else itemInputRefs.current.delete(item.id);
                                      }}
                                      type="text"
                                      value={item.description || ''}
                                      onChange={(e) =>
                                        updateDraftItem(item.id, { description: e.target.value })
                                      }
                                      onKeyDown={(e) => {
                                        if (
                                          e.key === 'Enter' &&
                                          !e.nativeEvent?.isComposing &&
                                          String(item.description || '').trim()
                                        ) {
                                          e.preventDefault();
                                          handleInstantAddWorkItem();
                                        }
                                      }}
                                      placeholder="พิมพ์ชื่อรายการชิ้นงาน..."
                                      className="flex-1 min-w-0 h-9 px-2.5 sm:px-3 rounded-xl border border-slate-200 focus:border-violet-500 text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                                    />
                                    <input
                                      type="number"
                                      inputMode="numeric"
                                      min="1"
                                      value={item.required_qty === '' ? '' : (reqQty || '')}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        if (raw === '') {
                                          updateDraftItem(item.id, { required_qty: '', quantity: '' });
                                          return;
                                        }
                                        const val = Number(raw);
                                        if (Number.isFinite(val) && val >= 0) {
                                          updateDraftItem(item.id, { required_qty: val, quantity: val });
                                        }
                                      }}
                                      onBlur={() => {
                                        const safe = Math.max(1, Number(item.required_qty) || 1);
                                        if (item.required_qty !== safe) {
                                          updateDraftItem(item.id, { required_qty: safe, quantity: safe });
                                        }
                                      }}
                                      className="w-12 sm:w-16 h-9 px-1.5 sm:px-2 rounded-xl border border-slate-200 text-sm font-bold text-center tabular-nums shrink-0 focus:outline-none focus:border-violet-500"
                                    />
                                    <input
                                      type="text"
                                      value={item.unit || ''}
                                      onChange={(e) =>
                                        updateDraftItem(item.id, { unit: e.target.value })
                                      }
                                      placeholder="หน่วย"
                                      className="w-12 sm:w-16 h-9 px-1.5 sm:px-2 rounded-xl border border-slate-200 text-xs font-bold text-center text-slate-700 shrink-0 focus:outline-none focus:border-violet-500"
                                    />
                                  </div>
                                )}

                                <input
                                  type="text"
                                  value={item.notes || ''}
                                  onChange={(e) =>
                                    updateDraftItem(item.id, { notes: e.target.value })
                                  }
                                  placeholder="รายละเอียดเพิ่มเติม / ขนาด / หมายเหตุ (ไม่บังคับ)"
                                  className="w-full h-8 px-3 rounded-lg bg-slate-50 border border-slate-200/80 focus:bg-white focus:border-violet-400 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none"
                                />
                              </div>
                            ) : (
                              /* VIEW MODE CLEAN TYPOGRAPHY */
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <p
                                    className={`text-sm font-bold leading-snug ${
                                      itemReady
                                        ? 'text-slate-400 line-through decoration-slate-300'
                                        : 'text-slate-900'
                                    }`}
                                  >
                                    {isBanknote
                                      ? `ธนบัตร ${denom.toLocaleString('th-TH')} บาท จำนวน ${reqQty.toLocaleString('th-TH')} ใบ`
                                      : item.description}
                                  </p>
                                  {!isBanknote && (
                                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold tabular-nums">
                                      {reqQty.toLocaleString('th-TH')} {item.unit || 'ชิ้น'}
                                    </span>
                                  )}
                                </div>
                                {item.notes && (
                                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                    {item.notes}
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Badges: Live Delta Alert & Banknote Sub-Allocation */}
                            {(addedDelta > 0 || allocation) && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {addedDelta > 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold tabular-nums">
                                    <AlertCircle className="w-3 h-3 shrink-0" />
                                    มีเพิ่มจากโปรเจกต์อีก +{addedDelta.toLocaleString('th-TH')} ใบ
                                  </span>
                                )}
                                {allocation && (
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border tabular-nums ${
                                      allocation.isExact
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                        : allocation.isOver
                                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                                          : 'bg-amber-50 border-amber-200 text-amber-800'
                                    }`}
                                  >
                                    {allocation.isExact
                                      ? `แบ่งย่อยครบ ${allocation.allocatedBills}/${allocation.totalBills} ใบ`
                                      : allocation.isOver
                                        ? `เกินจำนวน ${allocation.allocatedBills}/${allocation.totalBills} ใบ`
                                        : `แบ่งแล้ว ${allocation.allocatedBills}/${allocation.totalBills} ใบ (เหลือ ${allocation.remainingBills} ใบ)`}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Edit Mode Row Actions: + แยกรายการย่อย (when no subs yet) + inline Workpiece <-> Banknote switch */}
                            {isEditing && (
                              <div className="flex items-center justify-between sm:justify-start gap-1.5 pt-1">
                                {subItems.length === 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleInstantAddSubItem(item)}
                                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-violet-50 hover:text-violet-700 text-slate-600 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3 shrink-0" />
                                    <span>แยกรายการย่อย</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleToggleItemKind(item)}
                                  className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                                    isBanknote
                                      ? 'bg-slate-100 hover:bg-violet-50 hover:text-violet-700 text-slate-600'
                                      : 'bg-emerald-50/80 hover:bg-emerald-100 text-emerald-700'
                                  }`}
                                >
                                  {isBanknote ? (
                                    <>
                                      <Package className="w-3 h-3 shrink-0" />
                                      <span>เปลี่ยนเป็นชิ้นงาน</span>
                                    </>
                                  ) : (
                                    <>
                                      <Banknote className="w-3 h-3 shrink-0" />
                                      <span>เปลี่ยนเป็นธนบัตร</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Check Circle (Right Edge — 44×44px touch target wrapping crisp 32px visual circle) */}
                          <button
                            type="button"
                            onClick={() => handleToggleReady(item)}
                            aria-label={itemReady ? 'ยกเลิกสถานะพร้อม' : 'ติ๊กว่าพร้อมแล้ว'}
                            className="mt-1 -m-1.5 p-1.5 min-w-11 min-h-11 flex items-center justify-center shrink-0 cursor-pointer group active:scale-90 transition-transform"
                          >
                            <span
                              className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all ${
                                itemReady
                                  ? 'bg-emerald-500 border-emerald-500 text-white shadow-xs'
                                  : 'bg-white border-slate-300 group-hover:border-emerald-400 text-transparent'
                              }`}
                            >
                              <Check className="w-4 h-4 stroke-[3]" />
                            </span>
                          </button>
                        </div>

                        {/* Indented Sub-Items Tree (with + เพิ่มรายการย่อย pinned BELOW the last sub-item) */}
                        {subItems.length > 0 && (
                          <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4">
                            <div className="ml-4 sm:ml-6 pl-3.5 border-l-2 border-slate-200/90 space-y-2">
                              {subItems.map((sub) => {
                                const subReady = isItemReady(sub);
                                const subImgs = getItemImages(sub);
                                const subThumb = subImgs[0] ? processImageUrl(subImgs[0]) : null;
                                const subQtyVal = Number(sub.required_qty ?? sub.quantity ?? 0);

                                return (
                                  <SwipeToDeleteRow
                                    key={sub.id}
                                    enabled={isEditing}
                                    onDelete={() => requestRemoveDraftItem(sub.id)}
                                    roundedClass="rounded-xl"
                                  >
                                  <div
                                    className={`p-2 sm:p-3 rounded-xl border flex items-center gap-2 sm:gap-3 transition-colors ${
                                      subReady
                                        ? 'bg-emerald-50/40 border-emerald-200/70'
                                        : 'bg-slate-50/80 border-slate-200/70'
                                    }`}
                                  >
                                    {subThumb ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (isEditing) {
                                            setPhotoPickerTargetId(sub.id);
                                          } else {
                                            setViewerState({
                                              images: subImgs,
                                              initialIndex: 0,
                                              title: sub.description || 'รูปภาพรายการย่อย'
                                            });
                                          }
                                        }}
                                        className="w-12 h-12 sm:w-16 sm:h-16 aspect-square rounded-xl overflow-hidden border border-slate-200 bg-white shrink-0 cursor-pointer group"
                                        title={isEditing ? 'เปลี่ยนหรือเพิ่มรูปภาพ' : 'แตะเพื่อขยายรูปภาพ'}
                                      >
                                        <img
                                          src={subThumb}
                                          alt={sub.description || ''}
                                          loading="lazy"
                                          decoding="async"
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                        />
                                      </button>
                                    ) : isEditing ? (
                                      <button
                                        type="button"
                                        onClick={() => setPhotoPickerTargetId(sub.id)}
                                        className="w-12 h-12 sm:w-16 sm:h-16 aspect-square rounded-xl border border-dashed border-slate-300 hover:border-violet-400 hover:bg-violet-50/40 text-slate-400 hover:text-violet-600 flex flex-col items-center justify-center gap-0.5 shrink-0 transition-colors cursor-pointer"
                                        title="แนบรูปภาพรายการย่อย"
                                      >
                                        <ImageIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                                        <span className="text-xs font-bold">+ รูป</span>
                                      </button>
                                    ) : (
                                      <div
                                        className="w-12 h-12 sm:w-16 sm:h-16 aspect-square rounded-xl border border-slate-200/80 bg-white text-slate-300 flex items-center justify-center shrink-0"
                                        aria-hidden="true"
                                      >
                                        <ImageIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                                      </div>
                                    )}

                                    {isEditing ? (
                                      <div className="flex-1 min-w-0 flex items-center gap-1.5">
                                        <input
                                          ref={(el) => {
                                            if (el) itemInputRefs.current.set(sub.id, el);
                                            else itemInputRefs.current.delete(sub.id);
                                          }}
                                          type="text"
                                          value={sub.description || ''}
                                          onChange={(e) =>
                                            updateDraftItem(sub.id, {
                                              description: e.target.value
                                            })
                                          }
                                          onKeyDown={(e) => {
                                            if (
                                              e.key === 'Enter' &&
                                              !e.nativeEvent?.isComposing &&
                                              String(sub.description || '').trim()
                                            ) {
                                              e.preventDefault();
                                              handleInstantAddSubItem(item);
                                            }
                                          }}
                                          placeholder={
                                            isBanknote
                                              ? 'รูปแบบ เช่น พับผีเสื้อ, พับดอกกุหลาบ...'
                                              : 'ชื่อรายการย่อย เช่น แผงซ้าย, แผงกลาง...'
                                          }
                                          className="flex-1 min-w-0 h-9 px-2 sm:px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-800 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
                                        />
                                        <input
                                          type="number"
                                          inputMode="numeric"
                                          min="1"
                                          value={sub.required_qty === '' ? '' : (subQtyVal || '')}
                                          onChange={(e) => {
                                            const raw = e.target.value;
                                            if (raw === '') {
                                              updateDraftItem(sub.id, { required_qty: '', quantity: '' });
                                              return;
                                            }
                                            const val = Number(raw);
                                            if (Number.isFinite(val) && val >= 0) {
                                              updateDraftItem(sub.id, { required_qty: val, quantity: val });
                                            }
                                          }}
                                          onBlur={() => {
                                            const safe = Math.max(1, Number(sub.required_qty) || 1);
                                            if (sub.required_qty !== safe) {
                                              updateDraftItem(sub.id, { required_qty: safe, quantity: safe });
                                            }
                                          }}
                                          className="w-12 sm:w-16 h-9 px-1.5 sm:px-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-center tabular-nums shrink-0 focus:outline-none focus:border-violet-500"
                                        />
                                        <span className="text-xs font-bold text-slate-500 shrink-0">
                                          {isBanknote ? 'ใบ' : sub.unit || 'ชิ้น'}
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                                        <span
                                          className={`text-xs sm:text-sm font-semibold truncate ${
                                            subReady
                                              ? 'text-slate-400 line-through'
                                              : 'text-slate-700'
                                          }`}
                                        >
                                          {sub.description}
                                        </span>
                                        <span className="text-xs font-extrabold text-slate-600 shrink-0 tabular-nums">
                                          {subQtyVal.toLocaleString('th-TH')}{' '}
                                          {isBanknote ? 'ใบ' : sub.unit || 'ชิ้น'}
                                        </span>
                                      </div>
                                    )}

                                    {/* Sub-Item Check Circle (Right Edge) */}
                                    <button
                                      type="button"
                                      onClick={() => handleToggleReady(sub)}
                                      aria-label={subReady ? 'ยกเลิกสถานะพร้อมรายการย่อย' : 'ติ๊กว่าพร้อมแล้ว'}
                                      className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 ${
                                        subReady
                                          ? 'bg-emerald-500 border-emerald-500 text-white'
                                          : 'bg-white border-slate-300 hover:border-emerald-400 text-transparent'
                                      }`}
                                    >
                                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                                    </button>
                                  </div>
                                  </SwipeToDeleteRow>
                                );
                              })}

                              {/* Bottom "+ เพิ่มรายการย่อย" button — always directly below the last sub-item */}
                              {isEditing && (
                                <button
                                  type="button"
                                  onClick={() => handleInstantAddSubItem(item)}
                                  className="w-full py-2 px-3 rounded-xl border border-dashed border-slate-300 hover:border-violet-400 hover:bg-violet-50/40 text-slate-500 hover:text-violet-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer bg-white/70"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>เพิ่มรายการย่อย</span>
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      </SwipeToDeleteRow>
                    );
                  })}
                  {isEditing && visibleProductionParents.length > 0 && (
                    <p className="text-[11px] text-slate-400 text-center pt-0.5">
                      ปัดรายการไปทางซ้ายเพื่อลบ
                    </p>
                  )}
                </div>
              )}

              {/* ==================== INSTANT 1-CLICK "+ เพิ่มรายการ" BUTTON (EDIT MODE ONLY) ==================== */}
              {isEditing && (
                <div className="pt-1 space-y-2.5" ref={addMenuRef}>
                  <button
                    type="button"
                    onClick={handleInstantAddWorkItem}
                    className="w-full py-3 px-4 rounded-2xl border-2 border-dashed border-slate-300 hover:border-violet-400 hover:bg-violet-50/40 text-slate-700 hover:text-violet-700 text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer bg-white"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>เพิ่มรายการ</span>
                  </button>

                  {draftProjectId && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedImportRefs([]);
                          setProjectImportTab((prev) =>
                            prev !== null
                              ? null
                              : importableWorkItems.length === 0 && projectSupportBanknotes.length > 0
                                ? 'banknotes'
                                : 'items'
                          );
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-violet-700 hover:bg-violet-50 transition-colors cursor-pointer"
                      >
                        <FolderKanban className="w-3.5 h-3.5 shrink-0" />
                        <span>ดึงชิ้นงาน / ธนบัตรจากโปรเจกต์ {draftProjectId}</span>
                      </button>
                    </div>
                  )}

                  {draftProjectId && projectImportTab !== null && (
                    <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3 animate-in fade-in duration-150">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-slate-800">
                            ดึงจากโปรเจกต์ {draftProjectId}
                          </span>
                          {projectSupportBanknotes.length > 0 && (
                            <div className="inline-flex p-0.5 rounded-xl bg-slate-100 gap-0.5">
                              <button
                                type="button"
                                onClick={() => setProjectImportTab('items')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                  projectImportTab === 'items'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-500 hover:text-slate-700'
                                }`}
                              >
                                ชิ้นงาน ({importableWorkItems.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setProjectImportTab('banknotes')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                  projectImportTab === 'banknotes'
                                    ? 'bg-white text-emerald-800 shadow-xs'
                                    : 'text-slate-500 hover:text-slate-700'
                                }`}
                              >
                                ธนบัตรซัพพอร์ต ({projectSupportBanknotes.length})
                              </button>
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setProjectImportTab(null)}
                          className="w-7 h-7 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                          aria-label="ปิดหน้าต่างดึงจากโปรเจกต์"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {projectImportTab === 'items' && (
                        <div className="space-y-3">
                          {importableWorkItems.length === 0 ? (
                            <p className="text-xs text-slate-500 py-4 text-center">
                              ยังไม่มีรายการชิ้นงานหรือใบเสนอราคาบนโปรเจกต์นี้
                            </p>
                          ) : (
                            <>
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-500 font-medium">
                                  ติ๊กเลือกรายการที่ต้องการนำเข้า
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const available = importableWorkItems
                                      .filter((w) => !alreadyImportedRefSet.has(w.refId))
                                      .map((w) => w.refId);
                                    setSelectedImportRefs(
                                      selectedImportRefs.length === available.length ? [] : available
                                    );
                                  }}
                                  className="text-violet-600 hover:text-violet-700 font-bold cursor-pointer"
                                >
                                  เลือกทั้งหมด
                                </button>
                              </div>
                              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                                {importableWorkItems.map((wi) => {
                                  const isAdded = alreadyImportedRefSet.has(wi.refId);
                                  const isChecked = selectedImportRefs.includes(wi.refId);
                                  return (
                                    <button
                                      key={wi.refId}
                                      type="button"
                                      disabled={isAdded}
                                      onClick={() =>
                                        setSelectedImportRefs((prev) =>
                                          prev.includes(wi.refId)
                                            ? prev.filter((id) => id !== wi.refId)
                                            : [...prev, wi.refId]
                                        )
                                      }
                                      className={`w-full px-3 py-2.5 text-left flex items-center gap-2.5 transition-colors ${
                                        isAdded
                                          ? 'bg-slate-50 opacity-60 cursor-default'
                                          : isChecked
                                            ? 'bg-violet-50/70 cursor-pointer'
                                            : 'hover:bg-slate-50 cursor-pointer'
                                      }`}
                                    >
                                      <span
                                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                                          isAdded || isChecked
                                            ? 'bg-violet-600 border-violet-600 text-white'
                                            : 'border-slate-300 bg-white'
                                        }`}
                                      >
                                        {(isAdded || isChecked) && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs font-bold text-slate-800 truncate">
                                          {wi.description}
                                        </p>
                                        <p className="text-[11px] text-slate-500 truncate">
                                          {wi.groupLabel}
                                          {wi.notes ? ` • ${wi.notes}` : ''} • {wi.quantity} {wi.unit}
                                        </p>
                                      </div>
                                      {isAdded && (
                                        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full shrink-0">
                                          เพิ่มแล้ว
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          )}
                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setProjectImportTab(null)}
                              className="px-3 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              ปิด
                            </button>
                            <button
                              type="button"
                              disabled={selectedImportRefs.length === 0}
                              onClick={handleConfirmImportWorkItems}
                              className="theme-logo-bg text-white px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer"
                            >
                              เพิ่มที่เลือก ({selectedImportRefs.length})
                            </button>
                          </div>
                        </div>
                      )}

                      {projectImportTab === 'banknotes' && (
                        <div className="space-y-2.5">
                          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                            {projectSupportBanknotes.map((bn) => {
                              const denom = Number(bn.denomination);
                              const qty = Number(bn.total_qty ?? bn.quantity);
                              const exists = alreadyLinkedSupportDenoms.has(denom);
                              return (
                                <div
                                  key={`bn-pick-${denom}`}
                                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white"
                                >
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                                      <Banknote className="w-4 h-4" />
                                    </div>
                                    <div>
                                      <p className="text-xs font-extrabold text-slate-900">
                                        ธนบัตร {denom.toLocaleString('th-TH')} บาท จำนวน{' '}
                                        {qty.toLocaleString('th-TH')} ใบ
                                      </p>
                                      <p className="text-[11px] text-slate-500">
                                        อัปเดตจำนวนอัตโนมัติเมื่อลูกค้าโอนเพิ่มในโปรเจกต์
                                      </p>
                                    </div>
                                  </div>
                                  {exists ? (
                                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full shrink-0">
                                      อยู่ในลิสต์แล้ว
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleAddProjectBanknote(bn)}
                                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                                    >
                                      + เพิ่มลงลิสต์
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            /* ==================== TAB 2: TOOLS & EQUIPMENT ==================== */
            <div className="space-y-4">
              {/* Live Borrowed & Returned Tools Custody Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-slate-600">
                    เครื่องมือที่สแกนยืมเข้างาน ({toolsCustody.length})
                  </h4>
                  {activeBorrowedToolsCount > 0 && (
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full tabular-nums">
                      รอคืนคลัง {activeBorrowedToolsCount} ชิ้น
                    </span>
                  )}
                </div>

                {toolsCustody.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-white border border-slate-200/70 text-center space-y-1">
                    <p className="text-xs font-bold text-slate-600">
                      ยังไม่มีเครื่องมือที่สแกนยืมเข้างานนี้
                    </p>
                    <p className="text-[11px] text-slate-400">
                      กดปุ่มไอคอน QR มุมขวาบนเพื่อสแกน QR หรือ Barcode บนตัวเครื่องมือต่อเนื่องได้ทันที
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {toolsCustody.map((tool, idx) => {
                      const isReturned = String(tool.status || '').toUpperCase() === 'RETURNED';
                      const thumb = tool.image_url ? processImageUrl(tool.image_url) : null;
                      return (
                        <div
                          key={`${tool.unit_code}-${idx}`}
                          className={`p-3 rounded-2xl bg-white border flex items-center gap-3 ${
                            isReturned ? 'border-slate-200/70 opacity-75' : 'border-emerald-200/80'
                          }`}
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={tool.item_name || ''}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                              <Wrench className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-bold text-slate-900 truncate">
                                {tool.item_name || tool.item_code || 'เครื่องมือ'}
                              </p>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
                                {tool.unit_code}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              ผู้ยืม: {tool.borrowed_by || '-'}
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 border ${
                              isReturned
                                ? 'bg-slate-100 border-slate-200 text-slate-600'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            }`}
                          >
                            {isReturned ? 'คืนคลังแล้ว' : 'อยู่ในงาน (ยืมแล้ว)'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Planned Tool Reminders (Optional checklist lines in Tools tab) */}
              {(toolParents.length > 0 || isEditing) && (
                <div className="space-y-2 pt-1">
                  <h4 className="text-xs font-extrabold text-slate-600">
                    รายการเครื่องมือที่ต้องเตรียม ({toolParents.length})
                  </h4>

                  {toolParents.map((tp) => {
                    const ready = isItemReady(tp);
                    const qty = Number(tp.required_qty ?? tp.quantity ?? 1);
                    const tpUnitCode = tp.unit_code || tp.metadata?.unit_code || null;
                    const tpItemCode = tp.metadata?.warehouse_item_code || null;
                    const tpBoundCode = tpUnitCode || tpItemCode || null;
                    const tpStatusSnap = tp.metadata?.warehouse_status_snapshot || null;
                    const tpImgs = getItemImages(tp);
                    const tpThumb = tpImgs[0] ? processImageUrl(tpImgs[0]) : null;

                    return (
                      <SwipeToDeleteRow
                        key={tp.id}
                        enabled={isEditing}
                        onDelete={() => requestRemoveDraftItem(tp.id)}
                        roundedClass="rounded-2xl"
                      >
                      <div
                        className={`p-3 rounded-2xl bg-white border flex items-center gap-2.5 sm:gap-3 ${
                          ready ? 'border-emerald-200/70 bg-emerald-50/15' : 'border-slate-200/80'
                        }`}
                      >
                        {tpThumb ? (
                          <img
                            src={tpThumb}
                            alt={tp.description || ''}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 aspect-square rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div
                            className="w-12 h-12 aspect-square rounded-xl border border-slate-200/80 bg-slate-50 text-slate-300 flex items-center justify-center shrink-0"
                            aria-hidden="true"
                          >
                            <ImageIcon className="w-5 h-5" />
                          </div>
                        )}

                        {isEditing ? (
                          <div className="flex-1 min-w-0 flex flex-wrap sm:flex-nowrap items-start gap-2">
                            <WarehouseToolCombobox
                              inputRef={(el) => {
                                if (el) itemInputRefs.current.set(tp.id, el);
                                else itemInputRefs.current.delete(tp.id);
                              }}
                              value={tp.description || ''}
                              boundUnitCode={tpUnitCode}
                              boundItemCode={tpItemCode}
                              boundStatus={tpStatusSnap}
                              onChangeText={(nextText) =>
                                updateDraftItem(tp.id, { description: nextText })
                              }
                              onSelectWarehouseEntry={(entry) => {
                                const nextImages =
                                  entry.image_url && tpImgs.length === 0
                                    ? [entry.image_url]
                                    : tpImgs;
                                updateDraftItem(tp.id, {
                                  description: entry.description,
                                  unit: entry.unit || tp.unit || 'ตัว',
                                  unit_code: entry.unit_code || null,
                                  image_urls: nextImages,
                                  metadata: {
                                    unit_code: entry.unit_code || null,
                                    warehouse_item_id: entry.item_id || null,
                                    warehouse_item_code: entry.item_code || null,
                                    warehouse_item_type: entry.item_type || null,
                                    warehouse_status_snapshot: entry.status || null,
                                    image_urls: nextImages
                                  }
                                });
                              }}
                              onUnbindWarehouse={() =>
                                updateDraftItem(tp.id, {
                                  unit_code: null,
                                  metadata: {
                                    unit_code: null,
                                    warehouse_item_id: null,
                                    warehouse_item_code: null,
                                    warehouse_item_type: null,
                                    warehouse_status_snapshot: null
                                  }
                                })
                              }
                              onEnterNext={handleInstantAddTool}
                            />
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="number"
                                min="1"
                                value={qty || ''}
                                onChange={(e) => {
                                  const val = Math.max(1, Number(e.target.value) || 1);
                                  updateDraftItem(tp.id, {
                                    required_qty: val,
                                    quantity: val
                                  });
                                }}
                                className="w-16 h-9 px-2 rounded-xl border border-slate-200 text-xs font-bold text-center tabular-nums focus:outline-none focus:border-violet-500"
                              />
                              <input
                                type="text"
                                value={tp.unit || ''}
                                onChange={(e) =>
                                  updateDraftItem(tp.id, { unit: e.target.value })
                                }
                                placeholder="หน่วย"
                                className="w-16 h-9 px-2 rounded-xl border border-slate-200 text-xs font-bold text-center text-slate-700 focus:outline-none focus:border-violet-500"
                              />
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p
                                  className={`text-sm font-bold ${
                                    ready ? 'text-slate-400 line-through' : 'text-slate-800'
                                  }`}
                                >
                                  {tp.description}
                                </p>
                                {tpBoundCode && (
                                  <span className="px-2 py-0.5 rounded-md bg-violet-50 border border-violet-200/80 text-violet-700 font-mono text-[11px] font-bold">
                                    {tpBoundCode}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold tabular-nums">
                              {qty} {tp.unit || 'ตัว'}
                            </span>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => handleToggleReady(tp)}
                          aria-label={ready ? 'ยกเลิกสถานะพร้อมเครื่องมือ' : 'ติ๊กว่าพร้อมแล้ว'}
                          className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 ${
                            ready
                              ? 'bg-emerald-500 border-emerald-500 text-white'
                              : 'bg-white border-slate-300 hover:border-emerald-400 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </button>
                      </div>
                      </SwipeToDeleteRow>
                    );
                  })}
                  {isEditing && toolParents.length > 0 && (
                    <p className="text-[11px] text-slate-400 text-center">
                      ปัดรายการไปทางซ้ายเพื่อลบ
                    </p>
                  )}

                  {isEditing && (
                    <button
                      type="button"
                      onClick={handleInstantAddTool}
                      className="w-full py-2.5 px-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-violet-400 hover:bg-violet-50/40 text-slate-600 hover:text-violet-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer bg-white"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>เพิ่มรายการเครื่องมือที่ต้องเตรียม</span>
                    </button>
                  )}
                </div>
              )}

              {/* Bottom 1-line helpful return hint */}
              <div className="p-3 rounded-xl bg-slate-100/80 border border-slate-200/70 text-xs text-slate-600 text-center">
                ขากลับเข้าโกดัง นำเครื่องมือไปสแกนซ้ำที่หน้าคลังพัสดุ ระบบจะรับคืนให้อัตโนมัติ
              </div>
            </div>
          )}
        </div>

        {/* ======================== BOTTOM UNDO SNACKBAR ======================== */}
        {isEditing && activeUndo && (
          <div
            key={activeUndo.id}
            role="status"
            aria-live="polite"
            className="absolute bottom-[76px] sm:bottom-[80px] inset-x-0 px-4 flex justify-center z-30 pointer-events-none animate-in fade-in slide-in-from-bottom-2 duration-150"
          >
            <style>{`@keyframes checklistUndoShrink{from{transform:scaleX(1)}to{transform:scaleX(0)}}`}</style>
            <div className="pointer-events-auto relative overflow-hidden w-full max-w-md bg-slate-900/95 text-white shadow-2xl border border-slate-700/80 rounded-2xl backdrop-blur-md">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1 flex items-center gap-2">
                  <span
                    className="text-xs sm:text-sm font-bold text-slate-100 truncate"
                    title={activeUndo.label}
                  >
                    {activeUndo.label}
                  </span>
                  {undoStack.length > 1 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-white/10 text-xs font-bold text-slate-300 tabular-nums shrink-0">
                      {undoStack.length}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleUndoRemove}
                    className="bg-violet-500 hover:bg-violet-400 active:scale-[0.97] text-white px-3.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>เลิกทำ (Undo)</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearUndoStack}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    aria-label="ปิดการแจ้งเตือน"
                    title="ปิด"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div
                className="h-[3px] w-full bg-violet-400/90 origin-left"
                style={{
                  animation: `checklistUndoShrink ${UNDO_SNACKBAR_DURATION_MS}ms linear forwards`
                }}
              />
            </div>
          </div>
        )}

        {/* ======================== STICKY MODAL FOOTER ======================== */}
        <div className="px-4 py-3 sm:px-6 sm:py-3.5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-3.5 border-t border-slate-100 bg-white flex items-center justify-between gap-2.5 shrink-0">
          {!isEditing ? (
            <>
              <button
                type="button"
                onClick={handlePrintA4}
                className="flex-1 sm:flex-none h-11 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer"
              >
                <Printer className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="sm:hidden">พิมพ์ A4</span>
                <span className="hidden sm:inline">พิมพ์ใบเช็กของ A4</span>
              </button>

              <button
                type="button"
                onClick={handleEnterEditMode}
                className="flex-1 sm:flex-none h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-transparent text-white text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 shadow-xs active:scale-[0.98] transition-all cursor-pointer"
              >
                <Pencil className="w-4 h-4 shrink-0" />
                <span>แก้ไข</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={isSaving}
                className="flex-1 sm:flex-none h-11 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                ยกเลิก
              </button>

              <button
                type="button"
                onClick={handleSaveDocument}
                disabled={isSaving}
                className="flex-1 sm:flex-none theme-logo-bg h-11 px-5 sm:px-6 rounded-xl border border-transparent text-white text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 shadow-sm hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 shrink-0" />
                )}
                <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึก'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ======================== SUB-MODALS & OVERLAYS ======================== */}
      {(photoPickerTargetItem || isCoverPhotoPicker) && (
        <ChecklistPhotoPickerModal
          isOpen={Boolean(photoPickerTargetItem || isCoverPhotoPicker)}
          onClose={() => setPhotoPickerTargetId(null)}
          itemTitle={
            isCoverPhotoPicker
              ? 'รูปหลักสำหรับหน้าพิมพ์ (เลือก 1 รูป)'
              : photoPickerTargetItem.description || ''
          }
          projectAlbumImages={projectAlbumImages}
          currentImageUrls={
            isCoverPhotoPicker
              ? draftCoverImage
                ? [draftCoverImage]
                : []
              : getItemImages(photoPickerTargetItem)
          }
          uploadedDriveIds={
            isCoverPhotoPicker
              ? draftCoverDriveIds
              : photoPickerTargetItem.metadata?.uploaded_drive_ids || []
          }
          checklistDriveFolderId={checklistDriveFolderId}
          driveUploadUrl={driveUploadUrl}
          onChangePhotos={(nextUrls, nextUploaded) => {
            if (isCoverPhotoPicker) {
              const latestUrl =
                Array.isArray(nextUrls) && nextUrls.length > 0
                  ? nextUrls[nextUrls.length - 1]
                  : '';
              setDraftCoverImage(latestUrl);
              setDraftCoverDriveIds(Array.isArray(nextUploaded) ? nextUploaded : []);
            } else {
              handleUpdateItemPhotos(photoPickerTargetItem.id, nextUrls, nextUploaded);
            }
          }}
          showToast={showToast}
        />
      )}

      {viewerState && (
        <ImageViewer
          images={viewerState.images}
          initialIndex={viewerState.initialIndex || 0}
          title={viewerState.title}
          onClose={() => setViewerState(null)}
        />
      )}

      {isScannerOpen && (
        <Suspense fallback={null}>
          <QrScanner
            isOpen={isScannerOpen}
            onClose={() => setIsScannerOpen(false)}
            onScan={handleQrToolScanned}
            title="สแกนยืมเครื่องมือเข้างาน"
            subtitle="สแกนต่อเนื่องได้หลายชิ้น เมื่อครบแล้วกดปุ่มย้อนกลับด้านบนซ้าย"
            autoStart={true}
          />
        </Suspense>
      )}

      {/* Floating Continuous-Scan Live Feedback Overlay (z-[125] above QrScanner z-[120]) */}
      {isScannerOpen &&
        scanFeedback &&
        createPortal(
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[125] w-[calc(100%-2rem)] max-w-md pointer-events-auto animate-in fade-in slide-in-from-bottom-2 duration-150">
            <div
              className={`px-4 py-3 rounded-2xl border shadow-2xl backdrop-blur-md flex items-center justify-between gap-3 ${
                scanFeedback.type === 'success'
                  ? 'bg-emerald-950/95 border-emerald-400/50 text-emerald-50'
                  : scanFeedback.type === 'warning'
                    ? 'bg-amber-950/95 border-amber-400/50 text-amber-50'
                    : 'bg-rose-950/95 border-rose-400/50 text-rose-50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {scanFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold leading-snug">{scanFeedback.message}</p>
                  {scanSessionCount > 0 && (
                    <p className="text-[11px] text-white/75 mt-0.5 tabular-nums">
                      สแกนยืมรอบนี้แล้ว {scanSessionCount} ชิ้น
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsScannerOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                เสร็จสิ้น
              </button>
            </div>
          </div>,
          document.body
        )}

      <ConfirmDialog
        isOpen={isCancelEditConfirmOpen}
        title="ยกเลิกการแก้ไข?"
        message="การเปลี่ยนแปลงที่ยังไม่ได้บันทึกจะถูกยกเลิกและกลับไปยังข้อมูลล่าสุด"
        confirmText="ยกเลิกการแก้ไข"
        cancelText="แก้ไขต่อ"
        type="warning"
        onConfirm={revertToViewMode}
        onCancel={() => setIsCancelEditConfirmOpen(false)}
      />

      <ConfirmDialog
        isOpen={Boolean(pendingDeleteItem)}
        title="ยืนยันการลบรายการ?"
        message={
          pendingDeleteItem
            ? pendingDeleteItem.childCount > 0
              ? `ต้องการลบ "${pendingDeleteItem.name}" พร้อมรายการย่อยอีก ${pendingDeleteItem.childCount} รายการใช่หรือไม่?`
              : `ต้องการลบ "${pendingDeleteItem.name}" ออกจากเช็กลิสต์ใช่หรือไม่?`
            : ''
        }
        confirmText="ลบรายการ"
        cancelText="ยกเลิก"
        type="danger"
        onConfirm={() => {
          const id = pendingDeleteItem?.id;
          setPendingDeleteItem(null);
          if (id) handleRemoveDraftItem(id);
        }}
        onCancel={() => setPendingDeleteItem(null)}
      />

      {closeConfirmDialog}
    </div>,
    document.body
  );
}
