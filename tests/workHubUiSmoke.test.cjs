const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');
const { JSDOM } = require('jsdom');

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/tasks' });
global.window = dom.window;
global.document = dom.window.document;
global.navigator = dom.window.navigator;
global.HTMLElement = dom.window.HTMLElement;
global.Node = dom.window.Node;
global.CustomEvent = dom.window.CustomEvent;
global.Event = dom.window.Event;
global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
global.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
global.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
global.IS_REACT_ACT_ENVIRONMENT = true;

const React = require('react');
const { render, cleanup, act, fireEvent } = require('@testing-library/react');

const ROOT = path.resolve(__dirname, '..');

const MOCK_TASKS = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    task_code: 'T-2612-001',
    project_id: 'P-0386',
    project_name: 'ซุ้มดอกไม้คอนเสิร์ต',
    title: 'พับธนบัตรผีเสื้อ 50 ตัว',
    assignee_staff_id: '2621001',
    assignee_name: 'น้าแนน',
    assigned_date: '2026-12-16',
    deadline_at: '2026-12-17T10:00:00+07:00',
    quantity: 50,
    unit_label: 'ตัว',
    unit_rate: 10,
    total_amount: 500,
    effective_amount: 500,
    status: 'in_progress',
    payout_status: 'unpaid',
    is_unread: true,
    updated_at: '2026-12-16T08:00:00Z'
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    task_code: 'T-2612-002',
    project_id: 'P-0386',
    project_name: 'ซุ้มดอกไม้คอนเสิร์ต',
    title: 'ผูกโบว์ซาติน',
    assignee_staff_id: null,
    assignee_name: '',
    assigned_date: '2026-12-16',
    deadline_at: '2026-12-18T12:00:00+07:00',
    quantity: 20,
    unit_label: 'ชิ้น',
    unit_rate: 0,
    total_amount: 0,
    effective_amount: 0,
    status: 'open',
    payout_status: 'unpaid',
    is_unread: true,
    updated_at: '2026-12-16T09:00:00Z'
  }
];

const MOCK_TUTORIALS = [
  {
    id: '00000000-0000-4000-8000-000000000010',
    code: 'TUT-001',
    title: 'พับธนบัตรเป็นผีเสื้อ',
    category: 'พับธนบัตร',
    description: 'วิธีพับแบงก์ 100 เป็นผีเสื้อ',
    banknote_per_unit: 1,
    default_unit_rate: 10,
    unit_label: 'ตัว',
    steps: [{ order: 1, title: 'พับครึ่ง', detail: 'รีดขอบให้คม', image_url: '' }],
    media_items: [],
    is_active: true
  }
];

const MOCK_PRODUCTS = [
  {
    id: '00000000-0000-4000-8000-000000000020',
    code: 'PRD-001',
    name: 'Backdrop ดอกไม้ประดิษฐ์',
    category: 'Backdrop',
    description: 'ฉาก Backdrop ขนาดมาตรฐานพร้อมชุดประกอบ',
    cover_image_url: '',
    cover_drive_file_id: '',
    default_sell_price: 15000,
    unit_label: 'ชุด',
    sub_items: [
      {
        id: 'sub-1',
        tutorial_id: '00000000-0000-4000-8000-000000000010',
        name: 'พับธนบัตรเป็นผีเสื้อ',
        item_type: 'work',
        quantity: 50,
        unit_label: 'ตัว',
        unit_cost: 10,
        expense_category: 'ค่าแรงช่าง',
        banknote_per_unit: 1,
        note: ''
      },
      {
        id: 'sub-2',
        tutorial_id: null,
        name: 'โครงเหล็ก + โฟมฉาก',
        item_type: 'material',
        quantity: 1,
        unit_label: 'ชุด',
        unit_cost: 1200,
        expense_category: 'ค่าอุปกรณ์',
        banknote_per_unit: null,
        note: ''
      }
    ],
    is_active: true,
    updated_at: '2026-12-16T08:00:00Z'
  }
];

function createMockServices() {
  return {
    workAssignmentService: {
      loadWorkAssignmentsScopedLocalFirst: async (_opts, onUpdate) => {
        if (typeof onUpdate === 'function') onUpdate(MOCK_TASKS);
        return MOCK_TASKS;
      },
      loadWorkAssignmentDetail: async (id) => {
        const matched = MOCK_TASKS.find((t) => t.id === id) || MOCK_TASKS[0];
        return {
          ...matched,
          assignment: matched,
          logs: [],
          steps_snapshot: [],
          media_snapshot: [],
          tutorial: null
        };
      },
      loadProjectWorkAssignments: async () => [],
      loadProjectThumbnailsByIds: async () => ({
        'P-0406': {
          image: 'https://lh3.googleusercontent.com/d/PROJ_COVER_0406',
          name: 'Zeenunew แบรคดรอปเล็ก'
        }
      }),
      createWorkAssignment: async (p) => ({ id: 'new-1', ...p }),
      updateWorkAssignment: async (id, patch) => ({ id, ...patch }),
      deleteWorkAssignment: async () => true,
      claimWorkAssignment: async () => ({ ok: true, code: 'CLAIMED' }),
      transitionWorkAssignment: async () => ({ ok: true }),
      getWorkUnreadBadgeCount: async () => ({
        unread_count: 2,
        open_pool_count: 1,
        pending_review_count: 1,
        rejected_count: 1,
        revision_count: 1,
        new_assigned_count: 1
      }),
      markWorkAssignmentRead: async () => {},
      dispatchWorkNotification: async () => {},
      subscribeWorkHubRealtime: () => () => {},
      fetchLineBots: async () => [],
      saveLineBot: async (b) => b,
      deleteLineBot: async () => true,
      fetchStaffLineBindings: async () => [],
      generateStaffLineLinkCode: async () => ({ link_code: '123456' }),
      bindStaffLineUserId: async () => ({ ok: true }),
      unlinkStaffLineBinding: async () => true,
      sendTestNotification: async () => ({ ok: true }),
      syncLineBotQuotas: async () => ({ ok: true, quotas: [] }),
      fetchDiscordWebhooks: async () => [],
      saveDiscordWebhook: async (w) => w,
      deleteDiscordWebhook: async () => true,
      triggerDiscordDailySummary: async () => ({ ok: true })
    },
    tutorialService: {
      loadTutorialsLocalFirst: async (onUpdate) => {
        if (typeof onUpdate === 'function') onUpdate(MOCK_TUTORIALS);
        return MOCK_TUTORIALS;
      },
      getTutorialById: async () => MOCK_TUTORIALS[0],
      saveTutorial: async (t) => t,
      deleteTutorial: async () => true
    },
    productService: {
      loadProductsLocalFirst: async (onUpdate) => {
        if (typeof onUpdate === 'function') onUpdate(MOCK_PRODUCTS);
        return MOCK_PRODUCTS;
      },
      getProductById: async () => MOCK_PRODUCTS[0],
      saveProduct: async (p) => p,
      deleteProduct: async () => ({ ok: true })
    },
    attendanceService: {
      loadAttendanceLocalFirst: async (onUpdate) => {
        if (typeof onUpdate === 'function') onUpdate([]);
        return [];
      },
      upsertAttendanceRecord: async (x) => x,
      deleteAttendanceRecord: async () => true,
      computeWorkHours: () => 0,
      getCurrentTimeHHMM: () => '09:00',
      getTodayDateStr: () => '2026-12-17'
    }
  };
}

async function loadComponent(relPath, mockOverrides = {}) {
  const mocks = createMockServices();
  if (mockOverrides.workAssignmentService) {
    Object.assign(mocks.workAssignmentService, mockOverrides.workAssignmentService);
  }
  if (mockOverrides.attendanceService) {
    Object.assign(mocks.attendanceService, mockOverrides.attendanceService);
  }
  global.__WORKHUB_MOCKS__ = mocks;

  const mockPlugin = {
    name: 'workhub-mock',
    setup(build) {
      build.onResolve({ filter: /workAssignmentService(\.js)?$/ }, () => ({
        path: 'mock:workAssignmentService',
        namespace: 'mock'
      }));
      build.onResolve({ filter: /tutorialService(\.js)?$/ }, () => ({
        path: 'mock:tutorialService',
        namespace: 'mock'
      }));
      build.onResolve({ filter: /productService(\.js)?$/ }, () => ({
        path: 'mock:productService',
        namespace: 'mock'
      }));
      build.onResolve({ filter: /attendanceService(\.js)?$/ }, () => ({
        path: 'mock:attendanceService',
        namespace: 'mock'
      }));
      build.onResolve({ filter: /supabaseClient(\.js)?$/ }, () => ({
        path: 'mock:supabaseClient',
        namespace: 'mock'
      }));
      build.onResolve({ filter: /services\/db(\.js)?$/ }, () => ({
        path: 'mock:db',
        namespace: 'mock'
      }));
      build.onLoad({ filter: /.*/, namespace: 'mock' }, (args) => {
        if (args.path === 'mock:workAssignmentService') {
          return {
            contents: `const m = globalThis.__WORKHUB_MOCKS__.workAssignmentService;
              export const {
                loadWorkAssignmentsScopedLocalFirst, loadWorkAssignmentDetail, loadProjectWorkAssignments,
                loadProjectThumbnailsByIds,
                createWorkAssignment, updateWorkAssignment, deleteWorkAssignment,
                claimWorkAssignment, transitionWorkAssignment, getWorkUnreadBadgeCount,
                markWorkAssignmentRead, dispatchWorkNotification, subscribeWorkHubRealtime,
                fetchLineBots, saveLineBot, deleteLineBot, fetchStaffLineBindings,
                generateStaffLineLinkCode, bindStaffLineUserId, unlinkStaffLineBinding,
                sendTestNotification, syncLineBotQuotas, fetchDiscordWebhooks, saveDiscordWebhook,
                deleteDiscordWebhook, triggerDiscordDailySummary
              } = m;
              export default m;`
          };
        }
        if (args.path === 'mock:tutorialService') {
          return {
            contents: `const m = globalThis.__WORKHUB_MOCKS__.tutorialService;
              export const { loadTutorialsLocalFirst, getTutorialById, saveTutorial, deleteTutorial } = m;
              export default m;`
          };
        }
        if (args.path === 'mock:productService') {
          return {
            contents: `const m = globalThis.__WORKHUB_MOCKS__.productService;
              export const { loadProductsLocalFirst, getProductById, saveProduct, deleteProduct } = m;
              export default m;`
          };
        }
        if (args.path === 'mock:attendanceService') {
          return {
            contents: `const m = globalThis.__WORKHUB_MOCKS__.attendanceService;
              export const { loadAttendanceLocalFirst, upsertAttendanceRecord, deleteAttendanceRecord, computeWorkHours, getCurrentTimeHHMM, getTodayDateStr } = m;
              export default m;`
          };
        }
        if (args.path === 'mock:supabaseClient') {
          return {
            contents: `const stub = { auth: { getSession: async () => ({ data: { session: null } }) }, from: () => ({ select: () => ({ limit: async () => ({ data: [], error: null }) }) }) };
              export const supabase = stub; export const getActiveClient = () => stub; export default stub;`
          };
        }
        return { contents: `export const db = {}; export default db;` };
      });
    }
  };

  const out = await esbuild.build({
    entryPoints: [path.join(ROOT, relPath)],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    define: { 'import.meta.env': '{}' },
    external: ['react', 'react-dom', 'lucide-react', 'react-hook-form', '@hookform/resolvers/zod', 'zod'],
    plugins: [mockPlugin]
  });

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', out.outputFiles[0].text);
  fn(require, mod, mod.exports);
  return mod.exports.default || mod.exports;
}

const flush = () => new Promise((r) => setTimeout(r, 30));

test('Tasks.jsx renders strict 3-scope switcher (NO "ทั้งหมด"), gates + เพิ่มงาน by canManageTasks, and uses zero native date inputs', async () => {
  const Tasks = await loadComponent('src/Tasks.jsx');

  // 1. Worker View
  let view;
  await act(async () => {
    view = render(
      React.createElement(Tasks, {
        userProfile: { id: '2621001', staffCode: '2621001', name: 'น้าแนน', role: 'technician' },
        rolePermissions: { canManageTasks: false, isAdmin: false },
        activities: [],
        staffList: [],
        isActive: true
      })
    );
    await flush();
  });

  const workerText = view.container.textContent;
  assert.ok(workerText.includes('รายวัน'), 'must show รายวัน');
  assert.ok(workerText.includes('รายสัปดาห์'), 'must show รายสัปดาห์');
  assert.ok(workerText.includes('รายเดือน'), 'must show รายเดือน');
  assert.ok(workerText.includes('งานของฉัน'), 'worker must see งานของฉัน tab');
  assert.ok(workerText.includes('งานว่างรอรับ'), 'worker must see งานว่างรอรับ tab');
  assert.equal(workerText.includes('เพิ่มงาน'), false, 'worker must NOT see + เพิ่มงาน');
  assert.equal(view.container.querySelectorAll('input[type="date"],input[type="datetime-local"]').length, 0);

  // Confirm no period button says "ทั้งหมด"
  const periodBtns = Array.from(view.container.querySelectorAll('button')).map((b) => b.textContent.trim());
  assert.equal(periodBtns.includes('ทั้งหมด'), false, 'period switcher must NEVER include ทั้งหมด');
  cleanup();

  // 2. Manager View
  await act(async () => {
    view = render(
      React.createElement(Tasks, {
        userProfile: { id: '2611001', staffCode: '2611001', name: 'หัวหน้า', role: 'admin' },
        rolePermissions: { canManageTasks: true, isAdmin: true },
        activities: [{ id: 'P-0386', name: 'ซุ้มดอกไม้คอนเสิร์ต' }],
        staffList: [{ id: '2621001', full_name: 'น้าแนน' }],
        isActive: true
      })
    );
    await flush();
  });

  const mgrText = view.container.textContent;
  assert.equal(mgrText.includes('เพิ่มงาน'), false, 'must NOT render duplicate toolbar + เพิ่มงาน when tasks exist (AppBar owns primary CTA)');
  assert.ok(mgrText.includes('รอแจ้งค่าตอบแทน'), 'zero-rate open task must show รอแจ้งค่าตอบแทน');
  await act(async () => {
    window.dispatchEvent(new CustomEvent('trigger-create-work-task'));
    await flush();
  });
  assert.ok(document.body.textContent.includes('มอบหมายงานใหม่') || document.body.textContent.includes('เลือกโปรเจกต์'), 'trigger-create-work-task must open QuickAddTaskModal for manager');
  cleanup();
});

test('Tutorials.jsx renders สินค้า and รายการย่อย / วิธีทำ tabs and gates create buttons strictly behind canManageTutorials', async () => {
  const Tutorials = await loadComponent('src/Tutorials.jsx');

  // 1. Worker View (canManageTutorials: false)
  let view;
  await act(async () => {
    view = render(
      React.createElement(Tutorials, {
        rolePermissions: { canManageTutorials: false },
        isActive: true
      })
    );
    await flush();
  });

  const workerTab1Text = view.container.textContent;
  assert.ok(workerTab1Text.includes('สินค้า'), 'must render สินค้า tab');
  assert.ok(workerTab1Text.includes('รายการย่อย / วิธีทำ'), 'must render รายการย่อย / วิธีทำ tab');
  assert.ok(workerTab1Text.includes('Backdrop'), 'Tab 1 must render sample Backdrop product');
  assert.equal(workerTab1Text.includes('เพิ่มสินค้า'), false, 'worker must NOT see + เพิ่มสินค้า');
  assert.equal(workerTab1Text.includes('เพิ่มรายการย่อย'), false, 'worker must NOT see + เพิ่มรายการย่อย');
  assert.equal(workerTab1Text.includes('เพิ่มวิธีทำ'), false, 'worker must NOT see + เพิ่มวิธีทำ');

  const subItemsTabBtnWorker = Array.from(view.container.querySelectorAll('button')).find((b) =>
    b.textContent.includes('รายการย่อย / วิธีทำ')
  );
  assert.ok(subItemsTabBtnWorker, 'must find รายการย่อย / วิธีทำ tab button');

  await act(async () => {
    fireEvent.click(subItemsTabBtnWorker);
    await flush();
  });

  const workerTab2Text = view.container.textContent;
  assert.ok(workerTab2Text.includes('พับธนบัตรเป็นผีเสื้อ'), 'Tab 2 must render พับธนบัตรเป็นผีเสื้อ');
  assert.equal(workerTab2Text.includes('เพิ่มรายการย่อย'), false, 'worker must NOT see + เพิ่มรายการย่อย on Tab 2');
  assert.equal(workerTab2Text.includes('เพิ่มวิธีทำ'), false, 'worker must NOT see + เพิ่มวิธีทำ on Tab 2');
  cleanup();

  // 2. Manager View (canManageTutorials: true)
  await act(async () => {
    view = render(
      React.createElement(Tutorials, {
        rolePermissions: { canManageTutorials: true },
        isActive: true
      })
    );
    await flush();
  });

  const mgrTab1Text = view.container.textContent;
  assert.ok(mgrTab1Text.includes('Backdrop'), 'manager Tab 1 must render sample Backdrop product');
  assert.equal(mgrTab1Text.includes('เพิ่มสินค้า'), false, 'must NOT render duplicate toolbar + เพิ่มสินค้า when items exist (AppBar owns primary CTA)');
  assert.ok(view.container.querySelector('button[title="แก้ไข"]'), 'manager must see edit action on Tab 1');

  await act(async () => {
    window.dispatchEvent(new CustomEvent('trigger-create-tutorial'));
    await flush();
  });
  assert.ok(document.body.textContent.includes('เพิ่มสินค้า / แพ็กเกจใหม่'), 'trigger-create-tutorial on Tab 1 must open ProductFormModal for manager');
  cleanup();

  // Re-mount clean for Tab 2 check
  await act(async () => {
    view = render(
      React.createElement(Tutorials, {
        rolePermissions: { canManageTutorials: true },
        isActive: true
      })
    );
    await flush();
  });

  const subItemsTabBtnMgr = Array.from(view.container.querySelectorAll('button')).find((b) =>
    b.textContent.includes('รายการย่อย / วิธีทำ')
  );
  assert.ok(subItemsTabBtnMgr, 'manager must find รายการย่อย / วิธีทำ tab button');

  await act(async () => {
    fireEvent.click(subItemsTabBtnMgr);
    await flush();
  });

  const mgrTab2Text = view.container.textContent;
  assert.ok(mgrTab2Text.includes('พับธนบัตรเป็นผีเสื้อ'), 'manager Tab 2 must render พับธนบัตรเป็นผีเสื้อ');
  assert.equal(mgrTab2Text.includes('เพิ่มรายการย่อย'), false, 'must NOT render duplicate toolbar + เพิ่มรายการย่อย when items exist');
  assert.ok(view.container.querySelector('button[title="แก้ไข"]'), 'manager must see edit action on Tab 2');
  cleanup();
});

test('HomeWorkSummaryCard renders Worker mode and Manager ภาพรวมทีม toggle', async () => {
  const HomeWorkSummaryCard = await loadComponent('src/components/home/HomeWorkSummaryCard.jsx');

  let navigated = null;
  let view;
  await act(async () => {
    view = render(
      React.createElement(HomeWorkSummaryCard, {
        userProfile: { id: '2611001', staffCode: '2611001', role: 'admin' },
        rolePermissions: { canManageTasks: true, isAdmin: true },
        onNavigateTasks: (f) => { navigated = f; }
      })
    );
    await flush();
  });

  const teamBtn = Array.from(view.container.querySelectorAll('button')).find((b) =>
    b.textContent.includes('ภาพรวมทีม')
  );
  assert.ok(teamBtn, 'manager must see ภาพรวมทีม toggle');

  await act(async () => {
    fireEvent.click(teamBtn);
    await flush();
  });

  assert.ok(view.container.textContent.includes('รอตรวจ'));
  assert.ok(view.container.textContent.includes('ถูกปฏิเสธ'));
  assert.ok(view.container.textContent.includes('งานว่าง'));
  assert.ok(view.container.textContent.includes('รอจ่าย'));

  const pendingBtn = Array.from(view.container.querySelectorAll('button')).find((b) =>
    b.textContent.includes('รอตรวจ')
  );
  await act(async () => {
    fireEvent.click(pendingBtn);
  });
  assert.deepEqual(navigated, { status: 'pending_review' });
  cleanup();
});

test('ProjectWorkAssignmentsSection displays rejected task alert with ฿0 badge and 1-click reopen button', async () => {
  const ProjectWorkAssignmentsSection = await loadComponent('src/components/tasks/ProjectWorkAssignmentsSection.jsx');

  let view;
  await act(async () => {
    view = render(
      React.createElement(ProjectWorkAssignmentsSection, {
        projectId: 'P-0386',
        isNewProject: false,
        assignments: [
          {
            id: 'rej-1',
            task_code: 'T-2612-009',
            title: 'พับธนบัตร 50 ใบ',
            assignee_staff_id: '2621001',
            assigned_date: '2026-12-16',
            quantity: 50,
            unit_label: 'ใบ',
            unit_rate: 10,
            total_amount: 500,
            effective_amount: 0,
            status: 'rejected',
            rejection_reason: 'ติดธุระด่วน'
          }
        ],
        staffOptions: [{ id: '2621001', value: '2621001', label: 'น้าแนน' }],
        tutorials: MOCK_TUTORIALS,
        disabled: false,
        canManageTasks: true
      })
    );
    await flush();
  });

  const text = view.container.textContent;
  assert.ok(text.includes('3.3B มอบหมายงานและค่าจ้างพนักงาน'), 'must show 3.3B header');
  assert.ok(text.includes('ค่าจ้างถูกตัดเป็น ฿0'), 'rejected task must show ฿0 badge');
  assert.ok(text.includes('ติดธุระด่วน'), 'must show rejection reason');
  assert.ok(text.includes('ปล่อยเป็นงานว่าง'), 'must show 1-click reopen button');
  cleanup();
});

test('TaskDetailModal.jsx renders worker ส่งตรวจงาน button when userProfile only has staffCode matching assignee_staff_id', async () => {
  const TaskDetailModal = await loadComponent('src/components/tasks/TaskDetailModal.jsx');

  await act(async () => {
    render(
      React.createElement(TaskDetailModal, {
        isOpen: true,
        onClose: () => {},
        taskId: MOCK_TASKS[0].id,
        initialTask: MOCK_TASKS[0],
        userProfile: { staffCode: '2621001', name: 'น้าแนน', role: 'technician' },
        rolePermissions: { canManageTasks: false, isAdmin: false },
        staffList: []
      })
    );
    await flush();
  });

  const submitBtns = Array.from(document.body.querySelectorAll('button')).filter((b) =>
    b.textContent.includes('ส่งตรวจงาน')
  );
  assert.ok(
    submitBtns.length > 0,
    'worker with only staffCode matching assignee_staff_id must see ส่งตรวจงาน button'
  );
  cleanup();
});

test('ProjectWorkAssignmentsSection Eye button passes string row.id (never object) to onOpenTaskDetail', async () => {
  const ProjectWorkAssignmentsSection = await loadComponent('src/components/tasks/ProjectWorkAssignmentsSection.jsx');

  let openedArg = null;
  let view;
  await act(async () => {
    view = render(
      React.createElement(ProjectWorkAssignmentsSection, {
        projectId: 'P-0406',
        isNewProject: false,
        assignments: [MOCK_TASKS[0]],
        staffOptions: [{ id: '2621001', value: '2621001', label: 'น้าแนน' }],
        tutorials: MOCK_TUTORIALS,
        disabled: false,
        canManageTasks: true,
        onOpenTaskDetail: (arg) => {
          openedArg = arg;
        }
      })
    );
    await flush();
  });

  const eyeBtn = view.container.querySelector('button[aria-label="ดูรายละเอียดงาน"], button[aria-label="เปิดรายละเอียดงาน"]');
  assert.ok(eyeBtn, 'must render Eye view button for persisted assignment');
  await act(async () => {
    fireEvent.click(eyeBtn);
  });
  assert.equal(typeof openedArg, 'string', 'onOpenTaskDetail must receive a string UUID, not row object');
  assert.equal(openedArg, MOCK_TASKS[0].id);
  cleanup();
});

test('TaskDetailModal.jsx shows friendly error instead of infinite spinner on invalid non-UUID taskId', async () => {
  const TaskDetailModal = await loadComponent('src/components/tasks/TaskDetailModal.jsx');

  await act(async () => {
    render(
      React.createElement(TaskDetailModal, {
        isOpen: true,
        onClose: () => {},
        taskId: '[object Object]',
        initialTask: null,
        userProfile: { id: '2611001', role: 'admin' },
        rolePermissions: { canManageTasks: true, isAdmin: true },
        staffList: []
      })
    );
    await flush();
  });

  const bodyText = document.body.textContent;
  assert.ok(bodyText.includes('ไม่พบรหัสงานที่ถูกต้อง'), 'must show clean Thai UUID validation error');
  assert.equal(bodyText.includes('กำลังโหลดรายละเอียดงาน...'), false, 'must NOT stay stuck on loading spinner');
  cleanup();
});

test('Toast.jsx renders in document.body portal with zIndex >= 400 (strictly above ConfirmDialog 170)', async () => {
  const Toast = await loadComponent('src/components/common/Toast.jsx');

  let view;
  await act(async () => {
    view = render(
      React.createElement(Toast, {
        message: 'ทดสอบ',
        type: 'error',
        onClose: () => {}
      })
    );
    await flush();
  });

  assert.equal(view.container.textContent, '', 'Toast must render via portal outside local container');
  const alertEl = document.body.querySelector('[role="alert"]');
  assert.ok(alertEl, 'error Toast must render role="alert" in document.body portal');
  assert.ok(alertEl.textContent.includes('ทดสอบ'), 'Toast must render provided message');

  const portalWrapper = alertEl.parentElement;
  assert.equal(portalWrapper.parentElement, document.body, 'Toast portal wrapper must mount directly under document.body');
  const zIndex = Number(portalWrapper.style.zIndex);
  assert.ok(Number.isFinite(zIndex) && zIndex >= 400 && zIndex > 170, `Toast zIndex (${zIndex}) must be >= 400 and strictly greater than ConfirmDialog (170)`);
  cleanup();
});

test('LineMultiBotManager calls fetchLineBots once and never flashes loading spinner when onToast changes', async () => {
  let fetchLineBotsCount = 0;
  const sampleBot = {
    id: 'bot-001',
    name: 'บอทแจ้งเตือนกลาง',
    line_official_id: '@flower2u',
    routing_mode: 'shared_pool',
    monthly_push_count: 12,
    monthly_push_limit: 300,
    is_active: true
  };

  const LineMultiBotManager = await loadComponent('src/components/settings/LineMultiBotManager.jsx', {
    workAssignmentService: {
      fetchLineBots: async () => {
        fetchLineBotsCount += 1;
        return [sampleBot];
      },
      fetchStaffLineBindings: async () => []
    }
  });

  const prevClipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async () => {} },
    configurable: true
  });

  let fn1Calls = 0;
  const fn1 = () => { fn1Calls += 1; };
  const fn2Calls = [];
  const fn2 = (message, type) => { fn2Calls.push({ message, type }); };

  try {
    let view;
    await act(async () => {
      view = render(
        React.createElement(LineMultiBotManager, {
          staffList: [{ id: '2621001', full_name: 'น้าแนน' }],
          onToast: fn1
        })
      );
      await flush();
    });

    assert.equal(fetchLineBotsCount, 1, 'fetchLineBots must be called once on mount');
    assert.ok(view.container.textContent.includes('บอทแจ้งเตือนกลาง'), 'bot card must render');
    assert.equal(view.container.textContent.includes('กำลังโหลดรายการ LINE Bot...'), false);

    // Re-render with a brand-new onToast callback identity
    await act(async () => {
      view.rerender(
        React.createElement(LineMultiBotManager, {
          staffList: [{ id: '2621001', full_name: 'น้าแนน' }],
          onToast: fn2
        })
      );
      await flush();
    });

    assert.equal(fetchLineBotsCount, 1, 're-rendering with new onToast must NOT refetch fetchLineBots');
    assert.equal(view.container.textContent.includes('กำลังโหลดรายการ LINE Bot...'), false, 'must NOT re-display loading spinner on onToast change');

    // Click the Copy Webhook URL button so the latest onToast (fn2) fires
    const copyBtn = Array.from(view.container.querySelectorAll('button')).find((b) =>
      b.textContent.trim() === 'คัดลอก'
    );
    assert.ok(copyBtn, 'must find Copy Webhook URL button');

    await act(async () => {
      fireEvent.click(copyBtn);
      await flush();
    });

    assert.equal(fn1Calls, 0, 'stale onToast fn1 must not be called');
    assert.equal(fn2Calls.length, 1, 'latest onToast fn2 must fire when Copy Webhook URL is clicked');
    assert.equal(fn2Calls[0].type, 'success');
    assert.equal(fetchLineBotsCount, 1, 'fetchLineBots must still have been called only once');
    assert.ok(view.container.textContent.includes('บอทแจ้งเตือนกลาง'), 'bot card must remain rendered');
    assert.equal(view.container.textContent.includes('กำลังโหลดรายการ LINE Bot...'), false, 'must NEVER re-display loading spinner');
  } finally {
    if (prevClipboardDescriptor) {
      Object.defineProperty(navigator, 'clipboard', prevClipboardDescriptor);
    } else {
      delete navigator.clipboard;
    }
    cleanup();
  }
});

test('Tasks.jsx groups tasks under Project Section Headers with photos/placeholders, manager เปิดโปรเจกต์ button, and zero nested buttons', async () => {
  const GROUPED_TASKS = [
    {
      ...MOCK_TASKS[0],
      id: '00000000-0000-4000-8000-000000000101',
      task_code: 'T-2612-101',
      project_id: 'P-0386',
      project_name: 'ซุ้มดอกไม้คอนเสิร์ต',
      title: 'งานมีรูปประกอบ',
      media_snapshot: [{ type: 'image', url: 'https://lh3.googleusercontent.com/d/TASK_IMG_1' }]
    },
    {
      ...MOCK_TASKS[1],
      id: '00000000-0000-4000-8000-000000000102',
      task_code: 'T-2612-102',
      project_id: 'P-0406',
      project_name: 'Zeenunew แบรคดรอปเล็ก',
      title: 'งานไม่มีรูปประกอบ',
      media_snapshot: [],
      steps_snapshot: []
    }
  ];

  const Tasks = await loadComponent('src/Tasks.jsx', {
    workAssignmentService: {
      loadWorkAssignmentsScopedLocalFirst: async (_opts, onUpdate) => {
        if (typeof onUpdate === 'function') onUpdate(GROUPED_TASKS);
        return GROUPED_TASKS;
      },
      loadProjectThumbnailsByIds: async () => ({
        'P-0406': {
          image: 'https://lh3.googleusercontent.com/d/PROJ_COVER_0406',
          name: 'Zeenunew แบรคดรอปเล็ก'
        }
      })
    }
  });

  let openedProjectId = null;
  let view;
  await act(async () => {
    view = render(
      React.createElement(Tasks, {
        userProfile: { id: '2611001', staffCode: '2611001', name: 'หัวหน้า', role: 'admin' },
        rolePermissions: { canManageTasks: true, isAdmin: true },
        activities: [
          { id: 'P-0386', name: 'ซุ้มดอกไม้คอนเสิร์ต', totalRevenue: 99999 },
          { id: 'P-0406', name: 'Zeenunew แบรคดรอปเล็ก', totalRevenue: 88888 }
        ],
        staffList: [{ id: '2621001', full_name: 'น้าแนน' }],
        onOpenProject: (pid) => {
          openedProjectId = pid;
        },
        isActive: true
      })
    );
    await flush();
  });

  const sections = Array.from(view.container.querySelectorAll('section'));
  assert.equal(sections.length, 2, 'must render 2 project group sections');
  assert.ok(sections[0].textContent.includes('P-0386'));
  assert.ok(sections[0].textContent.includes('ซุ้มดอกไม้คอนเสิร์ต'));
  assert.ok(sections[1].textContent.includes('P-0406'));
  assert.ok(sections[1].textContent.includes('Zeenunew แบรคดรอปเล็ก'));

  // Grouped cards must omit redundant [P-0386] tag inside <article> while showing task code
  const articles = Array.from(view.container.querySelectorAll('article'));
  assert.equal(articles.length, 2);
  assert.ok(articles[0].textContent.includes('T-2612-101'));
  assert.equal(articles[0].textContent.includes('[P-0386]'), false, 'grouped card must not duplicate [P-0386] tag');
  assert.ok(articles[0].querySelector('img[src*="TASK_IMG_1"]'), 'card with media must render <img>');
  assert.ok(sections[1].querySelector('img[src*="PROJ_COVER_0406"]'), 'project header must render project thumbnail');
  assert.equal(articles[1].querySelector('img'), null, 'card without task/tutorial media must NOT duplicate project photo');
  assert.ok(articles[1].textContent.includes('photo'), 'card without photo must render neutral gray photo placeholder');

  // Zero nested buttons inside buttons
  const nestedButtons = view.container.querySelectorAll('button button');
  assert.equal(nestedButtons.length, 0, 'must NEVER render nested <button> inside <button>');

  // Manager เปิดโปรเจกต์ button works
  const openProjBtns = Array.from(view.container.querySelectorAll('button')).filter((b) =>
    b.textContent.includes('เปิดโปรเจกต์')
  );
  assert.equal(openProjBtns.length, 2);
  await act(async () => {
    fireEvent.click(openProjBtns[1]);
  });
  assert.equal(openedProjectId, 'P-0406');

  // Manager view uses 2-column grid on mobile (grid-cols-2, NOT grid-cols-1)
  const managerCardGrid = sections[0].querySelector('article')?.parentElement;
  assert.ok(managerCardGrid, 'must find manager task cards grid');
  assert.ok(
    managerCardGrid.className.includes('grid-cols-2') && !managerCardGrid.className.includes('grid-cols-1'),
    `manager mobile grid must be 2 columns, got: ${managerCardGrid.className}`
  );
  cleanup();

  // Worker view keeps 1-column grid on mobile (grid-cols-1)
  let workerView;
  await act(async () => {
    workerView = render(
      React.createElement(Tasks, {
        userProfile: { id: '2621001', staffCode: '2621001', name: 'น้าแนน', role: 'technician' },
        rolePermissions: { canManageTasks: false, isAdmin: false },
        activities: [
          {
            id: 'P-0386',
            name: 'ซุ้มดอกไม้คอนเสิร์ต',
            image_url: 'https://lh3.googleusercontent.com/d/PROJ_COVER_0386=w400'
          }
        ],
        staffList: [{ id: '2621001', full_name: 'น้าแนน' }],
        isActive: true
      })
    );
    await flush();
  });
  const workerCardGrid = workerView.container.querySelector('article')?.parentElement;
  assert.ok(workerCardGrid, 'must find worker task cards grid');
  assert.ok(
    workerCardGrid.className.includes('grid-cols-1'),
    `worker mobile grid must stay 1 column, got: ${workerCardGrid.className}`
  );
  cleanup();
});

test('LineMultiBotManager auto-extracts Chat ID from pasted LINE /chatid message and collapses bind inputs when assigned bot is already linked', async () => {
  const savedCalls = [];
  const sampleAssignedBot = {
    id: 'bot-assigned-1',
    name: 'Flower2you_Test',
    line_official_id: '@259vlupm',
    routing_mode: 'assigned_staff',
    linked_staff_id: '2611001',
    monthly_push_count: 1,
    monthly_push_limit: 300,
    is_active: true
  };
  let currentBindings = [
    {
      id: 'bind-1',
      staff_id: '2611001',
      bot_id: 'bot-assigned-1',
      line_user_id: 'U839965c55aa4b3ce177485989aad92c5',
      line_display_name: 'ผูกด้วย Chat ID',
      is_active: true
    }
  ];

  const LineMultiBotManager = await loadComponent('src/components/settings/LineMultiBotManager.jsx', {
    workAssignmentService: {
      fetchLineBots: async () => [sampleAssignedBot],
      fetchStaffLineBindings: async () => currentBindings,
      bindStaffLineUserId: async (args) => {
        savedCalls.push(args);
        const updated = {
          id: 'bind-1',
          staff_id: args.staffId,
          bot_id: args.botId,
          line_user_id: args.lineUserId,
          line_display_name: 'ผูกด้วย Chat ID',
          is_active: true
        };
        currentBindings = [updated];
        return updated;
      }
    }
  });

  let view;
  await act(async () => {
    view = render(
      React.createElement(LineMultiBotManager, {
        staffList: [{ id: '2611001', full_name: 'Lukyeekubbbbb' }],
        onToast: () => {}
      })
    );
    await flush();
  });

  // Already linked assigned_staff bot hides redundant empty input behind toggle button
  assert.ok(view.container.textContent.includes('ผูกบัญชีแล้ว'));
  assert.ok(view.container.textContent.includes('U839965c55aa4b3ce177485989aad92c5'));
  assert.equal(view.container.querySelector('input[aria-label*="LINE User ID"]'), null);

  // Click toggle to re-bind and paste the FULL copied LINE /chatid message
  const toggleBtn = Array.from(view.container.querySelectorAll('button')).find((b) =>
    b.textContent.includes('เปลี่ยน Chat ID / ผูกใหม่')
  );
  assert.ok(toggleBtn, 'must show เปลี่ยน Chat ID / ผูกใหม่ toggle');
  await act(async () => {
    fireEvent.click(toggleBtn);
    await flush();
  });

  const input = view.container.querySelector('input[aria-label*="LINE User ID"]');
  assert.ok(input, 'input should appear after clicking toggle');

  const fullCopiedLineText =
    '09:44 Flower2you_Test รหัส LINE User ID (Chat ID) ของคุณคือข้อความด้านล่างนี้ กดคัดลอกส่งให้ผู้ดูแลเพื่อผูกบัญชีได้เลยค่ะ:\n U11112222333344445555666677778888';
  await act(async () => {
    fireEvent.change(input, { target: { value: fullCopiedLineText } });
    await flush();
  });
  assert.equal(
    input.value,
    'U11112222333344445555666677778888',
    'pasting full LINE /chatid text must auto-extract the 33-char LINE User ID'
  );

  const bindBtn = Array.from(view.container.querySelectorAll('button')).find((b) =>
    b.textContent.includes('ผูกด้วย Chat ID')
  );
  await act(async () => {
    fireEvent.click(bindBtn);
    await flush();
  });

  assert.equal(savedCalls.length, 1);
  assert.equal(savedCalls[0].lineUserId, 'U11112222333344445555666677778888');
  assert.ok(view.container.textContent.includes('U11112222333344445555666677778888'));
  // Collapses cleanly back after saving
  assert.equal(view.container.querySelector('input[aria-label*="LINE User ID"]'), null);
  cleanup();
});

test('ProjectWorkAssignmentsSection allows managers to edit and delete ANY status (including paid & cancelled) with status dropdown, daily-wage toggle, and held-draft checkbox', async () => {
  const ProjectWorkAssignmentsSection = await loadComponent('src/components/tasks/ProjectWorkAssignmentsSection.jsx');

  const sampleRows = [
    {
      id: '00000000-0000-4000-8000-000000000201',
      task_code: 'T-2612-201',
      title: 'งานที่ยกเลิกแล้ว',
      assignee_staff_id: '2621001',
      assigned_date: '2026-12-16',
      quantity: 10,
      unit_label: 'ชิ้น',
      unit_rate: 20,
      total_amount: 200,
      effective_amount: 0,
      status: 'cancelled',
      payout_status: 'unpaid'
    },
    {
      id: '00000000-0000-4000-8000-000000000202',
      task_code: 'T-2612-202',
      title: 'งานที่จ่ายเงินแล้ว',
      assignee_staff_id: '2621001',
      assigned_date: '2026-12-16',
      quantity: 10,
      unit_label: 'ชิ้น',
      unit_rate: 20,
      total_amount: 200,
      effective_amount: 200,
      status: 'paid',
      payout_status: 'paid'
    }
  ];

  // 1. Manager sees Edit & Delete on BOTH cancelled and paid rows
  let view;
  await act(async () => {
    view = render(
      React.createElement(ProjectWorkAssignmentsSection, {
        projectId: 'P-0386',
        isNewProject: false,
        assignments: sampleRows,
        staffOptions: [{ id: '2621001', value: '2621001', label: 'น้าแนน' }],
        tutorials: MOCK_TUTORIALS,
        disabled: false,
        canManageTasks: true
      })
    );
    await flush();
  });

  const editBtns = view.container.querySelectorAll('button[aria-label="แก้ไขรายการงาน"]');
  const deleteBtns = view.container.querySelectorAll('button[aria-label="ลบรายการงาน"]');

  assert.equal(editBtns.length, 2, 'manager must see Edit button on BOTH cancelled and paid rows');
  assert.equal(deleteBtns.length, 2, 'manager must see Delete button on BOTH cancelled and paid rows');

  // Clicking Edit on paid row (2nd card) opens inline form IN-PLACE at index 1 (NOT hoisted above 1st card)
  await act(async () => {
    fireEvent.click(editBtns[1]);
    await flush();
  });
  const inlineForm = view.container.querySelector(
    '[data-inline-edit-row="00000000-0000-4000-8000-000000000202"]'
  );
  assert.ok(inlineForm, 'edit form must render inside clicked card with data-inline-edit-row');
  assert.strictEqual(
    inlineForm.parentElement?.children?.[1],
    inlineForm,
    'inline edit form must stay at the 2nd card position (index 1) rather than jumping to top'
  );
  assert.ok(
    inlineForm.parentElement?.children?.[0]?.textContent?.includes('T-2612-201'),
    '1st card must remain rendered above the 2nd card inline edit form'
  );
  assert.ok(inlineForm.textContent.includes('T-2612-202'), 'inline edit form header must show task_code');
  assert.ok(view.container.textContent.includes('สถานะงาน'), 'edit form must show สถานะงาน');
  assert.ok(view.container.textContent.includes('ค่าตอบแทนรายวัน'), 'edit form must show ค่าตอบแทนรายวัน option');
  assert.ok(view.container.textContent.includes('ลงงานไว้ก่อน (รอจ่ายงาน)'), 'edit form must show ลงงานไว้ก่อน checkbox');
  cleanup();

  // 2. Non-manager sees NEITHER Edit nor Delete
  await act(async () => {
    view = render(
      React.createElement(ProjectWorkAssignmentsSection, {
        projectId: 'P-0386',
        isNewProject: false,
        assignments: sampleRows,
        staffOptions: [{ id: '2621001', value: '2621001', label: 'น้าแนน' }],
        tutorials: MOCK_TUTORIALS,
        disabled: false,
        canManageTasks: false
      })
    );
    await flush();
  });
  assert.equal(view.container.querySelectorAll('button[aria-label="แก้ไขรายการงาน"]').length, 0);
  assert.equal(view.container.querySelectorAll('button[aria-label="ลบรายการงาน"]').length, 0);
  cleanup();
});

test('TaskDetailModal renders embedded tutorial/sub-images, shows ลบงาน on cancelled unpaid task, opens custom ConfirmDialog, and does not remount on updated_at change', async () => {
  const cancelledTask = {
    ...MOCK_TASKS[0],
    id: '00000000-0000-4000-8000-000000000301',
    task_code: 'T-2612-301',
    status: 'cancelled',
    payout_status: 'unpaid',
    updated_at: '2026-12-16T08:00:00Z'
  };

  const TaskDetailModal = await loadComponent('src/components/tasks/TaskDetailModal.jsx', {
    workAssignmentService: {
      loadWorkAssignmentDetail: async () => ({
        ...cancelledTask,
        assignment: cancelledTask,
        logs: [],
        steps_snapshot: [],
        media_snapshot: [],
        tutorial: null
      })
    }
  });

  let view;
  await act(async () => {
    view = render(
      React.createElement(TaskDetailModal, {
        isOpen: true,
        onClose: () => {},
        taskId: cancelledTask.id,
        initialTask: cancelledTask,
        userProfile: { id: '2611001', staffCode: '2611001', name: 'หัวหน้า', role: 'admin' },
        rolePermissions: { canManageTasks: true, isAdmin: true },
        staffList: [{ id: '2621001', full_name: 'น้าแนน' }],
        tutorials: MOCK_TUTORIALS
      })
    );
    await flush();
  });

  const bodyText = document.body.textContent;
  assert.ok(bodyText.includes('ตัวอย่างสอนทำ & รูปภาพย่อย'), 'must render unified tutorial/sub-images section');
  assert.ok(bodyText.includes('รูปภาพย่อย'), 'must render รูปภาพย่อย sub-section');
  assert.ok(bodyText.includes('ตัวอย่างสอนทำ'), 'must render ตัวอย่างสอนทำ sub-section');

  const deleteBtn = Array.from(document.body.querySelectorAll('button')).find(
    (b) => b.textContent.trim() === 'ลบงาน'
  );
  assert.ok(deleteBtn, 'manager must see ลบงาน button for cancelled unpaid task');

  // Verify ModalShell stays mounted across updated_at prop change (no remount/animation flicker)
  const dialogBefore = document.body.querySelector('[role="dialog"]');
  assert.ok(dialogBefore, 'must find mounted dialog node');

  await act(async () => {
    view.rerender(
      React.createElement(TaskDetailModal, {
        isOpen: true,
        onClose: () => {},
        taskId: cancelledTask.id,
        initialTask: { ...cancelledTask, updated_at: '2026-12-16T10:00:00Z' },
        userProfile: { id: '2611001', staffCode: '2611001', name: 'หัวหน้า', role: 'admin' },
        rolePermissions: { canManageTasks: true, isAdmin: true },
        staffList: [{ id: '2621001', full_name: 'น้าแนน' }],
        tutorials: MOCK_TUTORIALS
      })
    );
    await flush();
  });

  const dialogAfter = document.body.querySelector('[role="dialog"]');
  assert.strictEqual(dialogAfter, dialogBefore, 'ModalShell dialog node must stay identical across updated_at change');

  // Clicking ลบงาน opens custom ConfirmDialog (never native window.confirm)
  await act(async () => {
    fireEvent.click(deleteBtn);
    await flush();
  });
  assert.ok(document.body.textContent.includes('ยืนยันการลบงานถาวร'), 'clicking ลบงาน must open custom ConfirmDialog');
  cleanup();
});

test('LineMultiBotManager displays live LINE quota remaining messages, synced badge, and manual check button', async () => {
  const sampleBot = {
    id: 'bot-001',
    name: 'Flower2you_Test',
    line_official_id: '@259vlupm',
    routing_mode: 'shared_pool',
    monthly_push_count: 1,
    monthly_push_limit: 300,
    is_active: true
  };

  const LineMultiBotManager = await loadComponent('src/components/settings/LineMultiBotManager.jsx', {
    workAssignmentService: {
      fetchLineBots: async () => [sampleBot],
      fetchStaffLineBindings: async () => [],
      syncLineBotQuotas: async () => ({
        ok: true,
        quotas: [
          {
            botId: 'bot-001',
            used: 18,
            limit: 200,
            remaining: 182,
            quotaType: 'limited',
            synced: true,
            checkedAt: '2026-12-17T03:30:00Z'
          }
        ]
      })
    }
  });

  let view;
  await act(async () => {
    view = render(
      React.createElement(LineMultiBotManager, {
        staffList: [{ id: '2611001', full_name: 'หัวหน้า' }],
        onToast: () => {}
      })
    );
    await flush();
  });

  const text = view.container.textContent;
  assert.ok(text.includes('เหลือฟรี 182 ข้อความ'), `expected remaining free quota pill in: ${text}`);
  assert.ok(text.includes('อัปเดตสดจาก LINE'), 'must show live-synced badge from LINE API');
  const checkBtn = Array.from(view.container.querySelectorAll('button')).find((b) =>
    b.textContent.includes('เช็กโควต้าล่าสุด')
  );
  assert.ok(checkBtn, 'must render เช็กโควต้าล่าสุด manual sync button');
  cleanup();
});

test('TaskDetailModal allows full edit/delete on paid tasks, auto-displays ค่าตอบแทนรายวัน when attendance matches, and renders edit audit logs', async () => {
  const paidZeroRateTask = {
    ...MOCK_TASKS[0],
    id: '00000000-0000-4000-8000-000000000401',
    task_code: 'T-2612-401',
    title: 'ทดสอบจ่ายรายวัน',
    assignee_staff_id: '2621001',
    assigned_date: '2026-12-17',
    quantity: 1,
    unit_rate: 0,
    total_amount: 0,
    effective_amount: 0,
    status: 'paid',
    payout_status: 'paid'
  };

  const TaskDetailModal = await loadComponent('src/components/tasks/TaskDetailModal.jsx', {
    workAssignmentService: {
      loadWorkAssignmentDetail: async () => ({
        assignment: paidZeroRateTask,
        logs: [
          {
            id: 'log-1',
            action: 'update',
            actor_staff_id: '2611001',
            actor_source: 'web',
            note: 'สถานะ: จ่ายเงินแล้ว → อนุมัติแล้ว (รอจ่าย)',
            meta: { actor_name: 'Lukyeekubbbbb' },
            created_at: '2026-12-17T03:45:00Z'
          }
        ],
        tutorial: null
      })
    }
  });

  await act(async () => {
    render(
      React.createElement(TaskDetailModal, {
        isOpen: true,
        onClose: () => {},
        taskId: paidZeroRateTask.id,
        initialTask: paidZeroRateTask,
        userProfile: { id: '2611001', staffCode: '2611001', name: 'Lukyeekubbbbb', role: 'admin' },
        rolePermissions: { canManageTasks: true, isAdmin: true },
        staffList: [{ id: '2621001', full_name: 'น้าแนน' }],
        tutorials: MOCK_TUTORIALS,
        attendanceRecords: [
          {
            id: 'att-1',
            staff_id: '2621001',
            work_date: '2026-12-17',
            clock_in: '09:00',
            clock_out: '18:00',
            status: 'present'
          }
        ]
      })
    );
    await flush();
  });

  const text = document.body.textContent;
  assert.ok(text.includes('ค่าตอบแทนรายวัน'), 'same-day attendance must auto-display ค่าตอบแทนรายวัน');
  assert.ok(text.includes('แก้ไขรายละเอียดงาน'), 'audit timeline must display update action label');
  assert.ok(text.includes('โดย Lukyeekubbbbb'), 'audit timeline must display actor name from meta');
  assert.ok(text.includes('เลือกตัวอย่างสอนทำ'), 'manager must still see tutorial picker on paid task');
  assert.ok(text.includes('เพิ่มรูปภาพย่อย'), 'manager must still see add sub-image button on paid task');
  assert.ok(
    Array.from(document.body.querySelectorAll('button')).some((b) => b.textContent.trim() === 'ลบงาน'),
    'manager must see ลบงาน button on paid task'
  );

  const editBtn = Array.from(document.body.querySelectorAll('button')).find(
    (b) => b.textContent.trim() === 'แก้ไข'
  );
  assert.ok(editBtn, 'manager must see แก้ไข button on paid task');
  await act(async () => {
    fireEvent.click(editBtn);
    await flush();
  });
  assert.ok(document.body.textContent.includes('แก้ไขรายละเอียดงานทั้งหมด'));
  assert.ok(document.body.textContent.includes('ลงงานไว้ก่อน (รอจ่ายงาน)'));
  cleanup();
});

test('HomeWorkSummaryCard always displays งานว่างรอรับ counter and open-pool tasks for workers even with zero assigned tasks', async () => {
  const HomeWorkSummaryCard = await loadComponent('src/components/home/HomeWorkSummaryCard.jsx', {
    workAssignmentService: {
      loadWorkAssignmentsScopedLocalFirst: async (_opts, onUpdate) => {
        const openOnly = [MOCK_TASKS[1]];
        if (typeof onUpdate === 'function') onUpdate(openOnly);
        return openOnly;
      },
      getWorkUnreadBadgeCount: async () => ({
        unread_count: 1,
        open_pool_count: 1,
        pending_review_count: 0,
        rejected_count: 0,
        revision_count: 0,
        new_assigned_count: 0
      })
    }
  });

  let navArg = null;
  let view;
  await act(async () => {
    view = render(
      React.createElement(HomeWorkSummaryCard, {
        userProfile: { id: '2621009', staffCode: '2621009', name: 'หยี2', role: 'technician' },
        rolePermissions: { canManageTasks: false, isAdmin: false },
        onNavigateTasks: (arg) => {
          navArg = arg;
        }
      })
    );
    await flush();
  });

  const text = view.container.textContent;
  assert.ok(text.includes('งานว่างรอรับ'), 'worker home summary must always show งานว่างรอรับ counter');
  assert.ok(text.includes('งานว่างเปิดรับขณะนี้'), 'worker home summary must display open-pool section');
  assert.ok(text.includes('ผูกโบว์ซาติน'), 'worker home summary must preview open-pool task title');

  const claimPreviewBtn = Array.from(view.container.querySelectorAll('button')).find((b) =>
    b.textContent.includes('ดู / รับงาน')
  );
  assert.ok(claimPreviewBtn, 'must show ดู / รับงาน button on open-pool preview');
  await act(async () => {
    fireEvent.click(claimPreviewBtn);
  });
  assert.equal(navArg?.tab, 'open_pool');
  cleanup();
});

test('LineMultiBotManager collapses rows by default for 2+ bots, supports search/filter, quick-add staff chips, and zero nested buttons', async () => {
  const multiBots = [
    {
      id: 'bot-a',
      name: 'LINE - น้าแนน',
      line_official_id: '@nanbot',
      routing_mode: 'assigned_staff',
      linked_staff_id: '2621001',
      monthly_push_count: 12,
      monthly_push_limit: 300,
      is_active: true
    },
    {
      id: 'bot-b',
      name: 'LINE - พี่ต้น',
      line_official_id: '@tonbot',
      routing_mode: 'assigned_staff',
      linked_staff_id: '2621002',
      monthly_push_count: 270,
      monthly_push_limit: 300,
      is_active: true
    },
    {
      id: 'bot-c',
      name: 'บอทแจ้งเตือนกลาง',
      line_official_id: '@poolbot',
      routing_mode: 'shared_pool',
      linked_staff_id: null,
      monthly_push_count: 5,
      monthly_push_limit: 300,
      is_active: true
    }
  ];

  const multiStaff = [
    { id: '2621001', full_name: 'น้าแนน', nickname: 'น้าแนน' },
    { id: '2621002', full_name: 'พี่ต้น', nickname: 'พี่ต้น' },
    { id: '2621003', full_name: 'น้องมายด์', nickname: 'มายด์' },
    { id: '2621004', full_name: 'พี่บอย', nickname: 'บอย' }
  ];

  const LineMultiBotManager = await loadComponent('src/components/settings/LineMultiBotManager.jsx', {
    workAssignmentService: {
      fetchLineBots: async () => multiBots,
      fetchStaffLineBindings: async () => [
        {
          id: 'bind-a',
          bot_id: 'bot-a',
          staff_id: '2621001',
          line_user_id: 'U11111111111111111111111111111111',
          line_display_name: 'Nan LINE'
        }
      ],
      syncLineBotQuotas: async () => ({ ok: true, quotas: [] })
    }
  });

  let view;
  await act(async () => {
    view = render(
      React.createElement(LineMultiBotManager, {
        staffList: multiStaff,
        onToast: () => {}
      })
    );
    await flush();
  });

  // 0 nested buttons
  assert.strictEqual(
    view.container.querySelectorAll('button button').length,
    0,
    'must never render nested <button> inside <button>'
  );

  // Starts collapsed when 2+ bots -> Webhook URL hidden until expanded
  const initialText = view.container.textContent;
  assert.ok(initialText.includes('เพิ่มบอทให้พนักงานด่วน'), 'must show quick-add strip for unassigned staff');
  assert.ok(initialText.includes('+ มายด์'), 'must show quick-add chip for staff without personal bot');
  assert.ok(initialText.includes('+ บอย'), 'must show quick-add chip for second unassigned staff');
  assert.ok(!initialText.includes('Webhook URL (LINE Developers)'), 'rows must start collapsed for 2+ bots');

  // Search filters bots accurately
  const searchInput = view.container.querySelector('input[aria-label="ค้นหา LINE Bot หรือชื่อพนักงาน"]');
  assert.ok(searchInput, 'must render search input for 2+ bots');
  await act(async () => {
    fireEvent.change(searchInput, { target: { value: 'พี่ต้น' } });
    await flush();
  });
  assert.strictEqual(view.container.querySelectorAll('article').length, 1, 'search must narrow to 1 matching bot');
  assert.ok(view.container.textContent.includes('LINE - พี่ต้น'));

  // Clicking row header expands details (Webhook URL & quota bar)
  const expandBtn = view.container.querySelector('article button[aria-expanded="false"]');
  assert.ok(expandBtn, 'collapsed row must expose aria-expanded="false" button');
  await act(async () => {
    fireEvent.click(expandBtn);
    await flush();
  });
  assert.ok(
    view.container.textContent.includes('Webhook URL (LINE Developers)'),
    'clicking row must expand Webhook URL section'
  );
  assert.ok(
    view.container.textContent.includes('เช็กโควต้าล่าสุด'),
    'expanded row must expose manual quota sync button'
  );

  // Clicking quick-add staff chip opens Add Modal pre-filled with staff name and Save & Continue button
  const quickAddChip = Array.from(view.container.querySelectorAll('button')).find(
    (b) => b.textContent.trim() === '+ มายด์'
  );
  assert.ok(quickAddChip, 'must find quick-add chip for มายด์');
  await act(async () => {
    fireEvent.click(quickAddChip);
    await flush();
  });
  const nameInput = document.body.querySelector('#line-bot-name');
  assert.ok(nameInput, 'must open Add LINE Bot modal');
  assert.strictEqual(nameInput.value, 'LINE - มายด์', 'quick-add chip must pre-fill bot name');
  assert.ok(
    document.body.textContent.includes('บันทึก & เพิ่มต่อ'),
    'Add modal must offer บันทึก & เพิ่มต่อ for fast batch onboarding'
  );
  assert.strictEqual(
    document.body.querySelector('#line-bot-limit'),
    null,
    'optional fields must start collapsed on Add modal to fit mobile screen'
  );
  cleanup();
});

test('LineMultiBotManager supports click-to-copy @ID/Chat ID, hides redundant ชื่อ LINE: ผูกด้วย Chat ID, and switches binding channel via StatusDropdown', async () => {
  const copiedTexts = [];
  const toasts = [];
  const origClipboard = navigator.clipboard;
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async (text) => {
        copiedTexts.push(text);
      }
    }
  });

  const sampleBot = {
    id: 'bot-copy-1',
    name: 'Flower2you_Test',
    line_official_id: '@259vlupm',
    routing_mode: 'assigned_staff',
    linked_staff_id: null,
    monthly_push_count: 8,
    monthly_push_limit: 300,
    is_active: true
  };

  const LineMultiBotManager = await loadComponent('src/components/settings/LineMultiBotManager.jsx', {
    workAssignmentService: {
      fetchLineBots: async () => [sampleBot],
      fetchStaffLineBindings: async () => [
        {
          id: 'bind-copy-1',
          bot_id: 'bot-copy-1',
          staff_id: '2611001',
          line_user_id: 'U2f8f533fbfa53a283370678451908933',
          line_display_name: 'ผูกด้วย Chat ID',
          is_active: true
        }
      ],
      syncLineBotQuotas: async () => ({ ok: true, quotas: [] })
    }
  });

  let view;
  try {
    await act(async () => {
      view = render(
        React.createElement(LineMultiBotManager, {
          staffList: [{ id: '2611001', full_name: 'Lukyeekubbbbb' }],
          onToast: (msg, type) => toasts.push({ msg, type })
        })
      );
      await flush();
    });

    assert.strictEqual(view.container.querySelectorAll('button button').length, 0, 'zero nested buttons');

    // Should hide redundant "ชื่อ LINE: ผูกด้วย Chat ID" & show staff name in header instead of ยังไม่ระบุพนักงาน
    const text = view.container.textContent;
    assert.ok(!text.includes('ชื่อ LINE: ผูกด้วย Chat ID'), 'must not display redundant ชื่อ LINE: ผูกด้วย Chat ID');
    assert.ok(!text.includes('ยังไม่ระบุพนักงาน'), 'personal bot with linked binding must show bound staff name');

    // 1-click copy @official_id
    const officialIdBtn = view.container.querySelector('button[aria-label="คัดลอก LINE ID @259vlupm"]');
    assert.ok(officialIdBtn, 'must render clickable @259vlupm copy button');
    await act(async () => {
      fireEvent.click(officialIdBtn);
      await flush();
    });
    assert.ok(copiedTexts.includes('@259vlupm'), 'clicking @259vlupm must copy official ID');
    assert.ok(toasts.some((t) => t.msg.includes('คัดลอก @259vlupm แล้ว')), 'must show copy toast for @official_id');

    // 1-click copy Chat ID
    const chatIdBtn = view.container.querySelector(
      'button[aria-label="คัดลอก Chat ID U2f8f533fbfa53a283370678451908933"]'
    );
    assert.ok(chatIdBtn, 'must render clickable Chat ID copy button');
    await act(async () => {
      fireEvent.click(chatIdBtn);
      await flush();
    });
    assert.ok(
      copiedTexts.includes('U2f8f533fbfa53a283370678451908933'),
      'clicking Chat ID pill must copy Chat ID'
    );
    assert.ok(toasts.some((t) => t.msg.includes('คัดลอก LINE Chat ID แล้ว')), 'must show copy toast for Chat ID');

    // Toggle bind panel open and switch binding channel via StatusDropdown
    const toggleBtn = Array.from(view.container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('เปลี่ยน Chat ID / ผูกใหม่')
    );
    assert.ok(toggleBtn, 'already-linked personal bot must collapse bind form behind toggle');
    await act(async () => {
      fireEvent.click(toggleBtn);
      await flush();
    });

    // Defaults to Chat ID channel
    assert.ok(
      view.container.querySelector('input[aria-label="LINE User ID สำหรับ Flower2you_Test"]'),
      'default binding channel must render Chat ID input'
    );
    const has6DigitActionInitially = Array.from(view.container.querySelectorAll('button')).some(
      (b) => b.textContent.trim() === 'สร้างรหัสผูกบัญชี 6 หลัก'
    );
    assert.strictEqual(has6DigitActionInitially, false, 'must hide 6-digit action button when Chat ID method is selected');

    // Open StatusDropdown and pick 6-digit link code method
    const methodTrigger = view.container.querySelector(
      'button[aria-label="วิธีผูกบัญชีสำหรับ Flower2you_Test"]'
    );
    assert.ok(methodTrigger, 'must render binding method StatusDropdown trigger');
    await act(async () => {
      fireEvent.click(methodTrigger);
      await flush();
    });

    const sixDigitOption = Array.from(document.body.querySelectorAll('[role="option"]')).find((el) =>
      el.textContent.includes('ใช้รหัสยืนยัน 6 หลัก')
    );
    assert.ok(sixDigitOption, 'dropdown portal must render ใช้รหัสยืนยัน 6 หลัก option');
    await act(async () => {
      fireEvent.click(sixDigitOption);
      await flush();
    });

    assert.strictEqual(
      view.container.querySelector('input[aria-label="LINE User ID สำหรับ Flower2you_Test"]'),
      null,
      'switching dropdown to 6-digit code must hide Chat ID input'
    );
    assert.ok(
      Array.from(view.container.querySelectorAll('button')).some((b) =>
        b.textContent.includes('สร้างรหัสผูกบัญชี 6 หลัก')
      ),
      'switching dropdown to 6-digit code must render 6-digit code action button'
    );
  } finally {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: origClipboard
    });
    cleanup();
  }
});
