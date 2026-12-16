import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ImagePlus,
  Youtube,
  HardDrive,
  Video,
  Trash2,
  ChevronUp,
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  X,
  Play,
  Info,
  AlertCircle,
  Film
} from 'lucide-react';
import {
  parseYouTubeUrl,
  parseGoogleDriveVideoUrl,
  stripFileExtension,
  buildIdDriveFileName,
  uploadFilesDirectToDrive,
  uploadTutorialImageToDrive,
  uploadTutorialVideoResumable,
  deleteDriveMediaSilently
} from '../../utils/tutorialMedia.js';
import { processImageUrl } from '../../utils/formatters';
import { sanitizeUserError } from '../../utils/sanitizeUserError.js';
import ImageViewer from '../common/ImageViewer.jsx';

function makeMediaId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `media_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function resolveDriveViewUrl(item) {
  if (item?.drive_file_id) {
    return `https://drive.google.com/file/d/${item.drive_file_id}/view`;
  }
  const parsed = parseGoogleDriveVideoUrl(item?.url || '');
  if (parsed?.viewUrl) return parsed.viewUrl;
  return item?.url || '';
}

function resolveYouTubeWatchUrl(item) {
  const parsed = parseYouTubeUrl(item?.url || '');
  if (parsed?.canonicalUrl) return parsed.canonicalUrl;
  return item?.url || '';
}

function MediaThumb({ item, onClick }) {
  const [imgError, setImgError] = useState(false);

  const thumbSrc = useMemo(() => {
    if (item.type === 'image') {
      return processImageUrl(item.url) || '';
    }
    if (item.type === 'youtube') {
      return item.thumbnail_url || parseYouTubeUrl(item.url)?.thumbnailUrl || '';
    }
    if (item.type === 'drive_video') {
      const raw =
        item.thumbnail_url ||
        (item.drive_file_id
          ? `https://drive.google.com/thumbnail?id=${item.drive_file_id}&sz=w800`
          : '');
      return processImageUrl(raw) || raw;
    }
    return '';
  }, [item]);

  const isVideo = item.type === 'youtube' || item.type === 'drive_video';

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative w-20 h-20 sm:w-24 sm:h-20 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0 group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-main)]"
      title={item.type === 'image' ? 'แตะเพื่อขยายรูปภาพ' : 'แตะเพื่อดูตัวอย่างวิดีโอ'}
      aria-label={item.type === 'image' ? 'ขยายรูปภาพ' : 'ดูตัวอย่างวิดีโอ'}
    >
      {thumbSrc && !imgError ? (
        <img
          src={thumbSrc}
          alt={item.title || 'สื่อประกอบ'}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400">
          {item.type === 'youtube' ? (
            <Youtube aria-hidden="true" className="w-7 h-7 text-rose-500" />
          ) : isVideo ? (
            <Film aria-hidden="true" className="w-7 h-7 text-indigo-500" />
          ) : (
            <ImagePlus aria-hidden="true" className="w-6 h-6" />
          )}
        </div>
      )}

      {isVideo && (
        <span className="absolute inset-0 bg-slate-900/25 group-hover:bg-slate-900/35 transition-colors flex items-center justify-center">
          <span
            className={`w-8 h-8 rounded-full flex items-center justify-center shadow-sm ${
              item.type === 'youtube'
                ? 'bg-rose-600 text-white'
                : 'bg-slate-900/80 text-white'
            }`}
          >
            <Play aria-hidden="true" className="w-4 h-4 fill-current ml-0.5" />
          </span>
        </span>
      )}
    </button>
  );
}

export default function TutorialMediaUploader({
  mediaItems = [],
  onChange,
  tutorialId = '',
  driveFolderId = '',
  driveUploadUrl = '',
  onToast = null,
  disabled = false
}) {
  const [activeLinkPanel, setActiveLinkPanel] = useState(null); // null | 'youtube' | 'drive'
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [inlineError, setInlineError] = useState('');
  const [processingNotice, setProcessingNotice] = useState('');

  const [uploadState, setUploadState] = useState({
    active: false,
    progress: 0,
    totalFiles: 0,
    completedFiles: 0,
    kind: 'image'
  });
  const [expandedPreviewId, setExpandedPreviewId] = useState(null);
  const [viewerState, setViewerState] = useState(null);

  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const uploadAbortRef = useRef(null);
  const newlyUploadedDriveIdsRef = useRef(new Set());

  const resolvedUploadUrl = driveUploadUrl || import.meta.env.VITE_GOOGLE_APPS_SCRIPT_URL || '';
  const items = useMemo(() => (Array.isArray(mediaItems) ? mediaItems : []), [mediaItems]);

  const imageItems = useMemo(
    () => items.filter((m) => m?.type === 'image' && m?.url),
    [items]
  );

  useEffect(() => {
    return () => {
      if (uploadAbortRef.current) {
        try {
          uploadAbortRef.current.abort();
        } catch {
          // Ignore abort cleanup error
        }
      }
    };
  }, []);

  const notify = (msg, type = 'info') => {
    if (typeof onToast === 'function') {
      onToast(msg, type);
    }
    if (type === 'error') {
      setInlineError(msg);
    }
  };

  const isBusy = disabled || uploadState.active;

  const handleCancelUpload = () => {
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
    }
  };

  const uploadSelectedFilesImmediately = async (fileList, forceIsVideo) => {
    if (!fileList || fileList.length === 0 || isBusy) return;

    setInlineError('');
    setProcessingNotice('');

    const prepared = fileList.map((file) => {
      const mediaId = makeMediaId();
      const isVideo =
        typeof forceIsVideo === 'boolean'
          ? forceIsVideo
          : String(file.type || '').startsWith('video/');
      const driveFileName = buildIdDriveFileName({
        id: tutorialId,
        itemId: mediaId,
        originalName: file.name,
        mimeType: file.type
      });
      return {
        mediaId,
        file,
        isVideo,
        driveFileName
      };
    });

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    const completedSet = new Set();

    setUploadState({
      active: true,
      progress: 0,
      totalFiles: prepared.length,
      completedFiles: 0,
      kind: forceIsVideo ? 'video' : 'image'
    });

    const payload = prepared.map((p) => ({
      file: p.file,
      fileName: p.driveFileName
    }));

    try {
      let results;
      try {
        results = await uploadFilesDirectToDrive({
          files: payload,
          folderId: driveFolderId,
          scriptUrl: resolvedUploadUrl,
          signal: controller.signal,
          onFileProgress: (idx, pct) => {
            if (pct >= 100 && !completedSet.has(idx)) {
              completedSet.add(idx);
              setUploadState((prev) =>
                prev.active ? { ...prev, completedFiles: completedSet.size } : prev
              );
            }
          },
          onOverallProgress: (pct) => {
            setUploadState((prev) => (prev.active ? { ...prev, progress: pct } : prev));
          }
        });
      } catch (err) {
        if (err?.code === 'LEGACY_APPS_SCRIPT') {
          results = [];
          for (let i = 0; i < prepared.length; i += 1) {
            const entry = prepared[i];
            if (entry.isVideo) {
              const vRes = await uploadTutorialVideoResumable({
                file: entry.file,
                fileName: entry.driveFileName,
                folderId: driveFolderId,
                scriptUrl: resolvedUploadUrl,
                signal: controller.signal,
                onProgress: (pct) => {
                  setUploadState((prev) =>
                    prev.active
                      ? {
                          ...prev,
                          progress: Math.round(((i * 100 + pct) / (prepared.length * 100)) * 100),
                          completedFiles: pct >= 100 ? i + 1 : i
                        }
                      : prev
                  );
                }
              });
              results.push({
                ...vRes,
                fileName: entry.driveFileName,
                isVideo: true,
                imageUrl: `https://lh3.googleusercontent.com/d/${vRes.fileId}`
              });
            } else {
              const imgRes = await uploadTutorialImageToDrive(
                entry.file,
                driveFolderId,
                resolvedUploadUrl,
                'TUT',
                {
                  fileName: entry.driveFileName,
                  signal: controller.signal
                }
              );
              setUploadState((prev) =>
                prev.active
                  ? {
                      ...prev,
                      progress: Math.round(((i + 1) / prepared.length) * 100),
                      completedFiles: i + 1
                    }
                  : prev
              );
              results.push({
                fileId: imgRes.fileId,
                fileName: imgRes.fileName || entry.driveFileName,
                isVideo: false,
                url: imgRes.url,
                imageUrl: imgRes.url,
                previewUrl: `https://drive.google.com/file/d/${imgRes.fileId}/preview`,
                thumbnailUrl: imgRes.url
              });
            }
          }
        } else {
          throw err;
        }
      }

      const appended = results.map((res, idx) => {
        if (res.fileId) {
          newlyUploadedDriveIdsRef.current.add(res.fileId);
        }
        const entry = prepared[idx];
        const cleanTitle =
          stripFileExtension(entry?.file?.name) ||
          (res.isVideo ? 'วิดีโอสอนทำ' : 'รูปภาพประกอบ');

        if (res.isVideo) {
          return {
            id: entry?.mediaId || makeMediaId(),
            type: 'drive_video',
            url: res.previewUrl,
            drive_file_id: res.fileId || '',
            title: cleanTitle,
            thumbnail_url: res.thumbnailUrl
          };
        }
        return {
          id: entry?.mediaId || makeMediaId(),
          type: 'image',
          url: res.imageUrl,
          drive_file_id: res.fileId || '',
          title: cleanTitle,
          thumbnail_url: res.imageUrl
        };
      });

      onChange?.([...items, ...appended]);

      const hasVideo = appended.some((item) => item.type === 'drive_video');
      if (hasVideo) {
        const doneNotice =
          'อัปโหลดไฟล์ขึ้น Drive เรียบร้อยแล้ว หากวิดีโอยังเล่นไม่ได้ทันที กรุณารอ Google ประมวลผลสักครู่ หรือกดเปิดดูในแท็บใหม่';
        setProcessingNotice(doneNotice);
        notify(doneNotice, 'success');
      } else {
        notify(
          appended.length === 1
            ? 'อัปโหลดไฟล์ขึ้น Drive เรียบร้อยแล้ว'
            : `อัปโหลดไฟล์ขึ้น Drive เรียบร้อยแล้ว ${appended.length} ไฟล์`,
          'success'
        );
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        notify('ยกเลิกการอัปโหลดไฟล์แล้ว', 'info');
      } else {
        notify(
          sanitizeUserError(err, 'อัปโหลดไฟล์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'),
          'error'
        );
      }
    } finally {
      uploadAbortRef.current = null;
      setUploadState({
        active: false,
        progress: 0,
        totalFiles: 0,
        completedFiles: 0,
        kind: 'image'
      });
    }
  };

  const handleImageFilesSelected = (event) => {
    const fileList = Array.from(event.target.files || []);
    event.target.value = '';
    uploadSelectedFilesImmediately(fileList, false);
  };

  const handleVideoFilesSelected = (event) => {
    const fileList = Array.from(event.target.files || []);
    event.target.value = '';
    uploadSelectedFilesImmediately(fileList, true);
  };

  const handleToggleLinkPanel = (panel) => {
    setInlineError('');
    if (activeLinkPanel === panel) {
      setActiveLinkPanel(null);
      setLinkUrl('');
      setLinkTitle('');
      return;
    }
    setActiveLinkPanel(panel);
    setLinkUrl('');
    setLinkTitle('');
  };

  const handleAddLink = () => {
    setInlineError('');
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      setInlineError(
        activeLinkPanel === 'youtube'
          ? 'กรุณาวางลิงก์วิดีโอ YouTube'
          : 'กรุณาวางลิงก์วิดีโอ Google Drive'
      );
      return;
    }

    if (activeLinkPanel === 'youtube') {
      const parsed = parseYouTubeUrl(trimmed);
      if (!parsed) {
        const msg = 'ลิงก์ YouTube ไม่ถูกต้อง รองรับลิงก์ watch, youtu.be และ Shorts';
        setInlineError(msg);
        onToast?.(msg, 'error');
        return;
      }
      onChange?.([
        ...items,
        {
          id: makeMediaId(),
          type: 'youtube',
          url: parsed.embedUrl,
          drive_file_id: '',
          title: linkTitle.trim() || 'วิดีโอ YouTube',
          thumbnail_url: parsed.thumbnailUrl
        }
      ]);
      notify('เพิ่มวิดีโอ YouTube แล้ว', 'success');
      setActiveLinkPanel(null);
      setLinkUrl('');
      setLinkTitle('');
      return;
    }

    if (activeLinkPanel === 'drive') {
      const parsed = parseGoogleDriveVideoUrl(trimmed);
      if (!parsed) {
        const msg = 'ลิงก์ Google Drive ไม่ถูกต้อง กรุณาวางลิงก์แชร์ไฟล์วิดีโอจาก Google Drive';
        setInlineError(msg);
        onToast?.(msg, 'error');
        return;
      }
      onChange?.([
        ...items,
        {
          id: makeMediaId(),
          type: 'drive_video',
          url: parsed.previewUrl,
          drive_file_id: parsed.fileId,
          title: linkTitle.trim() || 'วิดีโอ Google Drive',
          thumbnail_url: parsed.thumbnailUrl
        }
      ]);
      notify('เพิ่มวิดีโอ Google Drive แล้ว', 'success');
      setActiveLinkPanel(null);
      setLinkUrl('');
      setLinkTitle('');
    }
  };

  const handleUpdateTitle = (index, nextTitle) => {
    const next = items.map((item, idx) =>
      idx === index ? { ...item, title: nextTitle } : item
    );
    onChange?.(next);
  };

  const handleMoveItem = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange?.(next);
  };

  const handleRemoveItem = (index) => {
    const removed = items[index];
    if (
      removed?.drive_file_id &&
      newlyUploadedDriveIdsRef.current.has(removed.drive_file_id)
    ) {
      deleteDriveMediaSilently(removed.drive_file_id, resolvedUploadUrl);
      newlyUploadedDriveIdsRef.current.delete(removed.drive_file_id);
    }
    if (expandedPreviewId && removed?.id === expandedPreviewId) {
      setExpandedPreviewId(null);
    }
    const next = items.filter((_, idx) => idx !== index);
    onChange?.(next);
  };

  const handlePreviewItem = (item) => {
    if (item.type === 'image') {
      const imgIndex = imageItems.findIndex((img) => img.id === item.id || img.url === item.url);
      setViewerState({
        images: imageItems.map((img) => ({
          url: img.url,
          title: img.title || 'รูปประกอบวิธีทำ'
        })),
        initialIndex: imgIndex >= 0 ? imgIndex : 0,
        title: item.title || 'รูปประกอบวิธีทำ'
      });
      return;
    }
    setExpandedPreviewId((prev) => (prev === item.id ? null : item.id));
  };

  const getTypeBadge = (type) => {
    if (type === 'image') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200/80">
          รูปภาพ
        </span>
      );
    }
    if (type === 'youtube') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200/80">
          YouTube
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/80">
        วิดีโอ Drive
      </span>
    );
  };

  return (
    <div className="space-y-3">
      {/* Hidden native file inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleImageFilesSelected}
        className="hidden"
        disabled={isBusy}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        multiple
        onChange={handleVideoFilesSelected}
        className="hidden"
        disabled={isBusy}
      />

      {/* Action Strip: 4 clean modes */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          disabled={isBusy}
          className="min-h-11 px-3 py-2.5 rounded-xl bg-white border border-slate-200/80 hover:border-[var(--theme-main)] hover:bg-[var(--theme-light)]/40 text-slate-700 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer"
        >
          <ImagePlus aria-hidden="true" className="w-4 h-4 text-sky-600 shrink-0" />
          <span className="truncate">เพิ่มรูปภาพ</span>
        </button>

        <button
          type="button"
          onClick={() => handleToggleLinkPanel('youtube')}
          disabled={isBusy}
          className={`min-h-11 px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer ${
            activeLinkPanel === 'youtube'
              ? 'bg-rose-50 border-rose-300 text-rose-700'
              : 'bg-white border-slate-200/80 hover:border-rose-300 hover:bg-rose-50/50 text-slate-700'
          }`}
        >
          <Youtube aria-hidden="true" className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="truncate">ลิงก์ YouTube</span>
        </button>

        <button
          type="button"
          onClick={() => handleToggleLinkPanel('drive')}
          disabled={isBusy}
          className={`min-h-11 px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer ${
            activeLinkPanel === 'drive'
              ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
              : 'bg-white border-slate-200/80 hover:border-indigo-300 hover:bg-indigo-50/50 text-slate-700'
          }`}
        >
          <HardDrive aria-hidden="true" className="w-4 h-4 text-indigo-600 shrink-0" />
          <span className="truncate">ลิงก์ Drive</span>
        </button>

        <button
          type="button"
          onClick={() => videoInputRef.current?.click()}
          disabled={isBusy}
          className="min-h-11 px-3 py-2.5 rounded-xl bg-white border border-slate-200/80 hover:border-[var(--theme-main)] hover:bg-[var(--theme-light)]/40 text-slate-700 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] disabled:opacity-50 cursor-pointer"
        >
          <Video aria-hidden="true" className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="truncate">อัปโหลดวิดีโอ</span>
        </button>
      </div>

      {/* Expandable Link Input Panel (YouTube / Google Drive) */}
      {activeLinkPanel && (
        <div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              {activeLinkPanel === 'youtube' ? (
                <>
                  <Youtube aria-hidden="true" className="w-4 h-4 text-rose-600" />
                  วางลิงก์วิดีโอ YouTube (Watch, youtu.be หรือ Shorts)
                </>
              ) : (
                <>
                  <HardDrive aria-hidden="true" className="w-4 h-4 text-indigo-600" />
                  วางลิงก์แชร์วิดีโอจาก Google Drive
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => setActiveLinkPanel(null)}
              aria-label="ปิดช่องวางลิงก์"
              className="min-w-9 min-h-9 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center cursor-pointer"
            >
              <X aria-hidden="true" className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                if (inlineError) setInlineError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddLink();
                }
              }}
              placeholder={
                activeLinkPanel === 'youtube'
                  ? 'https://www.youtube.com/watch?v=... หรือ https://youtube.com/shorts/...'
                  : 'https://drive.google.com/file/d/.../view'
              }
              className="h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
            />
            <input
              type="text"
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddLink();
                }
              }}
              placeholder="ชื่อวิดีโอ (ไม่บังคับ)"
              className="h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setActiveLinkPanel(null)}
              className="min-h-11 px-4 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs sm:text-sm font-bold cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={handleAddLink}
              className="min-h-11 px-4 rounded-xl bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] text-xs sm:text-sm font-bold cursor-pointer"
            >
              เพิ่มวิดีโอ
            </button>
          </div>
        </div>
      )}

      {/* Live Direct Binary Upload Progress Panel */}
      {uploadState.active && (
        <div className="p-3.5 rounded-2xl bg-[var(--theme-light)]/40 border border-[var(--theme-main)]/30 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <Loader2
                aria-hidden="true"
                className="w-4 h-4 text-[var(--theme-main)] animate-spin shrink-0"
              />
              <span className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                {uploadState.kind === 'video' ? 'กำลังอัปโหลดวิดีโอ...' : 'กำลังอัปโหลดรูปภาพ...'}
                {uploadState.totalFiles > 1
                  ? ` (${uploadState.completedFiles}/${uploadState.totalFiles} ไฟล์)`
                  : ' (1 ไฟล์)'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-bold text-[var(--theme-ink)] bg-white/80 border border-[var(--theme-main)]/20 px-2.5 py-0.5 rounded-full">
                {uploadState.progress}%
              </span>
              <button
                type="button"
                onClick={handleCancelUpload}
                className="min-h-9 px-3 rounded-xl bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
            </div>
          </div>

          <div
            role="progressbar"
            aria-valuenow={uploadState.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="w-full h-2.5 rounded-full bg-white/90 border border-slate-200/80 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-[var(--theme-main)] transition-all duration-200"
              style={{ width: `${uploadState.progress}%` }}
            />
          </div>

          <p className="text-xs text-slate-600 font-medium">
            กรุณาอย่าปิดหน้าต่างระหว่างอัปโหลด
          </p>
        </div>
      )}

      {/* Friendly post-upload processing notice */}
      {processingNotice && (
        <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 text-emerald-900 text-xs leading-relaxed">
          <Info aria-hidden="true" className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <p className="flex-1">{processingNotice}</p>
          <button
            type="button"
            onClick={() => setProcessingNotice('')}
            aria-label="ปิดข้อความแจ้งเตือน"
            className="text-emerald-600 hover:text-emerald-900 p-1 rounded-lg cursor-pointer"
          >
            <X aria-hidden="true" className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline error notice */}
      {inlineError && (
        <div
          role="alert"
          className="flex items-start gap-2 p-3 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-800 text-xs font-medium"
        >
          <AlertCircle aria-hidden="true" className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span className="flex-1">{inlineError}</span>
          <button
            type="button"
            onClick={() => setInlineError('')}
            aria-label="ปิดข้อความแจ้งเตือน"
            className="text-rose-500 hover:text-rose-800 p-0.5 cursor-pointer"
          >
            <X aria-hidden="true" className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Attached Media List */}
      {items.length === 0 ? (
        <div className="p-5 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 text-center">
          <p className="text-xs sm:text-sm font-semibold text-slate-600">
            ยังไม่มีรูปภาพหรือวิดีโอประกอบ
          </p>
          <p className="text-xs text-slate-400 mt-1">
            เพิ่มได้ทั้งรูปภาพตัวอย่าง ลิงก์ YouTube ลิงก์ Google Drive หรืออัปโหลดไฟล์วิดีโอตรง
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item, idx) => {
            const itemKey = item.id || `${item.type}_${idx}`;
            const isExpanded = expandedPreviewId === item.id;
            const externalUrl =
              item.type === 'drive_video'
                ? resolveDriveViewUrl(item)
                : item.type === 'youtube'
                  ? resolveYouTubeWatchUrl(item)
                  : '';

            return (
              <div
                key={itemKey}
                className="p-3 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-2.5"
              >
                <div className="flex items-start gap-3">
                  <MediaThumb item={item} onClick={() => handlePreviewItem(item)} />

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        {getTypeBadge(item.type)}
                        <span className="text-[11px] font-semibold text-slate-400">
                          #{idx + 1}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handlePreviewItem(item)}
                          disabled={disabled}
                          title={item.type === 'image' ? 'ดูรูปขยาย' : isExpanded ? 'ซ่อนตัวอย่าง' : 'ดูตัวอย่างวิดีโอ'}
                          aria-label={item.type === 'image' ? 'ดูรูปขยาย' : isExpanded ? 'ซ่อนตัวอย่าง' : 'ดูตัวอย่างวิดีโอ'}
                          className="min-w-9 min-h-9 rounded-lg bg-white border border-slate-200/80 text-slate-600 hover:text-[var(--theme-main)] hover:border-[var(--theme-main)] flex items-center justify-center transition-colors cursor-pointer"
                        >
                          {isExpanded ? (
                            <EyeOff aria-hidden="true" className="w-4 h-4" />
                          ) : (
                            <Eye aria-hidden="true" className="w-4 h-4" />
                          )}
                        </button>

                        {externalUrl && (
                          <a
                            href={externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="เปิดดูในแท็บใหม่"
                            aria-label="เปิดดูในแท็บใหม่"
                            className="min-w-9 min-h-9 rounded-lg bg-white border border-slate-200/80 text-slate-600 hover:text-[var(--theme-main)] hover:border-[var(--theme-main)] flex items-center justify-center transition-colors"
                          >
                            <ExternalLink aria-hidden="true" className="w-4 h-4" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => handleMoveItem(idx, -1)}
                          disabled={disabled || idx === 0}
                          title="เลื่อนขึ้น"
                          aria-label="เลื่อนขึ้น"
                          className="min-w-9 min-h-9 rounded-lg bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ChevronUp aria-hidden="true" className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleMoveItem(idx, 1)}
                          disabled={disabled || idx === items.length - 1}
                          title="เลื่อนลง"
                          aria-label="เลื่อนลง"
                          className="min-w-9 min-h-9 rounded-lg bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ChevronDown aria-hidden="true" className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          disabled={disabled}
                          title="ลบสื่อนี้"
                          aria-label="ลบสื่อนี้"
                          className="min-w-9 min-h-9 rounded-lg bg-white border border-rose-200/80 text-rose-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 aria-hidden="true" className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={item.title || ''}
                      onChange={(e) => handleUpdateTitle(idx, e.target.value)}
                      disabled={disabled}
                      placeholder="คำอธิบายหรือชื่อสื่อ (ไม่บังคับ)"
                      className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[var(--theme-main)]"
                    />
                  </div>
                </div>

                {/* Inline Video Preview */}
                {isExpanded && (item.type === 'youtube' || item.type === 'drive_video') && (
                  <div className="space-y-2 pt-1">
                    <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
                      <iframe
                        src={item.url}
                        title={item.title || 'ตัวอย่างวิดีโอ'}
                        className="w-full h-full"
                        allow="autoplay; fullscreen; picture-in-picture"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                        loading="lazy"
                      />
                    </div>
                    {item.type === 'drive_video' && externalUrl && (
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>หากวิดีโอยังไม่เล่นทันที อาจกำลังประมวลผลบน Google Drive</span>
                        <a
                          href={externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-[var(--theme-main)] hover:underline shrink-0"
                        >
                          เปิดดูในแท็บใหม่
                          <ExternalLink aria-hidden="true" className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {viewerState && (
        <ImageViewer
          images={viewerState.images}
          initialIndex={viewerState.initialIndex}
          title={viewerState.title}
          onClose={() => setViewerState(null)}
        />
      )}
    </div>
  );
}
