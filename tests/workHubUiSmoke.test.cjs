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
      subscribeWorkHubRealtime: () => () => {}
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
    }
  };
}

async function loadComponent(relPath) {
  const mocks = createMockServices();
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
                createWorkAssignment, updateWorkAssignment, deleteWorkAssignment,
                claimWorkAssignment, transitionWorkAssignment, getWorkUnreadBadgeCount,
                markWorkAssignmentRead, dispatchWorkNotification, subscribeWorkHubRealtime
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
