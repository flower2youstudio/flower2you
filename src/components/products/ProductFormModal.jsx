import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  ImagePlus,
  Loader2,
  X,
  Save,
  AlertCircle,
  Package,
  Layers,
  BookOpen,
  Banknote,
  Wrench,
  Coins,
  Search
} from 'lucide-react';
import ModalShell from '../common/ModalShell.jsx';
import DbCombobox from '../common/DbCombobox.jsx';
import ImageViewer from '../common/ImageViewer.jsx';
import { useModalCloseGuard } from '../../hooks/useModalCloseGuard.jsx';
import { productFormSchema } from '../../schemas/workHubSchema.js';
import { saveProduct } from '../../services/productService.js';
import {
  SUB_ITEM_TYPE_META,
  computeProductCostBreakdown
} from '../../utils/productCatalogMath.js';
import { resolveCurrentStaffId } from '../../utils/workHubMath.js';
import {
  uploadTutorialImageToDrive,
  deleteDriveMediaSilently
} from '../../utils/tutorialMedia.js';
import { processImageUrl } from '../../utils/formatters';
import { sanitizeUserError } from '../../utils/sanitizeUserError.js';

const CATEGORY_SUGGESTIONS = [
  'Backdrop',
  'ช่อดอกไม้',
  'โครงฉาก',
  'เค้กธนบัตร',
  'แสตนดี้',
  'อื่นๆ'
];

const UNIT_SUGGESTIONS = ['ชุด', 'ชิ้น', 'ช่อ', 'โครง'];

const EXPENSE_CATEGORY_SUGGESTIONS = [
  'ค่าอุปกรณ์',
  'ค่าดอกไม้',
  'ค่าโครงสร้าง',
  'ค่าขนส่ง',
  'อื่นๆ'
];

const ITEM_TYPE_OPTIONS = [
  { key: 'work', label: 'งานผลิต/วิธีทำ' },
  { key: 'material', label: 'ค่าวัสดุ' },
  { key: 'banknote', label: 'ธนบัตร' }
];

function makeProductUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatMoney(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '฿0';
  return `฿${num.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

function buildDefaultValues(product) {
  if (!product) {
    return {
      code: '',
      name: '',
      category: 'Backdrop',
      description: '',
      cover_image_url: '',
      cover_drive_file_id: '',
      default_sell_price: 0,
      unit_label: 'ชุด',
      sub_items: [],
      is_active: true
    };
  }

  return {
    code: product.code || '',
    name: product.name || '',
    category: product.category || 'Backdrop',
    description: product.description || '',
    cover_image_url: product.cover_image_url || '',
    cover_drive_file_id: product.cover_drive_file_id || '',
    default_sell_price:
      product.default_sell_price !== undefined && product.default_sell_price !== null
        ? Number(product.default_sell_price)
        : 0,
    unit_label: product.unit_label || 'ชุด',
    sub_items: Array.isArray(product.sub_items)
      ? product.sub_items.map((item) => {
          const itemType =
            item?.item_type === 'material' || item?.item_type === 'banknote'
              ? item.item_type
              : 'work';
          return {
            id: item?.id || makeProductUuid(),
            tutorial_id: item?.tutorial_id || null,
            name: item?.name || '',
            item_type: itemType,
            quantity: Number(item?.quantity) > 0 ? Number(item.quantity) : 1,
            unit_label: item?.unit_label || (itemType === 'banknote' ? 'ใบ' : 'ชิ้น'),
            unit_cost: itemType === 'banknote' ? 0 : Math.max(0, Number(item?.unit_cost || 0)),
            expense_category: item?.expense_category || 'ค่าอุปกรณ์',
            banknote_per_unit:
              item?.banknote_per_unit !== undefined && item?.banknote_per_unit !== null
                ? Number(item.banknote_per_unit)
                : null,
            note: item?.note || ''
          };
        })
      : [],
    is_active: product.is_active !== false
  };
}

export default function ProductFormModal({
  isOpen,
  onClose,
  initialProduct = null,
  tutorials = [],
  userProfile = null,
  driveFolderId = '',
  driveUploadUrl = '',
  onSaved = null,
  onToast = null
}) {
  const formId = useId();
  const isEditing = Boolean(initialProduct?.id);

  const [draftProductId, setDraftProductId] = useState(
    () => initialProduct?.id || makeProductUuid()
  );
  const [submitError, setSubmitError] = useState('');
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [viewerState, setViewerState] = useState(null);
  const [tutorialPickerQuery, setTutorialPickerQuery] = useState('');

  const coverFileInputRef = useRef(null);
  const newlyUploadedCoverIdsRef = useRef(new Map()); // url -> fileId

  const resolvedUploadUrl = driveUploadUrl || import.meta.env.VITE_GOOGLE_APPS_SCRIPT_URL || '';

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isDirty, isSubmitting }
  } = useForm({
    resolver: zodResolver(productFormSchema),
    defaultValues: buildDefaultValues(initialProduct)
  });

  const {
    fields: subItemFields,
    append: appendSubItem,
    remove: removeSubItem,
    swap: swapSubItems
  } = useFieldArray({
    control,
    name: 'sub_items'
  });

  const watchedCategory = useWatch({ control, name: 'category' });
  const watchedUnitLabel = useWatch({ control, name: 'unit_label' });
  const watchedCoverUrl = useWatch({ control, name: 'cover_image_url' });
  const watchedSellPrice = useWatch({ control, name: 'default_sell_price' });
  const watchedSubItems = useWatch({ control, name: 'sub_items' });

  const effectiveProductId = initialProduct?.id || draftProductId;

  const tutorialsById = useMemo(() => {
    const map = {};
    for (const t of Array.isArray(tutorials) ? tutorials : []) {
      if (t?.id) map[t.id] = t;
    }
    return map;
  }, [tutorials]);

  const tutorialComboboxOptions = useMemo(() => {
    return (Array.isArray(tutorials) ? tutorials : [])
      .filter((t) => t && t.is_active !== false && t.title)
      .map((t) => {
        const typeMeta = SUB_ITEM_TYPE_META[t.item_type] || SUB_ITEM_TYPE_META.work;
        const unit = t.unit_label || 'ชิ้น';
        const rateText =
          t.item_type === 'banknote'
            ? 'ธนบัตร (ไม่นับต้นทุน)'
            : `${formatMoney(t.default_unit_rate || 0)} / ${unit}`;
        return {
          id: t.id,
          value: t.id,
          label: t.title,
          badge: typeMeta.shortLabel,
          sublabel: [t.category || 'ทั่วไป', rateText, t.code ? `#${t.code}` : '']
            .filter(Boolean)
            .join(' • '),
          keywords: `${t.title} ${t.code || ''} ${t.category || ''} ${typeMeta.label}`,
          raw: t
        };
      });
  }, [tutorials]);

  const quickAddTutorials = useMemo(() => {
    const addedIds = new Set(
      (Array.isArray(watchedSubItems) ? watchedSubItems : [])
        .map((item) => item?.tutorial_id)
        .filter(Boolean)
    );
    return (Array.isArray(tutorials) ? tutorials : [])
      .filter((t) => t && t.is_active !== false && t.title && !addedIds.has(t.id))
      .slice(0, 8);
  }, [tutorials, watchedSubItems]);

  const costBreakdown = useMemo(() => {
    return computeProductCostBreakdown(
      {
        default_sell_price: watchedSellPrice,
        sub_items: Array.isArray(watchedSubItems) ? watchedSubItems : []
      },
      tutorialsById
    );
  }, [watchedSellPrice, watchedSubItems, tutorialsById]);

  useEffect(() => {
    if (isOpen) {
      reset(buildDefaultValues(initialProduct));
      setDraftProductId(initialProduct?.id || makeProductUuid());
      setSubmitError('');
      setTutorialPickerQuery('');
      newlyUploadedCoverIdsRef.current.clear();
    }
  }, [isOpen, initialProduct, reset]);

  const { requestClose, isConfirmOpen, closeConfirmDialog } = useModalCloseGuard({
    isOpen,
    onClose,
    shouldConfirm: true,
    dirty: isDirty,
    disabled: isSubmitting || isUploadingCover,
    listenEscape: false
  });

  const handleModalClose = () => {
    if (isConfirmOpen || viewerState) return;
    requestClose();
  };

  const handleCoverFileSelected = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsUploadingCover(true);
    setSubmitError('');

    try {
      const { url, fileId } = await uploadTutorialImageToDrive(
        file,
        driveFolderId,
        resolvedUploadUrl,
        'PROD',
        {
          entityId: effectiveProductId,
          part: 'cover',
          itemId: makeProductUuid().slice(0, 8)
        }
      );

      const previousUrl = watchedCoverUrl;
      if (previousUrl && newlyUploadedCoverIdsRef.current.has(previousUrl)) {
        deleteDriveMediaSilently(
          newlyUploadedCoverIdsRef.current.get(previousUrl),
          resolvedUploadUrl
        );
        newlyUploadedCoverIdsRef.current.delete(previousUrl);
      }

      if (fileId) {
        newlyUploadedCoverIdsRef.current.set(url, fileId);
      }

      setValue('cover_image_url', url, { shouldDirty: true, shouldValidate: true });
      setValue('cover_drive_file_id', fileId || '', { shouldDirty: true, shouldValidate: true });
      onToast?.('อัปโหลดรูปปกสินค้าแล้ว', 'success');
    } catch (err) {
      const msg = sanitizeUserError(err, 'อัปโหลดรูปปกสินค้าไม่สำเร็จ กรุณาลองใหม่');
      setSubmitError(msg);
      onToast?.(msg, 'error');
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleRemoveCover = () => {
    if (watchedCoverUrl && newlyUploadedCoverIdsRef.current.has(watchedCoverUrl)) {
      deleteDriveMediaSilently(
        newlyUploadedCoverIdsRef.current.get(watchedCoverUrl),
        resolvedUploadUrl
      );
      newlyUploadedCoverIdsRef.current.delete(watchedCoverUrl);
    }
    setValue('cover_image_url', '', { shouldDirty: true, shouldValidate: true });
    setValue('cover_drive_file_id', '', { shouldDirty: true, shouldValidate: true });
  };

  const handlePickTutorial = (option) => {
    const t = option?.raw;
    if (!t) return;
    const itemType =
      t.item_type === 'material' || t.item_type === 'banknote' ? t.item_type : 'work';
    appendSubItem({
      id: makeProductUuid(),
      tutorial_id: t.id || null,
      name: t.title || '',
      item_type: itemType,
      quantity: 1,
      unit_label: t.unit_label || (itemType === 'banknote' ? 'ใบ' : 'ชิ้น'),
      unit_cost: itemType === 'banknote' ? 0 : Math.max(0, Number(t.default_unit_rate || 0)),
      expense_category: t.expense_category || 'ค่าอุปกรณ์',
      banknote_per_unit:
        t.banknote_per_unit !== undefined && t.banknote_per_unit !== null
          ? Number(t.banknote_per_unit)
          : null,
      note: ''
    });
    setTutorialPickerQuery('');
  };

  const handleAppendBlankSubItem = () => {
    appendSubItem({
      id: makeProductUuid(),
      tutorial_id: null,
      name: '',
      item_type: 'work',
      quantity: 1,
      unit_label: 'ชิ้น',
      unit_cost: 0,
      expense_category: 'ค่าอุปกรณ์',
      banknote_per_unit: null,
      note: ''
    });
  };

  const handleChangeSubItemType = (idx, nextType) => {
    setValue(`sub_items.${idx}.item_type`, nextType, { shouldDirty: true, shouldValidate: true });
    if (nextType === 'banknote') {
      setValue(`sub_items.${idx}.unit_cost`, 0, { shouldDirty: true, shouldValidate: true });
      const currentUnit = watchedSubItems?.[idx]?.unit_label;
      if (!currentUnit || currentUnit === 'ชิ้น') {
        setValue(`sub_items.${idx}.unit_label`, 'ใบ', { shouldDirty: true });
      }
    }
  };

  const onSubmit = async (values) => {
    setSubmitError('');

    const sanitizedSubItems = (Array.isArray(values.sub_items) ? values.sub_items : []).map(
      (item) => {
        const type =
          item?.item_type === 'material' || item?.item_type === 'banknote'
            ? item.item_type
            : 'work';
        return {
          ...item,
          id: item?.id || makeProductUuid(),
          item_type: type,
          unit_cost: type === 'banknote' ? 0 : Math.max(0, Number(item?.unit_cost || 0))
        };
      }
    );

    try {
      const saved = await saveProduct({
        ...values,
        sub_items: sanitizedSubItems,
        id: effectiveProductId,
        created_by:
          initialProduct?.created_by ||
          resolveCurrentStaffId(userProfile) ||
          userProfile?.email ||
          undefined
      });

      newlyUploadedCoverIdsRef.current.clear();
      onToast?.(
        isEditing ? 'บันทึกการแก้ไขสินค้าแล้ว' : 'เพิ่มสินค้าใหม่เรียบร้อยแล้ว',
        'success'
      );
      onSaved?.(saved);
      onClose?.();
    } catch (err) {
      const msg = sanitizeUserError(err, 'ไม่สามารถบันทึกสินค้าได้ กรุณาลองใหม่อีกครั้ง');
      setSubmitError(msg);
      onToast?.(msg, 'error');
    }
  };

  const footer = (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
        <span className="font-bold text-slate-900">
          ต้นทุนรวม {formatMoney(costBreakdown.totalCost)}
        </span>
        {costBreakdown.sellPrice > 0 && (
          <span
            className={`font-bold ${
              costBreakdown.estimatedProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            กำไรเบื้องต้น {formatMoney(costBreakdown.estimatedProfit)}
          </span>
        )}
      </div>

      <div className="flex items-center justify-end gap-2.5 shrink-0">
        <button
          type="button"
          onClick={requestClose}
          disabled={isSubmitting || isUploadingCover}
          className="min-h-11 px-4 sm:px-5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
        >
          ยกเลิก
        </button>
        <button
          type="submit"
          form={formId}
          disabled={isSubmitting || isUploadingCover}
          className="min-h-11 px-5 sm:px-6 rounded-xl bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
        >
          {isSubmitting ? (
            <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
          ) : (
            <Save aria-hidden="true" className="w-4 h-4" />
          )}
          {isEditing ? 'บันทึกการแก้ไข' : 'บันทึกสินค้า'}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <ModalShell
        isOpen={isOpen}
        onClose={handleModalClose}
        closeOnBackdrop={false}
        size="max-w-5xl"
        title={isEditing ? 'แก้ไขสินค้า / แพ็กเกจ' : 'เพิ่มสินค้า / แพ็กเกจใหม่'}
        subtitle="กำหนดข้อมูลสินค้า รูปปก และรายการย่อยประกอบสินค้าเพื่อดึงใช้งานในโปรเจกต์ได้ทันที"
        footer={footer}
      >
        <input
          ref={coverFileInputRef}
          type="file"
          accept="image/*"
          onChange={handleCoverFileSelected}
          className="hidden"
          disabled={isSubmitting || isUploadingCover}
        />

        <form id={formId} onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-800 text-xs sm:text-sm font-medium"
            >
              <AlertCircle aria-hidden="true" className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="flex-1">{submitError}</span>
              <button
                type="button"
                onClick={() => setSubmitError('')}
                aria-label="ปิดข้อความแจ้งเตือน"
                className="text-rose-500 hover:text-rose-800 p-0.5 cursor-pointer"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Section 1: Compact Basic Info + Side-by-Side Cover */}
          <section className="p-3.5 sm:p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
            <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <Package aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)]" />
              ข้อมูลสินค้า
            </h3>

            {/* Side-by-Side: Cover Photo (Left) + Core Fields 2-Col Grid (Right) */}
            <div className="flex flex-col sm:flex-row gap-3.5 items-start">
              {/* Compact Cover Upload Box */}
              <div className="w-full sm:w-44 shrink-0 space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">รูปปกสินค้า</label>
                {watchedCoverUrl ? (
                  <div className="space-y-1.5">
                    <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shadow-2xs group">
                      <button
                        type="button"
                        onClick={() =>
                          setViewerState({
                            src: watchedCoverUrl,
                            title: 'รูปปกสินค้า'
                          })
                        }
                        className="w-full h-full block cursor-pointer"
                        aria-label="ดูรูปปกสินค้าขนาดเต็ม"
                      >
                        <img
                          src={processImageUrl(watchedCoverUrl)}
                          alt="รูปปกสินค้า"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveCover}
                        disabled={isSubmitting || isUploadingCover}
                        aria-label="ลบรูปปกสินค้า"
                        title="ลบรูปปกสินค้า"
                        className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-rose-600/95 hover:bg-rose-700 text-white shadow-sm flex items-center justify-center cursor-pointer disabled:opacity-50"
                      >
                        <X aria-hidden="true" className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => coverFileInputRef.current?.click()}
                      disabled={isSubmitting || isUploadingCover}
                      className="w-full min-h-8 px-2.5 rounded-lg bg-white border border-slate-200 hover:border-[var(--theme-main)] hover:bg-[var(--theme-light)]/40 text-slate-700 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isUploadingCover ? (
                        <Loader2
                          aria-hidden="true"
                          className="w-3.5 h-3.5 animate-spin text-[var(--theme-main)]"
                        />
                      ) : (
                        <ImagePlus aria-hidden="true" className="w-3.5 h-3.5 text-[var(--theme-main)]" />
                      )}
                      {isUploadingCover ? 'กำลังอัปโหลด...' : 'เปลี่ยนรูปปก'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => coverFileInputRef.current?.click()}
                    disabled={isSubmitting || isUploadingCover}
                    className="w-full aspect-[4/3] rounded-xl bg-white border-2 border-dashed border-slate-200 hover:border-[var(--theme-main)] hover:bg-[var(--theme-light)]/30 text-slate-500 hover:text-[var(--theme-ink)] flex flex-col items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer px-2 text-center"
                  >
                    {isUploadingCover ? (
                      <Loader2
                        aria-hidden="true"
                        className="w-6 h-6 animate-spin text-[var(--theme-main)]"
                      />
                    ) : (
                      <ImagePlus aria-hidden="true" className="w-6 h-6 text-[var(--theme-main)]" />
                    )}
                    <span className="text-xs font-bold">
                      {isUploadingCover ? 'กำลังอัปโหลด...' : 'อัปโหลดรูปปก'}
                    </span>
                  </button>
                )}
                {errors.cover_image_url && (
                  <p className="text-[11px] text-rose-600 font-medium">
                    {errors.cover_image_url.message}
                  </p>
                )}
              </div>

              {/* Core Fields in Tidy 2-Column Grid */}
              <div className="flex-1 min-w-0 w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    ชื่อสินค้า <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    {...register('name')}
                    placeholder="เช่น Backdrop งานแฟนมีต, ช่อดอกไม้ธนบัตร 50 ใบ"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
                  />
                  {errors.name && (
                    <p className="text-xs text-rose-600 font-medium">{errors.name.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    รหัสสินค้า (ไม่บังคับ)
                  </label>
                  <input
                    type="text"
                    {...register('code')}
                    placeholder="เช่น BD-01"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
                  />
                  {errors.code && (
                    <p className="text-xs text-rose-600 font-medium">{errors.code.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-slate-700">หน่วยนับ</label>
                    <div className="flex items-center gap-1">
                      {UNIT_SUGGESTIONS.map((unit) => (
                        <button
                          key={unit}
                          type="button"
                          onClick={() =>
                            setValue('unit_label', unit, { shouldDirty: true, shouldValidate: true })
                          }
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                            watchedUnitLabel === unit
                              ? 'bg-[var(--theme-light)] border-[var(--theme-main)]/40 text-[var(--theme-ink)]'
                              : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-100'
                          }`}
                        >
                          {unit}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    {...register('unit_label')}
                    placeholder="ชุด / ชิ้น / ช่อ / โครง"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
                  />
                  {errors.unit_label && (
                    <p className="text-xs text-rose-600 font-medium">{errors.unit_label.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    ราคาขายมาตรฐาน (฿ / {watchedUnitLabel || 'ชุด'}, ไม่บังคับ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    {...register('default_sell_price')}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
                  />
                  {errors.default_sell_price && (
                    <p className="text-xs text-rose-600 font-medium">
                      {errors.default_sell_price.message}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Compact 1-Row Category Pills + Input */}
            <div className="space-y-1 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-slate-700 mr-1">หมวดหมู่:</span>
                {CATEGORY_SUGGESTIONS.map((cat) => {
                  const active = watchedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setValue('category', cat, { shouldDirty: true, shouldValidate: true })
                      }
                      className={`min-h-8 px-2.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--theme-main)] border-[var(--theme-main)] text-[var(--theme-on-main)]'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
                <input
                  type="text"
                  {...register('category')}
                  placeholder="หรือพิมพ์หมวดหมู่เอง..."
                  aria-label="หมวดหมู่สินค้า"
                  className="h-8 px-3 rounded-full bg-white border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)] flex-1 min-w-[140px]"
                />
              </div>
              {errors.category && (
                <p className="text-xs text-rose-600 font-medium">{errors.category.message}</p>
              )}
            </div>

            {/* Compact 1-Row Description */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
              <label className="text-xs font-bold text-slate-700 shrink-0">
                คำอธิบายเพิ่มเติม:
              </label>
              <input
                type="text"
                {...register('description')}
                placeholder="รายละเอียดขนาด โทนสี หรือหมายเหตุประกอบการผลิต..."
                className="flex-1 h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
              />
            </div>
            {errors.description && (
              <p className="text-xs text-rose-600 font-medium">{errors.description.message}</p>
            )}
          </section>

          {/* Section 2: Sub-items Builder */}
          <section className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/80 space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <Layers aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)]" />
                รายการย่อยประกอบสินค้า ({subItemFields.length})
              </h3>
              <button
                type="button"
                onClick={handleAppendBlankSubItem}
                disabled={isSubmitting}
                className="min-h-9 px-3.5 rounded-xl bg-slate-50 border border-slate-200/90 hover:border-[var(--theme-main)] text-[var(--theme-ink)] hover:bg-[var(--theme-light)]/50 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus aria-hidden="true" className="w-4 h-4" />
                เพิ่มรายการย่อยเอง
              </button>
            </div>

            {/* Quick pick from existing tutorials + 1-Click Quick-Add Chips */}
            <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-2.5">
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-600">
                  ดึงจากคลังรายการย่อย / วิธีทำ (เลือกเพื่อเพิ่มลงรายการทันที)
                </label>
                <DbCombobox
                  value={tutorialPickerQuery}
                  onChange={setTutorialPickerQuery}
                  onSelectOption={handlePickTutorial}
                  options={tutorialComboboxOptions}
                  leftIcon={Search}
                  placeholder="ค้นหารายการย่อย / วิธีทำที่มีอยู่แล้ว..."
                  emptyText="ไม่พบรายการย่อยที่ค้นหา (กด '+ เพิ่มรายการย่อยเอง' ได้)"
                  disabled={isSubmitting}
                />
              </div>

              {quickAddTutorials.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span className="text-[11px] font-bold text-slate-500 mr-0.5">เพิ่มด่วน:</span>
                  {quickAddTutorials.map((t) => {
                    const tType =
                      t.item_type === 'material' || t.item_type === 'banknote'
                        ? t.item_type
                        : 'work';
                    const dotColor =
                      tType === 'material'
                        ? 'bg-rose-500'
                        : tType === 'banknote'
                          ? 'bg-amber-500'
                          : 'bg-indigo-500';
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handlePickTutorial({ raw: t })}
                        className="min-h-8 px-2.5 py-1 rounded-full bg-white hover:bg-[var(--theme-light)]/60 border border-slate-200/90 hover:border-[var(--theme-main)]/60 text-slate-700 hover:text-[var(--theme-ink)] text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Plus aria-hidden="true" className="w-3 h-3 text-[var(--theme-main)] shrink-0" />
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                        <span className="truncate max-w-[180px]">{t.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {subItemFields.length === 0 ? (
              <div className="p-6 rounded-2xl bg-slate-50/50 border border-dashed border-slate-200 text-center space-y-2">
                <p className="text-xs sm:text-sm font-semibold text-slate-600">
                  ยังไม่มีรายการย่อยในสินค้านี้
                </p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  เลือกจากคลังวิธีทำด้านบน หรือกด &ldquo;+ เพิ่มรายการย่อยเอง&rdquo; เพื่อระบุชิ้นส่วน วัสดุ หรือธนบัตรที่ต้องใช้
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {subItemFields.map((field, idx) => {
                  const row = watchedSubItems?.[idx] || field;
                  const itemType =
                    row?.item_type === 'material' || row?.item_type === 'banknote'
                      ? row.item_type
                      : 'work';
                  const isBanknote = itemType === 'banknote';
                  const isMaterial = itemType === 'material';
                  const hasTutorial = Boolean(row?.tutorial_id);
                  const rowQty = Math.max(0, Number(row?.quantity || 0));
                  const rowUnitCost = isBanknote ? 0 : Math.max(0, Number(row?.unit_cost || 0));
                  const rowTotal = Math.round(rowQty * rowUnitCost * 100) / 100;
                  const rowErrors = errors.sub_items?.[idx];

                  return (
                    <div
                      key={field.id}
                      className="p-2.5 sm:p-3 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2"
                    >
                      {/* Line 1: Index + Type Pill + Optional Tutorial/Material Category + Subtotal + Reorder/Delete */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <span className="w-5.5 h-5.5 rounded-full bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>

                          {/* 3-option segmented type pill */}
                          <div className="inline-flex items-center p-0.5 rounded-lg bg-white border border-slate-200/90">
                            {ITEM_TYPE_OPTIONS.map((opt) => {
                              const active = itemType === opt.key;
                              return (
                                <button
                                  key={opt.key}
                                  type="button"
                                  onClick={() => handleChangeSubItemType(idx, opt.key)}
                                  className={`h-7 px-2 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                    active
                                      ? opt.key === 'work'
                                        ? 'bg-indigo-600 text-white shadow-2xs'
                                        : opt.key === 'material'
                                          ? 'bg-rose-600 text-white shadow-2xs'
                                          : 'bg-amber-500 text-white shadow-2xs'
                                      : 'text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>

                          {hasTutorial && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                              <BookOpen aria-hidden="true" className="w-3 h-3" />
                              มีวิธีทำ
                            </span>
                          )}

                          {isMaterial && (
                            <div className="inline-flex items-center gap-1 flex-wrap">
                              <input
                                type="text"
                                {...register(`sub_items.${idx}.expense_category`)}
                                placeholder="หมวดรายจ่าย..."
                                aria-label="หมวดหมู่รายจ่าย"
                                className="h-7 px-2 rounded-lg bg-white border border-rose-200/80 text-[11px] text-slate-800 w-28 focus:outline-none focus:border-rose-500"
                              />
                              <div className="hidden sm:inline-flex items-center gap-1">
                                {EXPENSE_CATEGORY_SUGGESTIONS.slice(0, 3).map((cat) => (
                                  <button
                                    key={cat}
                                    type="button"
                                    onClick={() =>
                                      setValue(`sub_items.${idx}.expense_category`, cat, {
                                        shouldDirty: true
                                      })
                                    }
                                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer transition-colors ${
                                      row?.expense_category === cat
                                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                                        : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-100'
                                    }`}
                                  >
                                    {cat}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                          {isBanknote ? (
                            <span className="text-[11px] font-bold text-amber-700 tabular-nums mr-1">
                              {Math.round(rowQty).toLocaleString('th-TH')} {row?.unit_label || 'ใบ'}
                            </span>
                          ) : (
                            <span className="text-xs font-extrabold text-slate-800 tabular-nums mr-1">
                              {formatMoney(rowTotal)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => swapSubItems(idx, idx - 1)}
                            disabled={isSubmitting || idx === 0}
                            title="เลื่อนขึ้น"
                            aria-label="เลื่อนรายการขึ้น"
                            className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <ChevronUp aria-hidden="true" className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => swapSubItems(idx, idx + 1)}
                            disabled={isSubmitting || idx === subItemFields.length - 1}
                            title="เลื่อนลง"
                            aria-label="เลื่อนรายการลง"
                            className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <ChevronDown aria-hidden="true" className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeSubItem(idx)}
                            disabled={isSubmitting}
                            title="ลบรายการย่อยนี้"
                            aria-label="ลบรายการย่อยนี้"
                            className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200/80 text-rose-600 hover:bg-rose-100 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Line 2: Tight 12-col Name + Qty + Unit + Unit Cost */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-start">
                        <div className="lg:col-span-5">
                          <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                            ชื่อรายการย่อย <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            {...register(`sub_items.${idx}.name`)}
                            placeholder={
                              isBanknote
                                ? 'เช่น ธนบัตร 100 บาท'
                                : isMaterial
                                  ? 'เช่น ดอกไม้สด, พื้นพรม, สร้อยไข่มุก'
                                  : 'เช่น พับดอกกุหลาบ, ชิ้นด้านซ้าย, popup 4 ชิ้น'
                            }
                            className="w-full h-9 px-2.5 rounded-lg bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
                          />
                          {rowErrors?.name && (
                            <p className="text-[11px] text-rose-600 font-medium mt-0.5">
                              {rowErrors.name.message}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 lg:col-span-4 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              {isBanknote ? 'จำนวน (ใบ/ชุด)' : 'จำนวน'}
                            </label>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              inputMode="decimal"
                              {...register(`sub_items.${idx}.quantity`)}
                              className="w-full h-9 px-2.5 rounded-lg bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 tabular-nums focus:outline-none focus:border-[var(--theme-main)]"
                            />
                            {rowErrors?.quantity && (
                              <p className="text-[11px] text-rose-600 font-medium mt-0.5">
                                {rowErrors.quantity.message}
                              </p>
                            )}
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              หน่วย
                            </label>
                            <input
                              type="text"
                              {...register(`sub_items.${idx}.unit_label`)}
                              placeholder={isBanknote ? 'ใบ' : 'ชิ้น'}
                              className="w-full h-9 px-2.5 rounded-lg bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-[var(--theme-main)]"
                            />
                          </div>
                        </div>

                        <div className="lg:col-span-3">
                          {isBanknote ? (
                            <div className="lg:pt-[18px]">
                              <input type="hidden" {...register(`sub_items.${idx}.unit_cost`)} value={0} />
                              <div className="h-9 px-2.5 rounded-lg bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-bold flex items-center gap-1.5">
                                <Banknote aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">ไม่นับเป็นต้นทุน</span>
                              </div>
                            </div>
                          ) : (
                            <>
                              <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                {isMaterial ? 'ต้นทุน/หน่วย (฿)' : 'ค่าแรง/หน่วย (฿)'}
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                inputMode="decimal"
                                {...register(`sub_items.${idx}.unit_cost`)}
                                className="w-full h-9 px-2.5 rounded-lg bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 tabular-nums focus:outline-none focus:border-[var(--theme-main)]"
                              />
                              {rowErrors?.unit_cost && (
                                <p className="text-[11px] text-rose-600 font-medium mt-0.5">
                                  {rowErrors.unit_cost.message}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Bottom Quick Append Button */}
                <button
                  type="button"
                  onClick={handleAppendBlankSubItem}
                  disabled={isSubmitting}
                  className="w-full min-h-10 px-4 rounded-xl bg-slate-50/70 hover:bg-[var(--theme-light)]/40 border border-dashed border-slate-300 hover:border-[var(--theme-main)] text-slate-600 hover:text-[var(--theme-ink)] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Plus aria-hidden="true" className="w-4 h-4" />
                  เพิ่มรายการย่อยเอง
                </button>
              </div>
            )}

            {/* Live Cost Summary Strip */}
            <div className="p-3.5 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-indigo-200">
                  <Wrench aria-hidden="true" className="w-3.5 h-3.5" />
                  งานผลิต/ค่าแรง: <strong className="text-white">{formatMoney(costBreakdown.workCost)}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 text-rose-200">
                  <Coins aria-hidden="true" className="w-3.5 h-3.5" />
                  ค่าวัสดุ: <strong className="text-white">{formatMoney(costBreakdown.materialCost)}</strong>
                </span>
                {costBreakdown.totalBanknoteCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <Banknote aria-hidden="true" className="w-3.5 h-3.5" />
                    ธนบัตร: <strong>{costBreakdown.totalBanknoteCount.toLocaleString('th-TH')} ใบ</strong>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 text-xs sm:text-sm tabular-nums">
                <span>
                  ต้นทุนรวม:{' '}
                  <strong className="text-base font-black text-white">
                    {formatMoney(costBreakdown.totalCost)}
                  </strong>
                </span>
                {costBreakdown.sellPrice > 0 && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      costBreakdown.estimatedProfit >= 0
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                        : 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                    }`}
                  >
                    กำไรเบื้องต้น {formatMoney(costBreakdown.estimatedProfit)}
                  </span>
                )}
              </div>
            </div>
          </section>
        </form>
      </ModalShell>

      {closeConfirmDialog}

      {viewerState && (
        <ImageViewer
          src={viewerState.src}
          title={viewerState.title}
          onClose={() => setViewerState(null)}
        />
      )}
    </>
  );
}
