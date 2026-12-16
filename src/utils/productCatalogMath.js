/**
 * Pure domain math and project row builders for the Products Catalog system.
 * Strictly excludes `banknote` items from cost / profit calculations.
 */

export const SUB_ITEM_TYPE_META = {
  work: {
    key: 'work',
    label: 'งานผลิต / มีวิธีทำ',
    shortLabel: 'งานผลิต',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200'
  },
  material: {
    key: 'material',
    label: 'ค่าวัสดุ / รายจ่าย',
    shortLabel: 'วัสดุ/รายจ่าย',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200'
  },
  banknote: {
    key: 'banknote',
    label: 'ธนบัตร (ไม่หักกำไร)',
    shortLabel: 'ธนบัตร',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
  }
};

function round2(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

function normalizeItemType(rawType) {
  const clean = String(rawType || '').trim().toLowerCase();
  if (clean === 'material' || clean === 'banknote' || clean === 'work') {
    return clean;
  }
  return 'work';
}

function makeRowId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function normalizeYmd(value) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value || '').trim());
  return match ? match[1] : '';
}

function getTodayLocalYmd() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveNumber(primary, fallback = 0) {
  if (primary !== undefined && primary !== null && primary !== '') {
    const n = Number(primary);
    if (Number.isFinite(n)) return n;
  }
  const fb = Number(fallback);
  return Number.isFinite(fb) ? fb : 0;
}

/**
 * Computes cost, banknote count, and estimated profit breakdown for a product catalog item.
 * STRICTLY NEVER adds `banknote` items into `totalCost` (nor `workCost` / `materialCost`).
 *
 * @param {object} product
 * @param {Record<string, object>} tutorialsById
 */
export function computeProductCostBreakdown(product, tutorialsById = {}) {
  const subItems = Array.isArray(product?.sub_items) ? product.sub_items : [];
  const tutorialMap = tutorialsById && typeof tutorialsById === 'object' ? tutorialsById : {};

  let workCost = 0;
  let materialCost = 0;
  let totalBanknoteCount = 0;
  let workCount = 0;
  let materialCount = 0;
  let banknoteCount = 0;

  for (const item of subItems) {
    if (!item || typeof item !== 'object') continue;
    const tutorial = item.tutorial_id ? tutorialMap[item.tutorial_id] || null : null;
    const itemType = normalizeItemType(item.item_type ?? tutorial?.item_type ?? 'work');
    const qty = Math.max(0, resolveNumber(item.quantity, 1));
    const unitCost = Math.max(0, resolveNumber(item.unit_cost, tutorial?.default_unit_rate ?? 0));
    const lineCost = round2(qty * unitCost);

    if (itemType === 'work') {
      workCount += 1;
      workCost += lineCost;
      const bnPerUnit = resolveNumber(item.banknote_per_unit, tutorial?.banknote_per_unit ?? 0);
      if (bnPerUnit > 0) {
        totalBanknoteCount += Math.round(qty * bnPerUnit);
      }
    } else if (itemType === 'material') {
      materialCount += 1;
      materialCost += lineCost;
    } else if (itemType === 'banknote') {
      banknoteCount += 1;
      totalBanknoteCount += Math.round(qty);
      // STRICT: banknote items are customer-supplied currency — NEVER counted in product cost.
    }
  }

  workCost = round2(workCost);
  materialCost = round2(materialCost);
  const totalCost = round2(workCost + materialCost);
  const sellPrice = Math.max(0, round2(resolveNumber(product?.default_sell_price, 0)));
  const estimatedProfit = sellPrice > 0 ? round2(sellPrice - totalCost) : 0;

  return {
    workCost,
    materialCost,
    totalCost,
    totalBanknoteCount,
    workCount,
    materialCount,
    banknoteCount,
    sellPrice,
    estimatedProfit
  };
}

/**
 * Expands a selected product catalog entry into project expense rows, work assignment payloads,
 * banknote summary notes, and an optional quotation row.
 *
 * Strictly excludes `banknote` items from `expenseRows`, `workAssignmentPayloads`, and `summary.totalAddedCost`.
 */
export function buildProjectRowsFromProductSelection({
  product,
  multiplier = 1,
  itemsConfig = [],
  includeInQuotation = false,
  quotationPrice = null,
  projectDate = '',
  deliveryDeadline = null,
  projectId = null,
  tutorialsById = {},
  userId = null
} = {}) {
  const safeMultiplier = Number(multiplier) > 0 && Number.isFinite(Number(multiplier))
    ? Number(multiplier)
    : 1;
  const tutorialMap = tutorialsById && typeof tutorialsById === 'object' ? tutorialsById : {};
  const productSubItems = Array.isArray(product?.sub_items) ? product.sub_items : [];
  const subItemsById = new Map();
  for (const sub of productSubItems) {
    if (sub?.id) subItemsById.set(String(sub.id), sub);
  }

  const effectiveEntries =
    Array.isArray(itemsConfig) && itemsConfig.length > 0
      ? itemsConfig.map((cfg, idx) => {
          const baseSub =
            (cfg?.id && subItemsById.get(String(cfg.id))) ||
            productSubItems[idx] ||
            null;
          return { cfg, baseSub };
        })
      : productSubItems.map((sub) => ({
          cfg: {
            ...sub,
            enabled: true,
            destination: sub.item_type || 'work',
            quantity: round2(Math.max(0, resolveNumber(sub.quantity, 1)) * safeMultiplier)
          },
          baseSub: sub
        }));

  const expenseRows = [];
  const workAssignmentPayloads = [];
  const banknoteNotes = [];

  let expenseTotal = 0;
  let workTotal = 0;
  let totalBanknoteCount = 0;

  const normalizedAssignedDate = normalizeYmd(projectDate) || getTodayLocalYmd();
  const cleanUserId = userId ? String(userId).trim() : null;
  const cleanProjectId = projectId ? String(projectId).trim() : '';

  for (const { cfg, baseSub } of effectiveEntries) {
    if (!cfg || typeof cfg !== 'object') continue;
    if (cfg.enabled === false) continue;

    const tutorialId = cfg.tutorial_id ?? baseSub?.tutorial_id ?? null;
    const tutorial = tutorialId ? tutorialMap[tutorialId] || null : null;

    const destination = normalizeItemType(
      cfg.destination ?? cfg.item_type ?? baseSub?.item_type ?? tutorial?.item_type ?? 'work'
    );

    const name = String(cfg.name ?? baseSub?.name ?? tutorial?.title ?? '').trim();
    if (!name) continue;

    const hasExplicitQty =
      cfg.quantity !== undefined && cfg.quantity !== null && cfg.quantity !== '';
    const quantity = round2(
      hasExplicitQty
        ? Math.max(0, Number(cfg.quantity) || 0)
        : Math.max(0, resolveNumber(baseSub?.quantity, 1)) * safeMultiplier
    );
    if (quantity <= 0) continue;

    const unitLabel =
      String(cfg.unit_label ?? baseSub?.unit_label ?? tutorial?.unit_label ?? 'ชิ้น').trim() ||
      'ชิ้น';

    const unitCost = Math.max(
      0,
      round2(
        resolveNumber(
          cfg.unit_cost,
          resolveNumber(baseSub?.unit_cost, tutorial?.default_unit_rate ?? 0)
        )
      )
    );
    const lineTotal = round2(quantity * unitCost);

    const expenseCategory =
      String(
        cfg.expense_category ??
          baseSub?.expense_category ??
          tutorial?.expense_category ??
          'ค่าอุปกรณ์'
      ).trim() || 'ค่าอุปกรณ์';

    const banknotePerUnit = resolveNumber(
      cfg.banknote_per_unit,
      resolveNumber(baseSub?.banknote_per_unit, tutorial?.banknote_per_unit ?? 0)
    );

    const note = String(cfg.note ?? baseSub?.note ?? '').trim();

    if (destination === 'material') {
      expenseRows.push({
        id: makeRowId(),
        category: expenseCategory,
        detail: note ? `${name} (${note})` : name,
        quantity,
        unitPrice: unitCost,
        unit_price: unitCost,
        price: lineTotal,
        unit_label: unitLabel,
        date: projectDate || '',
        is_voided: false,
        source_product_id: product?.id || null,
        source_product_name: product?.name || ''
      });
      expenseTotal += lineTotal;
    } else if (destination === 'work') {
      const tutorialDesc = String(tutorial?.description || '').trim();
      const combinedDescription = [tutorialDesc, note].filter(Boolean).join('\n');
      const stepsSnapshot = Array.isArray(tutorial?.steps)
        ? tutorial.steps.map((step) => ({ ...step }))
        : [];
      const mediaSnapshot = Array.isArray(tutorial?.media_items)
        ? tutorial.media_items.map((media) => ({ ...media }))
        : [];

      const assigneeStaffId = cfg.assignee_staff_id
        ? String(cfg.assignee_staff_id).trim()
        : null;
      const assigneeLabel = String(cfg.assignee_label || '').trim();
      const deadlineAt = cfg.deadline_at ?? deliveryDeadline ?? null;

      workAssignmentPayloads.push({
        project_id: cleanProjectId,
        tutorial_id: tutorialId || null,
        title: name,
        description: combinedDescription,
        steps_snapshot: stepsSnapshot,
        media_snapshot: mediaSnapshot,
        assignee_staff_id: assigneeStaffId,
        assignee_label: assigneeLabel,
        assigned_date: normalizedAssignedDate,
        deadline_at: deadlineAt,
        quantity,
        unit_label: unitLabel,
        unit_rate: unitCost,
        total_amount: lineTotal,
        status: assigneeStaffId ? 'assigned' : 'open',
        created_by: cleanUserId,
        source_product_id: product?.id || null,
        source_product_name: product?.name || ''
      });
      workTotal += lineTotal;

      if (banknotePerUnit > 0) {
        const bnCount = Math.round(quantity * banknotePerUnit);
        totalBanknoteCount += bnCount;
        banknoteNotes.push(`${name}: ${bnCount} ใบ (${banknotePerUnit} ใบ/${unitLabel})`);
      }
    } else if (destination === 'banknote') {
      // STRICT: banknote items are NOT added to expenseRows, workAssignmentPayloads, or totalAddedCost.
      const bnCount = Math.round(quantity);
      totalBanknoteCount += bnCount;
      banknoteNotes.push(
        note ? `${name}: ${bnCount} ${unitLabel} (${note})` : `${name}: ${bnCount} ${unitLabel}`
      );
    }
  }

  expenseTotal = round2(expenseTotal);
  workTotal = round2(workTotal);

  const banknoteSummaryNote =
    banknoteNotes.length > 0
      ? `ธนบัตรที่ต้องใช้ (${totalBanknoteCount.toLocaleString('en-US')} ใบ): ${banknoteNotes.join(', ')}`
      : '';

  let quotationRow = null;
  if (includeInQuotation) {
    const unitSellPrice = Math.max(
      0,
      round2(
        quotationPrice !== null && quotationPrice !== undefined && quotationPrice !== ''
          ? resolveNumber(quotationPrice, 0)
          : resolveNumber(product?.default_sell_price, 0)
      )
    );
    const quotationTotal = round2(unitSellPrice * safeMultiplier);
    quotationRow = {
      id: makeRowId(),
      category: product?.category || 'สินค้า / แพ็กเกจ',
      detail: product?.name || 'สินค้า',
      quantity: safeMultiplier,
      unitPrice: unitSellPrice,
      unit_price: unitSellPrice,
      price: quotationTotal,
      unit_label: product?.unit_label || 'ชุด',
      date: projectDate || '',
      is_voided: false,
      source_product_id: product?.id || null
    };
  }

  return {
    expenseRows,
    workAssignmentPayloads,
    banknoteSummaryNote,
    quotationRow,
    summary: {
      expenseCount: expenseRows.length,
      expenseTotal,
      workCount: workAssignmentPayloads.length,
      workTotal,
      totalAddedCost: round2(expenseTotal + workTotal),
      totalBanknoteCount
    }
  };
}
