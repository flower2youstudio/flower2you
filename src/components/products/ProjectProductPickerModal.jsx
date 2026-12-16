import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
  Search,
  X,
  ArrowLeftRight,
  BookOpen,
  Banknote,
  Wrench,
  Coins,
  Check,
  Minus,
  Plus,
  Loader2,
  User,
  Users,
  CalendarClock,
  ReceiptText,
  Layers
} from 'lucide-react';
import ModalShell from '../common/ModalShell.jsx';
import DbCombobox from '../common/DbCombobox.jsx';
import ModernDateTimePicker from '../common/ModernDateTimePicker.jsx';
import {
  computeProductCostBreakdown,
  buildProjectRowsFromProductSelection
} from '../../utils/productCatalogMath.js';
import { resolveCurrentStaffId } from '../../utils/workHubMath.js';
import { processImageUrl } from '../../utils/formatters';
import { sanitizeUserError } from '../../utils/sanitizeUserError.js';

const DESTINATION_OPTIONS = [
  { key: 'work', label: 'มอบหมายงาน (3.3B)' },
  { key: 'material', label: 'รายจ่ายวัสดุ (3.3A)' },
  { key: 'banknote', label: 'ธนบัตร' }
];

const DEFAULT_EXPENSE_CATEGORIES = [
  'ค่าอุปกรณ์',
  'ค่าดอกไม้',
  'ค่าโครงสร้าง',
  'ค่าขนส่ง',
  'อื่นๆ'
];

function round2(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function formatMoney(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '฿0';
  return `฿${num.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

function toLocalDateTimeInput(isoValue) {
  if (!isoValue) return '';
  const d = new Date(isoValue);
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

function toIsoOrNull(localValue) {
  if (!localValue) return null;
  const d = new Date(localValue);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function normalizeStaffEntries(staffOptions) {
  const list = Array.isArray(staffOptions) ? staffOptions : [];
  return list
    .filter((item) => item && item.is_active !== false)
    .map((item) => {
      if (typeof item === 'string') {
        return {
          id: item,
          value: item,
          label: item,
          badge: '',
          sublabel: '',
          keywords: item,
          raw: item
        };
      }
      const raw = item.raw || item;
      const id = String(item.value ?? item.id ?? raw.id ?? '').trim();
      const full = raw.full_name || raw.name || item.label || '';
      const nick = raw.nickname || '';
      const label =
        item.label ||
        (full && nick && full !== nick ? `${full} (${nick})` : full || nick || id);
      if (!id || !label) return null;
      return {
        id,
        value: id,
        label,
        badge: item.badge || raw.role || '',
        sublabel: item.sublabel || raw.phone || '',
        keywords: `${label} ${full} ${nick} ${raw.phone || ''}`,
        raw
      };
    })
    .filter(Boolean);
}

function buildItemsConfigForProduct(product, multiplier, tutorialsById) {
  const safeMult = Number(multiplier) > 0 ? Number(multiplier) : 1;
  const subItems = Array.isArray(product?.sub_items) ? product.sub_items : [];
  return subItems.map((sub, idx) => {
    const tutorial = sub?.tutorial_id ? tutorialsById[sub.tutorial_id] || null : null;
    const rawType = sub?.item_type || tutorial?.item_type || 'work';
    const destination =
      rawType === 'material' || rawType === 'banknote' ? rawType : 'work';
    const baseQuantity = Math.max(0.01, Number(sub?.quantity) || 1);
    const unitCost =
      destination === 'banknote'
        ? 0
        : Math.max(
            0,
            Number(
              sub?.unit_cost !== undefined && sub?.unit_cost !== null
                ? sub.unit_cost
                : tutorial?.default_unit_rate || 0
            )
          );

    return {
      key: sub?.id || `sub_${idx}`,
      id: sub?.id || `sub_${idx}`,
      tutorial_id: sub?.tutorial_id || null,
      name: sub?.name || tutorial?.title || `รายการย่อย ${idx + 1}`,
      enabled: true,
      destination,
      base_quantity: baseQuantity,
      quantity: String(round2(baseQuantity * safeMult)),
      unit_label: sub?.unit_label || tutorial?.unit_label || (destination === 'banknote' ? 'ใบ' : 'ชิ้น'),
      unit_cost: String(unitCost),
      expense_category: sub?.expense_category || tutorial?.expense_category || 'ค่าอุปกรณ์',
      banknote_per_unit:
        sub?.banknote_per_unit !== undefined && sub?.banknote_per_unit !== null
          ? Number(sub.banknote_per_unit)
          : tutorial?.banknote_per_unit ?? null,
      note: sub?.note || '',
      assignee_staff_id: '',
      assignee_label: ''
    };
  });
}

export default function ProjectProductPickerModal({
  isOpen,
  onClose,
  products = [],
  tutorials = [],
  staffOptions = [],
  expenseCategories = [],
  projectId = null,
  projectDate = '',
  deliveryDeadline = '',
  userProfile = null,
  onApplySelection,
  onToast = null
}) {
  const [selectedProductId, setSelectedProductId] = useState('');
  const [productSearchText, setProductSearchText] = useState('');
  const [multiplier, setMultiplier] = useState('1');
  const [itemsConfig, setItemsConfig] = useState([]);
  const [bulkStaffId, setBulkStaffId] = useState('');
  const [bulkStaffLabel, setBulkStaffLabel] = useState('');
  const [deadlineLocal, setDeadlineLocal] = useState('');
  const [includeInQuotation, setIncludeInQuotation] = useState(false);
  const [quotationTotalPrice, setQuotationTotalPrice] = useState('0');
  const [isApplying, setIsApplying] = useState(false);

  const activeProducts = useMemo(
    () => (Array.isArray(products) ? products.filter((p) => p && p.is_active !== false) : []),
    [products]
  );

  const tutorialsById = useMemo(() => {
    const map = {};
    for (const t of Array.isArray(tutorials) ? tutorials : []) {
      if (t?.id) map[t.id] = t;
    }
    return map;
  }, [tutorials]);

  const normalizedStaff = useMemo(() => normalizeStaffEntries(staffOptions), [staffOptions]);

  const normalizedExpenseCategories = useMemo(() => {
    const seen = new Set();
    const list = [];
    const incoming = Array.isArray(expenseCategories) ? expenseCategories : [];
    for (const raw of [...incoming, ...DEFAULT_EXPENSE_CATEGORIES]) {
      const label =
        typeof raw === 'string'
          ? raw.trim()
          : String(raw?.label || raw?.name || raw?.value || '').trim();
      if (!label || seen.has(label)) continue;
      seen.add(label);
      list.push({ id: label, value: label, label });
    }
    return list;
  }, [expenseCategories]);

  const selectedProduct = useMemo(
    () => activeProducts.find((p) => p.id === selectedProductId) || null,
    [activeProducts, selectedProductId]
  );

  const filteredActiveProducts = useMemo(() => {
    const q = productSearchText.trim().toLowerCase();
    if (!q) return activeProducts;
    return activeProducts.filter((p) => {
      const subNames = Array.isArray(p.sub_items)
        ? p.sub_items.map((s) => s?.name).filter(Boolean).join(' ')
        : '';
      const haystack = [p.name, p.code, p.category, p.description, subNames]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeProducts, productSearchText]);

  useEffect(() => {
    if (isOpen) {
      setSelectedProductId('');
      setProductSearchText('');
      setMultiplier('1');
      setItemsConfig([]);
      setBulkStaffId('');
      setBulkStaffLabel('');
      setDeadlineLocal(toLocalDateTimeInput(deliveryDeadline));
      setIncludeInQuotation(false);
      setQuotationTotalPrice('0');
      setIsApplying(false);
    }
  }, [isOpen, deliveryDeadline]);

  const handleSelectProduct = (product) => {
    if (!product) {
      setSelectedProductId('');
      setProductSearchText('');
      setItemsConfig([]);
      setBulkStaffId('');
      setBulkStaffLabel('');
      setQuotationTotalPrice('0');
      return;
    }
    const safeMult = Math.max(1, Number(multiplier) || 1);
    setSelectedProductId(product.id);
    setProductSearchText('');
    setBulkStaffId('');
    setBulkStaffLabel('');
    setItemsConfig(buildItemsConfigForProduct(product, safeMult, tutorialsById));
    const defaultTotal = round2(Math.max(0, Number(product.default_sell_price || 0)) * safeMult);
    setQuotationTotalPrice(String(defaultTotal));
  };

  const handleBulkAssignStaff = (staffId, staffLabel) => {
    setBulkStaffId(staffId || '');
    setBulkStaffLabel(staffLabel || '');
    setItemsConfig((prev) =>
      prev.map((row) =>
        row.enabled && row.destination === 'work'
          ? {
              ...row,
              assignee_staff_id: staffId || '',
              assignee_label: staffLabel || ''
            }
          : row
      )
    );
  };

  const handleChangeMultiplier = (nextRaw) => {
    setMultiplier(nextRaw);
    const parsed = Number(nextRaw);
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    setItemsConfig((prev) =>
      prev.map((row) => ({
        ...row,
        quantity: String(round2((Number(row.base_quantity) || 1) * parsed))
      }))
    );

    if (selectedProduct) {
      const nextTotal = round2(Math.max(0, Number(selectedProduct.default_sell_price || 0)) * parsed);
      setQuotationTotalPrice(String(nextTotal));
    }
  };

  const handleStepMultiplier = (delta) => {
    const current = Math.max(1, Math.floor(Number(multiplier) || 1));
    const next = Math.max(1, current + delta);
    handleChangeMultiplier(String(next));
  };

  const updateItemRow = (index, patch) => {
    setItemsConfig((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
  };

  const safeMultiplier = useMemo(() => {
    const n = Number(multiplier);
    return Number.isFinite(n) && n > 0 ? n : 1;
  }, [multiplier]);

  const builtPreview = useMemo(() => {
    if (!selectedProduct) {
      return {
        expenseRows: [],
        workAssignmentPayloads: [],
        banknoteSummaryNote: '',
        quotationRow: null,
        summary: {
          expenseCount: 0,
          expenseTotal: 0,
          workCount: 0,
          workTotal: 0,
          totalAddedCost: 0,
          totalBanknoteCount: 0
        }
      };
    }

    const totalSellNum = Math.max(0, Number(quotationTotalPrice) || 0);
    const unitQuotationPrice =
      safeMultiplier > 0 ? totalSellNum / safeMultiplier : totalSellNum;

    return buildProjectRowsFromProductSelection({
      product: selectedProduct,
      multiplier: safeMultiplier,
      itemsConfig: itemsConfig.map((row) => ({
        ...row,
        quantity: Number(row.quantity) || 0,
        unit_cost: row.destination === 'banknote' ? 0 : Math.max(0, Number(row.unit_cost) || 0),
        assignee_staff_id: row.assignee_staff_id || null,
        assignee_label: row.assignee_label || '',
        deadline_at: toIsoOrNull(deadlineLocal)
      })),
      includeInQuotation,
      quotationPrice: unitQuotationPrice,
      projectDate,
      deliveryDeadline: toIsoOrNull(deadlineLocal),
      projectId,
      tutorialsById,
      userId: resolveCurrentStaffId(userProfile) || userProfile?.email || null
    });
  }, [
    selectedProduct,
    safeMultiplier,
    itemsConfig,
    deadlineLocal,
    includeInQuotation,
    quotationTotalPrice,
    projectDate,
    projectId,
    tutorialsById,
    userProfile
  ]);

  const enabledItemsCount = useMemo(
    () => itemsConfig.filter((row) => row.enabled).length,
    [itemsConfig]
  );

  const enabledWorkItemsCount = useMemo(
    () => itemsConfig.filter((row) => row.enabled && row.destination === 'work').length,
    [itemsConfig]
  );

  const canConfirm = Boolean(
    selectedProduct && !isApplying && (enabledItemsCount > 0 || includeInQuotation)
  );

  const handleConfirm = async () => {
    if (!canConfirm || !selectedProduct) return;
    setIsApplying(true);
    try {
      await onApplySelection?.({
        product: selectedProduct,
        multiplier: safeMultiplier,
        ...builtPreview
      });
      onClose?.();
    } catch (err) {
      const msg = sanitizeUserError(err, 'ไม่สามารถนำรายการสินค้าเข้าโปรเจกต์ได้ กรุณาลองใหม่');
      onToast?.(msg, 'error');
    } finally {
      setIsApplying(false);
    }
  };

  const { summary } = builtPreview;

  const footer = (
    <div className="space-y-3">
      {selectedProduct && (
        <div className="p-3 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2.5 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-rose-200">
              <Coins aria-hidden="true" className="w-3.5 h-3.5" />
              รายจ่ายวัสดุ (3.3A):{' '}
              <strong className="text-white">
                {summary.expenseCount} รายการ ({formatMoney(summary.expenseTotal)})
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-indigo-200">
              <Wrench aria-hidden="true" className="w-3.5 h-3.5" />
              มอบหมายงาน (3.3B):{' '}
              <strong className="text-white">
                {summary.workCount} งาน ({formatMoney(summary.workTotal)})
              </strong>
            </span>
            {summary.totalBanknoteCount > 0 && (
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <Banknote aria-hidden="true" className="w-3.5 h-3.5" />
                ธนบัตร: <strong>{summary.totalBanknoteCount.toLocaleString('th-TH')} ใบ</strong>
              </span>
            )}
          </div>
          <div className="text-xs sm:text-sm font-black text-white">
            รวมต้นทุนที่เพิ่ม: {formatMoney(summary.totalAddedCost)}
          </div>
        </div>
      )}

      <div className="flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          disabled={isApplying}
          className="min-h-11 px-4 sm:px-5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
        >
          ยกเลิก
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={!canConfirm}
          className="min-h-11 px-5 sm:px-6 rounded-xl bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
        >
          {isApplying ? (
            <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
          ) : (
            <Check aria-hidden="true" className="w-4 h-4" />
          )}
          นำรายการเข้าโปรเจกต์
        </button>
      </div>
    </div>
  );

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={isApplying ? undefined : onClose}
      closeOnBackdrop={false}
      zIndex={145}
      size="max-w-5xl"
      title="ดึงรายการจากคลังสินค้าเข้าโปรเจกต์"
      subtitle="เลือกสินค้า ปรับจำนวน กำหนดปลายทาง (รายจ่าย/มอบหมายงาน) และระบุพนักงานรับผิดชอบได้ในขั้นตอนเดียว"
      footer={footer}
    >
      <div className="space-y-4">
        {/* Step 1: Effortless Visual Product Picker OR Compact Selected-Product Banner */}
        {!selectedProduct ? (
          <section className="p-4 rounded-2xl bg-slate-50/75 border border-slate-200/80 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <Package aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)]" />
                1. เลือกสินค้าจากคลัง ({filteredActiveProducts.length}/{activeProducts.length})
              </label>
              <span className="text-[11px] text-slate-500">คลิกเลือกสินค้าที่ต้องการได้ทันที</span>
            </div>

            {/* Instant Search Input */}
            <div className="relative">
              <Search
                aria-hidden="true"
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                value={productSearchText}
                onChange={(e) => setProductSearchText(e.target.value)}
                disabled={isApplying}
                placeholder="ค้นหาชื่อสินค้า รหัส หมวดหมู่ หรือรายการย่อย..."
                className="w-full h-11 pl-10 pr-10 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)] transition-colors"
              />
              {productSearchText && (
                <button
                  type="button"
                  onClick={() => setProductSearchText('')}
                  aria-label="ล้างคำค้นหา"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-9 min-h-9 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <X aria-hidden="true" className="w-4 h-4" />
                </button>
              )}
            </div>

            {activeProducts.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white border border-dashed border-slate-200 text-center space-y-1.5">
                <Package aria-hidden="true" className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700">ยังไม่มีสินค้าในคลัง</p>
                <p className="text-xs text-slate-500">
                  ไปที่เมนู &ldquo;สินค้า&rdquo; เพื่อสร้างสินค้าและรายการย่อยก่อน
                </p>
              </div>
            ) : filteredActiveProducts.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white border border-dashed border-slate-200 text-center space-y-2">
                <p className="text-sm font-bold text-slate-700">ไม่พบสินค้าที่ตรงกับคำค้นหา</p>
                <button
                  type="button"
                  onClick={() => setProductSearchText('')}
                  className="min-h-9 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  ล้างคำค้นหา
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-0.5">
                {filteredActiveProducts.map((p) => {
                  const bd = computeProductCostBreakdown(p, tutorialsById);
                  const subCount = Array.isArray(p.sub_items) ? p.sub_items.length : 0;
                  const thumb = p.cover_image_url ? processImageUrl(p.cover_image_url) : '';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectProduct(p)}
                      className="p-3 rounded-2xl bg-white border border-slate-200/80 hover:border-[var(--theme-main)] hover:bg-[var(--theme-light)]/25 hover:shadow-xs text-left flex items-center gap-3 transition-all cursor-pointer group"
                    >
                      <div className="w-14 h-14 rounded-xl bg-slate-100 border border-slate-200/70 overflow-hidden shrink-0 flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <Package aria-hidden="true" className="w-6 h-6 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 truncate group-hover:text-[var(--theme-main)]">
                            {p.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-semibold text-slate-500">
                          {p.category && (
                            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 truncate max-w-[100px]">
                              {p.category}
                            </span>
                          )}
                          {p.code && (
                            <span className="font-mono text-slate-500">#{p.code}</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap tabular-nums">
                          <span>{subCount} รายการย่อย</span>
                          <span>•</span>
                          <span className="font-bold text-slate-800">
                            {formatMoney(bd.totalCost)}
                          </span>
                          {bd.sellPrice > 0 && (
                            <span className="text-emerald-700 font-bold">
                              (ขาย {formatMoney(bd.sellPrice)})
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          /* Compact Selected-Product Banner */
          <section className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/90 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-14 h-14 rounded-xl bg-white border border-slate-200/80 overflow-hidden shrink-0 flex items-center justify-center shadow-2xs">
                {selectedProduct.cover_image_url ? (
                  <img
                    src={processImageUrl(selectedProduct.cover_image_url)}
                    alt={selectedProduct.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Package aria-hidden="true" className="w-6 h-6 text-slate-400" />
                )}
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    {selectedProduct.name}
                  </h3>
                  {selectedProduct.category && (
                    <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-600">
                      {selectedProduct.category}
                    </span>
                  )}
                  {selectedProduct.code && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-mono font-bold">
                      {selectedProduct.code}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  {itemsConfig.length} รายการย่อย • ปรับจำนวนชุดหรือแก้ไขรายละเอียดแต่ละรายการด้านล่างได้ทันที
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
              {/* Multiplier Stepper */}
              <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200/90">
                <button
                  type="button"
                  onClick={() => handleStepMultiplier(-1)}
                  disabled={isApplying || safeMultiplier <= 1}
                  aria-label="ลดจำนวนชุด"
                  className="w-9 h-9 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                >
                  <Minus aria-hidden="true" className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min="1"
                  step="any"
                  inputMode="decimal"
                  aria-label="จำนวนชุดสินค้า"
                  value={multiplier}
                  onChange={(e) => handleChangeMultiplier(e.target.value)}
                  disabled={isApplying}
                  className="w-14 h-9 px-1 rounded-lg bg-transparent text-center text-sm font-black text-slate-900 tabular-nums focus:outline-none focus:bg-slate-50"
                />
                <button
                  type="button"
                  onClick={() => handleStepMultiplier(1)}
                  disabled={isApplying}
                  aria-label="เพิ่มจำนวนชุด"
                  className="w-9 h-9 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                >
                  <Plus aria-hidden="true" className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-slate-500 pr-2 pl-0.5">
                  {selectedProduct.unit_label || 'ชุด'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleSelectProduct(null)}
                disabled={isApplying}
                className="min-h-11 px-3.5 rounded-xl bg-white border border-slate-200 hover:border-[var(--theme-main)] text-slate-700 hover:text-[var(--theme-ink)] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
              >
                <ArrowLeftRight aria-hidden="true" className="w-4 h-4" />
                เปลี่ยนสินค้า
              </button>
            </div>
          </section>
        )}

        {/* Step 2: Sub-items Configuration & Staff Assignment */}
        {selectedProduct && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Layers aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)]" />
                  2. ปรับแต่งรายการย่อยและมอบหมายงาน ({enabledItemsCount}/{itemsConfig.length} รายการ)
                </h3>
                <span className="text-[11px] text-slate-500">
                  ปรับแก้ไขได้เฉพาะโปรเจกต์นี้ ไม่กระทบข้อมูลต้นฉบับในคลังสินค้า
                </span>
              </div>

              {/* Quick Bulk Staff Assignment Bar (shown when >= 1 enabled work row exists) */}
              {enabledWorkItemsCount > 0 && (
                <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/80 flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 shrink-0">
                    <Users aria-hidden="true" className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>มอบหมายพนักงานทีเดียว (เฉพาะงานผลิต {enabledWorkItemsCount} งาน):</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <DbCombobox
                      value={bulkStaffLabel}
                      selectedValue={bulkStaffId}
                      onChange={(val) => {
                        setBulkStaffLabel(val);
                        if (!val) {
                          handleBulkAssignStaff('', '');
                        }
                      }}
                      onSelectOption={(opt) =>
                        handleBulkAssignStaff(opt?.value || '', opt?.label || '')
                      }
                      options={normalizedStaff}
                      leftIcon={User}
                      placeholder="เลือกพนักงานเพื่อมอบหมายทุกงานผลิตในคลิกเดียว..."
                      emptyText="ไม่พบรายชื่อพนักงาน"
                      disabled={isApplying}
                      inputClassName="w-full h-9 px-3 bg-white border border-indigo-200 rounded-xl focus:outline-none focus:border-indigo-500 text-xs sm:text-sm text-slate-800"
                    />
                  </div>
                </div>
              )}

              {itemsConfig.length === 0 ? (
                <div className="p-5 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs sm:text-sm text-slate-500">
                  สินค้านี้ยังไม่มีรายการย่อย (สามารถติ๊กเพิ่มลงรายการเสนอราคาด้านล่างได้)
                </div>
              ) : (
                <div className="space-y-2.5">
                  {itemsConfig.map((row, idx) => {
                    const isWork = row.destination === 'work';
                    const isMaterial = row.destination === 'material';
                    const isBanknote = row.destination === 'banknote';
                    const lineTotal = isBanknote
                      ? 0
                      : round2((Number(row.quantity) || 0) * (Number(row.unit_cost) || 0));

                    return (
                      <div
                        key={row.key}
                        className={`p-3.5 rounded-2xl border transition-all space-y-3 ${
                          row.enabled
                            ? 'bg-white border-slate-200/90 shadow-2xs'
                            : 'bg-slate-50/70 border-slate-200/60 opacity-60'
                        }`}
                      >
                        {/* Row Header: Checkbox + Title + Destination Switcher */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={row.enabled}
                              onChange={(e) => updateItemRow(idx, { enabled: e.target.checked })}
                              disabled={isApplying}
                              className="w-4.5 h-4.5 rounded-md accent-[var(--theme-main)] shrink-0 cursor-pointer"
                            />
                            <span className="text-sm font-bold text-slate-900 truncate">
                              {row.name}
                            </span>
                            {row.tutorial_id && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold shrink-0">
                                <BookOpen aria-hidden="true" className="w-3 h-3" />
                                มีวิธีทำ
                              </span>
                            )}
                          </label>

                          {/* Destination Pill Switcher */}
                          <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100/90 border border-slate-200/80 self-start sm:self-auto shrink-0">
                            {DESTINATION_OPTIONS.map((opt) => {
                              const active = row.destination === opt.key;
                              return (
                                <button
                                  key={opt.key}
                                  type="button"
                                  disabled={!row.enabled || isApplying}
                                  onClick={() =>
                                    updateItemRow(idx, {
                                      destination: opt.key,
                                      unit_cost: opt.key === 'banknote' ? '0' : row.unit_cost
                                    })
                                  }
                                  className={`min-h-8 px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                    active
                                      ? opt.key === 'work'
                                        ? 'bg-indigo-600 text-white shadow-xs'
                                        : opt.key === 'material'
                                          ? 'bg-rose-600 text-white shadow-xs'
                                          : 'bg-amber-500 text-white shadow-xs'
                                      : 'text-slate-600 hover:bg-white/70'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Editable Fields */}
                        {row.enabled && (
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                            <div className="grid grid-cols-2 sm:col-span-4 gap-2">
                              <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-slate-600">
                                  จำนวน
                                </label>
                                <input
                                  type="number"
                                  min="0.01"
                                  step="any"
                                  inputMode="decimal"
                                  value={row.quantity}
                                  onChange={(e) =>
                                    updateItemRow(idx, { quantity: e.target.value })
                                  }
                                  disabled={isApplying}
                                  className="w-full h-10 px-3 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 tabular-nums focus:bg-white focus:outline-none focus:border-[var(--theme-main)]"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-slate-600">
                                  หน่วย
                                </label>
                                <input
                                  type="text"
                                  value={row.unit_label}
                                  onChange={(e) =>
                                    updateItemRow(idx, { unit_label: e.target.value })
                                  }
                                  disabled={isApplying}
                                  className="w-full h-10 px-3 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[var(--theme-main)]"
                                />
                              </div>
                            </div>

                            {!isBanknote ? (
                              <div className="sm:col-span-3 space-y-1">
                                <label className="block text-[11px] font-bold text-slate-600">
                                  ราคา/หน่วย (฿)
                                </label>
                                <div className="relative">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    inputMode="decimal"
                                    value={row.unit_cost}
                                    onChange={(e) =>
                                      updateItemRow(idx, { unit_cost: e.target.value })
                                    }
                                    disabled={isApplying}
                                    className="w-full h-10 px-3 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 tabular-nums focus:bg-white focus:outline-none focus:border-[var(--theme-main)]"
                                  />
                                </div>
                              </div>
                            ) : (
                              <div className="sm:col-span-8">
                                <div className="min-h-10 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs font-bold flex items-center gap-2">
                                  <Banknote aria-hidden="true" className="w-4 h-4 text-amber-600 shrink-0" />
                                  <span>
                                    บันทึกเป็นหมายเหตุธนบัตร ({Math.round(Number(row.quantity) || 0).toLocaleString('th-TH')} {row.unit_label || 'ใบ'}) — ไม่หักกำไรโปรเจกต์
                                  </span>
                                </div>
                              </div>
                            )}

                            {/* Assignee picker for work / Expense Category for material */}
                            {isWork && (
                              <div className="sm:col-span-5 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <label className="block text-[11px] font-bold text-slate-600">
                                    พนักงานรับผิดชอบ
                                  </label>
                                  <span className="text-[11px] font-bold text-indigo-700 tabular-nums">
                                    รวม {formatMoney(lineTotal)}
                                  </span>
                                </div>
                                <DbCombobox
                                  value={row.assignee_label}
                                  selectedValue={row.assignee_staff_id}
                                  onChange={(val) => {
                                    if (!val) {
                                      updateItemRow(idx, {
                                        assignee_staff_id: '',
                                        assignee_label: ''
                                      });
                                    } else {
                                      updateItemRow(idx, { assignee_label: val });
                                    }
                                  }}
                                  onSelectOption={(opt) =>
                                    updateItemRow(idx, {
                                      assignee_staff_id: opt?.value || '',
                                      assignee_label: opt?.label || ''
                                    })
                                  }
                                  options={normalizedStaff}
                                  leftIcon={User}
                                  placeholder="เว้นว่าง = งานว่าง (เปิดรับทุกคน)"
                                  emptyText="ไม่พบรายชื่อพนักงาน"
                                  disabled={isApplying}
                                  inputClassName="w-full h-10 px-3 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[var(--theme-main)] text-xs sm:text-sm text-slate-800"
                                />
                              </div>
                            )}

                            {isMaterial && (
                              <div className="sm:col-span-5 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <label className="block text-[11px] font-bold text-slate-600">
                                    หมวดหมู่รายจ่าย
                                  </label>
                                  <span className="text-[11px] font-bold text-rose-700 tabular-nums">
                                    รวม {formatMoney(lineTotal)}
                                  </span>
                                </div>
                                <DbCombobox
                                  value={row.expense_category}
                                  selectedValue={row.expense_category}
                                  onChange={(val) =>
                                    updateItemRow(idx, { expense_category: val })
                                  }
                                  onSelectOption={(opt) =>
                                    updateItemRow(idx, {
                                      expense_category: opt?.value || 'ค่าอุปกรณ์'
                                    })
                                  }
                                  options={normalizedExpenseCategories}
                                  placeholder="เช่น ค่าอุปกรณ์, ค่าดอกไม้"
                                  emptyText="พิมพ์หมวดหมู่ใหม่ได้เลย"
                                  disabled={isApplying}
                                  inputClassName="w-full h-10 px-3 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[var(--theme-main)] text-xs sm:text-sm text-slate-800"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Step 3: Default Deadline & Optional Quotation Row */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-3.5 rounded-2xl bg-slate-50/75 border border-slate-200/80 space-y-2">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <CalendarClock aria-hidden="true" className="w-4 h-4 text-indigo-500" />
                  กำหนดส่งงานเริ่มต้น (สำหรับรายการมอบหมายงาน)
                </label>
                <ModernDateTimePicker
                  value={deadlineLocal}
                  onChange={setDeadlineLocal}
                  hasTime={true}
                  compact={true}
                  placeholder="เลือกวันและเวลากำหนดส่งงาน..."
                  disabled={isApplying}
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50/75 border border-slate-200/80 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeInQuotation}
                    onChange={(e) => setIncludeInQuotation(e.target.checked)}
                    disabled={isApplying}
                    className="w-4.5 h-4.5 mt-0.5 rounded-md accent-[var(--theme-main)] shrink-0 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-800 leading-snug flex items-center gap-1.5">
                    <ReceiptText aria-hidden="true" className="w-4 h-4 text-emerald-600 shrink-0" />
                    เติมสินค้านี้ลงรายการเสนอราคา (3.2) ด้วย
                  </span>
                </label>

                {includeInQuotation && (
                  <div className="space-y-1 pl-7">
                    <label className="block text-[11px] font-bold text-slate-600">
                      ราคาเสนอขายรวม ({safeMultiplier} {selectedProduct.unit_label || 'ชุด'}, ฿)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={quotationTotalPrice}
                      onChange={(e) => setQuotationTotalPrice(e.target.value)}
                      disabled={isApplying}
                      className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:border-[var(--theme-main)]"
                    />
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </ModalShell>
  );
}
