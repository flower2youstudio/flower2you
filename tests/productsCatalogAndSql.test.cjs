const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {
  createProductionPgHarness,
  setAuthUser,
  ADMIN_AUTH_ID,
  TECH_AUTH_ID,
  UNMAPPED_AUTH_ID
} = require('./helpers/productionFixture.cjs');

const root = path.resolve(__dirname, '..');
const loadEsm = (relPath) => import(pathToFileURL(path.join(root, relPath)).href);

const WORK_HUB_SQL = fs.readFileSync(
  path.join(root, 'database_scripts/add_work_hub_system.sql'),
  'utf8'
);
const PRODUCTS_CATALOG_SQL = fs.readFileSync(
  path.join(root, 'database_scripts/add_products_catalog_and_fix_login.sql'),
  'utf8'
);

async function createProductsCatalogHarness(t) {
  const pg = await createProductionPgHarness({ staffIdType: 'text' });
  t.after(async () => {
    await pg.close();
  });

  await setAuthUser(pg, null, null);
  await pg.exec(`
    ALTER TABLE public.roles
      ADD COLUMN IF NOT EXISTS code TEXT DEFAULT '11';

    ALTER TABLE public.staff_users
      ADD COLUMN IF NOT EXISTS password TEXT DEFAULT 'secret123',
      ADD COLUMN IF NOT EXISTS email TEXT,
      ADD COLUMN IF NOT EXISTS ban_reason TEXT;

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
  `);

  // Apply Work Hub + Products Catalog SQL migrations
  await pg.exec(WORK_HUB_SQL);
  await pg.exec(PRODUCTS_CATALOG_SQL);

  // Set test credentials & emails for login tests
  await pg.exec(`
    UPDATE public.staff_users
    SET password = 'admin_pass_2026', email = 'Admin@Flower2U.test'
    WHERE auth_user_id = '${ADMIN_AUTH_ID}';

    UPDATE public.staff_users
    SET password = 'tech_pass_2026', email = 'tech@flower2u.test'
    WHERE auth_user_id = '${TECH_AUTH_ID}';

    UPDATE public.roles
    SET allowed_pages = array_cat(allowed_pages, ARRAY['Tasks', 'Tutorials']),
        can_manage_tasks = false,
        can_manage_tutorials = false
    WHERE lower(name) = 'technician';
  `);

  const staffRes = await pg.query(
    `SELECT id, auth_user_id::TEXT AS auth_user_id, username, email, full_name FROM public.staff_users`
  );
  const byAuth = {};
  for (const row of staffRes.rows) {
    byAuth[row.auth_user_id] = row;
  }

  return {
    pg,
    staff: {
      admin: byAuth[ADMIN_AUTH_ID],
      tech: byAuth[TECH_AUTH_ID]
    }
  };
}

test('SQL 1: Idempotency - running add_work_hub_system.sql + add_products_catalog_and_fix_login.sql twice succeeds', async (t) => {
  const { pg } = await createProductsCatalogHarness(t);

  await setAuthUser(pg, null, null);
  await pg.exec(WORK_HUB_SQL);
  await pg.exec(PRODUCTS_CATALOG_SQL);

  const colsRes = await pg.query(`
    SELECT column_name, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tutorials'
      AND column_name IN ('item_type', 'expense_category')
    ORDER BY column_name
  `);
  assert.equal(colsRes.rows.length, 2);

  const prodTableRes = await pg.query(`SELECT to_regclass('public.products')::TEXT AS tbl`);
  assert.equal(prodTableRes.rows[0].tbl, 'products');
});

test('SQL 2: tutorials.item_type and tutorials.expense_category defaults & CHECK constraint', async (t) => {
  const { pg, staff } = await createProductsCatalogHarness(t);

  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');

  // Default values
  const insDefault = await pg.query(
    `INSERT INTO public.tutorials (title, created_by)
     VALUES ('พับผีเสื้อธนบัตร', $1)
     RETURNING item_type, expense_category`,
    [staff.admin.id]
  );
  assert.equal(insDefault.rows[0].item_type, 'work');
  assert.equal(insDefault.rows[0].expense_category, 'ค่าอุปกรณ์');

  // Valid explicit types: material & banknote
  const insMat = await pg.query(
    `INSERT INTO public.tutorials (title, item_type, expense_category, default_unit_rate, created_by)
     VALUES ('ดอกไม้สด', 'material', 'ค่าดอกไม้', 2500, $1)
     RETURNING item_type, expense_category`,
    [staff.admin.id]
  );
  assert.equal(insMat.rows[0].item_type, 'material');
  assert.equal(insMat.rows[0].expense_category, 'ค่าดอกไม้');

  const insBanknote = await pg.query(
    `INSERT INTO public.tutorials (title, item_type, created_by)
     VALUES ('ธนบัตรลูกค้า', 'banknote', $1)
     RETURNING item_type`,
    [staff.admin.id]
  );
  assert.equal(insBanknote.rows[0].item_type, 'banknote');

  // Invalid item_type rejected by CHECK constraint
  await assert.rejects(
    pg.query(
      `INSERT INTO public.tutorials (title, item_type, created_by)
       VALUES ('Invalid Type', 'invalid_type', $1)`,
      [staff.admin.id]
    ),
    /tutorials_item_type_check|check constraint/i
  );
});

test('SQL 3: public.products RLS (manager CRUD, worker SELECT active only & blocked writes) + constraints', async (t) => {
  const { pg, staff } = await createProductsCatalogHarness(t);

  // Manager (admin) can INSERT active & inactive products
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  const activeRes = await pg.query(
    `INSERT INTO public.products (code, name, category, default_sell_price, unit_label, sub_items, is_active, created_by)
     VALUES ('BD-001', 'Backdrop เงินมาตรฐาน', 'Backdrop', 15000, 'ชุด', '[{"name":"ดอกไม้","item_type":"material","quantity":1,"unit_cost":2000}]'::jsonb, true, $1)
     RETURNING id, name, updated_at`,
    [staff.admin.id]
  );
  const activeId = activeRes.rows[0].id;

  const inactiveRes = await pg.query(
    `INSERT INTO public.products (code, name, category, default_sell_price, is_active, created_by)
     VALUES ('BD-OLD', 'Backdrop เลิกขาย', 'Backdrop', 9000, false, $1)
     RETURNING id`,
    [staff.admin.id]
  );
  const inactiveId = inactiveRes.rows[0].id;

  // Constraint: reject base64 / blob cover_image_url and negative price
  await assert.rejects(
    pg.query(
      `INSERT INTO public.products (name, cover_image_url) VALUES ('Bad Img', 'data:image/png;base64,AAA')`
    ),
    /check constraint/i
  );
  await assert.rejects(
    pg.query(
      `INSERT INTO public.products (name, cover_image_url) VALUES ('Blob Img', 'blob:https://example.com/123')`
    ),
    /check constraint/i
  );
  await assert.rejects(
    pg.query(
      `INSERT INTO public.products (name, default_sell_price) VALUES ('Neg Price', -100)`
    ),
    /check constraint/i
  );

  // Manager sees both active and inactive products
  const managerList = await pg.query(`SELECT id, is_active FROM public.products ORDER BY code`);
  assert.equal(managerList.rows.length, 2);

  // Manager can UPDATE (and updated_at trigger works)
  const updRes = await pg.query(
    `UPDATE public.products SET default_sell_price = 16500 WHERE id = $1 RETURNING default_sell_price`,
    [activeId]
  );
  assert.equal(Number(updRes.rows[0].default_sell_price), 16500);

  // Worker (technician) can SELECT active products ONLY
  await setAuthUser(pg, TECH_AUTH_ID, 'authenticated');
  const workerList = await pg.query(`SELECT id, is_active FROM public.products`);
  assert.equal(workerList.rows.length, 1);
  assert.equal(workerList.rows[0].id, activeId);
  assert.equal(workerList.rows[0].is_active, true);

  // Worker INSERT is blocked by RLS
  await assert.rejects(
    pg.query(`INSERT INTO public.products (name) VALUES ('Worker Hack Product')`),
    /row-level security/i
  );

  // Worker UPDATE affects 0 rows (blocked by RLS USING)
  const workerUpd = await pg.query(
    `UPDATE public.products SET default_sell_price = 1 WHERE id = $1 RETURNING id`,
    [activeId]
  );
  assert.equal(workerUpd.rows.length, 0);

  // Worker DELETE affects 0 rows (blocked by RLS USING)
  const workerDel = await pg.query(
    `DELETE FROM public.products WHERE id = $1 RETURNING id`,
    [activeId]
  );
  assert.equal(workerDel.rows.length, 0);

  // Unmapped user sees 0 products
  await setAuthUser(pg, UNMAPPED_AUTH_ID, 'authenticated');
  const unmappedList = await pg.query(`SELECT id FROM public.products`);
  assert.equal(unmappedList.rows.length, 0);

  // Manager can DELETE
  await setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated');
  const delRes = await pg.query(`DELETE FROM public.products WHERE id = $1 RETURNING id`, [inactiveId]);
  assert.equal(delRes.rows.length, 1);
});

test('SQL 4: verify_staff_login returns user.id matching staff_users.id + supports username/staff_code/email & suspension', async (t) => {
  const { pg, staff } = await createProductsCatalogHarness(t);

  await setAuthUser(pg, null, 'anon');

  // 1. Login via username (case-insensitive)
  const byUsername = await pg.query(
    `SELECT public.verify_staff_login('ADMIN_USER', 'admin_pass_2026') AS res`
  );
  assert.equal(byUsername.rows[0].res.success, true);
  assert.equal(byUsername.rows[0].res.user.id, staff.admin.id);
  assert.equal(byUsername.rows[0].res.user.staffCode, staff.admin.id);
  assert.equal(byUsername.rows[0].res.user.username, 'admin_user');

  // 2. Login via staff_code (staff_users.id)
  const byCode = await pg.query(
    `SELECT public.verify_staff_login($1, 'tech_pass_2026') AS res`,
    [staff.tech.id.toLowerCase()]
  );
  assert.equal(byCode.rows[0].res.success, true);
  assert.equal(byCode.rows[0].res.user.id, staff.tech.id);
  assert.equal(byCode.rows[0].res.user.staffCode, staff.tech.id);

  // 3. Login via email (case-insensitive)
  const byEmail = await pg.query(
    `SELECT public.verify_staff_login('admin@flower2u.test', 'admin_pass_2026') AS res`
  );
  assert.equal(byEmail.rows[0].res.success, true);
  assert.equal(byEmail.rows[0].res.user.id, staff.admin.id);

  // 4. Wrong password rejected
  const wrongPass = await pg.query(
    `SELECT public.verify_staff_login('admin_user', 'wrong') AS res`
  );
  assert.equal(wrongPass.rows[0].res.success, false);
  assert.equal(wrongPass.rows[0].res.error, 'INVALID_CREDENTIALS');

  // 5. Active temporary ban in the future blocks login
  await setAuthUser(pg, null, null);
  await pg.query(
    `UPDATE public.staff_users
     SET is_active = false, banned_until = now() + interval '2 hours', ban_reason = 'temp ban'
     WHERE id = $1`,
    [staff.tech.id]
  );

  await setAuthUser(pg, null, 'anon');
  const tempBanned = await pg.query(
    `SELECT public.verify_staff_login('tech_user', 'tech_pass_2026') AS res`
  );
  assert.equal(tempBanned.rows[0].res.success, false);
  assert.equal(tempBanned.rows[0].res.error, 'ACCOUNT_SUSPENDED');
  assert.equal(tempBanned.rows[0].res.is_permanent, false);

  // 6. Temporary ban in the past auto-unbans and returns user.id
  await setAuthUser(pg, null, null);
  await pg.query(
    `UPDATE public.staff_users
     SET is_active = false, banned_until = now() - interval '1 hour', ban_reason = 'test expired'
     WHERE id = $1`,
    [staff.tech.id]
  );

  await setAuthUser(pg, null, 'anon');
  const autoUnban = await pg.query(
    `SELECT public.verify_staff_login('tech_user', 'tech_pass_2026') AS res`
  );
  assert.equal(autoUnban.rows[0].res.success, true);
  assert.equal(autoUnban.rows[0].res.user.id, staff.tech.id);

  // 7. Permanent ban blocks login
  await setAuthUser(pg, null, null);
  await pg.query(
    `UPDATE public.staff_users SET is_banned_permanent = true, ban_reason = 'suspended' WHERE id = $1`,
    [staff.tech.id]
  );

  await setAuthUser(pg, null, 'anon');
  const permBanned = await pg.query(
    `SELECT public.verify_staff_login('tech_user', 'tech_pass_2026') AS res`
  );
  assert.equal(permBanned.rows[0].res.success, false);
  assert.equal(permBanned.rows[0].res.error, 'ACCOUNT_SUSPENDED');
  assert.equal(permBanned.rows[0].res.is_permanent, true);
});

test('Unit: computeProductCostBreakdown & buildProjectRowsFromProductSelection (Backdrop example + strict banknote exclusion)', async () => {
  const {
    SUB_ITEM_TYPE_META,
    computeProductCostBreakdown,
    buildProjectRowsFromProductSelection
  } = await loadEsm('src/utils/productCatalogMath.js');

  assert.equal(SUB_ITEM_TYPE_META.work.key, 'work');
  assert.equal(SUB_ITEM_TYPE_META.material.key, 'material');
  assert.equal(SUB_ITEM_TYPE_META.banknote.key, 'banknote');

  const tutorialsById = {
    'tut-butterfly': {
      id: 'tut-butterfly',
      title: 'ผีเสื้อธนบัตร',
      item_type: 'work',
      description: 'วิธีพับผีเสื้อธนบัตรแบบมาตรฐาน',
      banknote_per_unit: 2,
      default_unit_rate: 30,
      unit_label: 'ตัว',
      steps: [{ order: 1, title: 'พับปีกบน', detail: 'พับทแยง 2 ทบ', image_url: '' }],
      media_items: [{ id: 'm1', type: 'youtube', url: 'https://youtu.be/abc123', title: 'คลิปสอนพับ' }]
    },
    'tut-money-flower': {
      id: 'tut-money-flower',
      title: 'ดอกไม้ธนบัตร',
      item_type: 'work',
      description: 'วิธีม้วนกลีบดอกไม้ธนบัตร 5 ใบต่อดอก',
      banknote_per_unit: 5,
      default_unit_rate: 45,
      unit_label: 'ดอก',
      steps: [{ order: 1, title: 'ม้วนกลีบ', detail: 'ใช้ 5 ใบต่อดอก', image_url: '' }],
      media_items: []
    },
    'tut-popup': {
      id: 'tut-popup',
      title: 'popup 4 ชิ้น',
      item_type: 'work',
      description: 'ประกอบฐาน popup 4 ชิ้นพร้อมขาตั้ง',
      banknote_per_unit: null,
      default_unit_rate: 150,
      unit_label: 'ชิ้น',
      steps: [{ order: 1, title: 'ไดคัทและติดขาตั้ง', detail: 'ตรวจความแข็งแรง', image_url: '' }],
      media_items: []
    }
  };

  const backdropProduct = {
    id: 'prod-backdrop-001',
    code: 'BD-LUX-01',
    name: 'Backdrop เงินและดอกไม้ชุดใหญ่',
    category: 'Backdrop',
    default_sell_price: 15000,
    unit_label: 'ชุด',
    sub_items: [
      { id: 's1', name: 'ดอกไม้', item_type: 'material', quantity: 1, unit_label: 'ชุด', unit_cost: 2500, expense_category: 'ค่าดอกไม้' },
      { id: 's2', name: 'ธนบัตร', item_type: 'banknote', quantity: 50, unit_label: 'ใบ', unit_cost: 1000, note: 'แบงก์ 1000 ลูกค้าส่งมา' },
      { id: 's3', tutorial_id: 'tut-butterfly', name: 'ผีเสื้อธนบัตร', item_type: 'work', quantity: 10, unit_label: 'ตัว', unit_cost: 30, banknote_per_unit: 2 },
      { id: 's4', tutorial_id: 'tut-money-flower', name: 'ดอกไม้ธนบัตร', item_type: 'work', quantity: 8, unit_label: 'ดอก', unit_cost: 45, banknote_per_unit: 5 },
      { id: 's5', name: 'สร้อยไข่มุก', item_type: 'material', quantity: 2, unit_label: 'เส้น', unit_cost: 120, expense_category: 'ค่าอุปกรณ์' },
      { id: 's6', name: 'พื้นพรม', item_type: 'material', quantity: 1, unit_label: 'ผืน', unit_cost: 800, expense_category: 'ค่าฉาก/โครงสร้าง' },
      { id: 's7', name: 'ชิ้นด้านซ้าย', item_type: 'work', quantity: 1, unit_label: 'ชิ้น', unit_cost: 500 },
      { id: 's8', name: 'ชิ้นด้านขวา', item_type: 'work', quantity: 1, unit_label: 'ชิ้น', unit_cost: 500 },
      { id: 's9', tutorial_id: 'tut-popup', name: 'popup 4 ชิ้น', item_type: 'work', quantity: 4, unit_label: 'ชิ้น', unit_cost: 150 }
    ]
  };

  // Breakdown verification:
  // materialCost = 2500 + (2*120) + 800 = 3540
  // workCost = (10*30) + (8*45) + 500 + 500 + (4*150) = 300 + 360 + 500 + 500 + 600 = 2260
  // totalCost = 5800 (STRICTLY excludes ธนบัตร 50 * 1000 = 50,000!)
  // totalBanknoteCount = 50 (banknote item) + (10*2 = 20) + (8*5 = 40) = 110
  // estimatedProfit = 15000 - 5800 = 9200
  const breakdown = computeProductCostBreakdown(backdropProduct, tutorialsById);
  assert.equal(breakdown.materialCost, 3540);
  assert.equal(breakdown.workCost, 2260);
  assert.equal(breakdown.totalCost, 5800);
  assert.equal(breakdown.totalBanknoteCount, 110);
  assert.equal(breakdown.materialCount, 3);
  assert.equal(breakdown.workCount, 5);
  assert.equal(breakdown.banknoteCount, 1);
  assert.equal(breakdown.sellPrice, 15000);
  assert.equal(breakdown.estimatedProfit, 9200);

  // Build rows with multiplier = 2 & includeInQuotation = true
  const expanded2x = buildProjectRowsFromProductSelection({
    product: backdropProduct,
    multiplier: 2,
    includeInQuotation: true,
    projectDate: '2026-12-20',
    deliveryDeadline: '2026-12-19T18:00:00+07:00',
    projectId: 'P-9001',
    tutorialsById,
    userId: 'F2U-11-001'
  });

  assert.equal(expanded2x.expenseRows.length, 3);
  assert.equal(expanded2x.workAssignmentPayloads.length, 5);
  assert.equal(expanded2x.summary.expenseCount, 3);
  assert.equal(expanded2x.summary.expenseTotal, 7080);
  assert.equal(expanded2x.summary.workCount, 5);
  assert.equal(expanded2x.summary.workTotal, 4520);
  assert.equal(expanded2x.summary.totalAddedCost, 11600);
  assert.equal(expanded2x.summary.totalBanknoteCount, 220);
  assert.ok(expanded2x.banknoteSummaryNote.includes('220'));

  // Verify NO banknote item leaked into expenses or work assignments
  assert.ok(!expanded2x.expenseRows.some((r) => r.detail.includes('ธนบัตร')));
  assert.ok(!expanded2x.workAssignmentPayloads.some((w) => w.title === 'ธนบัตร'));

  // Verify tutorial snapshot copied onto work assignment
  const butterflyTask = expanded2x.workAssignmentPayloads.find((w) => w.title === 'ผีเสื้อธนบัตร');
  assert.ok(butterflyTask);
  assert.equal(butterflyTask.quantity, 20);
  assert.equal(butterflyTask.unit_rate, 30);
  assert.equal(butterflyTask.total_amount, 600);
  assert.equal(butterflyTask.status, 'open');
  assert.equal(butterflyTask.description, 'วิธีพับผีเสื้อธนบัตรแบบมาตรฐาน');
  assert.equal(butterflyTask.steps_snapshot.length, 1);
  assert.equal(butterflyTask.media_snapshot.length, 1);
  assert.equal(butterflyTask.project_id, 'P-9001');
  assert.equal(butterflyTask.created_by, 'F2U-11-001');

  // Verify optional quotation row scaled by multiplier
  assert.ok(expanded2x.quotationRow);
  assert.equal(expanded2x.quotationRow.quantity, 2);
  assert.equal(expanded2x.quotationRow.unitPrice, 15000);
  assert.equal(expanded2x.quotationRow.price, 30000);

  // Build rows with custom itemsConfig (staff assignment, disabled item, custom quotationPrice)
  const customSelection = buildProjectRowsFromProductSelection({
    product: backdropProduct,
    multiplier: 1,
    includeInQuotation: true,
    quotationPrice: 18500,
    projectDate: '2026-12-22',
    deliveryDeadline: '2026-12-21T12:00:00+07:00',
    projectId: 'P-9002',
    tutorialsById,
    userId: 'F2U-11-001',
    itemsConfig: [
      { id: 's1', enabled: true, destination: 'material', quantity: 1, unit_cost: 2800, expense_category: 'ค่าดอกไม้', name: 'ดอกไม้' },
      { id: 's2', enabled: true, destination: 'banknote', quantity: 50, unit_cost: 500, name: 'ธนบัตร' },
      { id: 's3', enabled: true, destination: 'work', tutorial_id: 'tut-butterfly', quantity: 12, unit_cost: 35, assignee_staff_id: 'F2U-21-002', assignee_label: 'ช่างบีม', name: 'ผีเสื้อธนบัตร' },
      { id: 's6', enabled: false, destination: 'material', quantity: 1, unit_cost: 800, name: 'พื้นพรม' }
    ]
  });

  assert.equal(customSelection.expenseRows.length, 1);
  assert.equal(customSelection.expenseRows[0].price, 2800);
  assert.equal(customSelection.workAssignmentPayloads.length, 1);
  assert.equal(customSelection.workAssignmentPayloads[0].assignee_staff_id, 'F2U-21-002');
  assert.equal(customSelection.workAssignmentPayloads[0].assignee_label, 'ช่างบีม');
  assert.equal(customSelection.workAssignmentPayloads[0].status, 'assigned');
  assert.equal(customSelection.workAssignmentPayloads[0].total_amount, 420);
  assert.equal(customSelection.workAssignmentPayloads[0].steps_snapshot.length, 1);
  assert.equal(customSelection.summary.totalAddedCost, 3220);
  // Banknotes: 50 + (12 * 2 from tut-butterfly) = 74
  assert.equal(customSelection.summary.totalBanknoteCount, 74);
  assert.equal(customSelection.quotationRow.unitPrice, 18500);
  assert.equal(customSelection.quotationRow.price, 18500);
});

test('Unit: Zod schemas (tutorialFormSchema, productSubItemSchema, productFormSchema & index exports)', async () => {
  const schemas = await loadEsm('src/schemas/index.js');
  assert.ok(schemas.tutorialFormSchema);
  assert.ok(schemas.productSubItemSchema);
  assert.ok(schemas.productFormSchema);

  // tutorialFormSchema defaults
  const parsedTut = schemas.tutorialFormSchema.parse({ title: 'พับดอกไม้' });
  assert.equal(parsedTut.item_type, 'work');
  assert.equal(parsedTut.expense_category, 'ค่าอุปกรณ์');

  // Invalid tutorial item_type fails
  const badTut = schemas.tutorialFormSchema.safeParse({ title: 'Test', item_type: 'other' });
  assert.equal(badTut.success, false);

  // Valid productFormSchema
  const parsedProd = schemas.productFormSchema.parse({
    name: 'Backdrop ชุดมาตรฐาน',
    default_sell_price: '12000',
    sub_items: [
      { name: 'ดอกไม้', item_type: 'material', quantity: 1, unit_cost: 2000, expense_category: 'ค่าดอกไม้' },
      { name: 'ผีเสื้อธนบัตร', item_type: 'work', quantity: 10, unit_cost: 30, banknote_per_unit: 2 }
    ]
  });
  assert.equal(parsedProd.category, 'Backdrop');
  assert.equal(parsedProd.unit_label, 'ชุด');
  assert.equal(parsedProd.default_sell_price, 12000);
  assert.equal(parsedProd.sub_items.length, 2);

  // Rejects data: and blob: cover_image_url
  assert.equal(
    schemas.productFormSchema.safeParse({ name: 'Bad Cover', cover_image_url: 'data:image/jpeg;base64,xxx' }).success,
    false
  );
  assert.equal(
    schemas.productFormSchema.safeParse({ name: 'Bad Cover 2', cover_image_url: 'blob:http://localhost/1' }).success,
    false
  );
});

test('Static: ZERO SELECT * in productService.js & tutorialService.js; Dexie v12 defines products', () => {
  const productServiceSrc = fs.readFileSync(path.join(root, 'src/services/productService.js'), 'utf8');
  const tutorialServiceSrc = fs.readFileSync(path.join(root, 'src/services/tutorialService.js'), 'utf8');
  const dbSrc = fs.readFileSync(path.join(root, 'src/services/db.js'), 'utf8');

  const selectStarRegex = /\.select\(\s*['"`]\s*\*\s*['"`]/i;
  assert.equal(selectStarRegex.test(productServiceSrc), false, 'productService.js must not use SELECT *');
  assert.equal(selectStarRegex.test(tutorialServiceSrc), false, 'tutorialService.js must not use SELECT *');
  assert.ok(productServiceSrc.includes('PRODUCT_COLUMNS'));
  assert.ok(tutorialServiceSrc.includes('TUTORIAL_LEGACY_COLUMNS'));
  assert.ok(tutorialServiceSrc.includes('TUTORIAL_COLUMNS'));

  assert.ok(/db\.version\(12\)\.stores\(\s*\{[\s\S]*products\s*:\s*['"]id, code, category, is_active, updated_at['"]/.test(dbSrc));
});

test('Static: Zero-Egress Realtime covers products/tutorials/work_assignments/reads + cacheOnly + BroadcastChannel', () => {
  const productServiceSrc = fs.readFileSync(path.join(root, 'src/services/productService.js'), 'utf8');
  const tutorialServiceSrc = fs.readFileSync(path.join(root, 'src/services/tutorialService.js'), 'utf8');
  const workServiceSrc = fs.readFileSync(path.join(root, 'src/services/workAssignmentService.js'), 'utf8');
  const broadcastSrc = fs.readFileSync(path.join(root, 'src/utils/workHubBroadcast.js'), 'utf8');

  assert.ok(broadcastSrc.includes("flower2u_work_hub_sync"), 'BroadcastChannel name must be defined');
  assert.ok(productServiceSrc.includes('cacheOnly'), 'productService must support cacheOnly local-first reads');
  assert.ok(productServiceSrc.includes('applyProductRealtimePayload'), 'productService must patch Dexie on realtime');
  assert.ok(tutorialServiceSrc.includes('cacheOnly'), 'tutorialService must support cacheOnly local-first reads');
  assert.ok(tutorialServiceSrc.includes('applyTutorialRealtimePayload'), 'tutorialService must patch Dexie on realtime');
  assert.ok(workServiceSrc.includes('cacheOnly'), 'workAssignmentService must support cacheOnly local-first reads');
  assert.ok(workServiceSrc.includes("table: 'products'"), 'subscribeWorkHubRealtime must subscribe to products table');
  assert.ok(workServiceSrc.includes("table: 'tutorials'"), 'subscribeWorkHubRealtime must subscribe to tutorials table');
  assert.ok(workServiceSrc.includes("table: 'work_assignments'"), 'subscribeWorkHubRealtime must subscribe to work_assignments table');
  assert.ok(workServiceSrc.includes("table: 'work_assignment_reads'"), 'subscribeWorkHubRealtime must subscribe to work_assignment_reads table');
  assert.ok(workServiceSrc.includes('isUuidLike'), 'loadWorkAssignmentDetail must validate UUID before hitting Supabase');
});
