const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  createProductionPgHarness,
  setAuthUser,
  ADMIN_AUTH_ID,
  ACCOUNTANT_AUTH_ID,
  TECH_AUTH_ID,
  DRIVER_AUTH_ID,
  UNMAPPED_AUTH_ID
} = require('./helpers/productionFixture.cjs');

const WORK_HUB_SQL_PATH = path.resolve(__dirname, '../database_scripts/add_work_hub_system.sql');
const WORK_HUB_SQL = fs.readFileSync(WORK_HUB_SQL_PATH, 'utf8');

const FORBIDDEN_FINANCIAL_KEYS = new Set([
  'wage',
  'delivery_fee',
  'deposit_amount',
  'total_revenue',
  'total_expenses',
  'net_profit',
  'payment_status',
  'slips',
  'unit_price',
  'price',
  'backdrop_cost',
  'floral_cost',
  'total_cost',
  'markup_percent',
  'final_price',
  'customer_support_total'
]);

function assertNoFinancialFields(obj, pathPrefix = 'root') {
  if (obj === null || obj === undefined || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => assertNoFinancialFields(item, `${pathPrefix}[${idx}]`));
    return;
  }
  for (const [key, value] of Object.entries(obj)) {
    assert.ok(
      !FORBIDDEN_FINANCIAL_KEYS.has(key),
      `Forbidden financial field "${key}" leaked at ${pathPrefix}.${key}`
    );
    assertNoFinancialFields(value, `${pathPrefix}.${key}`);
  }
}

async function createWorkHubHarness(t) {
  const pg = await createProductionPgHarness({ staffIdType: 'text' });
  t.after(async () => {
    await pg.close();
  });

  await setAuthUser(pg, null, null);
  await pg.exec(`
    ALTER TABLE public.projects
      ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'งานจัดดอกไม้',
      ADD COLUMN IF NOT EXISTS artist_name TEXT,
      ADD COLUMN IF NOT EXISTS customer_name TEXT,
      ADD COLUMN IF NOT EXISTS location_name TEXT,
      ADD COLUMN IF NOT EXISTS transport_status TEXT DEFAULT 'preparing',
      ADD COLUMN IF NOT EXISTS delivery_date_display TEXT,
      ADD COLUMN IF NOT EXISTS raw_delivery_start TEXT,
      ADD COLUMN IF NOT EXISTS wage NUMERIC(12,2) DEFAULT 0,
      ADD COLUMN IF NOT EXISTS total_revenue NUMERIC(12,2) DEFAULT 0,
      ADD COLUMN IF NOT EXISTS total_expenses NUMERIC(12,2) DEFAULT 0,
      ADD COLUMN IF NOT EXISTS net_profit NUMERIC(12,2) DEFAULT 0,
      ADD COLUMN IF NOT EXISTS customer_support_total NUMERIC(12,2) DEFAULT 0,
      ADD COLUMN IF NOT EXISTS slips TEXT[] DEFAULT '{}';

    CREATE TABLE IF NOT EXISTS public.project_expenses (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      detail TEXT DEFAULT '',
      quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
      unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
      price NUMERIC(12,2) NOT NULL DEFAULT 0,
      item_date DATE,
      sort_order INT DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
    );

    CREATE TABLE IF NOT EXISTS public.project_customer_support (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
      denomination INT NOT NULL,
      quantity INT NOT NULL DEFAULT 0,
      price NUMERIC(14,2) NOT NULL DEFAULT 0,
      item_date DATE,
      sort_order INT DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
    );

    UPDATE public.projects
    SET category = 'งานคอนเสิร์ต',
        artist_name = 'Billkin',
        customer_name = 'BK Fanclub',
        location_name = 'Impact Arena',
        deal_status = 'confirmed',
        transport_status = 'preparing',
        project_datetime = '2026-12-15T10:00:00+07:00',
        delivery_date_display = '15 ธ.ค. 2569 10:00',
        raw_delivery_start = '2026-12-15T10:00:00+07:00',
        wage = 10000,
        total_revenue = 10000,
        total_expenses = 0,
        net_profit = 10000,
        customer_support_total = 5000,
        slips = ARRAY['https://drive.google.com/uc?id=top_secret_slip']
    WHERE id = 'P-0001';
  `);

  // Apply Work Hub SQL migration
  await pg.exec(WORK_HUB_SQL);

  // Grant technician & driver roles 'Tasks' and 'Tutorials' page access (non-managers)
  await pg.exec(`
    UPDATE public.roles
    SET allowed_pages = array_cat(allowed_pages, ARRAY['Tasks', 'Tutorials']),
        can_manage_tasks = false,
        can_manage_tutorials = false
    WHERE lower(name) IN ('technician', 'driver');
  `);

  // Look up TEXT staff IDs
  const staffRes = await pg.query(`SELECT id, auth_user_id::TEXT AS auth_user_id, username, full_name FROM public.staff_users`);
  const byAuth = {};
  for (const row of staffRes.rows) {
    byAuth[row.auth_user_id] = row;
  }

  return {
    pg,
    staff: {
      admin: byAuth[ADMIN_AUTH_ID],
      accountant: byAuth[ACCOUNTANT_AUTH_ID],
      tech: byAuth[TECH_AUTH_ID],
      driver: byAuth[DRIVER_AUTH_ID]
    }
  };
}

test('1. Idempotency: running add_work_hub_system.sql twice succeeds cleanly', async (t) => {
  const { pg } = await createWorkHubHarness(t);

  await setAuthUser(pg, null, null);
  await pg.exec(WORK_HUB_SQL);

  // Verify admin role has both flags & pages without duplicates
  const roleRes = await pg.query(`
    SELECT can_manage_tasks, can_manage_tutorials, allowed_pages
    FROM public.roles
    WHERE lower(name) = 'admin'
  `);
  assert.equal(roleRes.rows.length, 1);
  assert.equal(roleRes.rows[0].can_manage_tasks, true);
  assert.equal(roleRes.rows[0].can_manage_tutorials, true);
  const pages = roleRes.rows[0].allowed_pages;
  assert.equal(pages.filter((p) => p === 'Tasks').length, 1);
  assert.equal(pages.filter((p) => p === 'Tutorials').length, 1);

  // Verify all 8 tables exist and all staff_users FKs are TEXT
  const fkRes = await pg.query(`
    SELECT c.table_name, c.column_name, c.data_type
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND (c.table_name, c.column_name) IN (
        ('tutorials', 'created_by'),
        ('work_assignments', 'assignee_staff_id'),
        ('work_assignments', 'rejected_by_staff_id'),
        ('work_assignments', 'created_by'),
        ('work_assignments', 'reviewed_by'),
        ('work_assignment_logs', 'actor_staff_id'),
        ('work_assignment_reads', 'staff_id'),
        ('line_bots', 'linked_staff_id'),
        ('staff_line_bindings', 'staff_id'),
        ('notification_logs', 'recipient_staff_id')
      )
  `);
  assert.equal(fkRes.rows.length, 10);
  for (const row of fkRes.rows) {
    assert.equal(row.data_type, 'text', `${row.table_name}.${row.column_name} must be TEXT`);
  }
});

test('2. Worker RLS isolation: secrets, cross-worker tasks, and direct UPDATE blocked', async (t) => {
  const { pg, staff } = await createWorkHubHarness(t);

  // Admin seeds secrets & tasks for both workers
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');

  const botRes = await pg.query(`
    INSERT INTO public.line_bots (name, channel_access_token, channel_secret, linked_staff_id)
    VALUES ('Bot Tech', 'secret-token-xyz', 'secret-hmac-xyz', $1)
    RETURNING id
  `, [staff.tech.id]);
  const botId = botRes.rows[0].id;

  await pg.query(`
    INSERT INTO public.discord_webhooks (name, webhook_url)
    VALUES ('Ops Channel', 'https://discord.com/api/webhooks/123/secret')
  `);

  await pg.query(`
    INSERT INTO public.staff_line_bindings (staff_id, bot_id, line_user_id, line_display_name)
    VALUES ($1, $2, 'U_TECH_001', 'Tech Line'), ($3, $2, 'U_DRV_001', 'Driver Line')
  `, [staff.tech.id, botId, staff.driver.id]);

  const techTaskRes = await pg.query(`
    INSERT INTO public.work_assignments (project_id, title, assignee_staff_id, status, total_amount)
    VALUES ('P-0001', 'พับดอกไม้ธนบัตร 100', $1, 'assigned', 500)
    RETURNING id
  `, [staff.tech.id]);
  const techTaskId = techTaskRes.rows[0].id;

  const driverTaskRes = await pg.query(`
    INSERT INTO public.work_assignments (project_id, title, assignee_staff_id, status, total_amount)
    VALUES ('P-0001', 'เตรียมโครงซุ้ม', $1, 'assigned', 700)
    RETURNING id
  `, [staff.driver.id]);
  const driverTaskId = driverTaskRes.rows[0].id;

  await pg.query(`
    INSERT INTO public.notification_logs (channel, bot_id, assignment_id, recipient_staff_id, event_type, status)
    VALUES ('line_push', $1, $2, $3, 'new_assigned', 'sent')
  `, [botId, techTaskId, staff.tech.id]);

  // Switch to Technician worker
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');

  // Worker CANNOT read admin-only secret tables
  const botsForWorker = await pg.query(`SELECT * FROM public.line_bots`);
  assert.equal(botsForWorker.rows.length, 0);

  const webhooksForWorker = await pg.query(`SELECT * FROM public.discord_webhooks`);
  assert.equal(webhooksForWorker.rows.length, 0);

  const notifLogsForWorker = await pg.query(`SELECT * FROM public.notification_logs`);
  assert.equal(notifLogsForWorker.rows.length, 0);

  // Worker can read ONLY own staff_line_bindings row
  const bindingsForWorker = await pg.query(`SELECT staff_id, line_user_id FROM public.staff_line_bindings`);
  assert.equal(bindingsForWorker.rows.length, 1);
  assert.equal(bindingsForWorker.rows[0].staff_id, staff.tech.id);

  // Worker can see own assigned task, CANNOT see driver's assigned task
  const tasksForWorker = await pg.query(`SELECT id, assignee_staff_id FROM public.work_assignments`);
  assert.equal(tasksForWorker.rows.length, 1);
  assert.equal(tasksForWorker.rows[0].id, techTaskId);
  assert.ok(!tasksForWorker.rows.some((r) => r.id === driverTaskId));

  // Worker CANNOT directly UPDATE public.work_assignments
  const directUpdate = await pg.query(`
    UPDATE public.work_assignments
    SET total_amount = 99999, status = 'paid'
    WHERE id = $1
    RETURNING id
  `, [techTaskId]);
  assert.equal(directUpdate.rows.length, 0);

  // Worker CANNOT directly INSERT into public.work_assignments
  await assert.rejects(
    async () => {
      await pg.query(`
        INSERT INTO public.work_assignments (project_id, title, assignee_staff_id, status, total_amount)
        VALUES ('P-0001', 'Fake Self Task', $1, 'waiting_payout', 9999)
      `, [staff.tech.id]);
    },
    /row-level security/i
  );

  // Verify task was completely untouched
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  const checkTask = await pg.query(`SELECT status, total_amount FROM public.work_assignments WHERE id = $1`, [techTaskId]);
  assert.equal(checkTask.rows[0].status, 'assigned');
  assert.equal(Number(checkTask.rows[0].total_amount), 500);
});

test('3. Zero-Egress & Zero-Financial-Leakage in get_my_work_assignments_scoped', async (t) => {
  const { pg, staff } = await createWorkHubHarness(t);

  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  await pg.query(`
    INSERT INTO public.work_assignments (project_id, title, assignee_staff_id, assigned_date, status, quantity, unit_rate, total_amount)
    VALUES
      ('P-0001', 'งานวันนี้', $1, '2026-12-16', 'assigned', 2, 250, 500),
      ('P-0001', 'งานกลางเดือน', NULL, '2026-12-20', 'open', 1, 300, 300),
      ('P-0001', 'งานเดือนก่อน', $1, '2026-11-15', 'assigned', 1, 400, 400),
      ('P-0001', 'งานของคนอื่น', $2, '2026-12-16', 'assigned', 1, 900, 900)
  `, [staff.tech.id, staff.driver.id]);

  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');

  // 'all' and invalid scopes MUST be rejected with ERRCODE 22023
  await assert.rejects(
    async () => {
      await pg.query(`SELECT public.get_my_work_assignments_scoped('all', '2026-12-16'::date)`);
    },
    (err) => err.code === '22023'
  );

  await assert.rejects(
    async () => {
      await pg.query(`SELECT public.get_my_work_assignments_scoped(NULL, '2026-12-16'::date)`);
    },
    (err) => err.code === '22023'
  );

  // 'day' returns only 2026-12-16 tech task (not driver's, not 12-20, not 11-15)
  const dayRes = await pg.query(`SELECT public.get_my_work_assignments_scoped('day', '2026-12-16'::date) AS data`);
  const dayItems = dayRes.rows[0].data;
  assert.equal(dayItems.length, 1);
  assert.equal(dayItems[0].title, 'งานวันนี้');

  // 'month' returns own task + open pool task in Dec 2026 (excludes Nov task and driver task)
  const monthRes = await pg.query(`SELECT public.get_my_work_assignments_scoped('month', '2026-12-16'::date) AS data`);
  const monthItems = monthRes.rows[0].data;
  assert.equal(monthItems.length, 2);
  assertNoFinancialFields(monthItems);

  // Confirm safe project fields exist
  assert.equal(monthItems[0].project_id, 'P-0001');
  assert.equal(monthItems[0].project_name, 'Grand Floral Gala P-0001');
  assert.equal(monthItems[0].delivery_date_display, '15 ธ.ค. 2569 10:00');
  assert.equal(monthItems[0].raw_delivery_start, '2026-12-15T10:00:00+07:00');
});

test('4. Race-condition claim: second worker gets ALREADY_CLAIMED without claimer leakage', async (t) => {
  const { pg, staff } = await createWorkHubHarness(t);

  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  const openRes = await pg.query(`
    INSERT INTO public.work_assignments (project_id, title, assignee_staff_id, status, total_amount)
    VALUES ('P-0001', 'พวงมาลัยเงินด่วน', NULL, 'open', 450)
    RETURNING id
  `);
  const taskId = openRes.rows[0].id;

  // Worker 1 (Tech) claims first
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  const claim1Res = await pg.query(`SELECT public.claim_work_assignment($1, NULL, 'web') AS res`, [taskId]);
  const claim1 = claim1Res.rows[0].res;
  assert.equal(claim1.ok, true);
  assert.equal(claim1.code, 'CLAIMED');
  assert.equal(claim1.status, 'in_progress');
  assert.equal(claim1.assignment_id, taskId);

  // Worker 2 (Driver) tries to claim the same task
  await setAuthUser(pg, DRIVER_AUTH_ID, 'authenticated');
  const claim2Res = await pg.query(`SELECT public.claim_work_assignment($1, NULL, 'web') AS res`, [taskId]);
  const claim2 = claim2Res.rows[0].res;
  assert.equal(claim2.ok, false);
  assert.equal(claim2.code, 'ALREADY_CLAIMED');

  // Ensure zero leakage of Worker 1's staff ID, username, or full name
  const serialized = JSON.stringify(claim2);
  assert.ok(!serialized.includes(staff.tech.id), 'Must not leak claimer staff_id');
  assert.ok(!serialized.includes(staff.tech.full_name), 'Must not leak claimer full_name');
  assert.ok(!serialized.includes(staff.tech.username), 'Must not leak claimer username');

  // Verify audit log recorded 'claimed'
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  const logRes = await pg.query(`
    SELECT action, from_status, to_status, actor_staff_id
    FROM public.work_assignment_logs
    WHERE assignment_id = $1
  `, [taskId]);
  assert.equal(logRes.rows.length, 1);
  assert.equal(logRes.rows[0].action, 'claimed');
  assert.equal(logRes.rows[0].from_status, 'open');
  assert.equal(logRes.rows[0].to_status, 'in_progress');
  assert.equal(logRes.rows[0].actor_staff_id, staff.tech.id);
});

test('5. Financial rollup + reject = 0 + get_complete_analytics integration', async (t) => {
  const { pg, staff } = await createWorkHubHarness(t);

  // Baseline: add a normal expense (1000) and a voided expense (2500)
  await setAuthUser(pg, null, null);
  await pg.query(`
    INSERT INTO public.project_expenses (project_id, category, detail, price, is_voided)
    VALUES
      ('P-0001', 'ค่าดอกไม้', 'ไฮเดรนเยีย', 1000, false),
      ('P-0001', 'ค่าดอกไม้', 'รายการยกเลิก', 2500, true)
  `);

  const beforeProj = await pg.query(`SELECT total_expenses, net_profit FROM public.projects WHERE id = 'P-0001'`);
  assert.equal(Number(beforeProj.rows[0].total_expenses), 1000);
  assert.equal(Number(beforeProj.rows[0].net_profit), 9000);

  // Admin assigns task with total_amount = 600
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  const taskRes = await pg.query(`
    INSERT INTO public.work_assignments (project_id, title, assignee_staff_id, status, quantity, unit_rate, total_amount)
    VALUES ('P-0001', 'งานพับเงิน 600', $1, 'assigned', 2, 300, 600)
    RETURNING id, effective_amount
  `, [staff.tech.id]);
  const taskId = taskRes.rows[0].id;
  assert.equal(Number(taskRes.rows[0].effective_amount), 600);

  // Project total_expenses MUST increase by +600 and net_profit drop by -600
  const afterAssignProj = await pg.query(`SELECT total_expenses, net_profit FROM public.projects WHERE id = 'P-0001'`);
  assert.equal(Number(afterAssignProj.rows[0].total_expenses), 1600);
  assert.equal(Number(afterAssignProj.rows[0].net_profit), 8400);

  // Analytics should include 'ค่าจ้างชิ้นงาน' = 600 and 'ค่าดอกไม้' = 1000 (excluding voided 2500)
  const analyticsBefore = await pg.query(`SELECT public.get_complete_analytics() AS data`);
  const expensesBefore = analyticsBefore.rows[0].data.expenses;
  const flowerExp = expensesBefore.find((e) => e.category === 'ค่าดอกไม้');
  const workExp = expensesBefore.find((e) => e.category === 'ค่าจ้างชิ้นงาน');
  assert.equal(Number(flowerExp.amount), 1000);
  assert.equal(Number(workExp.amount), 600);

  // Worker rejects the task -> effective_amount = 0 and total_expenses drops back by 600 immediately!
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  const rejectRes = await pg.query(`
    SELECT public.transition_work_assignment($1, 'reject', 'ติดภารกิจด่วน', '[]'::jsonb, NULL, 'web') AS res
  `, [taskId]);
  assert.equal(rejectRes.rows[0].res.ok, true);
  assert.equal(rejectRes.rows[0].res.to_status, 'rejected');
  assert.equal(Number(rejectRes.rows[0].res.effective_amount), 0);

  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  const afterRejectProj = await pg.query(`SELECT total_expenses, net_profit FROM public.projects WHERE id = 'P-0001'`);
  assert.equal(Number(afterRejectProj.rows[0].total_expenses), 1000);
  assert.equal(Number(afterRejectProj.rows[0].net_profit), 9000);

  // Analytics should NO LONGER show 'ค่าจ้างชิ้นงาน'
  const analyticsAfter = await pg.query(`SELECT public.get_complete_analytics() AS data`);
  const workExpAfter = analyticsAfter.rows[0].data.expenses.find((e) => e.category === 'ค่าจ้างชิ้นงาน');
  assert.equal(workExpAfter, undefined);
});

test('6. Full approval -> payroll flow & get_my_work_assignment_wages gating', async (t) => {
  const { pg, staff } = await createWorkHubHarness(t);

  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  const taskRes = await pg.query(`
    INSERT INTO public.work_assignments (project_id, task_code, title, assignee_staff_id, assigned_date, status, quantity, unit_rate, total_amount)
    VALUES ('P-0001', 'WT-001', 'ช่อเงิน 20 ใบ', $1, '2026-12-16', 'assigned', 1, 850, 850)
    RETURNING id
  `, [staff.tech.id]);
  const taskId = taskRes.rows[0].id;

  // Worker accepts
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  let res = await pg.query(`SELECT public.transition_work_assignment($1, 'accept') AS r`, [taskId]);
  assert.equal(res.rows[0].r.to_status, 'in_progress');

  // Not yet in wages!
  let wages = await pg.query(`SELECT * FROM public.get_my_work_assignment_wages('2026-12')`);
  assert.equal(wages.rows.length, 0);

  // Worker submits for review
  res = await pg.query(`
    SELECT public.transition_work_assignment(
      $1, 'submit_review', 'ทำเสร็จรอบแรก', '["https://drive.google.com/uc?id=sub1"]'::jsonb
    ) AS r
  `, [taskId]);
  assert.equal(res.rows[0].r.to_status, 'pending_review');

  // Still NOT in wages, and worker CANNOT approve their own task
  wages = await pg.query(`SELECT * FROM public.get_my_work_assignment_wages('2026-12')`);
  assert.equal(wages.rows.length, 0);

  await assert.rejects(
    async () => {
      await pg.query(`SELECT public.transition_work_assignment($1, 'approve')`, [taskId]);
    },
    (err) => err.code === '42501'
  );

  // Manager requests revision
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  res = await pg.query(`
    SELECT public.transition_work_assignment(
      $1, 'request_revision', 'จัดกลีบฝั่งซ้ายใหม่', '["https://drive.google.com/uc?id=rev1"]'::jsonb
    ) AS r
  `, [taskId]);
  assert.equal(res.rows[0].r.to_status, 'revision_requested');

  // Worker re-submits after revision
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  res = await pg.query(`
    SELECT public.transition_work_assignment(
      $1, 'submit_review', 'แก้ไขเรียบร้อยแล้ว', '["https://drive.google.com/uc?id=sub2"]'::jsonb
    ) AS r
  `, [taskId]);
  assert.equal(res.rows[0].r.to_status, 'pending_review');

  // Still NOT in wages before approve
  wages = await pg.query(`SELECT * FROM public.get_my_work_assignment_wages('2026-12')`);
  assert.equal(wages.rows.length, 0);

  // Manager approves -> waiting_payout + payout_status = ready
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  res = await pg.query(`SELECT public.transition_work_assignment($1, 'approve') AS r`, [taskId]);
  assert.equal(res.rows[0].r.to_status, 'waiting_payout');
  assert.equal(res.rows[0].r.payout_status, 'ready');

  // NOW appears in worker's wages (and NOT in another worker's wages)
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  wages = await pg.query(`SELECT * FROM public.get_my_work_assignment_wages('2026-12')`);
  assert.equal(wages.rows.length, 1);
  assert.equal(wages.rows[0].assignment_id, taskId);
  assert.equal(wages.rows[0].status, 'waiting_payout');
  assert.equal(wages.rows[0].payout_status, 'ready');
  assert.equal(Number(wages.rows[0].effective_amount), 850);
  assertNoFinancialFields(wages.rows);

  await setAuthUser(pg, DRIVER_AUTH_ID, 'authenticated');
  const driverWages = await pg.query(`SELECT * FROM public.get_my_work_assignment_wages('2026-12')`);
  assert.equal(driverWages.rows.length, 0);

  // Manager marks paid with slip URL
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  res = await pg.query(`
    SELECT public.transition_work_assignment(
      $1, 'mark_paid', 'โอนเข้าบัญชีกสิกร', '["https://drive.google.com/uc?id=slip_paid_1"]'::jsonb
    ) AS r
  `, [taskId]);
  assert.equal(res.rows[0].r.to_status, 'paid');
  assert.equal(res.rows[0].r.payout_status, 'paid');

  // Worker sees paid status & slip URL in wages
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  wages = await pg.query(`SELECT * FROM public.get_my_work_assignment_wages('2026-12')`);
  assert.equal(wages.rows.length, 1);
  assert.equal(wages.rows[0].status, 'paid');
  assert.equal(wages.rows[0].payout_status, 'paid');
  assert.equal(wages.rows[0].payout_slip_url, 'https://drive.google.com/uc?id=slip_paid_1');
  assert.ok(wages.rows[0].paid_at !== null);
});

test('7. Unread badge & mark_work_assignment_read lifecycle', async (t) => {
  const { pg, staff } = await createWorkHubHarness(t);

  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  const t1 = await pg.query(`
    INSERT INTO public.work_assignments (project_id, title, assignee_staff_id, status, total_amount)
    VALUES ('P-0001', 'งาน 1', $1, 'assigned', 300)
    RETURNING id
  `, [staff.tech.id]);
  const taskId1 = t1.rows[0].id;

  await pg.query(`
    INSERT INTO public.work_assignments (project_id, title, assignee_staff_id, status, total_amount)
    VALUES ('P-0001', 'งานกลาง 1', NULL, 'open', 200)
  `);

  // Worker sees 2 unread tasks (1 assigned + 1 open pool)
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  let badge = (await pg.query(`SELECT public.get_work_unread_badge_count() AS b`)).rows[0].b;
  assert.equal(badge.unread_count, 2);
  assert.equal(badge.new_assigned_count, 1);
  assert.equal(badge.open_pool_count, 1);

  // Mark task 1 as read -> unread_count decrements to 1
  await pg.query(`SELECT public.mark_work_assignment_read($1)`, [taskId1]);
  badge = (await pg.query(`SELECT public.get_work_unread_badge_count() AS b`)).rows[0].b;
  assert.equal(badge.unread_count, 1);

  // Advance task 1 updated_at -> unread_count increments back to 2
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  await pg.query(`
    UPDATE public.work_assignments
    SET updated_at = updated_at + interval '10 seconds'
    WHERE id = $1
  `, [taskId1]);

  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  badge = (await pg.query(`SELECT public.get_work_unread_badge_count() AS b`)).rows[0].b;
  assert.equal(badge.unread_count, 2);
});

test('8. CHECK constraints reject data:/blob: base64 payloads in tutorials & work_assignments', async (t) => {
  const { pg, staff } = await createWorkHubHarness(t);

  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');

  // Reject base64 data:image in tutorials.media_items
  await assert.rejects(
    async () => {
      await pg.query(`
        INSERT INTO public.tutorials (title, media_items)
        VALUES ('Bad Tutorial Media', '[{"url":"data:image/png;base64,iVBORw0KGgo="}]'::jsonb)
      `);
    },
    /chk_tutorials_media_no_base64|check constraint/i
  );

  // Reject blob: URL in tutorials.steps
  await assert.rejects(
    async () => {
      await pg.query(`
        INSERT INTO public.tutorials (title, steps)
        VALUES ('Bad Tutorial Step', '[{"text":"step 1","image":"blob:https://app.local/123"}]'::jsonb)
      `);
    },
    /chk_tutorials_steps_no_base64|check constraint/i
  );

  // Reject base64 data:image in work_assignments.submission_images (both direct insert & via RPC)
  await assert.rejects(
    async () => {
      await pg.query(`
        INSERT INTO public.work_assignments (project_id, title, assignee_staff_id, status, submission_images)
        VALUES ('P-0001', 'Bad Submission Direct', $1, 'pending_review', '["data:image/jpeg;base64,/9j/4AAQ"]'::jsonb)
      `, [staff.tech.id]);
    },
    /chk_work_assignments_submission_images_no_base64|check constraint/i
  );

  // Also test via transition_work_assignment submit_review RPC
  const taskRes = await pg.query(`
    INSERT INTO public.work_assignments (project_id, title, assignee_staff_id, status, total_amount)
    VALUES ('P-0001', 'Valid Task', $1, 'in_progress', 200)
    RETURNING id
  `, [staff.tech.id]);
  const taskId = taskRes.rows[0].id;

  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  await assert.rejects(
    async () => {
      await pg.query(`
        SELECT public.transition_work_assignment(
          $1, 'submit_review', 'ส่งรูป base64', '["data:image/png;base64,AAAA"]'::jsonb
        )
      `, [taskId]);
    },
    /chk_work_assignments_submission_images_no_base64|check constraint/i
  );

  // Valid Drive URL succeeds cleanly
  const okRes = await pg.query(`
    SELECT public.transition_work_assignment(
      $1, 'submit_review', 'ส่งรูป Drive', '["https://drive.google.com/uc?id=ok123"]'::jsonb
    ) AS r
  `, [taskId]);
  assert.equal(okRes.rows[0].r.ok, true);
  assert.equal(okRes.rows[0].r.to_status, 'pending_review');
});

test('9. Cancel pending_review & waiting_payout tasks, block paid/settled/non-manager cancel', async (t) => {
  const { pg, staff } = await createWorkHubHarness(t);

  // Verify standalone patch SQL applies cleanly and idempotently
  const patchSql = fs.readFileSync(
    path.resolve(__dirname, '../database_scripts/fix_cancel_waiting_payout.sql'),
    'utf8'
  );
  await setAuthUser(pg, null, null);
  await pg.exec(patchSql);

  // 1) Manager cancels a pending_review task -> cancelled, effective_amount = 0, payout_status = unpaid, project expenses drop
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  const pendingRes = await pg.query(`
    INSERT INTO public.work_assignments (project_id, task_code, title, assignee_staff_id, assigned_date, status, total_amount)
    VALUES ('P-0001', 'WT-C1', 'งานรอตรวจ', $1, '2026-12-16', 'pending_review', 400)
    RETURNING id
  `, [staff.tech.id]);
  const pendingTaskId = pendingRes.rows[0].id;

  let proj = await pg.query(`SELECT total_expenses FROM public.projects WHERE id = 'P-0001'`);
  assert.equal(Number(proj.rows[0].total_expenses), 400);

  // Non-manager worker CANNOT cancel
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  await assert.rejects(
    async () => {
      await pg.query(`SELECT public.transition_work_assignment($1, 'cancel', 'ลองยกเลิกเอง')`, [pendingTaskId]);
    },
    (err) => err.code === '42501'
  );

  // Manager cancels pending_review task
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  let cancelRes = await pg.query(`SELECT public.transition_work_assignment($1, 'cancel', 'ยกเลิกงานรอตรวจ') AS r`, [pendingTaskId]);
  assert.equal(cancelRes.rows[0].r.ok, true);
  assert.equal(cancelRes.rows[0].r.to_status, 'cancelled');
  assert.equal(Number(cancelRes.rows[0].r.effective_amount), 0);
  assert.equal(cancelRes.rows[0].r.payout_status, 'unpaid');

  proj = await pg.query(`SELECT total_expenses FROM public.projects WHERE id = 'P-0001'`);
  assert.equal(Number(proj.rows[0].total_expenses), 0);

  // 2) Manager cancels a waiting_payout task (payout_status = ready, settlement_id IS NULL)
  const waitingRes = await pg.query(`
    INSERT INTO public.work_assignments (project_id, task_code, title, assignee_staff_id, assigned_date, status, payout_status, total_amount)
    VALUES ('P-0001', 'WT-C2', 'งานรอจ่าย', $1, '2026-12-16', 'waiting_payout', 'ready', 650)
    RETURNING id
  `, [staff.tech.id]);
  const waitingTaskId = waitingRes.rows[0].id;

  proj = await pg.query(`SELECT total_expenses FROM public.projects WHERE id = 'P-0001'`);
  assert.equal(Number(proj.rows[0].total_expenses), 650);

  // Appears in worker wages before cancel
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  let wages = await pg.query(`SELECT * FROM public.get_my_work_assignment_wages('2026-12')`);
  assert.equal(wages.rows.length, 1);
  assert.equal(wages.rows[0].assignment_id, waitingTaskId);

  // Manager cancels waiting_payout task
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  cancelRes = await pg.query(`SELECT public.transition_work_assignment($1, 'cancel', 'ยกเลิกรอจ่าย') AS r`, [waitingTaskId]);
  assert.equal(cancelRes.rows[0].r.ok, true);
  assert.equal(cancelRes.rows[0].r.to_status, 'cancelled');
  assert.equal(Number(cancelRes.rows[0].r.effective_amount), 0);
  assert.equal(cancelRes.rows[0].r.payout_status, 'unpaid');

  // Disappears from worker wages and project total_expenses drops back down
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  wages = await pg.query(`SELECT * FROM public.get_my_work_assignment_wages('2026-12')`);
  assert.equal(wages.rows.length, 0);

  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  proj = await pg.query(`SELECT total_expenses FROM public.projects WHERE id = 'P-0001'`);
  assert.equal(Number(proj.rows[0].total_expenses), 0);

  // 3) Manager CANNOT cancel a paid task
  const paidRes = await pg.query(`
    INSERT INTO public.work_assignments (project_id, task_code, title, assignee_staff_id, assigned_date, status, payout_status, total_amount)
    VALUES ('P-0001', 'WT-C3', 'งานจ่ายแล้ว', $1, '2026-12-16', 'paid', 'paid', 500)
    RETURNING id
  `, [staff.tech.id]);
  const paidTaskId = paidRes.rows[0].id;

  await assert.rejects(
    async () => {
      await pg.query(`SELECT public.transition_work_assignment($1, 'cancel', 'พยายามยกเลิกงานจ่ายแล้ว')`, [paidTaskId]);
    },
    (err) => err.code === '22023'
  );

  // 4) Manager CANNOT cancel a waiting_payout task with non-null settlement_id
  const settledRes = await pg.query(`
    INSERT INTO public.work_assignments (project_id, task_code, title, assignee_staff_id, assigned_date, status, payout_status, settlement_id, total_amount)
    VALUES ('P-0001', 'WT-C4', 'งานปิดรอบจ่ายแล้ว', $1, '2026-12-16', 'waiting_payout', 'ready', gen_random_uuid(), 700)
    RETURNING id
  `, [staff.tech.id]);
  const settledTaskId = settledRes.rows[0].id;

  await assert.rejects(
    async () => {
      await pg.query(`SELECT public.transition_work_assignment($1, 'cancel', 'พยายามยกเลิกงานปิดรอบ')`, [settledTaskId]);
    },
    (err) => err.code === '22023'
  );
});
