import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Tag,
  Package,
  Coins,
  ExternalLink,
  Image as ImageIcon,
  Film,
  ListOrdered,
  Pencil,
  Trash2,
  BookOpen
} from 'lucide-react';
import ModalShell from '../common/ModalShell.jsx';
import ImageViewer from '../common/ImageViewer.jsx';
import { processImageUrl } from '../../utils/formatters';
import { parseGoogleDriveVideoUrl, parseYouTubeUrl } from '../../utils/tutorialMedia.js';

function getDriveViewLink(item) {
  if (item?.drive_file_id) {
    return `https://drive.google.com/file/d/${item.drive_file_id}/view`;
  }
  const parsed = parseGoogleDriveVideoUrl(item?.url || '');
  if (parsed?.viewUrl) return parsed.viewUrl;
  return item?.url || '';
}

function getYouTubeWatchLink(item) {
  const parsed = parseYouTubeUrl(item?.url || '');
  if (parsed?.canonicalUrl) return parsed.canonicalUrl;
  return item?.url || '';
}

function getVideoEmbedSrc(item) {
  if (item?.type === 'youtube') {
    const parsed = parseYouTubeUrl(item?.url || '');
    return parsed?.embedUrl || item?.url || '';
  }
  if (item?.type === 'drive_video') {
    if (item?.drive_file_id) {
      return `https://drive.google.com/file/d/${item.drive_file_id}/preview`;
    }
    const parsed = parseGoogleDriveVideoUrl(item?.url || '');
    return parsed?.previewUrl || item?.url || '';
  }
  return item?.url || '';
}

export function TutorialViewerContent({
  tutorial = null,
  fallbackSteps = [],
  fallbackMedia = [],
  fallbackDescription = '',
  compact = false,
  onImageViewerToggle = null
}) {
  const [viewerState, setViewerState] = useState(null);

  const openViewer = (nextState) => {
    setViewerState(nextState);
    onImageViewerToggle?.(true);
  };

  const closeViewer = () => {
    setViewerState(null);
    onImageViewerToggle?.(false);
  };

  const description = tutorial?.description || fallbackDescription || '';
  const tutorialSteps = tutorial?.steps;
  const tutorialMedia = tutorial?.media_items;

  const steps = useMemo(() => {
    const raw =
      Array.isArray(tutorialSteps) && tutorialSteps.length > 0
        ? tutorialSteps
        : Array.isArray(fallbackSteps)
          ? fallbackSteps
          : [];
    return raw
      .map((step, index) => ({
        order: Number(step?.order) || index + 1,
        title: String(step?.title || '').trim(),
        detail: String(step?.detail || '').trim(),
        image_url: String(step?.image_url || '').trim(),
        _idx: index
      }))
      .filter((s) => s.title || s.detail || s.image_url)
      .sort((a, b) => a.order - b.order || a._idx - b._idx);
  }, [tutorialSteps, fallbackSteps]);

  const mediaItems = useMemo(() => {
    const raw =
      Array.isArray(tutorialMedia) && tutorialMedia.length > 0
        ? tutorialMedia
        : Array.isArray(fallbackMedia)
          ? fallbackMedia
          : [];
    return raw.filter((item) => item && item.url);
  }, [tutorialMedia, fallbackMedia]);

  const videoItems = useMemo(
    () => mediaItems.filter((item) => item.type === 'youtube' || item.type === 'drive_video'),
    [mediaItems]
  );

  const photoItems = useMemo(
    () => mediaItems.filter((item) => item.type === 'image'),
    [mediaItems]
  );

  const stepPhotoItems = useMemo(
    () =>
      steps
        .map((step, idx) =>
          step.image_url
            ? {
                stepIndex: idx,
                url: step.image_url,
                title: step.title
                  ? `ขั้นตอนที่ ${idx + 1}: ${step.title}`
                  : `รูปประกอบขั้นตอนที่ ${idx + 1}`
              }
            : null
        )
        .filter(Boolean),
    [steps]
  );

  const unitLabel = tutorial?.unit_label || 'ชิ้น';
  const banknoteCount = Number(tutorial?.banknote_per_unit || 0);
  const unitRate =
    tutorial?.default_unit_rate !== undefined && tutorial?.default_unit_rate !== null
      ? Number(tutorial.default_unit_rate)
      : null;

  const hasMetadata = Boolean(
    tutorial?.category ||
      tutorial?.code ||
      banknoteCount > 0 ||
      (unitRate !== null && Number.isFinite(unitRate)) ||
      tutorial?.material_note
  );

  const hasContent = Boolean(
    hasMetadata || description || videoItems.length > 0 || photoItems.length > 0 || steps.length > 0
  );

  if (!hasContent) {
    return (
      <div className="p-6 rounded-2xl bg-slate-50/70 border border-slate-200/80 text-center">
        <BookOpen aria-hidden="true" className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-600">
          ยังไม่มีรายละเอียดขั้นตอนหรือสื่อประกอบ
        </p>
      </div>
    );
  }

  return (
    <div className={compact ? 'space-y-3.5' : 'space-y-5'}>
      {/* Metadata Badges */}
      {hasMetadata && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {tutorial?.code && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200/80 text-slate-700 text-xs font-mono font-bold">
                {tutorial.code}
              </span>
            )}
            {tutorial?.category && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--theme-light)] text-[var(--theme-ink)] text-xs font-bold">
                <Tag aria-hidden="true" className="w-3.5 h-3.5" />
                {tutorial.category}
              </span>
            )}
            {banknoteCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs font-bold">
                <Banknote aria-hidden="true" className="w-3.5 h-3.5 text-emerald-600" />
                ใช้ธนบัตร {banknoteCount.toLocaleString('th-TH')} ใบ/{unitLabel}
              </span>
            )}
            {unitRate !== null && Number.isFinite(unitRate) && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-xs font-bold">
                <Coins aria-hidden="true" className="w-3.5 h-3.5 text-amber-600" />
                ฿{unitRate.toLocaleString('th-TH')} / {unitLabel}
              </span>
            )}
          </div>

          {tutorial?.material_note && (
            <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50/70 border border-amber-200/70 text-amber-950">
              <Package aria-hidden="true" className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0 text-xs sm:text-sm leading-relaxed">
                <span className="font-bold">วัสดุ / หมายเหตุ: </span>
                <span className="whitespace-pre-line">{tutorial.material_note}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Description */}
      {description && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80">
          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
            {description}
          </p>
        </div>
      )}

      {/* Videos Section */}
      {videoItems.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Film aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)]" />
            วิดีโอสอนทำ ({videoItems.length})
          </h3>
          <div className="space-y-3">
            {videoItems.map((video, idx) => {
              const embedSrc = getVideoEmbedSrc(video);
              const externalUrl =
                video.type === 'drive_video'
                  ? getDriveViewLink(video)
                  : getYouTubeWatchLink(video);

              return (
                <div
                  key={video.id || `video_${idx}`}
                  className="rounded-2xl overflow-hidden bg-slate-50/70 border border-slate-200/80"
                >
                  <div className="aspect-video w-full bg-slate-900">
                    <iframe
                      src={embedSrc}
                      title={video.title || `วิดีโอสอนทำ ${idx + 1}`}
                      className="w-full h-full"
                      allow="autoplay; fullscreen; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                      loading="lazy"
                    />
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                    <span className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                      {video.title || (video.type === 'youtube' ? 'วิดีโอ YouTube' : 'วิดีโอ Google Drive')}
                    </span>
                    {externalUrl && (
                      <a
                        href={externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-9 px-3 rounded-xl bg-white border border-slate-200/80 hover:border-[var(--theme-main)] text-xs font-bold text-[var(--theme-main)] inline-flex items-center gap-1.5 transition-colors shrink-0"
                      >
                        เปิดดูในแท็บใหม่
                        <ExternalLink aria-hidden="true" className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Photos Section */}
      {photoItems.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <ImageIcon aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)]" />
            รูปประกอบ ({photoItems.length})
          </h3>
          <div className={compact ? 'grid grid-cols-2 sm:grid-cols-3 gap-2' : 'grid grid-cols-2 sm:grid-cols-3 gap-3'}>
            {photoItems.map((photo, idx) => {
              const resolvedSrc = processImageUrl(photo.url);
              return (
                <button
                  key={photo.id || `photo_${idx}`}
                  type="button"
                  onClick={() =>
                    openViewer({
                      images: photoItems.map((item) => ({
                        url: item.url,
                        title: item.title || tutorial?.title || 'รูปประกอบวิธีทำ'
                      })),
                      initialIndex: idx,
                      title: photo.title || tutorial?.title || 'รูปประกอบวิธีทำ'
                    })
                  }
                  className="group relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-main)]"
                >
                  <img
                    src={resolvedSrc}
                    alt={photo.title || `รูปประกอบ ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  {photo.title && (
                    <div className="absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-gradient-to-t from-slate-900/75 via-slate-900/40 to-transparent">
                      <p className="text-[11px] font-semibold text-white truncate">
                        {photo.title}
                      </p>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Numbered Steps List */}
      {steps.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <ListOrdered aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)]" />
            ขั้นตอนการทำ ({steps.length} ขั้นตอน)
          </h3>

          <ol className="space-y-3">
            {steps.map((step, idx) => {
              const stepPhotoIdx = stepPhotoItems.findIndex((p) => p.stepIndex === idx);
              const resolvedStepImg = step.image_url ? processImageUrl(step.image_url) : '';

              return (
                <li
                  key={`step_${idx}_${step.order}`}
                  className="p-3.5 sm:p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 flex items-start gap-3"
                >
                  <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[var(--theme-main)] text-[var(--theme-on-main)] text-xs sm:text-sm font-black flex items-center justify-center shrink-0 shadow-xs">
                    {idx + 1}
                  </span>

                  <div className="flex-1 min-w-0 space-y-2">
                    {step.title && (
                      <h4 className="text-sm font-bold text-slate-900 leading-snug">
                        {step.title}
                      </h4>
                    )}
                    {step.detail && (
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                        {step.detail}
                      </p>
                    )}
                    {resolvedStepImg && (
                      <button
                        type="button"
                        onClick={() =>
                          openViewer({
                            images: stepPhotoItems.map((p) => ({
                              url: p.url,
                              title: p.title
                            })),
                            initialIndex: stepPhotoIdx >= 0 ? stepPhotoIdx : 0,
                            title:
                              step.title
                                ? `ขั้นตอนที่ ${idx + 1}: ${step.title}`
                                : `รูปประกอบขั้นตอนที่ ${idx + 1}`
                          })
                        }
                        className="block w-full max-w-xs aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-main)]"
                      >
                        <img
                          src={resolvedStepImg}
                          alt={step.title || `รูปประกอบขั้นตอนที่ ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {viewerState && (
        <ImageViewer
          images={viewerState.images}
          initialIndex={viewerState.initialIndex}
          title={viewerState.title}
          onClose={closeViewer}
        />
      )}
    </div>
  );
}

export default function TutorialViewerModal({
  isOpen,
  onClose,
  tutorial,
  canManage = false,
  onEdit = null,
  onDelete = null
}) {
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);

  const handleClose = () => {
    if (isImageViewerOpen) return;
    onClose?.();
  };

  const footer = (
    <div className="flex items-center justify-between gap-2.5 flex-wrap">
      {canManage && tutorial ? (
        <div className="flex items-center gap-2">
          {typeof onEdit === 'function' && (
            <button
              type="button"
              onClick={() => onEdit(tutorial)}
              className="min-h-11 px-4 rounded-xl bg-[var(--theme-light)] text-[var(--theme-ink)] hover:opacity-90 text-sm font-bold inline-flex items-center gap-1.5 transition-opacity cursor-pointer"
            >
              <Pencil aria-hidden="true" className="w-4 h-4" />
              แก้ไข
            </button>
          )}
          {typeof onDelete === 'function' && (
            <button
              type="button"
              onClick={() => onDelete(tutorial)}
              className="min-h-11 px-4 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-700 hover:bg-rose-100 text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 aria-hidden="true" className="w-4 h-4" />
              ลบ
            </button>
          )}
        </div>
      ) : (
        <div />
      )}

      <button
        type="button"
        onClick={handleClose}
        className="min-h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors cursor-pointer"
      >
        ปิดหน้าต่าง
      </button>
    </div>
  );

  return (
    <ModalShell
      isOpen={Boolean(isOpen && tutorial)}
      onClose={handleClose}
      size="max-w-3xl"
      title={tutorial?.title || 'คู่มือวิธีทำงาน'}
      subtitle={
        tutorial?.category
          ? `หมวดหมู่: ${tutorial.category}${tutorial?.code ? ` · รหัส ${tutorial.code}` : ''}`
          : undefined
      }
      footer={footer}
    >
      <TutorialViewerContent
        tutorial={tutorial}
        onImageViewerToggle={setIsImageViewerOpen}
      />
    </ModalShell>
  );
}
