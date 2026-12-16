import React, { useMemo, useState } from 'react';
import {
  Package,
  Pencil,
  BookOpen,
  Banknote,
  Wrench,
  Coins,
  Layers,
  Tag,
  ChevronRight
} from 'lucide-react';
import ModalShell from '../common/ModalShell.jsx';
import ImageViewer from '../common/ImageViewer.jsx';
import {
  SUB_ITEM_TYPE_META,
  computeProductCostBreakdown
} from '../../utils/productCatalogMath.js';
import { processImageUrl } from '../../utils/formatters';

function formatMoney(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '฿0';
  return `฿${num.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })}`;
}

export default function ProductViewerModal({
  isOpen,
  onClose,
  product = null,
  tutorials = [],
  canManage = false,
  onEdit = null,
  onOpenTutorial = null
}) {
  const [viewerState, setViewerState] = useState(null);
  const [failedCoverSrc, setFailedCoverSrc] = useState('');

  const tutorialsById = useMemo(() => {
    const map = {};
    for (const t of Array.isArray(tutorials) ? tutorials : []) {
      if (t?.id) map[t.id] = t;
    }
    return map;
  }, [tutorials]);

  const breakdown = useMemo(
    () => computeProductCostBreakdown(product, tutorialsById),
    [product, tutorialsById]
  );

  const groupedSubItems = useMemo(() => {
    const raw = Array.isArray(product?.sub_items) ? product.sub_items : [];
    const groups = { work: [], material: [], banknote: [] };

    raw.forEach((item, index) => {
      if (!item || typeof item !== 'object') return;
      const tutorial = item.tutorial_id ? tutorialsById[item.tutorial_id] || null : null;
      const itemType =
        item.item_type === 'material' || item.item_type === 'banknote'
          ? item.item_type
          : tutorial?.item_type === 'material' || tutorial?.item_type === 'banknote'
            ? tutorial.item_type
            : 'work';

      groups[itemType].push({
        ...item,
        _index: index,
        _resolvedType: itemType,
        _tutorial: tutorial
      });
    });

    return [
      { type: 'work', meta: SUB_ITEM_TYPE_META.work, items: groups.work },
      { type: 'material', meta: SUB_ITEM_TYPE_META.material, items: groups.material },
      { type: 'banknote', meta: SUB_ITEM_TYPE_META.banknote, items: groups.banknote }
    ].filter((group) => group.items.length > 0);
  }, [product, tutorialsById]);

  if (!product) return null;

  const coverSrc = product.cover_image_url ? processImageUrl(product.cover_image_url) : '';
  const showCoverImage = Boolean(coverSrc) && failedCoverSrc !== coverSrc;
  const totalSubItems = Array.isArray(product.sub_items) ? product.sub_items.length : 0;

  const footer = (
    <div className="flex items-center justify-end gap-2.5">
      <button
        type="button"
        onClick={onClose}
        className="min-h-11 px-4 sm:px-5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-bold transition-colors cursor-pointer"
      >
        ปิดหน้าต่าง
      </button>
      {canManage && typeof onEdit === 'function' && (
        <button
          type="button"
          onClick={() => onEdit(product)}
          className="min-h-11 px-5 rounded-xl bg-[var(--theme-main)] hover:bg-[var(--theme-hover)] text-[var(--theme-on-main)] text-sm font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
        >
          <Pencil aria-hidden="true" className="w-4 h-4" />
          แก้ไขสินค้า
        </button>
      )}
    </div>
  );

  return (
    <>
      <ModalShell
        isOpen={isOpen}
        onClose={() => {
          if (viewerState) return;
          onClose?.();
        }}
        size="max-w-3xl"
        title={product.name || 'รายละเอียดสินค้า'}
        subtitle={
          [
            product.category || 'สินค้า',
            product.code ? `รหัส ${product.code}` : '',
            `หน่วย: ${product.unit_label || 'ชุด'}`
          ]
            .filter(Boolean)
            .join(' • ')
        }
        footer={footer}
      >
        <div className="space-y-5">
          {/* Top Overview: Cover + Info */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
            <div className="sm:col-span-5">
              {showCoverImage ? (
                <button
                  type="button"
                  onClick={() =>
                    setViewerState({
                      src: product.cover_image_url,
                      title: product.name || 'รูปปกสินค้า'
                    })
                  }
                  className="w-full aspect-[16/10] rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 block cursor-pointer group"
                >
                  <img
                    src={coverSrc}
                    alt={product.name || 'รูปปกสินค้า'}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedCoverSrc(coverSrc)}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </button>
              ) : (
                <div className="w-full aspect-[16/10] rounded-2xl bg-gradient-to-br from-slate-100 via-slate-50 to-[var(--theme-light)]/50 border border-slate-200/80 flex flex-col items-center justify-center text-slate-400 gap-1.5">
                  <Package aria-hidden="true" className="w-9 h-9 text-slate-300" />
                  <span className="text-xs font-medium">ไม่มีรูปปกสินค้า</span>
                </div>
              )}
            </div>

            <div className="sm:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--theme-light)] text-[var(--theme-ink)] text-xs font-bold">
                  <Tag aria-hidden="true" className="w-3 h-3" />
                  {product.category || 'สินค้า'}
                </span>
                {product.code && (
                  <span className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-xs font-mono font-bold">
                    {product.code}
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200/80 text-slate-600 text-xs font-semibold">
                  {totalSubItems} รายการย่อย
                </span>
              </div>

              {product.description ? (
                <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {product.description}
                </p>
              ) : (
                <p className="text-xs text-slate-400 italic">ไม่มีคำอธิบายเพิ่มเติม</p>
              )}

              {/* Cost Breakdown Grid */}
              <div className="grid grid-cols-2 gap-2.5 pt-1 tabular-nums">
                <div className="p-3 rounded-2xl bg-slate-900 text-white">
                  <div className="text-[11px] font-medium text-slate-300">ต้นทุนรวมต่อชุด</div>
                  <div className="text-lg font-black mt-0.5">{formatMoney(breakdown.totalCost)}</div>
                </div>

                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200/80">
                  <div className="text-[11px] font-semibold text-emerald-700">ราคาขายตั้งต้น</div>
                  <div className="text-lg font-black text-emerald-900 mt-0.5">
                    {breakdown.sellPrice > 0 ? formatMoney(breakdown.sellPrice) : 'ไม่ระบุ'}
                  </div>
                  {breakdown.sellPrice > 0 && (
                    <div
                      className={`text-[11px] font-bold mt-0.5 ${
                        breakdown.estimatedProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      กำไรเบื้องต้น {formatMoney(breakdown.estimatedProfit)}
                    </div>
                  )}
                </div>

                <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200/70 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-indigo-700 inline-flex items-center gap-1">
                    <Wrench aria-hidden="true" className="w-3.5 h-3.5" />
                    ค่าแรง/งานผลิต
                  </span>
                  <span className="text-xs sm:text-sm font-black text-indigo-900">
                    {formatMoney(breakdown.workCost)}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200/70 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-rose-700 inline-flex items-center gap-1">
                    <Coins aria-hidden="true" className="w-3.5 h-3.5" />
                    ค่าวัสดุ
                  </span>
                  <span className="text-xs sm:text-sm font-black text-rose-900">
                    {formatMoney(breakdown.materialCost)}
                  </span>
                </div>
              </div>

              {breakdown.totalBanknoteCount > 0 && (
                <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs font-bold flex items-center justify-between gap-2 tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Banknote aria-hidden="true" className="w-4 h-4 text-amber-600" />
                    ธนบัตรรวม (ไม่นับรวมในต้นทุน)
                  </span>
                  <span>{breakdown.totalBanknoteCount.toLocaleString('th-TH')} ใบ</span>
                </div>
              )}
            </div>
          </div>

          {/* Sub-items List Grouped by Type */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Layers aria-hidden="true" className="w-4 h-4 text-[var(--theme-main)]" />
                รายการย่อยประกอบสินค้า ({totalSubItems})
              </h3>
            </div>

            {groupedSubItems.length === 0 ? (
              <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs sm:text-sm text-slate-500">
                ยังไม่มีรายการย่อยในสินค้านี้
              </div>
            ) : (
              <div className="space-y-4">
                {groupedSubItems.map((group) => (
                  <div key={group.type} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${group.meta.badgeClass}`}
                      >
                        {group.meta.label}
                      </span>
                      <span className="text-xs font-semibold text-slate-400 tabular-nums">
                        {group.items.length} รายการ
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
                      {group.items.map((item) => {
                        const qty = Number(item.quantity || 1);
                        const unit =
                          item.unit_label ||
                          item._tutorial?.unit_label ||
                          (group.type === 'banknote' ? 'ใบ' : 'ชิ้น');
                        const unitCost =
                          group.type === 'banknote'
                            ? 0
                            : Number(
                                item.unit_cost !== undefined && item.unit_cost !== null
                                  ? item.unit_cost
                                  : item._tutorial?.default_unit_rate || 0
                              );
                        const lineTotal = Math.round(qty * unitCost * 100) / 100;

                        return (
                          <div
                            key={item.id || item._index}
                            className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70 transition-colors"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-slate-900">
                                  {item.name || item._tutorial?.title || 'รายการย่อย'}
                                </span>
                                {group.type === 'material' && item.expense_category && (
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                    {item.expense_category}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
                                <span>
                                  จำนวน {qty.toLocaleString('th-TH')} {unit}
                                </span>
                                {group.type !== 'banknote' && (
                                  <span>
                                    ({formatMoney(unitCost)} / {unit})
                                  </span>
                                )}
                                {item.note && <span className="text-slate-400">• {item.note}</span>}
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                              {group.type === 'banknote' ? (
                                <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-xs font-bold tabular-nums">
                                  {Math.round(qty).toLocaleString('th-TH')} {unit}
                                </span>
                              ) : (
                                <span className="text-sm font-bold text-slate-900 tabular-nums">
                                  {formatMoney(lineTotal)}
                                </span>
                              )}

                              {item._tutorial && typeof onOpenTutorial === 'function' && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTutorial(item._tutorial)}
                                  className="min-h-9 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 text-indigo-700 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <BookOpen aria-hidden="true" className="w-3.5 h-3.5" />
                                  ดูวิธีทำ
                                  <ChevronRight aria-hidden="true" className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </ModalShell>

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
