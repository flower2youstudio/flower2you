const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');

async function loadSyncServiceHarness(respond = () => ({ data: [], error: null })) {
  const queries = [];
  const listeners = [];

  const client = {
    auth: { getSession: async () => ({ data: { session: null } }) },
    from(table) {
      const q = { table, calls: {} };
      for (const method of ['select', 'eq', 'in', 'limit', 'maybeSingle', 'single']) {
        q[method] = (...args) => {
          q.calls[method] = args;
          return q;
        };
      }
      q.then = (ok, fail) => {
        queries.push(q);
        return Promise.resolve().then(() => respond(q)).then(ok, fail);
      };
      return q;
    },
    channel(name) {
      return {
        name,
        on(event, filter, cb) {
          listeners.push({ channel: name, event, filter, cb });
          return this;
        },
        subscribe() {
          return this;
        },
        send: async () => 'ok'
      };
    },
    removeChannel() {}
  };

  const schemas = await import(pathToFileURL(path.join(root, 'src/schemas/index.js')));
  const context = vm.createContext({
    console: { log() {}, warn() {}, error() {} },
    Date,
    Map,
    Set,
    Promise,
    JSON,
    Uint8Array,
    Math
  });

  const mod = new vm.SourceTextModule(
    fs.readFileSync(path.join(root, 'src/services/syncService.js'), 'utf8'),
    { context }
  );
  await mod.link((specifier) => {
    const exports = specifier.includes('supabaseClient')
      ? { supabase: client, getActiveClient: () => client }
      : specifier === './db'
        ? { db: {} }
        : specifier.includes('warehouseService')
          ? { resetWarehouseAuthSession: () => {} }
          : schemas;
    return new vm.SyntheticModule(
      Object.keys(exports),
      function () {
        for (const [k, v] of Object.entries(exports)) this.setExport(k, v);
      },
      { context }
    );
  });
  await mod.evaluate();

  return { api: mod.namespace, queries, listeners };
}

test('1. resolveRolePermissions — canManageTasks & canManageTutorials (fail-closed, admin, manager, worker)', async () => {
  const { resolveRolePermissions } = await import(
    pathToFileURL(path.join(root, 'src/utils/rolePermissions.js'))
  );

  const matrix = {
    admin: {
      allowed_pages: ['Home', 'Calendar', 'Plans', 'Checklists', 'Tasks', 'Tutorials', 'Settings'],
      can_edit_pricing: true,
      can_delete_project: true,
      can_borrow_tools: true,
      can_manage_users: true,
      can_manage_tasks: true,
      can_manage_tutorials: true
    },
    manager: {
      allowed_pages: ['Home', 'Plans', 'Tasks', 'Tutorials'],
      can_edit_pricing: false,
      can_delete_project: false,
      can_borrow_tools: true,
      can_manage_users: false,
      can_manage_tasks: true,
      can_manage_tutorials: true
    },
    technician: {
      allowed_pages: ['Home', 'Plans', 'Tasks', 'Tutorials'],
      can_edit_pricing: false,
      can_delete_project: false,
      can_borrow_tools: true,
      can_manage_users: false,
      can_manage_tasks: false,
      can_manage_tutorials: false
    }
  };

  // Fail-closed when userProfile is missing
  const emptyPerms = resolveRolePermissions(null, matrix);
  assert.equal(emptyPerms.canManageTasks, false);
  assert.equal(emptyPerms.canManageTutorials, false);

  // Admin always has both even without matrix
  const adminPerms = resolveRolePermissions({ role: 'admin' }, null);
  assert.equal(adminPerms.isAdmin, true);
  assert.equal(adminPerms.canManageTasks, true);
  assert.equal(adminPerms.canManageTutorials, true);

  // Custom manager role gets both from permission matrix
  const managerPerms = resolveRolePermissions({ role: 'manager' }, matrix);
  assert.equal(managerPerms.isAdmin, false);
  assert.equal(managerPerms.canManageTasks, true);
  assert.equal(managerPerms.canManageTutorials, true);
  assert.equal(managerPerms.canManageUsers, false);

  // Regular worker is denied both
  const workerPerms = resolveRolePermissions({ role: 'technician' }, matrix);
  assert.equal(workerPerms.canManageTasks, false);
  assert.equal(workerPerms.canManageTutorials, false);

  // Direct profile flags fallback when permissionMatrix is null
  const directFlagPerms = resolveRolePermissions(
    { role: 'lead_florist', can_manage_tasks: true, can_manage_tutorials: false },
    null
  );
  assert.equal(directFlagPerms.canManageTasks, true);
  assert.equal(directFlagPerms.canManageTutorials, false);
});

test('2. mergeWorkAssignmentWageItems — strictly accepts waiting_payout/paid and filters all other statuses & voided rows', async () => {
  const { mergeWorkAssignmentWageItems } = await import(
    pathToFileURL(path.join(root, 'src/utils/helperPayrollMath.js'))
  );

  const rawRows = [
    {
      id: 'wa-open',
      status: 'open',
      assignee_staff_id: 'STF-10',
      total_amount: 500,
      is_voided: false
    },
    {
      id: 'wa-assigned',
      status: 'assigned',
      assignee_staff_id: 'STF-10',
      total_amount: 500,
      is_voided: false
    },
    {
      id: 'wa-in-progress',
      status: 'in_progress',
      assignee_staff_id: 'STF-10',
      total_amount: 500,
      is_voided: false
    },
    {
      id: 'wa-pending-review',
      status: 'pending_review',
      assignee_staff_id: 'STF-10',
      total_amount: 500,
      is_voided: false
    },
    {
      id: 'wa-revision',
      status: 'revision_requested',
      assignee_staff_id: 'STF-10',
      total_amount: 500,
      is_voided: false
    },
    {
      id: 'wa-rejected',
      status: 'rejected',
      assignee_staff_id: 'STF-10',
      total_amount: 500,
      is_voided: false
    },
    {
      id: 'wa-cancelled',
      status: 'cancelled',
      assignee_staff_id: 'STF-10',
      total_amount: 500,
      is_voided: false
    },
    {
      id: 'wa-voided',
      status: 'waiting_payout',
      assignee_staff_id: 'STF-10',
      total_amount: 999,
      is_voided: true
    },
    {
      id: 'wa-no-assignee',
      status: 'waiting_payout',
      assignee_staff_id: '',
      total_amount: 400,
      is_voided: false
    },
    {
      id: 'wa-ready-1',
      task_code: 'TK-2612-001',
      project_id: 'P-0100',
      projects: { id: 'P-0100', name: 'ช่อธนบัตรลูกค้า VIP' },
      title: 'พับดอกไม้ธนบัตร 50 ใบ',
      assignee_staff_id: 'STF-10',
      assigned_date: '2026-12-05',
      quantity: 50,
      unit_label: 'ใบ',
      unit_rate: 10,
      total_amount: 500,
      effective_amount: 550,
      status: 'waiting_payout',
      payout_status: 'ready',
      settlement_id: null,
      is_voided: false
    },
    {
      id: 'wa-paid-1',
      task_code: 'TK-2612-002',
      project_id: 'P-0101',
      projects: { id: 'P-0101', name: 'ซุ้มงานแต่ง' },
      title: 'ขึ้นโครงซุ้ม',
      assignee_staff_id: 'STF-10',
      assigned_date: '2026-12-06',
      quantity: 1,
      unit_label: 'ชุด',
      unit_rate: 800,
      total_amount: 800,
      status: 'paid',
      payout_status: 'paid',
      settlement_id: null,
      payout_slip_url: 'https://example.com/slip.jpg',
      is_voided: false
    },
    // Duplicate id should deduplicate
    {
      id: 'wa-ready-1',
      task_code: 'TK-2612-001',
      project_id: 'P-0100',
      projects: { id: 'P-0100', name: 'ช่อธนบัตรลูกค้า VIP' },
      title: 'พับดอกไม้ธนบัตร 50 ใบ',
      assignee_staff_id: 'STF-10',
      assigned_date: '2026-12-05',
      quantity: 50,
      unit_label: 'ใบ',
      unit_rate: 10,
      total_amount: 500,
      effective_amount: 550,
      status: 'waiting_payout',
      payout_status: 'ready',
      settlement_id: null,
      is_voided: false
    }
  ];

  const merged = mergeWorkAssignmentWageItems(rawRows);
  assert.equal(merged.length, 2, 'Only waiting_payout and paid non-voided assigned rows should be kept');

  const ready = merged.find((i) => i.id === 'wa-ready-1');
  assert.ok(ready);
  assert.equal(ready.source, 'WORK_ASSIGNMENT');
  assert.equal(ready.staffId, 'STF-10');
  assert.equal(ready.projectId, 'P-0100');
  assert.equal(ready.projectName, 'ช่อธนบัตรลูกค้า VIP');
  assert.equal(ready.taskCode, 'TK-2612-001');
  assert.equal(ready.quantity, 50);
  assert.equal(ready.unitLabel, 'ใบ');
  assert.equal(ready.unitRate, 10);
  assert.equal(ready.amount, 550, 'effective_amount should override total_amount');
  assert.equal(ready.status, 'waiting_payout');
  assert.equal(ready.payoutStatus, 'unpaid');

  const paid = merged.find((i) => i.id === 'wa-paid-1');
  assert.ok(paid);
  assert.equal(paid.amount, 800);
  assert.equal(paid.status, 'paid');
  assert.equal(paid.payoutStatus, 'paid');
  assert.equal(paid.slipUrl, 'https://example.com/slip.jpg');
});

test('3. computeHelperStatement — combines DAILY_WAGE + PROJECT_WAGE + WORK_ASSIGNMENT + ADVANCE + SETTLEMENT with zero double-counting and formats LINE summary', async () => {
  const {
    mergeProjectWageItems,
    mergeWorkAssignmentWageItems,
    computeHelperStatement,
    buildHelperLineSummaryText
  } = await import(pathToFileURL(path.join(root, 'src/utils/helperPayrollMath.js')));

  const staffId = 'STF-77';

  const ledgerEntries = [
    {
      id: 'dw-1',
      staff_id: staffId,
      entry_type: 'DAILY_WAGE',
      entry_date: '2026-12-01',
      amount: 600,
      note: 'เตรียมหน้าร้าน',
      payout_status: 'unpaid',
      settlement_id: null
    },
    {
      id: 'adv-1',
      staff_id: staffId,
      entry_type: 'ADVANCE',
      entry_date: '2026-12-08',
      amount: 500,
      note: 'เบิกล่วงหน้า',
      payout_status: 'applied',
      settlement_id: null
    },
    {
      id: 'set-1',
      staff_id: staffId,
      entry_type: 'SETTLEMENT',
      entry_date: '2026-12-10',
      amount: 400,
      note: 'โอนเคลียร์บางส่วน',
      voucher_no: 'PAY-2612-001',
      payout_status: 'applied',
      settlement_id: null
    }
  ];

  const projectWageItems = mergeProjectWageItems([
    {
      id: 'pw-1',
      project_id: 'P-0301',
      category: 'ค่าจ้าง',
      detail: 'จัดช่อหลัก',
      quantity: 1,
      unit_price: 700,
      price: 700,
      item_date: '2026-12-02',
      is_voided: false,
      helper_staff_id: staffId,
      payout_status: 'unpaid',
      settlement_id: null,
      projects: { id: 'P-0301', name: 'งานวันเกิดคุณเอ' }
    }
  ]);

  const workAssignmentWageItems = mergeWorkAssignmentWageItems([
    {
      id: 'wa-1',
      task_code: 'TK-2612-010',
      project_id: 'P-0301',
      projects: { id: 'P-0301', name: 'งานวันเกิดคุณเอ' },
      title: 'พับดอกไม้ 30 ดอก',
      assignee_staff_id: staffId,
      assigned_date: '2026-12-03',
      quantity: 30,
      unit_label: 'ดอก',
      unit_rate: 15,
      total_amount: 450,
      status: 'waiting_payout',
      payout_status: 'ready',
      settlement_id: null,
      is_voided: false
    },
    {
      // Directly paid work assignment (no settlement_id -> netDelta = 0, counted in earnedTotal & paidDirectlyTotal)
      id: 'wa-2',
      task_code: 'TK-2612-011',
      project_id: 'P-0302',
      projects: { id: 'P-0302', name: 'งานรับปริญญา' },
      title: 'ห่อกระดาษพิเศษ',
      assignee_staff_id: staffId,
      assigned_date: '2026-12-04',
      quantity: 2,
      unit_label: 'ช่อ',
      unit_rate: 150,
      total_amount: 300,
      status: 'paid',
      payout_status: 'paid',
      settlement_id: null,
      is_voided: false
    },
    {
      // Settled via set-1 -> netDelta = +400, offset by set-1 (-400) -> ZERO double counting!
      id: 'wa-3',
      task_code: 'TK-2612-012',
      project_id: 'P-0302',
      title: 'ติดริบบิ้น',
      assignee_staff_id: staffId,
      assigned_date: '2026-12-05',
      quantity: 1,
      unit_label: 'ชุด',
      unit_rate: 400,
      total_amount: 400,
      status: 'paid',
      payout_status: 'paid',
      settlement_id: 'set-1',
      is_voided: false
    },
    {
      // Pending review must never enter payroll
      id: 'wa-ignored',
      title: 'ยังไม่ตรวจ',
      assignee_staff_id: staffId,
      assigned_date: '2026-12-06',
      total_amount: 9999,
      status: 'pending_review',
      is_voided: false
    }
  ]);

  const stmt = computeHelperStatement({
    staffId,
    projectWageItems,
    workAssignmentWageItems,
    ledgerEntries,
    startDate: '2026-12-01',
    endDate: '2026-12-31'
  });

  assert.equal(stmt.dailyCount, 1);
  assert.equal(stmt.dailyTotal, 600);
  assert.equal(stmt.projectCount, 1);
  assert.equal(stmt.projectTotal, 700);
  assert.equal(stmt.workAssignmentCount, 3);
  assert.equal(stmt.workAssignmentTotal, 450 + 300 + 400);
  assert.equal(stmt.earnedTotal, 600 + 700 + 1150);
  assert.equal(stmt.paidDirectlyCount, 1, 'Only wa-2 (paid without settlementId) is direct-paid');
  assert.equal(stmt.paidDirectlyTotal, 300);
  assert.equal(stmt.advanceTotal, 500);
  assert.equal(stmt.settlementTotal, 400);

  // Closing balance = earned(2450) - directPaid(300) - advance(500) - settlement(400) = 1250
  assert.equal(stmt.closingBalance, 1250);
  assert.equal(stmt.allTimeNetBalance, 1250);

  // Settleable items must contain unpaid dw-1, pw-1, and wa-1 (NOT wa-2 or wa-3)
  const settleIds = stmt.settleableWorkItems.map((i) => `${i.kind}:${i.id}`).sort();
  assert.deepEqual(settleIds, ['DAILY_WAGE:dw-1', 'PROJECT_WAGE:pw-1', 'WORK_ASSIGNMENT:wa-1']);

  const lineSummary = buildHelperLineSummaryText({
    staffName: 'น้องแจน',
    periodLabel: 'ธันวาคม 2569',
    statement: stmt
  });
  assert.match(lineSummary, /🧩 ค่าจ้างรายชิ้นงาน \(3 งาน\): 1,150 บ\./);
  assert.match(lineSummary, /\[TK-2612-010\] พับดอกไม้ 30 ดอก/);
  assert.match(lineSummary, /ยอดคงเหลือต้องโอนสุทธิ: 1,250 บาท/);
});

test('4. transformUiToSupabase — adds workAssignmentsTotal into total_expenses and subtracts from net_profit without double-adding', async () => {
  const { api } = await loadSyncServiceHarness();

  // Case A: expenses array (3.3A) + workAssignmentsTotal (3.3B)
  const resWithArray = api.transformUiToSupabase({
    id: 'P-9001',
    name: 'โปรเจกต์ทดสอบ P&L',
    wage: 10000,
    deliveryFee: 500,
    expenses: [
      { id: 'e1', category: 'ดอกไม้', price: 2000, is_voided: false },
      { id: 'e2', category: 'ยกเลิก', price: 900, is_voided: true }
    ],
    workAssignmentsTotal: 1200
  });
  assert.equal(resWithArray.projectRow.total_revenue, 10500);
  assert.equal(resWithArray.projectRow.total_expenses, 3200);
  assert.equal(resWithArray.projectRow.net_profit, 7300);

  // Case B: empty expenses array + snake_case work_assignments_total
  const resEmptyExpenses = api.transformUiToSupabase({
    id: 'P-9002',
    wage: 5000,
    expenses: [],
    work_assignments_total: 800
  });
  assert.equal(resEmptyExpenses.projectRow.total_expenses, 800);
  assert.equal(resEmptyExpenses.projectRow.net_profit, 4200);

  // Case C: no expenses array and totalExpenses already provided -> must NOT double-add
  const resDirectTotal = api.transformUiToSupabase({
    id: 'P-9003',
    wage: 10000,
    totalExpenses: 3200,
    workAssignmentsTotal: 1200
  });
  assert.equal(resDirectTotal.projectRow.total_expenses, 3200);
  assert.equal(resDirectTotal.projectRow.net_profit, 6800);
});

test('5. syncService role queries gracefully fall back to ROLE_LEGACY_COLUMNS on missing Work Hub columns & helperPayrollService has zero SELECT *', async () => {
  let rolesCalls = 0;
  const { api, queries } = await loadSyncServiceHarness((q) => {
    if (q.table === 'shop_settings') {
      return { data: { shop_name: 'Flower2you' }, error: null };
    }
    if (q.table === 'staff_users') {
      return { data: [], error: null };
    }
    if (q.table === 'roles') {
      rolesCalls += 1;
      if (rolesCalls === 1) {
        return {
          data: null,
          error: { code: '42703', message: 'column roles.can_manage_tasks does not exist' }
        };
      }
      return {
        data: [{ id: 'r1', name: 'admin', label: 'Admin', allowed_pages: ['Home'] }],
        error: null
      };
    }
    return { data: [], error: null };
  });

  const settings = await api.loadSettingsFromSupabase();
  assert.ok(settings);
  assert.equal(settings.roles.length, 1);
  const roleQueries = queries.filter((q) => q.table === 'roles');
  assert.equal(roleQueries.length, 2);
  assert.equal(roleQueries[0].calls.select[0], api.ROLE_COLUMNS);
  assert.equal(roleQueries[1].calls.select[0], api.ROLE_LEGACY_COLUMNS);

  // DEFAULT_PERMISSION_MATRIX includes Tasks & Tutorials for admin
  assert.ok(api.DEFAULT_PERMISSION_MATRIX.admin.allowed_pages.includes('Tasks'));
  assert.ok(api.DEFAULT_PERMISSION_MATRIX.admin.allowed_pages.includes('Tutorials'));
  assert.equal(api.DEFAULT_PERMISSION_MATRIX.admin.can_manage_tasks, true);
  assert.equal(api.DEFAULT_PERMISSION_MATRIX.admin.can_manage_tutorials, true);
  assert.equal(api.DEFAULT_PERMISSION_MATRIX.technician.can_manage_tasks, false);
  assert.equal(api.DEFAULT_PERMISSION_MATRIX.driver.can_manage_tasks, false);
  assert.equal(api.DEFAULT_PERMISSION_MATRIX.accountant.can_manage_tutorials, false);

  // Zero SELECT * in helperPayrollService.js
  const payrollSvcSrc = fs.readFileSync(
    path.join(root, 'src/services/helperPayrollService.js'),
    'utf8'
  );
  assert.equal(/\.select\(\s*['"`]\*['"`]\s*\)/.test(payrollSvcSrc), false);
  assert.match(payrollSvcSrc, /export const WORK_WAGE_COLUMNS/);
  assert.match(payrollSvcSrc, /export async function toggleWorkAssignmentPaidStatus/);
});
