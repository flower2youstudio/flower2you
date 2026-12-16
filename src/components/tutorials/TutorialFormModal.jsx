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
  ListOrdered,
  Film,
  FileText
} from 'lucide-react';
import ModalShell from '../common/ModalShell.jsx';
import ImageViewer from '../common/ImageViewer.jsx';
import TutorialMediaUploader from './TutorialMediaUploader.jsx';
import { useModalCloseGuard } from '../../hooks/useModalCloseGuard.jsx';
import { tutorialFormSchema } from '../../schemas/workHubSchema.js';
import { saveTutorial } from '../../services/tutorialService.js';
import {
  uploadTutorialImageToDrive,
  deleteDriveMediaSilently
} from '../../utils/tutorialMedia.js';
import { processImageUrl } from '../../utils/formatters';
import { sanitizeUserError } from '../../utils/sanitizeUserError.js';

const CATEGORY_SUGGESTIONS = [
  'พับธนบัตร',
  'จัดดอกไม้',
  'ทำโครงฉาก',
  'ประกอบช่อ',
  'ทั่วไป'
];

const UNIT_SUGGESTIONS = ['ชิ้น', 'ช่อ', 'ดอก', 'พวง', 'ชุด'];

const SUB_ITEM_TYPE_OPTIONS = [
  { key: 'work', label: 'งานผลิต / มีวิธีทำ' },
  { key: 'material', label: 'ค่าวัสดุ / รายจ่าย' },
  { key: 'banknote', label: 'ธนบัตร' }
];

const EXPENSE_CATEGORY_SUGGESTIONS = [
  'ค่าอุปกรณ์',
  'ค่าดอกไม้',
  'ค่าโครงสร้าง',
  'ค่าขนส่ง',
  'อื่นๆ'
];

function makeTutorialUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function buildDefaultValues(tutorial) {
  if (!tutorial) {
    return {
      code: '',
      title: '',
      category: 'พับธนบัตร',
      item_type: 'work',
      expense_category: 'ค่าอุปกรณ์',
      unit_label: 'ชิ้น',
      default_unit_rate: 0,
      banknote_per_unit: '',
      material_note: '',
      description: '',
      steps: [],
      media_items: [],
      is_active: true
    };
  }

  const normalizedItemType =
    tutorial.item_type === 'material' || tutorial.item_type === 'banknote'
      ? tutorial.item_type
      : 'work';

  return {
    code: tutorial.code || '',
    title: tutorial.title || '',
    category: tutorial.category || 'ทั่วไป',
    item_type: normalizedItemType,
    expense_category: tutorial.expense_category || 'ค่าอุปกรณ์',
    unit_label: tutorial.unit_label || 'ชิ้น',
    default_unit_rate:
      tutorial.default_unit_rate !== undefined && tutorial.default_unit_rate !== null
        ? Number(tutorial.default_unit_rate)
        : 0,
    banknote_per_unit:
      tutorial.banknote_per_unit !== undefined && tutorial.banknote_per_unit !== null
        ? String(tutorial.banknote_per_unit)
        : '',
    material_note: tutorial.material_note || '',
    description: tutorial.description || '',
    steps: Array.isArray(tutorial.steps)
      ? tutorial.steps.map((step, idx) => ({
          order: Number(step?.order) || idx + 1,
          title: step?.title || '',
          detail: step?.detail || '',
          image_url: step?.image_url || ''
        }))
      : [],
    media_items: Array.isArray(tutorial.media_items)
      ? tutorial.media_items.map((item, idx) => ({
          id: item?.id || `media_${idx}`,
          type: item?.type || 'image',
          url: item?.url || '',
          drive_file_id: item?.drive_file_id || '',
          title: item?.title || '',
          thumbnail_url: item?.thumbnail_url || ''
        }))
      : [],
    is_active: tutorial.is_active !== false
  };
}

export default function TutorialFormModal({
  isOpen,
  onClose,
  initialTutorial = null,
  userProfile = null,
  driveFolderId = '',
  driveUploadUrl = '',
  onSaved = null,
  onToast = null
}) {
  const formId = useId();
  const isEditing = Boolean(initialTutorial?.id);

  const [draftTutorialId, setDraftTutorialId] = useState(
    () => initialTutorial?.id || makeTutorialUuid()
  );
  const [submitError, setSubmitError] = useState('');
  const [uploadingStepIdx, setUploadingStepIdx] = useState(null);
  const [stepViewerState, setStepViewerState] = useState(null);
  const [showOptionalSopMedia, setShowOptionalSopMedia] = useState(false);

  const stepFileInputRef = useRef(null);
  const pendingStepIdxRef = useRef(null);
  const newlyUploadedStepIdsRef = useRef(new Map()); // url -> fileId

  const resolvedUploadUrl = driveUploadUrl || import.meta.env.VITE_GOOGLE_APPS_SCRIPT_URL || '';

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isDirty, isSubmitting }
  } = useForm({
    resolver: zodResolver(tutorialFormSchema),
    defaultValues: buildDefaultValues(initialTutorial)
  });

  const {
    fields: stepFields,
    append: appendStep,
    remove: removeStep,
    swap: swapSteps
  } = useFieldArray({
    control,
    name: 'steps'
  });

  const watchedCategory = useWatch({ control, name: 'category' });
  const watchedItemType = useWatch({ control, name: 'item_type' }) || 'work';
  const watchedExpenseCategory = useWatch({ control, name: 'expense_category' });
  const watchedUnitLabel = useWatch({ control, name: 'unit_label' });
  const watchedSteps = useWatch({ control, name: 'steps' });
  const watchedMediaItems = useWatch({ control, name: 'media_items' });

  const effectiveTutorialId = initialTutorial?.id || draftTutorialId;

  const mediaItems = useMemo(
    () => (Array.isArray(watchedMediaItems) ? watchedMediaItems : []),
    [watchedMediaItems]
  );

  const isWorkType = watchedItemType === 'work';
  const isSopMediaExpanded = isWorkType || showOptionalSopMedia;

  useEffect(() => {
    if (isOpen) {
      reset(buildDefaultValues(initialTutorial));
      setDraftTutorialId(initialTutorial?.id || makeTutorialUuid());
      setShowOptionalSopMedia(false);
      newlyUploadedStepIdsRef.current.clear();
    }
  }, [isOpen, initialTutorial, reset]);

  const { requestClose, isConfirmOpen, closeConfirmDialog } = useModalCloseGuard({
    isOpen,
    onClose,
    shouldConfirm: true,
    dirty: isDirty,
    disabled: isSubmitting || uploadingStepIdx !== null,
    listenEscape: false
  });

  const handleModalClose = () => {
    if (isConfirmOpen || stepViewerState) return;
    requestClose();
  };

  const handleTriggerStepPhoto = (index) => {
    pendingStepIdxRef.current = index;
    stepFileInputRef.current?.click();
  };

  const handleStepPhotoSelected = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const targetIdx = pendingStepIdxRef.current;
    pendingStepIdxRef.current = null;

    if (!file || targetIdx === null || targetIdx === undefined) return;

    setUploadingStepIdx(targetIdx);
    setSubmitError('');

    try {
      const { url, fileId } = await uploadTutorialImageToDrive(
        file,
        driveFolderId,
        resolvedUploadUrl,
        'TUT',
        {
          entityId: effectiveTutorialId,
          part: `step${targetIdx + 1}`,
          itemId: makeTutorialUuid().slice(0, 8)
        }
      );

      const previousUrl = watchedSteps?.[targetIdx]?.image_url;
      if (previousUrl && newlyUploadedStepIdsRef.current.has(previousUrl)) {
        deleteDriveMediaSilently(newlyUploadedStepIdsRef.current.get(previousUrl), resolvedUploadUrl);
        newlyUploadedStepIdsRef.current.delete(previousUrl);
      }

      if (fileId) {
        newlyUploadedStepIdsRef.current.set(url, fileId);
      }

      setValue(`steps.${targetIdx}.image_url`, url, {
        shouldDirty: true,
        shouldValidate: true
      });
      onToast?.('อัปโหลดรูปประกอบขั้นตอนแล้ว', 'success');
    } catch (err) {
      const msg = sanitizeUserError(err, 'อัปโหลดรูปภาพขั้นตอนไม่สำเร็จ กรุณาลองใหม่');
      setSubmitError(msg);
      onToast?.(msg, 'error');
    } finally {
      setUploadingStepIdx(null);
    }
  };

  const handleRemoveStepPhoto = (index) => {
    const currentUrl = watchedSteps?.[index]?.image_url;
    if (currentUrl && newlyUploadedStepIdsRef.current.has(currentUrl)) {
      deleteDriveMediaSilently(newlyUploadedStepIdsRef.current.get(currentUrl), resolvedUploadUrl);
      newlyUploadedStepIdsRef.current.delete(currentUrl);
    }
    setValue(`steps.${index}.image_url`, '', { shouldDirty: true, shouldValidate: true });
  };

  const handleRemoveStepRow = (index) => {
    const currentUrl = watchedSteps?.[index]?.image_url;
    if (currentUrl && newlyUploadedStepIdsRef.current.has(currentUrl)) {
      deleteDriveMediaSilently(newlyUploadedStepIdsRef.current.get(currentUrl), resolvedUploadUrl);
      newlyUploadedStepIdsRef.current.delete(currentUrl);
    }
    removeStep(index);
  };

  const onSubmit = async (values) => {
    setSubmitError('');

    const cleanedSteps = (Array.isArray(values.steps) ? values.steps : [])
      .filter((s) => s?.title?.trim() || s?.detail?.trim() || s?.image_url?.trim())
      .map((s, idx) => ({
        order: idx + 1,
        title: (s.title || '').trim(),
        detail: (s.detail || '').trim(),
        image_url: (s.image_url || '').trim()
      }));

    try {
      const saved = await saveTutorial({
        ...values,
        steps: cleanedSteps,
        id: effectiveTutorialId,
        created_by:
          initialTutorial?.created_by ||
          userProfile?.id ||
          userProfile?.email ||
          undefined
      });

      newlyUploadedStepIdsRef.current.clear();
      onToast?.(
        isEditing ? 'บันทึกการแก้ไขรายการย่อย / วิธีทำแล้ว' : 'เพิ่มรายการย่อย / วิธีทำเรียบร้อยแล้ว',
        'success'
      );
      onSaved?.(saved);
      onClose?.();
    } catch (err) {
      const msg = sanitizeUserError(err, 'ไม่สามารถบันทึกรายการย่อย / วิธีทำได้ กรุณาลองใหม่อีกครั้ง');
      setSubmitError(msg);
      onToast?.(msg, 'error');
    }
  };

  const footer = (
    <div className="flex items-center justify-end gap-2.5">
      <button
        type="button"
        onClick={requestClose}
        disabled={isSubmitting || uploadingStepIdx !== null}
        className="min-h-11 px-4 sm:px-5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
      >
        ยกเลิก
      </button>
      <button
        type="submit"
        form={formId}
        disabled={isSubmitting || uploadingStepIdx !== null}
        className="min-h-11 px-5 sm:px-6 rounded-xl bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
      >
        {isSubmitting ? (
          <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
        ) : (
          <Save aria-hidden="true" className="w-4 h-4" />
        )}
        {isEditing ? 'บันทึกการแก้ไข' : 'บันทึกรายการย่อย'}
      </button>
    </div>
  );

  return (
    <>
      <ModalShell
        isOpen={isOpen}
        onClose={handleModalClose}
        closeOnBackdrop={false}
        size="max-w-4xl"
        title={isEditing ? 'แก้ไขรายการย่อย / วิธีทำ' : 'เพิ่มรายการย่อย / วิธีทำใหม่'}
        subtitle="ระบุประเภท รายละเอียด ต้นทุน/ค่าแรง ขั้นตอนการทำงาน และสื่อประกอบสำหรับนำไปใช้ในสินค้าและงานมอบหมาย"
        footer={footer}
      >
        <input
          ref={stepFileInputRef}
          type="file"
          accept="image/*"
          onChange={handleStepPhotoSelected}
          className="hidden"
          disabled={isSubmitting || uploadingStepIdx !== null}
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

          {/* Section 1: Basic Info */}
          <section className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-4">
            <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <FileText aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)]" />
              ข้อมูลหลัก
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  ชื่อรายการย่อย / วิธีทำ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  {...register('title')}
                  placeholder="เช่น พับดอกกุหลาบธนบัตร 10 ใบ, พื้นพรม, ชิ้นด้านซ้าย"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
                />
                {errors.title && (
                  <p className="text-xs text-rose-600 font-medium">{errors.title.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  รหัสรายการ (ไม่บังคับ)
                </label>
                <input
                  type="text"
                  {...register('code')}
                  placeholder="เช่น ROSE-10"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
                />
                {errors.code && (
                  <p className="text-xs text-rose-600 font-medium">{errors.code.message}</p>
                )}
              </div>
            </div>

            {/* Item Type Segmented Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">ประเภทรายการย่อย</label>
              <div className="inline-flex flex-wrap items-center p-1 rounded-2xl bg-white border border-slate-200/90 gap-1">
                {SUB_ITEM_TYPE_OPTIONS.map((opt) => {
                  const active = watchedItemType === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setValue('item_type', opt.key, { shouldDirty: true, shouldValidate: true });
                        if (opt.key === 'banknote') {
                          setValue('default_unit_rate', 0, { shouldDirty: true });
                        }
                      }}
                      className={`min-h-9 px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? opt.key === 'work'
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : opt.key === 'material'
                              ? 'bg-rose-600 text-white shadow-xs'
                              : 'bg-amber-500 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {watchedItemType === 'banknote' && (
                <p className="text-[11px] font-semibold text-amber-700">
                  รายการประเภทธนบัตรจะแสดงแยกต่างหากและไม่ถูกหักเป็นต้นทุน/กำไรของโปรเจกต์
                </p>
              )}
            </div>

            {/* Material default expense category */}
            {watchedItemType === 'material' && (
              <div className="space-y-2 p-3 rounded-xl bg-rose-50/50 border border-rose-200/70">
                <label className="block text-xs font-bold text-rose-900">
                  หมวดหมู่ค่าใช้จ่ายเริ่มต้น
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {EXPENSE_CATEGORY_SUGGESTIONS.map((cat) => {
                    const active = watchedExpenseCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          setValue('expense_category', cat, {
                            shouldDirty: true,
                            shouldValidate: true
                          })
                        }
                        className={`min-h-8 px-3 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : 'bg-white border-rose-200/80 text-rose-700 hover:bg-rose-100/70'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  {...register('expense_category')}
                  placeholder="เช่น ค่าอุปกรณ์, ค่าดอกไม้"
                  className="w-full h-10 px-3.5 rounded-xl bg-white border border-rose-200/80 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-rose-500"
                />
                {errors.expense_category && (
                  <p className="text-xs text-rose-600 font-medium">
                    {errors.expense_category.message}
                  </p>
                )}
              </div>
            )}

            {/* Category + Quick Suggestions */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">หมวดหมู่</label>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_SUGGESTIONS.map((cat) => {
                  const active = watchedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setValue('category', cat, { shouldDirty: true, shouldValidate: true })
                      }
                      className={`min-h-9 px-3 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--theme-main)] border-[var(--theme-main)] text-[var(--theme-on-main)]'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                {...register('category')}
                placeholder="หรือพิมพ์หมวดหมู่เอง..."
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
              />
              {errors.category && (
                <p className="text-xs text-rose-600 font-medium">{errors.category.message}</p>
              )}
            </div>

            {/* Unit, Rate, Banknote per unit */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">หน่วยนับ</label>
                <input
                  type="text"
                  {...register('unit_label')}
                  placeholder="ชิ้น / ช่อ / ดอก"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
                />
                <div className="flex flex-wrap gap-1">
                  {UNIT_SUGGESTIONS.map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() =>
                        setValue('unit_label', unit, { shouldDirty: true, shouldValidate: true })
                      }
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                        watchedUnitLabel === unit
                          ? 'bg-[var(--theme-light)] border-[var(--theme-main)]/40 text-[var(--theme-ink)]'
                          : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-100'
                      }`}
                    >
                      {unit}
                    </button>
                  ))}
                </div>
                {errors.unit_label && (
                  <p className="text-xs text-rose-600 font-medium">{errors.unit_label.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  {watchedItemType === 'material'
                    ? `ต้นทุนวัสดุมาตรฐาน (บาท / ${watchedUnitLabel || 'หน่วย'})`
                    : `ค่าตอบแทนมาตรฐาน (บาท / ${watchedUnitLabel || 'หน่วย'})`}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  disabled={watchedItemType === 'banknote'}
                  {...register('default_unit_rate')}
                  placeholder="0"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)] disabled:bg-slate-100 disabled:text-slate-400"
                />
                {errors.default_unit_rate && (
                  <p className="text-xs text-rose-600 font-medium">
                    {errors.default_unit_rate.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  จำนวนธนบัตรต่อหน่วย (ใบ)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  {...register('banknote_per_unit')}
                  placeholder="เว้นว่างหากไม่ใช้ธนบัตร"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
                />
                {errors.banknote_per_unit && (
                  <p className="text-xs text-rose-600 font-medium">
                    {errors.banknote_per_unit.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                วัสดุ / อุปกรณ์ที่ต้องใช้ (ไม่บังคับ)
              </label>
              <input
                type="text"
                {...register('material_note')}
                placeholder="เช่น ซองแก้วเบอร์ 3, ลวดก้านเขียว, เทปพันก้านสีเขียว"
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
              />
              {errors.material_note && (
                <p className="text-xs text-rose-600 font-medium">{errors.material_note.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                คำอธิบายภาพรวม / ข้อควรระวัง
              </label>
              <textarea
                rows={3}
                {...register('description')}
                placeholder="อธิบายจุดสำคัญ ขนาดมาตรฐาน หรือข้อควรระวังในการทำงาน..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)] resize-y"
              />
              {errors.description && (
                <p className="text-xs text-rose-600 font-medium">{errors.description.message}</p>
              )}
            </div>
          </section>

          {/* Optional Toggle for Steps & Media when item_type !== 'work' */}
          {!isWorkType && (
            <button
              type="button"
              onClick={() => setShowOptionalSopMedia((v) => !v)}
              aria-expanded={showOptionalSopMedia}
              className="w-full min-h-11 px-4 py-2.5 rounded-2xl bg-slate-50/80 hover:bg-slate-100/80 border border-dashed border-slate-300 text-slate-700 text-xs sm:text-sm font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Film aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)] shrink-0" />
                <span className="truncate">
                  เพิ่มขั้นตอน / รูปตัวอย่างประกอบ (ไม่บังคับ)
                </span>
                {(mediaItems.length > 0 || stepFields.length > 0) && (
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-600 tabular-nums shrink-0">
                    {mediaItems.length} สื่อ · {stepFields.length} ขั้นตอน
                  </span>
                )}
              </span>
              {showOptionalSopMedia ? (
                <ChevronUp aria-hidden="true" className="w-4 h-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronDown aria-hidden="true" className="w-4 h-4 text-slate-500 shrink-0" />
              )}
            </button>
          )}

          {isSopMediaExpanded && (
            <>
              {/* Section 2: Mixed Media Uploader */}
              <section className="p-4 rounded-2xl bg-white border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
                    <Film aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)]" />
                    สื่อประกอบ (รูปภาพ / วิดีโอ)
                  </h3>
                  <span className="text-xs font-semibold text-slate-400">
                    {mediaItems.length} รายการ
                  </span>
                </div>

                <TutorialMediaUploader
                  mediaItems={mediaItems}
                  onChange={(nextItems) =>
                    setValue('media_items', nextItems, { shouldDirty: true, shouldValidate: true })
                  }
                  tutorialId={effectiveTutorialId}
                  driveFolderId={driveFolderId}
                  driveUploadUrl={resolvedUploadUrl}
                  onToast={onToast}
                  disabled={isSubmitting}
                />
              </section>

              {/* Section 3: Steps Builder */}
              <section className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <ListOrdered aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)]" />
                ขั้นตอนการทำงาน ({stepFields.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  appendStep({
                    order: stepFields.length + 1,
                    title: '',
                    detail: '',
                    image_url: ''
                  })
                }
                disabled={isSubmitting}
                className="min-h-10 px-3.5 rounded-xl bg-white border border-slate-200/80 hover:border-[var(--theme-main)] text-[var(--theme-ink)] hover:bg-[var(--theme-light)]/50 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus aria-hidden="true" className="w-4 h-4" />
                เพิ่มขั้นตอน
              </button>
            </div>

            {stepFields.length === 0 ? (
              <div className="p-5 rounded-2xl bg-white border border-dashed border-slate-200 text-center space-y-2">
                <p className="text-xs sm:text-sm font-semibold text-slate-600">
                  ยังไม่มีขั้นตอนแบบทีละข้อ
                </p>
                <p className="text-xs text-slate-400">
                  เพิ่มขั้นตอนทีละข้อพร้อมรูปประกอบได้ เพื่อให้ทีมงานทำตามได้ง่าย
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {stepFields.map((field, idx) => {
                  const stepImgUrl = watchedSteps?.[idx]?.image_url || '';
                  const isUploadingThisStep = uploadingStepIdx === idx;

                  return (
                    <div
                      key={field.id}
                      className="p-3.5 rounded-2xl bg-white border border-slate-200/80 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                          <span className="w-6 h-6 rounded-full bg-[var(--theme-main)] text-[var(--theme-on-main)] text-xs font-black flex items-center justify-center">
                            {idx + 1}
                          </span>
                          ขั้นตอนที่ {idx + 1}
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => swapSteps(idx, idx - 1)}
                            disabled={isSubmitting || idx === 0}
                            title="เลื่อนขึ้น"
                            aria-label="เลื่อนขั้นตอนขึ้น"
                            className="min-w-9 min-h-9 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <ChevronUp aria-hidden="true" className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => swapSteps(idx, idx + 1)}
                            disabled={isSubmitting || idx === stepFields.length - 1}
                            title="เลื่อนลง"
                            aria-label="เลื่อนขั้นตอนลง"
                            className="min-w-9 min-h-9 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <ChevronDown aria-hidden="true" className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveStepRow(idx)}
                            disabled={isSubmitting}
                            title="ลบขั้นตอนนี้"
                            aria-label="ลบขั้นตอนนี้"
                            className="min-w-9 min-h-9 rounded-lg bg-rose-50 border border-rose-200/80 text-rose-600 hover:bg-rose-100 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 aria-hidden="true" className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        {...register(`steps.${idx}.title`)}
                        placeholder={`หัวข้อขั้นตอนที่ ${idx + 1} (เช่น พับกลีบชั้นนอก)`}
                        className="w-full h-11 px-3.5 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[var(--theme-main)]"
                      />

                      <textarea
                        rows={2}
                        {...register(`steps.${idx}.detail`)}
                        placeholder="รายละเอียดการทำในขั้นตอนนี้..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[var(--theme-main)] resize-y"
                      />

                      {/* Optional Step Photo */}
                      <div className="flex items-center gap-3 flex-wrap pt-0.5">
                        {stepImgUrl ? (
                          <div className="relative inline-block">
                            <button
                              type="button"
                              onClick={() =>
                                setStepViewerState({
                                  src: stepImgUrl,
                                  title: `รูปประกอบขั้นตอนที่ ${idx + 1}`
                                })
                              }
                              className="w-24 h-20 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 block cursor-pointer"
                            >
                              <img
                                src={processImageUrl(stepImgUrl)}
                                alt={`รูปประกอบขั้นตอนที่ ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover hover:scale-105 transition-transform"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveStepPhoto(idx)}
                              aria-label="ลบรูปขั้นตอน"
                              className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-rose-600 hover:bg-rose-700 text-white shadow-sm flex items-center justify-center cursor-pointer"
                            >
                              <X aria-hidden="true" className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => handleTriggerStepPhoto(idx)}
                          disabled={isSubmitting || uploadingStepIdx !== null}
                          className="min-h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-[var(--theme-main)] hover:bg-[var(--theme-light)]/40 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {isUploadingThisStep ? (
                            <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin text-[var(--theme-main)]" />
                          ) : (
                            <ImagePlus aria-hidden="true" className="w-4 h-4 text-sky-600" />
                          )}
                          {isUploadingThisStep
                            ? 'กำลังอัปโหลด...'
                            : stepImgUrl
                              ? 'เปลี่ยนรูปประกอบ'
                              : 'แนบรูปประกอบขั้นตอน'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
            </>
          )}
        </form>
      </ModalShell>

      {closeConfirmDialog}

      {stepViewerState && (
        <ImageViewer
          src={stepViewerState.src}
          title={stepViewerState.title}
          onClose={() => setStepViewerState(null)}
        />
      )}
    </>
  );
}
