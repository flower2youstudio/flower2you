import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Package,
  BookOpen,
  Plus,
  RefreshCw,
  Banknote,
  Image as ImageIcon,
  Youtube,
  Film,
  ListOrdered,
  Pencil,
  Trash2,
  ChevronRight,
  Layers
} from 'lucide-react';
import { loadTutorialsLocalFirst, deleteTutorial } from './services/tutorialService.js';
import { loadProductsLocalFirst, deleteProduct } from './services/productService.js';
import {
  SUB_ITEM_TYPE_META,
  computeProductCostBreakdown
} from './utils/productCatalogMath.js';
import HeaderFilterPortal from './components/common/HeaderFilterPortal.jsx';
import TutorialViewerModal from './components/tutorials/TutorialViewerModal.jsx';
import TutorialFormModal from './components/tutorials/TutorialFormModal.jsx';
import ProductFormModal from './components/products/ProductFormModal.jsx';
import ProductViewerModal from './components/products/ProductViewerModal.jsx';
import ConfirmDialog from './components/common/ConfirmDialog.jsx';
import Toast from './components/common/Toast.jsx';
import { processImageUrl } from './utils/formatters';
import { sanitizeUserError } from './utils/sanitizeUserError.js';
import { parseYouTubeUrl } from './utils/tutorialMedia.js';

const SUB_ITEM_TYPE_FILTERS = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'work', label: 'งานผลิต' },
  { key: 'material', label: 'วัสดุ' },
  { key: 'banknote', label: 'ธนบัตร' }
];

function formatMoney(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '฿0';
  return `฿${num.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

function resolveCoverInfo(tutorial) {
  const media = Array.isArray(tutorial?.media_items) ? tutorial.media_items : [];
  const steps = Array.isArray(tutorial?.steps) ? tutorial.steps : [];

  const firstImage = media.find((m) => m?.type === 'image' && m?.url);
  if (firstImage) {
    return { src: processImageUrl(firstImage.url), isVideo: false };
  }

  const firstStepImg = steps.find((s) => s?.image_url);
  if (firstStepImg) {
    return { src: processImageUrl(firstStepImg.image_url), isVideo: false };
  }

  const firstYoutube = media.find((m) => m?.type === 'youtube' && (m?.thumbnail_url || m?.url));
  if (firstYoutube) {
    const thumb = firstYoutube.thumbnail_url || parseYouTubeUrl(firstYoutube.url)?.thumbnailUrl || '';
    if (thumb) return { src: thumb, isVideo: true };
  }

  const firstDriveVideo = media.find(
    (m) => m?.type === 'drive_video' && (m?.thumbnail_url || m?.drive_file_id)
  );
  if (firstDriveVideo) {
    const raw =
      firstDriveVideo.thumbnail_url ||
      (firstDriveVideo.drive_file_id
        ? `https://drive.google.com/thumbnail?id=${firstDriveVideo.drive_file_id}&sz=w800`
        : '');
    if (raw) return { src: processImageUrl(raw) || raw, isVideo: true };
  }

  return { src: '', isVideo: false };
}

function TutorialCover({ tutorial }) {
  const [imgFailed, setImgFailed] = useState(false);
  const cover = useMemo(() => resolveCoverInfo(tutorial), [tutorial]);

  if (!cover.src || imgFailed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-[var(--theme-light)]/50 text-slate-400">
        <BookOpen aria-hidden="true" className="w-9 h-9 text-slate-300" />
      </div>
    );
  }

  return (
    <img
      src={cover.src}
      alt={tutorial?.title || 'ภาพปกรายการย่อย'}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setImgFailed(true)}
      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
    />
  );
}

function ProductCover({ product }) {
  const [failedSrc, setFailedSrc] = useState('');
  const rawCoverUrl = product?.cover_image_url;
  const coverSrc = useMemo(
    () => (rawCoverUrl ? processImageUrl(rawCoverUrl) : ''),
    [rawCoverUrl]
  );

  if (!coverSrc || failedSrc === coverSrc) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-[var(--theme-light)]/50 text-slate-400">
        <Package aria-hidden="true" className="w-10 h-10 text-slate-300" />
      </div>
    );
  }

  return (
    <img
      src={coverSrc}
      alt={product?.name || 'ภาพปกสินค้า'}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailedSrc(coverSrc)}
      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
    />
  );
}

export default function Tutorials({
  userProfile = null,
  rolePermissions = {},
  tutorialsDriveFolderId = '',
  driveUploadUrl = '',
  isActive = true,
  showToast = null
}) {
  const canManage = Boolean(rolePermissions?.canManageTutorials);

  const [activeSubTab, setActiveSubTab] = useState('products'); // 'products' | 'sub_items'

  // Products state
  const [products, setProducts] = useState([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [selectedProductCategory, setSelectedProductCategory] = useState('ทั้งหมด');
  const [viewingProduct, setViewingProduct] = useState(null);
  const [productFormState, setProductFormState] = useState({ open: false, product: null });
  const [deleteProductTarget, setDeleteProductTarget] = useState(null);

  // Sub-items / Tutorials state
  const [tutorials, setTutorials] = useState([]);
  const [isLoadingTutorials, setIsLoadingTutorials] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ทั้งหมด');
  const [selectedItemType, setSelectedItemType] = useState('all');
  const [viewingTutorial, setViewingTutorial] = useState(null);
  const [formModalState, setFormModalState] = useState({ open: false, tutorial: null });
  const [deleteTutorialTarget, setDeleteTutorialTarget] = useState(null);

  // Shared state
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [localToast, setLocalToast] = useState(null);

  const notify = useCallback(
    (message, type = 'info') => {
      if (typeof showToast === 'function') {
        showToast(message, type);
      } else {
        setLocalToast({ message, type, id: Date.now() });
      }
    },
    [showToast]
  );

  const fetchProducts = useCallback(async ({ force = false, cacheOnly = false } = {}) => {
    try {
      await loadProductsLocalFirst(
        (list) => {
          setProducts(Array.isArray(list) ? list : []);
          setIsLoadingProducts(false);
        },
        { force, cacheOnly }
      );
    } finally {
      setIsLoadingProducts(false);
    }
  }, []);

  const fetchTutorials = useCallback(async ({ force = false, cacheOnly = false } = {}) => {
    try {
      await loadTutorialsLocalFirst(
        (list) => {
          setTutorials(Array.isArray(list) ? list : []);
          setIsLoadingTutorials(false);
        },
        { force, cacheOnly }
      );
    } finally {
      setIsLoadingTutorials(false);
    }
  }, []);

  const handleRefreshAll = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        fetchProducts({ force: true }),
        fetchTutorials({ force: true })
      ]);
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchProducts, fetchTutorials]);

  useEffect(() => {
    if (!isActive) return;
    fetchProducts({ force: false });
    fetchTutorials({ force: false });
  }, [isActive, fetchProducts, fetchTutorials]);

  // Notify App header of active sub-tab so the sticky header CTA label stays synced
  useEffect(() => {
    if (!isActive) return;
    window.dispatchEvent(
      new CustomEvent('f2u-products-tab-changed', { detail: { tab: activeSubTab } })
    );
  }, [activeSubTab, isActive]);

  useEffect(() => {
    const handleProductsUpdated = (e) => {
      fetchProducts({ cacheOnly: Boolean(e?.detail?.localOnly) });
    };
    const handleTutorialsUpdated = (e) => {
      fetchTutorials({ cacheOnly: Boolean(e?.detail?.localOnly) });
    };
    const handleTriggerCreate = () => {
      if (!canManage) return;
      if (activeSubTab === 'products') {
        setViewingProduct(null);
        setProductFormState({ open: true, product: null });
      } else {
        setViewingTutorial(null);
        setFormModalState({ open: true, tutorial: null });
      }
    };

    window.addEventListener('f2u_products_updated', handleProductsUpdated);
    window.addEventListener('f2u_tutorials_updated', handleTutorialsUpdated);
    window.addEventListener('trigger-create-tutorial', handleTriggerCreate);
    return () => {
      window.removeEventListener('f2u_products_updated', handleProductsUpdated);
      window.removeEventListener('f2u_tutorials_updated', handleTutorialsUpdated);
      window.removeEventListener('trigger-create-tutorial', handleTriggerCreate);
    };
  }, [canManage, activeSubTab, fetchProducts, fetchTutorials]);

  const tutorialsById = useMemo(() => {
    const map = {};
    for (const t of tutorials) {
      if (t?.id) map[t.id] = t;
    }
    return map;
  }, [tutorials]);

  // --- Product Filters ---
  const productCategories = useMemo(() => {
    const counts = new Map();
    for (const p of products) {
      const cat = String(p?.category || 'Backdrop').trim() || 'Backdrop';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    const sortedNames = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b, 'th'));
    return [
      { name: 'ทั้งหมด', count: products.length },
      ...sortedNames.map((name) => ({ name, count: counts.get(name) || 0 }))
    ];
  }, [products]);

  const activeProductCategory = useMemo(() => {
    if (selectedProductCategory === 'ทั้งหมด') return 'ทั้งหมด';
    return productCategories.some((c) => c.name === selectedProductCategory)
      ? selectedProductCategory
      : 'ทั้งหมด';
  }, [productCategories, selectedProductCategory]);

  const filteredProducts = useMemo(() => {
    const q = productSearchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const cat = String(p?.category || 'Backdrop').trim() || 'Backdrop';
      if (activeProductCategory !== 'ทั้งหมด' && cat !== activeProductCategory) {
        return false;
      }
      if (!q) return true;
      const subNames = Array.isArray(p?.sub_items)
        ? p.sub_items.map((s) => s?.name).filter(Boolean).join(' ')
        : '';
      const haystack = [p?.name, p?.code, p?.category, p?.description, subNames]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [products, activeProductCategory, productSearchQuery]);

  // --- Tutorial / Sub-item Filters ---
  const categories = useMemo(() => {
    const counts = new Map();
    for (const item of tutorials) {
      const cat = String(item?.category || 'ทั่วไป').trim() || 'ทั่วไป';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    const sortedNames = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b, 'th'));
    return [
      { name: 'ทั้งหมด', count: tutorials.length },
      ...sortedNames.map((name) => ({ name, count: counts.get(name) || 0 }))
    ];
  }, [tutorials]);

  const activeCategory = useMemo(() => {
    if (selectedCategory === 'ทั้งหมด') return 'ทั้งหมด';
    return categories.some((c) => c.name === selectedCategory) ? selectedCategory : 'ทั้งหมด';
  }, [categories, selectedCategory]);

  const filteredTutorials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tutorials.filter((item) => {
      const cat = String(item?.category || 'ทั่วไป').trim() || 'ทั่วไป';
      if (activeCategory !== 'ทั้งหมด' && cat !== activeCategory) {
        return false;
      }
      const itemType =
        item?.item_type === 'material' || item?.item_type === 'banknote'
          ? item.item_type
          : 'work';
      if (selectedItemType !== 'all' && itemType !== selectedItemType) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        item?.title,
        item?.code,
        item?.category,
        item?.description,
        item?.material_note,
        item?.unit_label,
        item?.expense_category
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [tutorials, activeCategory, selectedItemType, searchQuery]);

  // --- Handlers ---
  const handleOpenEditProduct = (product) => {
    if (!canManage || !product) return;
    setViewingProduct(null);
    setProductFormState({ open: true, product });
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteProductTarget?.id) return;
    setIsDeleting(true);
    try {
      await deleteProduct(deleteProductTarget.id);
      if (viewingProduct?.id === deleteProductTarget.id) {
        setViewingProduct(null);
      }
      setDeleteProductTarget(null);
      notify('ลบสินค้าเรียบร้อยแล้ว', 'success');
      fetchProducts({ cacheOnly: true });
    } catch (err) {
      notify(
        sanitizeUserError(err, 'ไม่สามารถลบสินค้าได้ กรุณาลองใหม่อีกครั้ง'),
        'error'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSavedProduct = (saved) => {
    if (saved && viewingProduct?.id === saved.id) {
      setViewingProduct(saved);
    }
    fetchProducts({ cacheOnly: true });
  };

  const handleOpenEditTutorial = (tutorial) => {
    if (!canManage || !tutorial) return;
    setViewingTutorial(null);
    setFormModalState({ open: true, tutorial });
  };

  const handleConfirmDeleteTutorial = async () => {
    if (!deleteTutorialTarget?.id) return;
    setIsDeleting(true);
    try {
      await deleteTutorial(deleteTutorialTarget.id);
      if (viewingTutorial?.id === deleteTutorialTarget.id) {
        setViewingTutorial(null);
      }
      setDeleteTutorialTarget(null);
      notify('ลบรายการย่อย / วิธีทำเรียบร้อยแล้ว', 'success');
      fetchTutorials({ cacheOnly: true });
    } catch (err) {
      notify(
        sanitizeUserError(err, 'ไม่สามารถลบรายการย่อยได้ กรุณาลองใหม่อีกครั้ง'),
        'error'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSavedTutorial = (saved) => {
    if (saved && viewingTutorial?.id === saved.id) {
      setViewingTutorial(saved);
    }
    fetchTutorials({ cacheOnly: true });
  };

  const hasProductFilters = Boolean(
    productSearchQuery.trim() || activeProductCategory !== 'ทั้งหมด'
  );
  const hasTutorialFilters = Boolean(
    searchQuery.trim() || activeCategory !== 'ทั้งหมด' || selectedItemType !== 'all'
  );

  return (
    <div className="w-full min-h-full pb-24 md:pb-8 px-4 sm:px-6 lg:px-8 xl:px-10 pt-4 space-y-4">
      {/* Unified AppBar Search Integration */}
      <HeaderFilterPortal
        searchValue={activeSubTab === 'products' ? productSearchQuery : searchQuery}
        onSearchChange={(val) => {
          if (activeSubTab === 'products') setProductSearchQuery(val);
          else setSearchQuery(val);
        }}
        placeholder={
          activeSubTab === 'products'
            ? 'ค้นหาชื่อสินค้า รหัส หมวดหมู่ หรือรายการย่อย...'
            : 'ค้นหาชื่อรายการย่อย วิธีทำ รหัส หมวดหมู่ หรือวัสดุ...'
        }
        active={isActive}
      />

      {/* Compact Top Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: 2-tab segmented switcher */}
        <div
          role="tablist"
          aria-label="หมวดหมู่คลังสินค้า"
          className="inline-flex items-center p-1 rounded-2xl bg-slate-100/90 border border-slate-200/80 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'products'}
            onClick={() => setActiveSubTab('products')}
            className={`min-h-10 px-3.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
              activeSubTab === 'products'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/70'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package
              aria-hidden="true"
              className={`w-4 h-4 ${
                activeSubTab === 'products' ? 'text-[var(--theme-main)]' : 'text-slate-400'
              }`}
            />
            <span>สินค้า</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                activeSubTab === 'products'
                  ? 'bg-[var(--theme-light)] text-[var(--theme-ink)]'
                  : 'bg-slate-200/70 text-slate-600'
              }`}
            >
              {products.length.toLocaleString('th-TH')}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'sub_items'}
            onClick={() => setActiveSubTab('sub_items')}
            className={`min-h-10 px-3.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
              activeSubTab === 'sub_items'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/70'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen
              aria-hidden="true"
              className={`w-4 h-4 ${
                activeSubTab === 'sub_items' ? 'text-[var(--theme-main)]' : 'text-slate-400'
              }`}
            />
            <span>รายการย่อย / วิธีทำ</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                activeSubTab === 'sub_items'
                  ? 'bg-[var(--theme-light)] text-[var(--theme-ink)]'
                  : 'bg-slate-200/70 text-slate-600'
              }`}
            >
              {tutorials.length.toLocaleString('th-TH')}
            </span>
          </button>
        </div>

        {/* Right: Tab 2 Inline Type Filter + Subtle Refresh Button */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeSubTab === 'sub_items' && (
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 border border-slate-200/80">
              {SUB_ITEM_TYPE_FILTERS.map((opt) => {
                const active = selectedItemType === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setSelectedItemType(opt.key)}
                    className={`min-h-8 px-2.5 sm:px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/70'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            aria-label="รีเฟรชข้อมูลคลังสินค้า"
            title="รีเฟรชข้อมูล"
            className="min-w-10 min-h-10 px-2.5 rounded-xl bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-50 hover:text-slate-900 inline-flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              aria-hidden="true"
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[var(--theme-main)]' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: PRODUCTS ==================== */}
      {activeSubTab === 'products' ? (
        <>
          {/* Category Filter Pills (clean horizontal strip matching Checklists.jsx) */}
          {productCategories.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {productCategories.map((cat) => {
                const selected = activeProductCategory === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedProductCategory(cat.name)}
                    className={`h-9 px-3.5 rounded-full text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 border transition-all shrink-0 cursor-pointer ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200/90 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                        selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Product Grid */}
          {isLoadingProducts && products.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="rounded-2xl sm:rounded-3xl bg-white border border-slate-200/80 overflow-hidden animate-pulse"
                >
                  <div className="aspect-video bg-slate-100" />
                  <div className="p-4 space-y-3">
                    <div className="h-4 bg-slate-100 rounded-lg w-3/4" />
                    <div className="h-3 bg-slate-100 rounded-lg w-1/2" />
                    <div className="h-8 bg-slate-100 rounded-xl w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="p-8 sm:p-12 rounded-3xl bg-white border border-slate-200/80 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200/80 text-slate-400 flex items-center justify-center mx-auto">
                <Package aria-hidden="true" className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-bold text-slate-800">
                  {hasProductFilters ? 'ไม่พบสินค้าที่ตรงกับการค้นหา' : 'ยังไม่มีสินค้าในคลัง'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                  {hasProductFilters
                    ? 'ลองเปลี่ยนคำค้นหาหรือเลือกดูหมวดหมู่ทั้งหมด'
                    : canManage
                      ? 'สร้างสินค้า / แพ็กเกจพร้อมรายการย่อย (งานผลิต วัสดุ ธนบัตร) เพื่อให้ดึงเข้าโปรเจกต์ได้ในคลิกเดียว'
                      : 'เมื่อผู้ดูแลเพิ่มสินค้าในคลังแล้ว รายการจะแสดงที่นี่'}
                </p>
              </div>
              <div className="pt-1 flex items-center justify-center gap-2">
                {hasProductFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProductSearchQuery('');
                      setSelectedProductCategory('ทั้งหมด');
                    }}
                    className="min-h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold cursor-pointer"
                  >
                    ล้างตัวกรอง
                  </button>
                ) : canManage ? (
                  <button
                    type="button"
                    onClick={() => setProductFormState({ open: true, product: null })}
                    className="min-h-11 px-5 rounded-xl bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Plus aria-hidden="true" className="w-4 h-4" />
                    สร้างสินค้าแรก
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
              {filteredProducts.map((product) => {
                const bd = computeProductCostBreakdown(product, tutorialsById);
                const breakdownTags = [
                  bd.workCount > 0 ? `งานผลิต ${bd.workCount}` : '',
                  bd.materialCount > 0 ? `วัสดุ ${bd.materialCount}` : '',
                  bd.banknoteCount > 0 ? `ธนบัตร ${bd.banknoteCount}` : ''
                ].filter(Boolean);

                return (
                  <article
                    key={product.id}
                    onClick={() => setViewingProduct(product)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setViewingProduct(product);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    className="group rounded-2xl sm:rounded-3xl bg-white border border-slate-200/80 hover:border-slate-300 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-main)]"
                  >
                    {/* Cover Thumbnail (16:9) */}
                    <div className="relative aspect-video bg-slate-100 overflow-hidden shrink-0">
                      <ProductCover product={product} />

                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-2 pointer-events-none">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="px-2.5 py-1 rounded-full bg-white/92 backdrop-blur-xs text-slate-800 text-[11px] font-bold shadow-xs border border-slate-200/70 truncate max-w-[140px]">
                            {product.category || 'Backdrop'}
                          </span>
                          {product.code && (
                            <span className="px-2 py-1 rounded-full bg-slate-900/75 backdrop-blur-xs text-white text-[11px] font-mono font-bold shadow-xs">
                              {product.code}
                            </span>
                          )}
                        </div>

                        {canManage && (
                          <div
                            className="flex items-center gap-1 pointer-events-auto"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenEditProduct(product)}
                              aria-label={`แก้ไข ${product.name}`}
                              title="แก้ไข"
                              className="min-w-9 min-h-9 rounded-xl bg-white/92 backdrop-blur-xs border border-slate-200/80 text-slate-700 hover:text-[var(--theme-main)] hover:bg-white shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Pencil aria-hidden="true" className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteProductTarget(product)}
                              aria-label={`ลบ ${product.name}`}
                              title="ลบ"
                              className="min-w-9 min-h-9 rounded-xl bg-white/92 backdrop-blur-xs border border-slate-200/80 text-rose-600 hover:bg-rose-50 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-4 flex-1 flex flex-col gap-3">
                      <div className="space-y-1">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-[var(--theme-main)] transition-colors">
                          {product.name}
                        </h2>
                        {product.description && (
                          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                            {product.description}
                          </p>
                        )}
                      </div>

                      {/* Sub-items breakdown strip */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200/80 text-slate-700 tabular-nums">
                          <Layers aria-hidden="true" className="w-3 h-3 text-slate-500" />
                          {breakdownTags.length > 0 ? breakdownTags.join(' · ') : 'ยังไม่มีรายการย่อย'}
                        </span>
                        {bd.totalBanknoteCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 font-bold tabular-nums">
                            <Banknote aria-hidden="true" className="w-3 h-3 text-amber-600" />
                            {bd.totalBanknoteCount.toLocaleString('th-TH')} ใบ
                          </span>
                        )}
                      </div>

                      {/* Footer: Total Cost + Optional Selling Price */}
                      <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between gap-2 tabular-nums">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900">
                            ต้นทุนรวม {formatMoney(bd.totalCost)}
                          </span>
                          {bd.sellPrice > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-800 font-bold">
                              ขาย {formatMoney(bd.sellPrice)}
                            </span>
                          )}
                        </div>

                        <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[var(--theme-main)] shrink-0">
                          ดูรายละเอียด
                          <ChevronRight
                            aria-hidden="true"
                            className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                          />
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* ==================== TAB 2: SUB-ITEMS / TUTORIALS ==================== */
        <>
          {/* Category Filter Pills (clean horizontal strip matching Checklists.jsx) */}
          {categories.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {categories.map((cat) => {
                const selected = activeCategory === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`h-9 px-3.5 rounded-full text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 border transition-all shrink-0 cursor-pointer ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200/90 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                        selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Sub-items Grid */}
          {isLoadingTutorials && tutorials.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="rounded-2xl sm:rounded-3xl bg-white border border-slate-200/80 overflow-hidden animate-pulse"
                >
                  <div className="aspect-[16/10] bg-slate-100" />
                  <div className="p-4 space-y-3">
                    <div className="h-4 bg-slate-100 rounded-lg w-3/4" />
                    <div className="h-3 bg-slate-100 rounded-lg w-1/2" />
                    <div className="h-8 bg-slate-100 rounded-xl w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredTutorials.length === 0 ? (
            <div className="p-8 sm:p-12 rounded-3xl bg-white border border-slate-200/80 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200/80 text-slate-400 flex items-center justify-center mx-auto">
                <BookOpen aria-hidden="true" className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-bold text-slate-800">
                  {hasTutorialFilters
                    ? 'ไม่พบรายการย่อย / วิธีทำที่ตรงกับการค้นหา'
                    : 'ยังไม่มีรายการย่อย / วิธีทำ'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                  {hasTutorialFilters
                    ? 'ลองเปลี่ยนคำค้นหา ประเภท หรือเลือกดูหมวดหมู่ทั้งหมด'
                    : canManage
                      ? 'เริ่มสร้างรายการย่อยหรือวิธีทำแรกเพื่อเก็บขั้นตอน ต้นทุน รูปประกอบ และวิดีโอสอนทำไว้ให้ทีมงาน'
                      : 'เมื่อผู้ดูแลเพิ่มรายการย่อย / วิธีทำแล้ว รายการจะแสดงที่นี่'}
                </p>
              </div>
              <div className="pt-1 flex items-center justify-center gap-2">
                {hasTutorialFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('ทั้งหมด');
                      setSelectedItemType('all');
                    }}
                    className="min-h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold cursor-pointer"
                  >
                    ล้างตัวกรอง
                  </button>
                ) : canManage ? (
                  <button
                    type="button"
                    onClick={() => setFormModalState({ open: true, tutorial: null })}
                    className="min-h-11 px-5 rounded-xl bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Plus aria-hidden="true" className="w-4 h-4" />
                    เพิ่มรายการย่อยแรก
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
              {filteredTutorials.map((tutorial) => {
                const media = Array.isArray(tutorial.media_items) ? tutorial.media_items : [];
                const stepsCount = Array.isArray(tutorial.steps) ? tutorial.steps.length : 0;
                const photosCount = media.filter((m) => m?.type === 'image').length;
                const youtubeCount = media.filter((m) => m?.type === 'youtube').length;
                const driveVideoCount = media.filter((m) => m?.type === 'drive_video').length;
                const unitLabel = tutorial.unit_label || 'ชิ้น';
                const banknoteCount = Number(tutorial.banknote_per_unit || 0);
                const rate = Number(tutorial.default_unit_rate || 0);
                const itemType =
                  tutorial.item_type === 'material' || tutorial.item_type === 'banknote'
                    ? tutorial.item_type
                    : 'work';
                const typeMeta = SUB_ITEM_TYPE_META[itemType] || SUB_ITEM_TYPE_META.work;

                return (
                  <article
                    key={tutorial.id}
                    onClick={() => setViewingTutorial(tutorial)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setViewingTutorial(tutorial);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    className="group rounded-2xl sm:rounded-3xl bg-white border border-slate-200/80 hover:border-slate-300 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-main)]"
                  >
                    {/* Cover Thumbnail */}
                    <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden shrink-0">
                      <TutorialCover tutorial={tutorial} />

                      {/* Category & Code Overlay Pills */}
                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-2 pointer-events-none">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="px-2.5 py-1 rounded-full bg-white/92 backdrop-blur-xs text-slate-800 text-[11px] font-bold shadow-xs border border-slate-200/70 truncate max-w-[140px]">
                            {tutorial.category || 'ทั่วไป'}
                          </span>
                          {tutorial.code && (
                            <span className="px-2 py-1 rounded-full bg-slate-900/75 backdrop-blur-xs text-white text-[11px] font-mono font-bold shadow-xs">
                              {tutorial.code}
                            </span>
                          )}
                        </div>

                        {canManage && (
                          <div
                            className="flex items-center gap-1 pointer-events-auto"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenEditTutorial(tutorial)}
                              aria-label={`แก้ไข ${tutorial.title}`}
                              title="แก้ไข"
                              className="min-w-9 min-h-9 rounded-xl bg-white/92 backdrop-blur-xs border border-slate-200/80 text-slate-700 hover:text-[var(--theme-main)] hover:bg-white shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Pencil aria-hidden="true" className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTutorialTarget(tutorial)}
                              aria-label={`ลบ ${tutorial.title}`}
                              title="ลบ"
                              className="min-w-9 min-h-9 rounded-xl bg-white/92 backdrop-blur-xs border border-slate-200/80 text-rose-600 hover:bg-rose-50 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-4 flex-1 flex flex-col gap-3">
                      <div className="space-y-1">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-[var(--theme-main)] transition-colors">
                          {tutorial.title}
                        </h2>
                        {tutorial.description && (
                          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                            {tutorial.description}
                          </p>
                        )}
                      </div>

                      {/* Badges: Type + Banknote/unit + Standard Rate */}
                      <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-bold ${typeMeta.badgeClass}`}
                        >
                          {typeMeta.shortLabel}
                        </span>
                        {banknoteCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[11px] font-bold">
                            <Banknote aria-hidden="true" className="w-3.5 h-3.5 text-emerald-600" />
                            {banknoteCount.toLocaleString('th-TH')} ใบ/{unitLabel}
                          </span>
                        )}
                        {itemType !== 'banknote' && (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-bold">
                            {formatMoney(rate)} / {unitLabel}
                          </span>
                        )}
                      </div>

                      {/* Footer: Media & Step Counts */}
                      <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          {stepsCount > 0 && (
                            <span
                              className="inline-flex items-center gap-1 font-semibold"
                              title={`${stepsCount} ขั้นตอน`}
                            >
                              <ListOrdered aria-hidden="true" className="w-3.5 h-3.5 text-slate-400" />
                              {stepsCount}
                            </span>
                          )}
                          {photosCount > 0 && (
                            <span
                              className="inline-flex items-center gap-1 font-semibold"
                              title={`รูปภาพ ${photosCount} รูป`}
                            >
                              <ImageIcon aria-hidden="true" className="w-3.5 h-3.5 text-sky-500" />
                              {photosCount}
                            </span>
                          )}
                          {youtubeCount > 0 && (
                            <span
                              className="inline-flex items-center gap-1 font-semibold"
                              title={`YouTube ${youtubeCount} คลิป`}
                            >
                              <Youtube aria-hidden="true" className="w-3.5 h-3.5 text-rose-500" />
                              {youtubeCount}
                            </span>
                          )}
                          {driveVideoCount > 0 && (
                            <span
                              className="inline-flex items-center gap-1 font-semibold"
                              title={`วิดีโอ Drive ${driveVideoCount} คลิป`}
                            >
                              <Film aria-hidden="true" className="w-3.5 h-3.5 text-indigo-500" />
                              {driveVideoCount}
                            </span>
                          )}
                          {stepsCount === 0 &&
                            photosCount === 0 &&
                            youtubeCount === 0 &&
                            driveVideoCount === 0 && (
                              <span className="text-slate-400">ข้อความแนะนำ</span>
                            )}
                        </div>

                        <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[var(--theme-main)] shrink-0">
                          ดูวิธีทำ
                          <ChevronRight
                            aria-hidden="true"
                            className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                          />
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Product Viewer Modal */}
      <ProductViewerModal
        isOpen={Boolean(viewingProduct)}
        onClose={() => setViewingProduct(null)}
        product={viewingProduct}
        tutorials={tutorials}
        canManage={canManage}
        onEdit={canManage ? handleOpenEditProduct : null}
        onOpenTutorial={(matchedTutorial) => {
          if (matchedTutorial) {
            setViewingProduct(null);
            setViewingTutorial(matchedTutorial);
          }
        }}
      />

      {/* Product Create / Edit Modal */}
      {canManage && (
        <ProductFormModal
          isOpen={productFormState.open}
          onClose={() => setProductFormState({ open: false, product: null })}
          initialProduct={productFormState.product}
          tutorials={tutorials}
          userProfile={userProfile}
          driveFolderId={tutorialsDriveFolderId}
          driveUploadUrl={driveUploadUrl}
          onSaved={handleSavedProduct}
          onToast={notify}
        />
      )}

      {/* Tutorial Viewer Modal */}
      <TutorialViewerModal
        isOpen={Boolean(viewingTutorial)}
        onClose={() => setViewingTutorial(null)}
        tutorial={viewingTutorial}
        canManage={canManage}
        onEdit={canManage ? handleOpenEditTutorial : null}
        onDelete={canManage ? (t) => setDeleteTutorialTarget(t) : null}
      />

      {/* Tutorial Create / Edit Modal */}
      {canManage && (
        <TutorialFormModal
          isOpen={formModalState.open}
          onClose={() => setFormModalState({ open: false, tutorial: null })}
          initialTutorial={formModalState.tutorial}
          userProfile={userProfile}
          driveFolderId={tutorialsDriveFolderId}
          driveUploadUrl={driveUploadUrl}
          onSaved={handleSavedTutorial}
          onToast={notify}
        />
      )}

      {/* Delete Product Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteProductTarget)}
        type="danger"
        title="ยืนยันการลบสินค้า"
        message={
          deleteProductTarget
            ? `ต้องการลบสินค้า "${deleteProductTarget.name}" ใช่หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้`
            : ''
        }
        confirmText="ลบสินค้า"
        cancelText="ยกเลิก"
        isLoading={isDeleting}
        onConfirm={handleConfirmDeleteProduct}
        onCancel={() => {
          if (!isDeleting) setDeleteProductTarget(null);
        }}
      />

      {/* Delete Tutorial Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTutorialTarget)}
        type="danger"
        title="ยืนยันการลบรายการย่อย / วิธีทำ"
        message={
          deleteTutorialTarget
            ? `ต้องการลบ "${deleteTutorialTarget.title}" ใช่หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้`
            : ''
        }
        confirmText="ลบรายการ"
        cancelText="ยกเลิก"
        isLoading={isDeleting}
        onConfirm={handleConfirmDeleteTutorial}
        onCancel={() => {
          if (!isDeleting) setDeleteTutorialTarget(null);
        }}
      />

      {/* Local Toast fallback when parent does not provide showToast */}
      {localToast && typeof showToast !== 'function' && (
        <Toast
          key={localToast.id}
          message={localToast.message}
          type={localToast.type}
          onClose={() => setLocalToast(null)}
        />
      )}
    </div>
  );
}
