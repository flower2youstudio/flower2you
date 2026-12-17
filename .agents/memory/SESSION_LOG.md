# Flower2U - Native Session Memory & Context Ledger

> **วัตถุประสงค์**: บันทึกบริบทโปรเจกต์ การตัดสินใจสำคัญ และสถานะงานคงค้าง เพื่อให้ Agent จำงานข้าม Session ได้ทันทีโดยไม่ต้องอธิบายใหม่

---

## 1. ข้อมูลสถาปัตยกรรมโปรเจกต์ (Project Snapshot)
- **ชื่อโปรเจกต์**: Flower2you (Flower2U)
- **เทคโนโลยีหลัก**: React 19 + Vite 7 + Tailwind CSS v4 + Lucide Icons
- **ฟีเจอร์หลัก**:
  - ระบบบันทึกข้อมูลกำไรขาดทุน (`FinanceView.jsx`)
  - โหมดการแสดงผล 3 รูปแบบ: ตารางบัญชี (Accounting Sheet), การ์ดสรุป (Interactive Dashboard), ตารางสลิปโอนเงิน (Slips Grid)
  - ระบบวิเคราะห์ประสิทธิภาพ (`AnalyticsView.jsx`)
  - ระบบพิมพ์กระดาษ A4 (แบบย่อประหยัดกระดาษ, แบบละเอียดดีเทล, แบบสลิป 3 หรือ 4 คอลัมน์)

---

## 2. โครงสร้างและลำดับข้อมูลที่ตกลงล่าสุด (Agreed Data Flow & Order)

**กฎมาตรฐานลำดับการเงิน 4 ขั้นตอน (Standard 4-Step Financial Sequence):**
> ต้องแสดงผลและคำนวณเรียงลำดับนี้ทุกจุดในแอปพลิเคชัน:
> 1. **เงินศิลปิน** (เงินสนับสนุน / ส่งต่อศิลปิน / Money Order)
> 2. **รายได้** (ค่าจ้าง / รายรับ / รายการเสนอราคา Quotation)
> 3. **ค่าใช้จ่าย** (รายจ่ายจริง / ต้นทุนเพิ่ม Expenses)
> 4. **กำไรสุทธิ** (คงเหลือสุทธิ / Margin กำไร)

### 2.1 ลำดับการ์ดสรุปยอดด้านบน (Top KPI Cards in FinanceView):
1. **เงินสนับสนุน** (สีม่วง Indigo - ยอดส่งต่อศิลปิน ไม่หักกำไร)
2. **รายรับรวม** (สีเขียว Emerald - ยอดจ้างรวมทั้งหมด)
3. **รายจ่ายจริง** (สีแดง Rose - ต้นทุนต่องาน)
4. **คงเหลือสุทธิ (กำไร)** (สีเขียว Emerald - พร้อม Margin สุทธิ)

### 2.2 ลำดับการ์ดสรุปยอดหน้าวิเคราะห์ (AnalyticsView Summary Cards):
1. **เงินศิลปิน (ยอดสนับสนุน)** (Slate/Indigo - ส่งต่อศิลปิน ไม่หักกำไร)
2. **รายได้ (ค่าจ้าง)** (Emerald - รายรับจากงาน)
3. **ค่าใช้จ่าย (รวมรายจ่าย)** (Rose - ต้นทุนรวม)
4. **กำไรสุทธิ** (Indigo - กำไรสุทธิพร้อม % Margin)

### 2.3 ลำดับแถบตัวเลขในบัตรงานและตาราง (Cards, Strips & Modals):
- **แถบ 4 ช่องในการ์ดงาน (`FinanceView.jsx`)**: 1. ส่งต่อศิลปิน → 2. รายรับ → 3. รายจ่ายจริง → 4. กำไรสุทธิ
- **ตารางสรุปใน Modal จัดการโปรเจกต์ (`App.jsx`)**: ยอดเรียกเก็บสุทธิ (Badge) + 1. เงินศิลปิน → 2. รายได้ → 3. ค่าใช้จ่าย → 4. กำไรสุทธิ
- **การ์ดและตารางหน้าแรก (`App.jsx`)**: เงินศิลปิน (สนับสนุน) → รายได้ (ค่าจ้าง) → ค่าใช้จ่าย → กำไรสุทธิ
- **ส่งออกไฟล์ CSV (`FinanceView.jsx`)**: ยอดเงินสนับสนุนศิลปิน (คอลัมน์ 7) → ยอดใบเสนอราคา (คอลัมน์ 8) → รายจ่ายจริง → กำไรสุทธิ
- **ใบเสร็จ/ใบกำกับภาษีพิมพ์ (`SharePreviewModal.jsx`)**: รายการเงินสนับสนุน (Non-Vat) → รายการเสนอราคา (Vat)

### 2.4 โครงสร้างสีที่ผ่านการปรับแต่งแล้ว:
- สีคอลัมน์และข้อความกำไร/ขาดทุน: `#0d652d` (เขียวเข้มอ่านง่าย) บนพื้นหลัง `#ceead6`

---

## 3. ประวัติการทำงานและข้อตกลงล่าสุด (Session History)

### [2026-12-17 - ปลดล็อกแก้/ลบงานทุกสถานะพร้อมประวัติ + ค่าตอบแทนรายวันจับคู่เวลาเข้างาน + ปรับ UX มือถือ/PC + หน้าแรกเพิ่มงานว่าง + ช่องติ๊กลงงานไว้รอจ่ายงาน]
- **สิ่งที่แก้ไขและพัฒนา**:
  1. **แก้/ลบงานได้ทุกสถานะ (รวม `จ่ายแล้ว`/`ยกเลิก`) พร้อมลงประวัติการแก้ไขใน `work_assignment_logs`**:
     - [`src/utils/workHubMath.js`](file:///D:/WebappDreame/Flower2U/src/utils/workHubMath.js): เพิ่ม `buildWorkAssignmentEditSummary` สร้างสรุปช่องที่เปลี่ยนเป็นภาษาไทย (สถานะ, ชื่อ, ผู้รับผิดชอบ, จำนวน/หน่วย, ค่าตอบแทน, วันจ่ายงาน, เดดไลน์, ตัวอย่างสอนทำ, รูปแบบค่าตอบแทน, วันเข้างานที่จับคู่)
     - [`src/services/workAssignmentService.js`](file:///D:/WebappDreame/Flower2U/src/services/workAssignmentService.js): รองรับเปลี่ยน `status` ใน `updateWorkAssignment` (ซิงก์ `payout_status`/`paid_at`/`settlement_id` อัตโนมัติ) พร้อมบันทึกประวัติลง `work_assignment_logs` พร้อมชื่อผู้แก้ทุกครั้ง
     - [`src/components/tasks/ProjectWorkAssignmentsSection.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/ProjectWorkAssignmentsSection.jsx) & [`src/components/tasks/TaskDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskDetailModal.jsx): ปลดล็อกปุ่มแก้ไขและลบทุกสถานะสำหรับหัวหน้า (`canManageTasks`), เพิ่มช่องเลือก `สถานะงาน` (`<StatusDropdown>`), แก้ข้อมูลงานได้ทุกช่องใน `TaskDetailModal`, รีเฟรช `ประวัติการดำเนินการ` ทันทีหลังแก้, และเพิ่มข้อความเตือนใน `<ConfirmDialog>` เมื่อลบงานสถานะ `จ่ายแล้ว`
  2. **รูปแบบ `ค่าตอบแทนรายวัน` + จับคู่เวลาเข้า-ออกงานอัตโนมัติและเลือกวันย้อนหลังได้ (ไม่คิดต้นทุน/ค่าจ้างซ้ำ)**:
     - [`database_scripts/add_work_assignment_daily_wage_link.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_work_assignment_daily_wage_link.sql) & [`database_scripts/add_work_hub_system.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_work_hub_system.sql): เพิ่มคอลัมน์ `compensation_type`, `attendance_id`, `attendance_date` + อัปเดต `get_my_work_assignments_scoped` + เพิ่ม Trigger จับคู่อัตโนมัติเมื่อพนักงานกดเข้างานวันเดียวกับวันที่จ่ายงาน (เฉพาะงาน `unit_rate = 0`)
     - [`src/utils/workHubMath.js`](file:///D:/WebappDreame/Flower2U/src/utils/workHubMath.js), [`src/schemas/workHubSchema.js`](file:///D:/WebappDreame/Flower2U/src/schemas/workHubSchema.js), [`src/utils/helperPayrollMath.js`](file:///D:/WebappDreame/Flower2U/src/utils/helperPayrollMath.js): เพิ่ม `resolveTaskCompensation`, `isActiveAttendanceForDailyWage`, `formatAttendanceMatchLabel` และกรองงาน `daily_wage` (฿0) ออกจากรายการเบิกรายชิ้นใน Helper Payroll เพื่อไม่คิดเงินซ้ำ
     - [`src/services/workAssignmentService.js`](file:///D:/WebappDreame/Flower2U/src/services/workAssignmentService.js) & [`src/services/attendanceService.js`](file:///D:/WebappDreame/Flower2U/src/services/attendanceService.js): เพิ่ม fallback รองรับทั้งก่อนและหลังรัน SQL migration + `autoMatchDailyWageTasksForAttendance` ซิงก์ทันทีตอนกดเข้า-ออกงาน
     - [`src/Tasks.jsx`](file:///D:/WebappDreame/Flower2U/src/Tasks.jsx), [`src/components/tasks/TaskCard.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskCard.jsx), [`src/components/tasks/QuickAddTaskModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/QuickAddTaskModal.jsx), [`src/components/tasks/ProjectWorkAssignmentsSection.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/ProjectWorkAssignmentsSection.jsx), [`src/components/tasks/TaskDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskDetailModal.jsx): แสดงป้าย `ค่าตอบแทนรายวัน` + วัน/เวลาเข้างาน และให้หัวหน้าสลับโหมด `รายชิ้น`/`ค่าตอบแทนรายวัน` พร้อมเลือกจับคู่วันเข้างานของพนักงาน (รวมงานที่ลงล่วงหน้า 1–2 วันแล้วมาช่วยวันนี้)
  3. **ปรับ UX/UI หน้า `งาน` มือถือและ PC + เพิ่ม `งานว่าง` หน้าแรก + ช่องติ๊ก `ลงงานไว้ก่อน (รอจ่ายงาน)`**:
     - [`src/Tasks.jsx`](file:///D:/WebappDreame/Flower2U/src/Tasks.jsx): ปรับแผงควบคุมมือถือให้กระชับ (ปุ่มช่วงเวลาเต็มแถว 3 ช่อง, แถบวันที่+รีเฟรชรวมแถวเดียว, แท็บ `งานของฉัน`/`งานว่างรอรับ` 2 คอลัมน์เต็มความกว้าง, หัวโปรเจกต์ปุ่มย่อ/ขยายอยู่มุมขวาไม่หลุดบรรทัดใหม่), ย้ายแถวปุ่มกรองสถานะลงด้านล่างของแท็บ `งานของฉัน`/`งานว่างรอรับ` ทั้ง PC และมือถือ, และเพิ่มปุ่มกรอง `รอจ่ายงาน` ให้หัวหน้า
     - [`src/components/home/HomeWorkSummaryCard.jsx`](file:///D:/WebappDreame/Flower2U/src/components/home/HomeWorkSummaryCard.jsx): แสดงการ์ดตัวนับ `งานว่างรอรับ` และส่วน `งานว่างเปิดรับขณะนี้` บนหน้า `/home` เสมอ (แม้ยังไม่มีงานที่ได้รับมอบหมาย) พร้อมแสดง `ค่าตอบแทนรายวัน`
     - [`src/utils/workHubMath.js`](file:///D:/WebappDreame/Flower2U/src/utils/workHubMath.js), [`src/services/workAssignmentService.js`](file:///D:/WebappDreame/Flower2U/src/services/workAssignmentService.js), [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx), [`src/components/tasks/ProjectWorkAssignmentsSection.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/ProjectWorkAssignmentsSection.jsx), [`src/components/tasks/QuickAddTaskModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/QuickAddTaskModal.jsx), [`src/components/tasks/TaskDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskDetailModal.jsx), [`src/components/tasks/TaskCard.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskCard.jsx): เพิ่มช่องติ๊ก `ลงงานไว้ก่อน (รอจ่ายงาน)` เก็บเป็น `status = 'assigned'` + `assignee_staff_id = NULL` (ซ่อนจากพนักงานระดับ Postgres RLS ทันทีโดยไม่ต้องรัน SQL และไม่ยิงแจ้งเตือน LINE จนกว่าหัวหน้าจะระบุพนักงานหรือเปิดเป็นงานว่าง)
- **ผลการตรวจสอบ**:
  - Automated Tests (5 ชุด: `workHubSql` 9/9, `workHubMathAndMedia` 12/12, `workHubPayrollSync` 5/5, `lineWebhookAndNotifications` 12/12, `workHubUiSmoke` 16/16): **54/54 PASS**
  - ESLint ทั้ง 11 ไฟล์ที่แก้ไข: **0 errors, 0 warnings**
  - `npm run build:main`: **PASS (exit code 0)**
  - Chrome DevTools MCP (`https://localhost:5174`, Desktop `1440×900` & Mobile `375×812`): `overflowX: 0`, `nativeDates: 0`, `nestedButtons: 0`, `0 console errors`, ตรวจจริงทั้ง `/tasks`, `/home`, `TaskDetailModal` (งาน `จ่ายแล้ว`), และ Project Modal `3.3B` ผ่านครบ
- **ขั้นตอนฝั่ง Infrastructure (รัน 1 ครั้งเมื่อสะดวก)**:
  1. รัน [`database_scripts/add_work_assignment_daily_wage_link.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_work_assignment_daily_wage_link.sql) ใน Supabase SQL Editor เพื่อเพิ่มคอลัมน์ `compensation_type`/`attendance_id`/`attendance_date` และ Trigger จับคู่เวลาเข้างานฝั่งเซิร์ฟเวอร์ (ระหว่างยังไม่รัน หน้าเว็บทำงานได้ปกติผ่าน fallback + จับคู่วันเดียวกันสดบนหน้าจอ)
  2. Deploy `notifications-dispatch` (`npx supabase functions deploy notifications-dispatch`) เพื่อเปิดโควต้า LINE เรียลไทม์บน Production

### [2026-12-17 - แก้ครบ 5 จุด: อัปโหลด QR LINE Bot / การ์ดงานแสดง photo แยกจากรูปโปรเจกต์ / Modal หยุดกระพริบพร้อมตัวอย่างสอนทำและรูปย่อย / ปุ่มลบงานที่ยกเลิก / โควต้า LINE Bot เรียลไทม์]
- **สิ่งที่แก้ไขและพัฒนา**:
  1. **อัปโหลดรูป QR LINE Bot ให้รองรับ Apps Script เวอร์ชันเดิมอัตโนมัติ**:
     - [`src/utils/tutorialMedia.js`](file:///D:/WebappDreame/Flower2U/src/utils/tutorialMedia.js): ขยายการตรวจจับใน `uploadFilesDirectToDrive` ให้จับคำตอบว่าง `{}` หรือไม่มี `status`/`sessions` แล้วโยน `LEGACY_APPS_SCRIPT` เพื่อให้ `uploadTutorialImageToDrive` สลับไปใช้ `action: 'uploadAsset'` อัตโนมัติสำหรับรูปไม่เกิน 15 MB
  2. **แยกกรอบรูปการ์ดงานจากรูปปกโปรเจกต์ (แสดงกล่องเทา `photo` เมื่อยังไม่มีรูปงาน/วิธีทำ)**:
     - [`src/utils/workHubMath.js`](file:///D:/WebappDreame/Flower2U/src/utils/workHubMath.js): ปรับค่าเริ่มต้น `resolveTaskCardMedia` เป็น `includeProjectFallback = false` (ให้รูปโปรเจกต์แสดงเฉพาะหัวหมวดโปรเจกต์ ไม่ดึงซ้ำลงการ์ดงาน)
     - [`src/components/tasks/TaskCard.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskCard.jsx) & [`src/Tasks.jsx`](file:///D:/WebappDreame/Flower2U/src/Tasks.jsx): เปลี่ยน placeholder การ์ดงานที่ยังไม่มีรูปเป็นกล่องสีเทาข้อความ `photo` และส่ง `tutorials` ให้ `TaskDetailModal`
  3. **แก้ `TaskDetailModal` กระพริบ/เด้ง + เพิ่มส่วน `ตัวอย่างสอนทำ & รูปภาพย่อย`**:
     - [`src/components/common/ModalShell.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/ModalShell.jsx): เพิ่ม `[scrollbar-gutter:stable]` ลดอาการกว้าง/สูงแกว่งตรงขอบ scrollbar
     - [`src/components/tasks/TaskDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskDetailModal.jsx): เปลี่ยน `key` ของ `TaskDetailModalBody` เป็น `key={keyTaskId}` (ไม่ remount เมื่อ `updated_at` เปลี่ยน), ข้าม refetch เมื่อเป็น event `action === 'read'`, เพิ่ม `min-h-[380px]` และเพิ่มการ์ด `ตัวอย่างสอนทำ & รูปภาพย่อย` ให้หัวหน้าเลือกเชื่อมวิธีทำผ่าน `<DbCombobox>` และอัปโหลด/ดู/ลบรูปภาพย่อยได้ตรงในหน้าต่างงาน
  4. **คืนปุ่มลบสำหรับงานที่ถูกยกเลิก (เฉพาะงานที่ยังไม่จ่าย/ไม่ปิดยอด)**:
     - [`src/components/tasks/TaskDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskDetailModal.jsx): เพิ่มปุ่ม `ลบงาน` พร้อม `<ConfirmDialog>` ยืนยันลบถาวรสำหรับงานสถานะ `cancelled` ที่ยังไม่จ่ายเงิน
     - [`src/components/tasks/ProjectWorkAssignmentsSection.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/ProjectWorkAssignmentsSection.jsx): แยกสิทธิ์ `canEditRow` กับ `canDeleteRow` ให้แถว `cancelled` แสดงปุ่มถังขยะ (`ลบรายการงาน`) ขณะที่แถว `paid`/ปิดยอดแล้วถูกล็อกครบทั้งแก้และลบ
  5. **เช็กโควต้าฟรี LINE Bot แบบเรียลไทม์จาก LINE Messaging API**:
     - [`supabase/functions/notifications-dispatch/index.ts`](file:///D:/WebappDreame/Flower2U/supabase/functions/notifications-dispatch/index.ts): เพิ่ม `fetchLiveLineQuota` ยิง `GET /v2/bot/message/quota` + `/quota/consumption` อัตโนมัติหลังส่ง Push ทุกครั้ง และเพิ่ม event `sync_line_quota` (Admin-only) เพื่ออัปเดตยอดจริงลง `line_bots`
     - [`src/services/workAssignmentService.js`](file:///D:/WebappDreame/Flower2U/src/services/workAssignmentService.js) & [`src/components/settings/LineMultiBotManager.jsx`](file:///D:/WebappDreame/Flower2U/src/components/settings/LineMultiBotManager.jsx): เพิ่ม `syncLineBotQuotas`, ยิงซิงก์อัตโนมัติตอนโหลดหน้าตั้งค่าและหลังกดทดสอบส่งข้อความ, แสดงป้าย `เหลือฟรี X ข้อความ` + `อัปเดตสดจาก LINE` + ปุ่ม `เช็กโควต้าล่าสุด`
- **ผลการตรวจสอบ**:
  - Automated Tests ([`workHubSql.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/workHubSql.test.cjs) 9/9 + [`workHubMathAndMedia.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/workHubMathAndMedia.test.cjs) 11/11 + [`workHubUiSmoke.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/workHubUiSmoke.test.cjs) 14/14 + [`lineWebhookAndNotifications.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/lineWebhookAndNotifications.test.cjs) 12/12): **46/46 PASS**
  - ESLint ไฟล์ที่แก้ทั้งหมด (9 ไฟล์): **0 errors, 0 warnings**
  - `npm run build:main`: **PASS (exit code 0)**
  - Chrome DevTools MCP ตรวจจริงบน `https://localhost:5174` (Desktop `1440×900` + Mobile `375×812`):
    - `/tasks`: `overflowX: 0`, `nativeDates: 0`, `nestedButtons: 0`, หัวโปรเจกต์แสดงรูปปกส่วนการ์ดงานแสดงกล่องสีเทา `photo`
    - `TaskDetailModal` (`T-2612-001`): `sameNode: true`, `height: 828` นิ่งคงที่ทุกรอบ (`scrollbarGutter: "stable"`), แสดง `ตัวอย่างสอนทำ & รูปภาพย่อย` และปุ่ม `ลบงาน`
    - Project Modal `3.3B`: แถว `cancelled` (`T-2612-001`, `T-2612-002`) มีปุ่มตา + ปุ่มลบ ส่วนแถว `paid` (`T-2612-003`) ล็อกปุ่มลบไว้
    - `/settings` (`การเชื่อมต่อ & บอท`): `overflowX: 0`, แสดง `เหลือฟรี 295 ข้อความ` + ปุ่ม `เช็กโควต้าล่าสุด`, Modal แก้ไขบอทมีปุ่ม `อัปโหลดรูป QR Code` เปิดใช้งานได้ปกติ
- **งานคงค้างฝั่ง Infrastructure**: Deploy Edge Function `notifications-dispatch` ขึ้น Supabase Production (`npx supabase functions deploy notifications-dispatch`) เพื่อให้การเช็กโควต้า LINE แบบเรียลไทม์และการส่ง Push ทำงานบนระบบจริง

### [2026-12-17 - จัดกลุ่มการ์ดงานตามโปรเจกต์พร้อมรูปประกอบ + แก้แจ้งเตือน LINE / Chat ID UX / ยกเลิกงานรอจ่าย / Toast z-index / บอทกระพริบ]
- **สิ่งที่แก้ไขและพัฒนา**:
  1. **หน้า `งาน` (`/tasks`) แยกหมวดหมู่ตามโปรเจกต์ + เพิ่มกรอบรูปประกอบบนการ์ดงาน**:
     - [`src/utils/workHubMath.js`](file:///D:/WebappDreame/Flower2U/src/utils/workHubMath.js): เพิ่ม `isSafeRemoteMediaUrl`, `extractYoutubeThumbUrl`, `resolveTaskCardMedia` (ไล่ลำดับ 6 ชั้น: สื่อในงาน -> รูปขั้นตอน -> คู่มือวิธีทำ/วิดีโอ -> รูปส่งตรวจ -> รูปปกโปรเจกต์ -> placeholder, ปฏิเสธ `data:`/`blob:`) และ `groupTasksByProject` (จัดกลุ่มตามโปรเจกต์พร้อมนับสถานะ โดยไม่พ่วงข้อมูลการเงินของโปรเจกต์)
     - [`src/services/workAssignmentService.js`](file:///D:/WebappDreame/Flower2U/src/services/workAssignmentService.js): เพิ่ม `loadProjectThumbnailsByIds` (Zero-Egress อ่านแคช/Dexie ก่อน + query เฉพาะ `id,name,primary_image_url,images`), ส่ง `new_assigned` อัตโนมัติเมื่อแก้ผู้รับผิดชอบใน `updateWorkAssignment`, และรองรับดึงรหัส `U...` อัตโนมัติจากข้อความ `/chatid` ใน `bindStaffLineUserId`
     - [`src/components/tasks/TaskCard.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskCard.jsx) & [`src/Tasks.jsx`](file:///D:/WebappDreame/Flower2U/src/Tasks.jsx): ปรับการ์ดงานเป็น `<article>` มีหัวรหัสงาน + สถานะ + กรอบรูป `aspect-[4/3]` + ปุ่ม trigger ไม่ซ้อนปุ่ม และจัดกลุ่มใต้หัวข้อโปรเจกต์ที่มีรูปปก, รหัส, จำนวนงาน, วันส่งมอบ, ปุ่ม `เปิดโปรเจกต์` สำหรับหัวหน้า และปุ่มย่อ/ขยาย
  2. **แก้แจ้งเตือน LINE Push ไม่เด้งตอนมอบหมายงาน + ปรับ UX ช่องผูก Chat ID**:
     - [`supabase/functions/notifications-dispatch/index.ts`](file:///D:/WebappDreame/Flower2U/supabase/functions/notifications-dispatch/index.ts): แก้บอทโหมด `assigned_staff` ที่ไม่ได้ล็อก `linked_staff_id` ให้ส่งหาพนักงานที่ผูกบัญชีไว้ได้ (ยังคงล็อกเฉพาะคนเมื่อระบุ `linked_staff_id`), ปรับค่าเริ่มต้น `push_events` ให้ตรงกับหน้าเว็บ, แนบชื่อโปรเจกต์บน Flex Message และเก็บ error snippet แบบปลอดภัยเมื่อ LINE ตอบกลับผิดพลาด
     - [`src/components/settings/LineMultiBotManager.jsx`](file:///D:/WebappDreame/Flower2U/src/components/settings/LineMultiBotManager.jsx): ตั้งค่าเริ่มต้นบอทใหม่เป็น `บอทกลาง` (`shared_pool`), ดูดรหัส `U...` อัตโนมัติเมื่อวางข้อความเต็มจาก `/chatid`, อัปเดตสถานะการผูกแบบ optimistic และซ่อนช่องผูกซ้ำไว้ใต้ปุ่ม `เปลี่ยน Chat ID / ผูกใหม่` เมื่อบอทเฉพาะบุคคลผูกบัญชีแล้ว
  3. **ชุดแก้ 3 บั๊กจากช่วงก่อนหน้า (ตรวจสอบครบ)**:
     - ยกเลิกงานสถานะ `pending_review`/`waiting_payout`: [`database_scripts/add_work_hub_system.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_work_hub_system.sql), [`database_scripts/fix_cancel_waiting_payout.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/fix_cancel_waiting_payout.sql), [`src/services/workAssignmentService.js`](file:///D:/WebappDreame/Flower2U/src/services/workAssignmentService.js), [`src/components/tasks/TaskDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskDetailModal.jsx)
     - Toast อยู่เหนือ ConfirmDialog/Modal: [`src/components/common/Toast.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/Toast.jsx) (`zIndex = 400`), [`src/components/inventory/ProductionHubView.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/ProductionHubView.jsx)
     - แก้หน้าตั้งค่าบอทกระพริบเวลากด: [`src/Settings.jsx`](file:///D:/WebappDreame/Flower2U/src/Settings.jsx), [`src/components/settings/LineMultiBotManager.jsx`](file:///D:/WebappDreame/Flower2U/src/components/settings/LineMultiBotManager.jsx), [`src/components/settings/DiscordWebhookManager.jsx`](file:///D:/WebappDreame/Flower2U/src/components/settings/DiscordWebhookManager.jsx)
- **ผลการตรวจสอบ**:
  - ชุดทดสอบอัตโนมัติ (`workHubSql` 9/9 + `workHubMathAndMedia` 10/10 + `workHubUiSmoke` 11/11 + `lineWebhookAndNotifications` 11/11): **41/41 PASS**
  - ESLint ไฟล์ที่เขียน/แก้ไขทั้งหมด: **0 errors, 0 warnings**
  - `npm run build:main`: **PASS (exit code 0)**
  - Chrome DevTools MCP ตรวจจริงทั้ง `/tasks` และ `/settings` ครบ **Desktop (`1440×900`), Tablet (`768×1024`), Mobile (`375×812`)**: `overflowX: 0`, `nativeDates: 0`, `nestedButtons: 0`, รูปปก/การ์ดโหลดครบ (`complete: true`), เปิด `TaskDetailModal` ได้ปกติ, กดปุ่มในหน้าบอทไม่ขึ้น spinner กระพริบ และ Toast แสดงที่ `zIndex: 400`
- **ขั้นตอนที่เจ้าของระบบต้องรันเอง 1 ครั้ง**:
  1. รัน `npx supabase functions deploy notifications-dispatch` เพื่ออัปเดต Edge Function บน Supabase Production (CLI บล็อก auto-deploy ใน agent mode ต้องยืนยันก่อน)
  2. รัน [`database_scripts/fix_cancel_waiting_payout.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/fix_cancel_waiting_payout.sql) 1 ครั้งใน Supabase SQL Editor (ฝั่งหน้าเว็บมี fallback รองรับระหว่างรอแล้ว)

### [2026-12-17 - ย้าย LINE Multi-Bot & Discord Backend ไป Supabase Edge Functions (`supabase/functions/`) + ลบ `api/` เก่า]
- **ความต้องการ**: ย้ายหลังบ้านแจ้งเตือนจาก Vercel API Routes (`api/`) ไปเป็น **Supabase Edge Functions** โดยตรง เพื่อใช้งาน/ทดสอบได้ทันทีแม้เปิดจากเครื่อง local (`192.168.50.143:5174`), ไม่ต้องเก็บ `SUPABASE_SERVICE_ROLE_KEY` บน Vercel, URL Webhook ไม่ผูกกับโดเมนเว็บ, และรองรับตั้งเวลา `pg_cron` ส่งสรุป Discord รายวัน
- **สิ่งที่สร้างและแก้ไข**:
  - **Supabase Config & Shared Modules**: [`supabase/config.toml`](file:///D:/WebappDreame/Flower2U/supabase/config.toml) (`verify_jwt = false` พร้อมตรวจ auth เข้มในตัวฟังก์ชัน), [`supabase/functions/_shared/cors.ts`](file:///D:/WebappDreame/Flower2U/supabase/functions/_shared/cors.ts), [`supabase/functions/_shared/lineCrypto.ts`](file:///D:/WebappDreame/Flower2U/supabase/functions/_shared/lineCrypto.ts) (Web Crypto `crypto.subtle` HMAC-SHA256 + constant-time compare), [`supabase/functions/_shared/lineFlexBuilder.ts`](file:///D:/WebappDreame/Flower2U/supabase/functions/_shared/lineFlexBuilder.ts), [`supabase/functions/_shared/discordBuilder.ts`](file:///D:/WebappDreame/Flower2U/supabase/functions/_shared/discordBuilder.ts), [`supabase/functions/_shared/supabaseAdmin.ts`](file:///D:/WebappDreame/Flower2U/supabase/functions/_shared/supabaseAdmin.ts)
  - **3 Supabase Edge Functions**:
    1. [`supabase/functions/line-webhook/index.ts`](file:///D:/WebappDreame/Flower2U/supabase/functions/line-webhook/index.ts): รองรับทั้ง `?botId=...` และ path `/<botId>`, `/chatid` & `/id` ตอบ 2 ฟองฟรี 0 โควต้า, `ผูกบัญชี 123456`, ปุ่ม Postback (`claim`/`accept`/`reject`/`submit_review`) และคำสั่งภาษาไทยครบชุด
    2. [`supabase/functions/notifications-dispatch/index.ts`](file:///D:/WebappDreame/Flower2U/supabase/functions/notifications-dispatch/index.ts): ส่ง LINE Push (ล็อกโควต้า 300/เดือน + เตือน 90% เข้า Discord) + Discord Webhook + รองรับ `assignmentIds` แบบจ่ายรวม + CORS ครบ
    3. [`supabase/functions/discord-summary/index.ts`](file:///D:/WebappDreame/Flower2U/supabase/functions/discord-summary/index.ts): ส่งสรุปภาพรวมงานประจำวัน รองรับทั้ง Bearer Token ของผู้ดูแลและ header `x-cron-secret` สำหรับ `pg_cron`
  - **หน้าเว็บ & ลบของเก่า**: สลับ [`src/services/workAssignmentService.js`](file:///D:/WebappDreame/Flower2U/src/services/workAssignmentService.js) และ [`src/services/helperPayrollService.js`](file:///D:/WebappDreame/Flower2U/src/services/helperPayrollService.js) มาใช้ `supabase.functions.invoke(...)`, อัปเดต Webhook URL ใน [`src/components/settings/LineMultiBotManager.jsx`](file:///D:/WebappDreame/Flower2U/src/components/settings/LineMultiBotManager.jsx) เป็น `${VITE_SUPABASE_URL}/functions/v1/line-webhook?botId=${bot.id}`, อัปเดต [`eslint.config.js`](file:///D:/WebappDreame/Flower2U/eslint.config.js) และ [`.env.example`](file:///D:/WebappDreame/Flower2U/.env.example), และลบโฟลเดอร์ `api/` เดิมออกทั้งหมด
- **ผลการตรวจสอบ**: [`tests/lineWebhookAndNotifications.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/lineWebhookAndNotifications.test.cjs) **10/10 PASS** (เทสผ่าน `esbuild` + Web `Request`/`Response` + Web Crypto จริง รวม CORS `OPTIONS`, `?botId=`, `/chatid`, `x-cron-secret`), รวมชุดเทสทั้งหมด **75/75 PASS**, ESLint **0 errors/warnings**, `npm run build` **exit code 0**, ตรวจ `/settings` จริงผ่าน Chrome DevTools MCP (`0 console errors`, `overflowX: 0`)
- **ขั้นตอนที่เจ้าของระบบต้องทำ 1 ครั้ง**: Deploy 3 Edge Functions (`line-webhook`, `notifications-dispatch`, `discord-summary`) ขึ้น Supabase ด้วย `npx supabase functions deploy` (หรือผ่าน Supabase Dashboard) และตั้ง Secret `APP_PUBLIC_URL` (และ `CRON_SECRET` ถ้าจะตั้ง `pg_cron`)

### [2026-12-17 - ลบกล่องตั้งค่า LINE/Telegram เดิม + เพิ่มคำสั่ง `/chatid` และช่องผูก LINE User ID ใน LINE Multi-Bot]
- **สิ่งที่แก้ไข**:
  - [`src/Settings.jsx`](file:///D:/WebappDreame/Flower2U/src/Settings.jsx): ลบกล่อง `การเชื่อมต่อ LINE Bot & Telegram Bot` เดิมออกทั้งหมด เหลือเฉพาะ Google Drive, Studio 3D, `LINE Multi-Bot` และ `Discord` พร้อมอัปเดตคำอธิบายเมนูเป็น `Google Drive, สตูดิโอ 3D, LINE Multi-Bot, Discord`
  - [`api/line/webhook/[botId].js`](file:///D:/WebappDreame/Flower2U/api/line/webhook/%5BbotId%5D.js): เพิ่มคำสั่ง `/chatid` (รองรับ `/chat_id`, `/id`) ให้พนักงานที่ยังไม่ได้ผูกบัญชีพิมพ์ถามรหัส `LINE User ID` (`U...`) ได้ทันทีผ่าน Reply API ฟรี (0 โควต้า Push) ส่งแยกฟองข้อความให้กดคัดลอกง่าย
  - [`src/services/workAssignmentService.js`](file:///D:/WebappDreame/Flower2U/src/services/workAssignmentService.js): เพิ่ม `bindStaffLineUserId` ตรวจรูปแบบ LINE ID (`U...`) แล้ว upsert ผูกบัญชีลง `staff_line_bindings` ตรงๆ
  - [`src/components/settings/LineMultiBotManager.jsx`](file:///D:/WebappDreame/Flower2U/src/components/settings/LineMultiBotManager.jsx): เพิ่มช่อง `LINE User ID (Chat ID) ของพนักงาน (ไม่บังคับ)` ทั้งในหน้าต่างเพิ่ม/แก้ไขบอทและในการ์ดบอท (`ผูกด้วย Chat ID`) ควบคู่กับวิธีรหัส 6 หลักเดิม
- **ผลการตรวจสอบ**: [`tests/lineWebhookAndNotifications.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/lineWebhookAndNotifications.test.cjs) **9/9 PASS** (รวมเทส `/chatid` และ `/id`), รวมชุดเทสทั้งหมด **24/24 PASS**, ESLint ไฟล์ที่แก้ **0 new errors/warnings**, `npm run build` **exit code 0**, ตรวจหน้า `/settings` จริงผ่าน Chrome DevTools MCP (`overflowX: 0`, 0 console errors)

### [2026-12-17 - ระบบคลังสินค้า + รายการย่อย/วิธีทำ เชื่อมแผนงาน + แก้บั๊กล็อกอิน/Modal/Eye-Icon + อัปเกรด Zero-Egress IndexedDB & Realtime + ปรับ UX/UI เต็มจอ]
- **ความต้องการ**:
  1. เปลี่ยนเมนู `คลังวิธีทำ` เป็น **`สินค้า`** แยก 2 แท็บ (`สินค้า` เช่น Backdrop พร้อมส่วนประกอบย่อย และ `รายการย่อย / วิธีทำ`) แล้วเชื่อมเข้าหน้า **แผนงาน (Project Modal)** ผ่านปุ่ม `+ เพิ่มสินค้าจากคลัง` เพื่อแตกเข้า `3.3A รายจ่ายทั่วไป` / `3.3B มอบหมายงาน` (ระบุพนักงานและแนบวิธีทำได้ทันที ส่วนธนบัตรไม่หักกำไร) พร้อมตัวเลือกเติมลง `3.2 รายการเสนอราคา`
  2. แก้บั๊กระบบงาน: ลูกน้อง (`lukyee2`) ไม่มีปุ่ม `ส่งตรวจงาน` (เหตุจาก `userProfile.id` ขาดตอนล็อกอิน/กู้เซสชัน), หัวหน้ากด `เปิดโปรเจกต์` แล้ว Modal ซ้อนด้านหลังและเปิดหน้าเปล่า `P-0001`, และกดปุ่มรูปตาใน 3.3B แล้วขึ้น `invalid input syntax for type uuid: "[object Object]"`
  3. ปรับ UX/UI หน้า `สินค้า` และ `งาน` ให้เต็มจอเหมือนหน้าอื่นๆ เชื่อมช่องค้นหาบน AppBar เอาปุ่มเพิ่มตัวล่างที่ซ้ำออก และทำให้ระบบใหม่ทั้งหมดเป็น Realtime + แคช IndexedDB ประหยัด Egress เหมือนระบบหลัก
- **สิ่งที่แก้ไขและพัฒนา**:
  - **ฐานข้อมูล & แคช/Realtime Zero-Egress**:
    - [`database_scripts/add_products_catalog_and_fix_login.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_products_catalog_and_fix_login.sql): เพิ่มคอลัมน์ `item_type`/`expense_category` บน `tutorials`, สร้างตาราง `products` (RLS + Zero-Base64 + `REPLICA IDENTITY FULL` + `supabase_realtime`), และแก้ `verify_staff_login` ให้คืน `'id', v_user.id`
    - [`src/services/db.js`](file:///D:/WebappDreame/Flower2U/src/services/db.js) (Dexie v12 เพิ่ม `products`), [`src/utils/workHubBroadcast.js`](file:///D:/WebappDreame/Flower2U/src/utils/workHubBroadcast.js) (`BroadcastChannel('flower2u_work_hub_sync')` + `isUuidLike`)
    - [`src/services/productService.js`](file:///D:/WebappDreame/Flower2U/src/services/productService.js), [`src/services/tutorialService.js`](file:///D:/WebappDreame/Flower2U/src/services/tutorialService.js), [`src/services/workAssignmentService.js`](file:///D:/WebappDreame/Flower2U/src/services/workAssignmentService.js): อัปเกรดเป็น **IndexedDB Local-First + Delta Sync + `{ cacheOnly: true }` + Supabase Realtime ครบทั้ง 4 ตาราง (`products`, `tutorials`, `work_assignments`, `work_assignment_reads`)** ที่ patch ข้อมูลจาก `payload.new`/`payload.old` ลง IndexedDB โดยตรง (0 bytes egress เพิ่มเติม) พร้อมซิงก์ข้ามแท็บผ่าน BroadcastChannel และแคช `loadProjectWorkAssignments` ใน IndexedDB ด้วย TTL 30 วินาที
  - **คลังสินค้า & เชื่อมโปรเจกต์**:
    - [`src/utils/productCatalogMath.js`](file:///D:/WebappDreame/Flower2U/src/utils/productCatalogMath.js), [`src/schemas/workHubSchema.js`](file:///D:/WebappDreame/Flower2U/src/schemas/workHubSchema.js)
    - [`src/Tutorials.jsx`](file:///D:/WebappDreame/Flower2U/src/Tutorials.jsx), [`src/components/products/ProductFormModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/products/ProductFormModal.jsx) (`max-w-5xl` + อัปโหลดปกด้านข้าง + quick-add chips + ปุ่มเพิ่มล่าง), [`src/components/products/ProductViewerModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/products/ProductViewerModal.jsx), [`src/components/products/ProjectProductPickerModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/products/ProjectProductPickerModal.jsx) (`max-w-5xl` + มอบหมายพนักงานทีเดียวทั้งชุด), [`src/components/tutorials/TutorialFormModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tutorials/TutorialFormModal.jsx) (`max-w-4xl` + ยุบส่วนขั้นตอน/สื่ออัตโนมัติสำหรับวัสดุและธนบัตร)
  - **แก้บั๊กล็อกอิน/Modal/Eye-Icon & ปรับหน้า `งาน` เต็มจอ**:
    - [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx): ซิงก์ `userProfile.id` ตอนล็อกอิน/กู้เซสชัน, ดัน Project Modal เป็น `z-[130]` และ [`ConfirmDialog.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/ConfirmDialog.jsx) เป็น `z-[170]`, แก้ `openModal(projId, false)` ให้โหลดโปรเจกต์นอกเดือนจาก `fetchProjectDetailOnDemand` ในโหมดแก้ไข (`แก้ไขรายการ P-0406`) แทนหน้าเปล่า `P-0001`, ซิงก์ `projectWorkAssignments` ใน 3.3B แบบ Realtime ขณะเปิด Modal, และป้องกัน `onOpenTaskDetail` รับ object
    - [`src/components/tasks/ProjectWorkAssignmentsSection.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/ProjectWorkAssignmentsSection.jsx): แก้ปุ่มรูปตาให้ส่ง `row.id` แทน `row`
    - [`src/components/tasks/TaskDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskDetailModal.jsx): ตรวจ UUID ก่อนยิงฐานข้อมูล, แสดงข้อมูลจากแคช IndexedDB ทันที, อัปเดตสดเมื่อมี Realtime event, และแสดงหน้าแจ้งเตือนพร้อมปุ่มลองใหม่แทนการหมุนค้าง
    - [`src/Tasks.jsx`](file:///D:/WebappDreame/Flower2U/src/Tasks.jsx) & [`src/Tutorials.jsx`](file:///D:/WebappDreame/Flower2U/src/Tutorials.jsx): ปรับเต็มจอ (`w-full px-4 sm:px-6 lg:px-8 xl:px-10`), เชื่อม `<HeaderFilterPortal>` ขึ้น AppBar กลางจอ, เอา `<h1>` ซ้ำและปุ่ม `+ เพิ่มสินค้า` / `+ เพิ่มงาน` ตัวล่างที่ซ้ำกับ AppBar ออกทั้งหมด
- **ผลการตรวจสอบ**:
  - Automated Tests: **152/152 PASS** (Work Hub + Products + SQL + UI Smoke + Notifications + App **49/49 PASS**, Studio 3D **103/103 PASS**), ESLint ไฟล์ใหม่/แก้ไขทั้งหมด **0 errors/warnings**, `npm run build` **exit code 0**
  - Chrome DevTools MCP (Desktop `1920×1080` & Mobile `375×812`, บัญชี Admin `1/1` และพนักงาน `lukyee2/11111111y`): ยืนยันเต็มจอ (`overflowX: 0`), ปุ่มเพิ่มสินค้า/เพิ่มงานเหลือปุ่มเดียวบน AppBar ทั้ง PC และมือถือ, พนักงานกดส่งตรวจงาน `T-2612-001` ได้จริง, หัวหน้ากด `เปิดโปรเจกต์` เด้ง `แก้ไขรายการ P-0406` (`Zeenunew แบรคดรอปเล็ก`) ขึ้นมาด้านหน้า, กดปุ่มรูปตาใน 3.3B เปิด `TaskDetailModal` ได้ไม่มี error `[object Object]`, และยืนยันตาราง IndexedDB (`products`, `tutorials`, `work_assignments`, `work_assignment_reads`) ทำงานจริง
- **ขั้นตอนที่เจ้าของระบบต้องทำ 1 ครั้ง**: รัน [`database_scripts/add_products_catalog_and_fix_login.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_products_catalog_and_fix_login.sql) ใน Supabase SQL Editor เพื่อเปิดใช้งานตาราง `products`, คอลัมน์ `tutorials.item_type/expense_category`, และ `verify_staff_login` เวอร์ชันคืน `id`

### [2026-12-17 - อัปเกรดการอัปโหลดไฟล์ขึ้น Google Drive เป็น Direct Binary ไม่แปลง Base64 + ตั้งชื่อไฟล์ตาม ID อัตโนมัติ (ครบทั้งโปรเจกต์รวม Studio 3D)]
- **ความต้องการ**: โยนไฟล์ภาพ/วิดีโอ/เสียงต้นฉบับขึ้น Google Drive โดยตรงแบบไม่บีบอัดเป็น Base64/Canvas (อ้างอิงโครงสร้าง `createUploadSessionsBatch` จาก `Code.gs` เดิม) ครบทุกหน้าทั้ง Main App และ Studio 3D เพื่อความเร็วสูงสุด และในหน้าคลังวิธีทำไม่ต้องมีช่องแก้ชื่อก่อนอัปโหลด ให้เลือกไฟล์แล้วอัปโหลดทันทีโดยตั้งชื่อไฟล์ตาม ID ที่สร้างอัตโนมัติ
- **สิ่งที่แก้ไข**:
  - [`appscript_drive_uploader.gs`](file:///D:/WebappDreame/Flower2U/appscript_drive_uploader.gs): เพิ่ม `createUploadSessions` (สร้าง Drive v3 resumable session URI แบบขนานด้วย `UrlFetchApp.fetchAll` รองรับ `image/*`, `video/*`, `audio/*`, `application/pdf` สูงสุด 500 MB โดยไม่คืน OAuth token) และ `finalizeUploads` (ตั้งสิทธิ์สาธารณะแบบขนานพร้อม fallback `DriveApp`) พร้อมคง legacy actions ครบ
  - [`src/utils/tutorialMedia.js`](file:///D:/WebappDreame/Flower2U/src/utils/tutorialMedia.js): เพิ่ม `buildIdDriveFileName`, `extractDriveFolderId`, `dataUrlToBlob`, `uploadFilesDirectToDrive` (อัปโหลด raw `File`/`Blob` ผ่าน XHR `PUT` ขนานพร้อมกันสูงสุด 4 ไฟล์, 0% Base64/Canvas compression, ตัด chunk 8 MB อัตโนมัติสำหรับไฟล์ใหญ่) และคง fallback อัตโนมัติกรณี Apps Script ปลายทางยังไม่ได้ Deploy เวอร์ชันใหม่
  - **Work Hub**: [`TutorialMediaUploader.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tutorials/TutorialMediaUploader.jsx), [`TutorialFormModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tutorials/TutorialFormModal.jsx), [`TaskDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/tasks/TaskDetailModal.jsx), [`LineMultiBotManager.jsx`](file:///D:/WebappDreame/Flower2U/src/components/settings/LineMultiBotManager.jsx) — เลือกไฟล์แล้วอัปโหลดตรงทันทีพร้อมแถบ `%` และปุ่มยกเลิก ตั้งชื่อไฟล์ตาม ID อัตโนมัติ
  - **Main App ทุกหน้า**:
    - [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx): อัปเกรดรูปโปรไฟล์, โลโก้ร้าน, รูปอ้างอิงโปรเจกต์ (batch pre-upload ขนาน 4 ไฟล์), และสลิปโอนเงิน (batch pre-upload ขนาน 4 ไฟล์พร้อมพรีวิว `ObjectURL` ทันที ไม่บีบ Canvas, กันหลุด `blob:`/`data:` ก่อนเซฟลง Supabase 100%)
    - [`src/Artists.jsx`](file:///D:/WebappDreame/Flower2U/src/Artists.jsx), [`src/Staff.jsx`](file:///D:/WebappDreame/Flower2U/src/Staff.jsx), [`src/components/finance/HelperPayrollView.jsx`](file:///D:/WebappDreame/Flower2U/src/components/finance/HelperPayrollView.jsx), [`src/services/checklistService.js`](file:///D:/WebappDreame/Flower2U/src/services/checklistService.js), [`src/services/inventoryImageService.js`](file:///D:/WebappDreame/Flower2U/src/services/inventoryImageService.js), [`src/Inventory.jsx`](file:///D:/WebappDreame/Flower2U/src/Inventory.jsx): ย้ายมาใช้ Direct Binary + ตั้งชื่อตาม ID ทั้งหมด
  - **Studio 3D**:
    - [`studio3d/src/services/mediaCacheService.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/mediaCacheService.js) & [`studio3d/src/services/sceneSyncService.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/sceneSyncService.js): เพิ่ม `uploadBlobsDirectToDrive` และ `uploadImageAssetsBatchToDrive` (อัปโหลดรูปชิ้นงานทั้งหมดในฉาก + รูปพรีวิว + รูปส่งเช็กลิสต์เป็น batch ขนาน 4 ไฟล์ ไม่แปลง Base64) และอัปเกรด `uploadAudioToDriveLibrary` ส่งไฟล์เสียงต้นฉบับตรงเข้า Drive (สูงสุด 100 MB, fallback อัตโนมัติถ้า Apps Script ยังเป็นเวอร์ชันเก่า)
- **ผลการตรวจสอบ**: Studio 3D **103/103 PASS**, Main App Work Hub + Regression **96/97 PASS** (1 รายการเดิมใน `tests/inventoryImages.test.cjs` คือ PGlite fixture ขาดคอลัมน์ `is_banned_permanent` ซึ่งไม่เกี่ยวกับการอัปโหลด; เทสอัปโหลดใหม่ผ่านหมด), `npm run build` (Main App + Studio 3D) **exit code 0**, เหลือ `action: 'uploadAsset'` เฉพาะใน fallback path เท่านั้น
- **ขั้นตอนที่เจ้าของระบบต้องทำ**: เปิด Apps Script ชื่อ `Upload photo to Drive` ในโฟลเดอร์ `ห้ามลบ! API` วางโค้ดจาก [`appscript_drive_uploader.gs`](file:///D:/WebappDreame/Flower2U/appscript_drive_uploader.gs) แล้วกด `Deploy -> Manage deployments -> Edit -> New version -> Deploy` (ใช้ URL เดิม ไม่ต้องแก้ `Studio_media` หรือค่าบน Vercel)

### [2026-12-16 - พัฒนาระบบมอบหมายงาน คลังวิธีทำ และแจ้งเตือน LINE Multi-Bot / Discord ครบทั้งระบบ (Flower2U Work Hub Phase 1–6)]
- **อ้างอิงพิมพ์เขียว**: [`แผนพัฒนาระบบมอบหมายงานและคลังวิธีทำ.md`](file:///D:/WebappDreame/Flower2U/แผนพัฒนาระบบมอบหมายงานและคลังวิธีทำ.md)
- **สิ่งที่พัฒนาและส่งมอบครบ 6 เฟส**:
  1. **Phase 1 (ฐานข้อมูล ความปลอดภัย RLS, Atomic RPCs & Financial Rollups)**:
     - [`database_scripts/add_work_hub_system.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_work_hub_system.sql): สคริปต์ Idempotent สร้าง 8 ตารางใหม่ (`tutorials`, `work_assignments`, `work_assignment_logs`, `work_assignment_reads`, `line_bots`, `staff_line_bindings`, `discord_webhooks`, `notification_logs`), เพิ่มสิทธิ์ `can_manage_tasks`/`can_manage_tutorials` บน `roles`, ล็อก RLS ครบทุกตาราง (แยก Admin-only สำหรับ `line_bots`/`discord_webhooks`), Atomic RPCs (`claim_work_assignment` ล็อก `FOR UPDATE` ไม่หลุดชื่อผู้รับ, `transition_work_assignment`, `get_my_work_assignments_scoped` ปฏิเสธ `'all'` ระดับ SQL, `get_work_unread_badge_count`, `mark_work_assignment_read`, `get_my_work_assignment_wages`), Trigger `recompute_project_financial_rollups` รวมค่าจ้างชิ้นงานเข้า `projects.total_expenses` และแก้ `is_voided` ใน `get_complete_analytics`
     - ชุดทดสอบ PGlite SQL [`tests/workHubSql.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/workHubSql.test.cjs) (**8/8 PASS**)
  2. **Phase 2 (Services, Dexie v11, RBAC/Payroll Bridge & Apps Script Resumable Video Upload)**:
     - [`src/schemas/workHubSchema.js`](file:///D:/WebappDreame/Flower2U/src/schemas/workHubSchema.js), [`src/utils/workHubMath.js`](file:///D:/WebappDreame/Flower2U/src/utils/workHubMath.js), [`src/utils/tutorialMedia.js`](file:///D:/WebappDreame/Flower2U/src/utils/tutorialMedia.js), [`src/services/db.js`](file:///D:/WebappDreame/Flower2U/src/services/db.js) (Dexie v11), [`src/services/tutorialService.js`](file:///D:/WebappDreame/Flower2U/src/services/tutorialService.js), [`src/services/workAssignmentService.js`](file:///D:/WebappDreame/Flower2U/src/services/workAssignmentService.js) (Zero `SELECT *`, Zero `'all'` scope, Zero secret caching)
     - [`src/utils/rolePermissions.js`](file:///D:/WebappDreame/Flower2U/src/utils/rolePermissions.js), [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js), [`src/utils/helperPayrollMath.js`](file:///D:/WebappDreame/Flower2U/src/utils/helperPayrollMath.js), [`src/services/helperPayrollService.js`](file:///D:/WebappDreame/Flower2U/src/services/helperPayrollService.js): ผนวก `WORK_ASSIGNMENT` เฉพาะสถานะ `waiting_payout`/`paid` เข้า `computeHelperStatement` & `settleHelperBalance`
     - [`appscript_drive_uploader.gs`](file:///D:/WebappDreame/Flower2U/appscript_drive_uploader.gs): เพิ่ม `initResumableUpload` (mint session URL ฝั่งเซิร์ฟเวอร์ ไม่เปิดเผย OAuth Token) และ `finalizeResumableUpload`
  3. **Phase 3 & 4 (UI Pages, Modular Components & App Integration)**:
     - เมนูใหม่ [`src/Tutorials.jsx`](file:///D:/WebappDreame/Flower2U/src/Tutorials.jsx) + `src/components/tutorials/*` (รองรับรูป + YouTube + ลิงก์ Drive + อัปโหลดวิดีโอตรงพร้อมหลอด `%`)
     - เมนูใหม่ [`src/Tasks.jsx`](file:///D:/WebappDreame/Flower2U/src/Tasks.jsx) + `src/components/tasks/*` (Worker/Manager View, ตัวกรองเฉพาะ `รายวัน/รายสัปดาห์/รายเดือน`, 2-step `QuickAddTaskModal`, และตาราง `3.3B มอบหมายงานและค่าจ้างพนักงาน` ใน Project Modal)
     - อัปเกรด [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) (Router `/tasks`, `/tutorials`, Unread Badge บน Sidebar/Mobile Nav, Project Modal `3.3B` + `is_voided`), [`src/Home.jsx`](file:///D:/WebappDreame/Flower2U/src/Home.jsx) (`HomeWorkSummaryCard` + `รายชิ้นงาน` ใน Hero Wallet), [`src/Settings.jsx`](file:///D:/WebappDreame/Flower2U/src/Settings.jsx) (`Tasks`/`Tutorials` RBAC, โฟลเดอร์ `tutorials`/`line_bot_qr`, `LineMultiBotManager`, `DiscordWebhookManager`), และ [`src/Finance.jsx`](file:///D:/WebappDreame/Flower2U/src/Finance.jsx) / [`src/Staff.jsx`](file:///D:/WebappDreame/Flower2U/src/Staff.jsx) / [`src/components/finance/HelperPayrollView.jsx`](file:///D:/WebappDreame/Flower2U/src/components/finance/HelperPayrollView.jsx)
  4. **Phase 5 (Vercel Serverless LINE Multi-Bot & Discord Engine)**:
     - [`vercel.json`](file:///D:/WebappDreame/Flower2U/vercel.json) (ยกเว้น `/api/*` จาก SPA rewrite), [`.env.example`](file:///D:/WebappDreame/Flower2U/.env.example), `api/_lib/*`, [`api/line/webhook/[botId].js`](file:///D:/WebappDreame/Flower2U/api/line/webhook/[botId].js) (raw-body HMAC-SHA256 + Free Reply API + Postback + Thai commands + 6-digit account linking), [`api/notifications/dispatch.js`](file:///D:/WebappDreame/Flower2U/api/notifications/dispatch.js) (300/mo quota guard + 90% Discord warning + idempotency), [`api/notifications/discord-summary.js`](file:///D:/WebappDreame/Flower2U/api/notifications/discord-summary.js)
- **ผลการตรวจสอบ (Verification)**:
  - Automated Tests: Work Hub + Regression **68/68 PASS** (`workHubSql` 8/8, `workHubMathAndMedia` 6/6, `workHubPayrollSync` 5/5, `lineWebhookAndNotifications` 8/8, `workHubUiSmoke` 4/4 + regression suites) และ Studio 3D **100/100 PASS**
  - ESLint ไฟล์ใหม่ทั้งหมด + `api/`: **0 errors, 0 warnings**
  - Unified `npm run build` (Main App + Studio 3D): **PASS (exit code 0)**
  - Chrome DevTools MCP (`1440×900`, `768×1024`, `375×812`): **0 Console Errors, 0 Horizontal Overflow, 0 Native Date Inputs**
  - `python -m graphify update .`: อัปเดตกราฟสำเร็จ (3,002 nodes, 7,887 edges, 148 communities)
- **ขั้นตอนที่เจ้าของระบบต้องทำเองก่อนเปิดใช้งานจริง**:
  1. รัน [`database_scripts/add_work_hub_system.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_work_hub_system.sql) 1 ครั้งใน Supabase SQL Editor
  2. อัปเดตและ Deploy เวอร์ชันใหม่ของ [`appscript_drive_uploader.gs`](file:///D:/WebappDreame/Flower2U/appscript_drive_uploader.gs) พร้อมอนุญาตสิทธิ์ `UrlFetchApp` และเพิ่มโฟลเดอร์ `Tutorial` กับ `LINE Bot QR` ในหน้าตั้งค่า
  3. เพิ่ม Server Environment Variables บน Vercel (ห้ามใส่ `VITE_`): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_PUBLIC_URL` แล้วนำ Webhook URL ของแต่ละบอทไปวางใน LINE Developers Console

### [2026-12-16 - แก้บั๊กกดดูรูป/สลิปแล้วเด้งไปรูปแรก (`ImageViewer` + ปุ่มสลิปหลายใบใน `Finance`)]
- **สาเหตุ**: [`src/components/common/ImageViewer.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/ImageViewer.jsx) ตั้งค่าเริ่มต้น `initialIndex = 0` ทำให้เมื่อเรียกผ่าน `<ImageViewer src={{ images, initialIndex: idx, title }} />` (รูปอ้างอิง/สลิปในโปรเจกต์, ตารางสลิปหน้าการเงิน, หน้าต่างแชร์) ค่า `initialIndex` เป็น `0` เสมอและทับ `src.initialIndex` ตลอด
- **สิ่งที่แก้ไข**:
  - [`src/components/common/ImageViewer.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/ImageViewer.jsx): เอาค่าเริ่มต้น `= 0` ออกจาก prop `initialIndex`, เพิ่ม helper `resolveImageViewerInput` ให้รับ `src.initialIndex` ได้ถูกต้อง รองรับ `localPreview`/`url`/`src` และแมป index เดิมไม่ให้เลื่อนเมื่อมีรายการว่าง พร้อมคงการเลื่อนซ้าย-ขวา/คีย์บอร์ด/ซูมเหมือนเดิมทั้งหมด
  - [`src/Finance.jsx`](file:///D:/WebappDreame/Flower2U/src/Finance.jsx): อัปเกรดปุ่มกดดูสลิปในตารางและบนการ์ดมือถือให้ส่ง `images: item._slips` ทั้งหมดแทน `item._slips[0]` เพื่อเลื่อนดูสลิปใบอื่นได้ครบ
  - [`tests/imageViewerIndex.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/imageViewerIndex.test.cjs): เพิ่มชุดทดสอบ 8 กรณี (`15/15 PASS`, ESLint 0 error/warning, `npm run build:main` ผ่าน)

### [2026-12-16 - ปรับระบบค้นหาข้ามทุกเดือนโดยไม่อ้างอิงช่วงวันที่ให้เหมือนกันทุกหน้า (`Plans`, `Finance`, `Analytics`, `Calendar`)]
- **สิ่งที่พัฒนาและปรับปรุง**:
  1. **บริการค้นหาข้ามเดือนแบบประหยัด Egress (`src/services/syncService.js`)**:
     - เพิ่ม `sanitizeSearchTermForPostgrest(raw)` และ `searchProjectsAcrossAllDates(rawQuery, { includeDetails, limit })` ค้นหาจาก `id`, `name`, `artist_name`, `customer_name`, `recipient_name`, `location_name`, `note` ด้วยคอลัมน์เบา (`PROJECT_LIST_COLUMNS`) + แคช 60 วินาที (`remoteProjectSearchCache`, เคลียร์ใน `resetProjectLoadCache`) + รักษา `images`, `slips`, `slipsHydratedAt` เดิมในเครื่องไว้ไม่ให้หาย
  2. **หน้าแผนงาน (`src/App.jsx`)**:
     - เมื่อพิมพ์คำค้นหา (`search.trim()`) ระบบข้ามการกรองวันที่ (`dateMode`/`date`) และยิง `searchProjectsAcrossAllDates` (debounce 300ms) ดึงงานที่อยู่นอกเดือนที่โหลดไว้มาแสดงรวมทันที พร้อมแถบแจ้ง `"กำลังค้นหาข้ามทุกเดือนจากข้อความที่พิมพ์ (ไม่จำกัดช่วงวันที่)"` เมื่อเคลียร์ช่องค้นหาจะกลับไปกรองตามเดือน/วันที่เดิม
  3. **หน้าวิเคราะห์ธุรกิจ (`src/App.jsx`)**:
     - เมื่อพิมพ์คำค้นหาในแท็บ `Analytics` ระบบส่ง `mode: 'all'` (debounce 300ms) ไปยัง Server RPC `fetchServerAnalytics` เพื่อสรุปสถิติของคำค้นนั้นข้ามทุกเดือน และตั้ง `dailyWageInAnalytics = 0` ขณะค้นหาเพื่อไม่ให้ค่าแรงรายวันทั่วไปปนกับยอดโปรเจกต์/ศิลปินที่ค้นหา
  4. **หน้าการเงิน (`src/Finance.jsx`)**:
     - เมื่อพิมพ์คำค้นหาใน `Finance` (แท็บที่ไม่ใช่ `payroll`) ระบบข้ามการกรองช่วงวันที่ ยิง `searchProjectsAcrossAllDates(q, { includeDetails: true })` (debounce 300ms) เพื่อดึงรายการรายรับ/รายจ่าย/สลิปของโปรเจกต์ข้ามเดือนมาแสดงครบ พร้อมให้แก้ไข/Void/ลบรายการบนผลลัพธ์ข้ามเดือนได้ผ่าน `effectiveActivities` และแสดงแถบแจ้งแบบเดียวกัน
  5. **หน้าปฏิทินงาน (`src/Calendar.jsx`)**:
     - เมื่อพิมพ์คำค้นหาบนปฏิทิน ระบบยิง `searchProjectsAcrossAllDates` (debounce 300ms) และแสดงกล่องสรุป `"ผลการค้นหาข้ามทุกเดือน"` เหนือปฏิทิน คลิกเปิดงานได้ทันทีหรือกด `"ไปเดือนนี้"` เพื่อกระโดดปฏิทินไปยังเดือนของงานนั้น
  6. **ชุดทดสอบ (`tests/crossMonthSearch.test.cjs`)**:
     - ตรวจสอบ sanitize, 0-query เมื่อว่าง, Zero-Egress column + preserve local slips + 60s TTL cache, `includeDetails: true`, error/IDB fallback และ wiring ครบทั้ง 4 หน้า (`16/16 PASS`, `npm run build:main` ผ่าน)

### [2026-12-16 - ระบบยืนยันการเข้างานพนักงาน (`รอยืนยัน` / `ยืนยัน` / `ปฏิเสธ`) + เลือกวันที่และตัวกรอง/เรียงสถานะหน้าลงเวลา + หน้าต่างยืนยันก่อนสไลด์ลบเช็กลิสต์]
- **สิ่งที่พัฒนาและปรับปรุง**:
  1. **ระบบยืนยันการเข้างานด้วยตนเอง (`Home.jsx` ↔ `StaffAttendanceTab.jsx` ↔ SQL/Zod)**:
     - [`src/Home.jsx`](file:///D:/WebappDreame/Flower2U/src/Home.jsx): เมื่อพนักงานกด `กดเข้างาน` เอง (ทั้งแถบบนจอคอมและแท็บมือถือ/แท็บเล็ต) ระบบบันทึกด้วยสถานะ `pending` (**`รอยืนยัน`**) และแสดงป้าย `รอยืนยัน` ค้างไว้จนกว่าหัวหน้าจะกดยืนยัน (รองรับครบ 6 สถานะ: ยังไม่ลงเวลา, `รอยืนยัน`, `ถูกปฏิเสธ`, `ลางาน`/`ขาดงาน`, กำลังทำงาน + `กดออกงาน`, ลงเวลาครบแล้ว)
     - [`src/components/staff/StaffAttendanceTab.jsx`](file:///D:/WebappDreame/Flower2U/src/components/staff/StaffAttendanceTab.jsx):
       - เมื่อพนักงานมีสถานะ `pending` การ์ดพนักงานขึ้นไฮไลต์สีอำพันพร้อมปุ่ม **`ยืนยัน`** (เปลี่ยนเป็น `present`) และ **`ปฏิเสธ`** (เปลี่ยนเป็น `rejected`) แทนปุ่ม `เข้างานตอนนี้` (รวมถึงปุ่มยืนยัน/ปฏิเสธในตารางประวัติและไม่ให้ส่งรายการ `pending`/`rejected` ลงค่าจ้างรายวัน)
       - เพิ่มตัวเลือกวันที่ `<ModernDateTimePicker hasTime={false} compact />` พร้อมปุ่ม `กลับวันนี้` บนหัวข้อ `ลงเวลาวันนี้` และโหลดข้อมูลของวันที่เลือกอัตโนมัติ
       - เพิ่มตัวกรองสถานะครบทุกสถานะ (`ทั้งหมด`, `รอยืนยัน`, `รอเข้างาน`, `มาทำงาน`, `มาสาย`, `ครึ่งวัน`, `ลางาน`, `ขาดงาน`, `ปฏิเสธ`) พร้อมตัวเลขสดและ `<StatusDropdown />` เรียงลำดับ (`รอยืนยันขึ้นก่อน`, `เรียงตามสถานะ`, `เวลาเข้างาน`, `ชื่อพนักงาน`)
     - [`src/schemas/payrollAndAttendanceSchema.js`](file:///D:/WebappDreame/Flower2U/src/schemas/payrollAndAttendanceSchema.js) & [`database_scripts/add_attendance_approval_statuses.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_attendance_approval_statuses.sql): ขยาย `status` รองรับ `'pending'` และ `'rejected'` พร้อม Trigger กันพนักงานอนุมัติตัวเอง (เจ้าของระบบต้องรัน SQL 1 ครั้งใน Supabase SQL Editor)
  2. **หน้าต่างยืนยันตอนสไลด์ลบรายการเช็กลิสต์ ([`src/components/modals/ProjectChecklistModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/ProjectChecklistModal.jsx))**:
     - เพิ่ม state `pendingDeleteItem` และ `requestRemoveDraftItem()` เชื่อมทุกจุด `<SwipeToDeleteRow>` (รายการหลัก, รายการย่อย, เครื่องมือ/อุปกรณ์) ให้เปิด `<ConfirmDialog type="danger" />` (`z-[120]` เหนือ Modal `z-[100]`) ยืนยันก่อนลบ (พร้อมแจ้งจำนวนรายการย่อยที่จะถูกลบด้วย) โดยยังคงระบบ Undo Snackbar หลังยืนยันครบถ้วน
  3. **แก้บั๊กลบรูปภาพอ้างอิง/สลิปโอนเงินที่บันทึกแล้วในโปรเจกต์ไม่ได้ ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx))**:
     - ต้นเหตุ: รูป/สลิปที่บันทึกแล้วจะโหลดกลับมาเป็น URL string ธรรมดา (ไม่มี `id`) ทำให้ `imgKey`/`slipKey` ตกไปเป็นเลข index (`0`, `1`, ...) แต่ `handleRemoveReferenceImage` / `handleRemoveSlip` นำไปเทียบกับ `id`/`url` (string) จึงลบไม่ออก
     - แก้ไข: ส่ง `(imgKey, idx)` / `(slipKey, idx)` เข้าทั้งสองฟังก์ชัน ใช้ React `key` ที่ไม่ซ้ำกัน, ลบได้ทั้งรูปที่บันทึกแล้ว (string) / รูปซ้ำตามตำแหน่ง / รูปพรีอัปโหลด (object + ลบไฟล์ชั่วคราวบน Drive), และอัปเดต `uploadedImagesRef.current` ทันทีกันกดบันทึกเร็วแล้วค่าค้าง
  4. **แก้หน้าการเงินไม่แสดงรูปสลิปจนกว่าจะไปเปิดโปรเจกต์ในหน้าแผนงานก่อน ([`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js), [`src/Finance.jsx`](file:///D:/WebappDreame/Flower2U/src/Finance.jsx))**:
     - ต้นเหตุ: `PROJECT_LIST_COLUMNS` ไม่ดึงคอลัมน์ `slips` (เพื่อคง Zero-Egress บนหน้าอื่น) ทำให้เมื่อเปิดหน้าการเงินบนโดเมน/เครื่องใหม่หรือโปรเจกต์ที่ยังไม่เคยกดเปิดในหน้าแผนงาน `item.slips` จะว่างจนกว่าจะเรียก `fetchProjectDetailOnDemand`
     - แก้ไข: เพิ่ม `fetchProjectSlipsBatch()` (ดึงเฉพาะ 3 คอลัมน์ `id,slips,updated_at` แบบรวมกลุ่มทีละชุด 150 งาน เฉพาะโปรเจกต์ที่ยังไม่แคชหรือ `updated_at` เปลี่ยน) และติดตาม `slipsHydratedAt` ลง `db.projects` + เชื่อมเข้า `Finance.jsx` อัตโนมัติ (ใช้ได้ครบทั้งตารางสลิป, ตารางบัญชี, การ์ด, และพิมพ์ A4 โดยไม่คืนชีพสลิปที่เพิ่งถูกลบ)
  5. **ชุดทดสอบที่เพิ่ม**: [`tests/attendanceApproval.test.mjs`](file:///D:/WebappDreame/Flower2U/tests/attendanceApproval.test.mjs) (`3/3 PASS`), [`tests/checklistSwipeConfirm.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/checklistSwipeConfirm.test.cjs) (`5/5 PASS`), [`tests/projectImageDelete.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/projectImageDelete.test.cjs) (`3/3 PASS`), และ [`tests/financeSlipsHydration.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/financeSlipsHydration.test.cjs) (`4/4 PASS`)

### [2026-12-15 - ออกแบบและจัดทำพิมพ์เขียวระบบมอบหมายงาน คลังวิธีทำ และแจ้งเตือน LINE Multi-Bot / Discord (`แผนพัฒนาระบบมอบหมายงานและคลังวิธีทำ.md` — ยังไม่เริ่มเขียนโค้ด)]
- **เอกสารแผนที่สร้าง**: [`แผนพัฒนาระบบมอบหมายงานและคลังวิธีทำ.md`](file:///D:/WebappDreame/Flower2U/แผนพัฒนาระบบมอบหมายงานและคลังวิธีทำ.md) (ชื่อโมดูล **Flower2U Work Hub**, Draft v1.0 รอตรวจสอบก่อนเริ่มพัฒนา)
- **5 ข้อตกลงสถาปัตยกรรมที่เจ้าของระบบอนุมัติแล้ว**:
  1. **จังหวะนับต้นทุน & ค่าจ้าง**: นับยอดใบงานเข้าต้นทุนโปรเจกต์ (`total_expenses` / `net_profit`) ทันทีที่มอบหมาย/รับงาน (ยกเว้น `rejected`/`cancelled` = `฿0`) แต่ไหลเข้ายอดรอโอนใน `Home` Wallet และ `HelperPayrollView` เฉพาะงานที่หัวหน้าตรวจผ่านแล้ว (`waiting_payout` / `paid`)
  2. **สถานะช่วงท้าย**: รวมตรวจผ่านเป็น `เสร็จสิ้น (รอจ่าย)` (`waiting_payout`) ในขั้นเดียว → เมื่อโอนเงิน/เคลียร์ยอดเปลี่ยนเป็น `จ่ายสำเร็จ` (`paid`)
  3. **Flow ปุ่ม `+ เพิ่มงาน` บน `/tasks`**: 2 ขั้นใน Modal เดียวกัน (เลือกโปรเจกต์ผ่าน `<DbCombobox dbTable="projects" />` เรียงล่าสุดก่อน ➔ เปิดฟอร์มเพิ่มใบงานลงโปรเจกต์นั้นทันที พร้อมปุ่มลัดเปิดหน้าโปรเจกต์เต็ม)
  4. **กลยุทธ์ LINE Multi-Bot & โควต้า 300 Push/บอท/เดือน**: ยิง Push เป็นค่าเริ่มต้นเฉพาะเหตุการณ์ต้องลงมือทำ (`งานใหม่/งานว่าง`, `ส่งกลับแก้ไข`, `จ่ายสำเร็จ`) ตั้งเปิด/ปิดรายเหตุการณ์ได้ใน Settings; ปุ่ม Flex Postback และพิมพ์ถามบอททั้งหมดใช้ Reply API (ฟรี 0 โควต้า) ผ่าน Vercel Serverless `/api/*`; แยกตาราง `line_bots` และ `discord_webhooks` เป็น Admin-only (ไม่เก็บใน `shop_settings` ที่ `anon` อ่านได้)
  5. **วิดีโอคลัง Tutorial**: รองรับทั้ง YouTube, ลิงก์ Google Drive, และอัปโหลดไฟล์วิดีโอตรงเข้าโฟลเดอร์ `Tutorial` ด้วย Apps Script **Resumable Upload** (mint session URL ฝั่งเซิร์ฟเวอร์ ไม่ส่ง OAuth Token ให้หน้าเว็บ)
- **กติกา Egress & โครงสร้าง**: แยกตาราง `work_assignments` ออกจาก `project_expenses` (กัน `save_project_with_items` ทับสถานะงานพนักงาน), บังคับตัวกรองเฉพาะ `รายวัน / รายสัปดาห์ / รายเดือน` (ห้ามมี `"ทั้งหมด"` ทั้ง UI และ SQL), และแบ่งเฟส Phase 0–6 พร้อมตาราง Multi-Agent Parallel Execution (Gemini 4 Only)

### [2026-12-08 - แก้บั๊กพิมพ์ตัวเลขขนาดแผ่นใน Studio 3D เด้งไปเลข 5 + แก้ Modal หน้าพนักงานถูก Header/Sidebar ทับตัดหัว + แก้เซฟรูป PNG/WebP ใหม่ใน Studio 3D ไม่ได้ + ปรับจุดปุ่มบันทึกเป็นสถานะเตือนยังไม่ได้บันทึก]
- **ต้นเหตุที่พบ**:
  1. **Studio 3D (`NumberStepper` & `WattagePickerBlock`)**: `<input type="number" value={safeVal} onChange={...}>` ใน [`RightInspectorPanel.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/RightInspectorPanel.jsx) เรียก `applyValue()` ซึ่ง clamp `Math.max(min, val)` ทันทีทุกคีย์สโตรก ทำให้เมื่อล้างช่องหรือพิมพ์ตัวเลขหลักแรกที่น้อยกว่า `min=5` (เช่น `1`, `2` สำหรับ `240`, `4` สำหรับ `400`) ค่าถูกดีดไป `5` ทันที และส่งผลกับตัวควบคุมตัวเลขอีก 27 จุด (รวมถึงเพี้ยนสัดส่วน/ชั้นเค้กเมื่อพิมพ์กลางคัน)
  2. **หน้าข้อมูลพนักงาน (`/staff`)**: Root wrapper ของ [`Staff.jsx`](file:///D:/WebappDreame/Flower2U/src/Staff.jsx) และ [`StaffAttendanceTab.jsx`](file:///D:/WebappDreame/Flower2U/src/components/staff/StaffAttendanceTab.jsx) ใส่คลาส `animate-fadeIn` (`animation-fill-mode: both` บน `opacity`) ซึ่งสร้าง CSS stacking context ถาวรที่ระดับ `0` ในขณะที่ Modal 5 ตัวในหน้าพนักงานไม่ได้ใช้ `createPortal(..., document.body)` จึงถูกขังอยู่ใต้ Desktop Sidebar (`z-30`) และ Sticky Header (`z-50`) จนหัว Modal ถูกตัดขอบ
  3. **Studio 3D อัปโหลดรูปใหม่ไม่ได้ (`ไม่สามารถอัปโหลดรูปภาพได้ กรุณาลองใหม่อีกครั้ง`)**: ตรวจสอบบน production (`flower2youlukyee.vercel.app`) พบว่า `VITE_GOOGLE_APPS_SCRIPT_URL` มีตั้งค่าอยู่แล้ว แต่ [`mediaCacheService.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/mediaCacheService.js) ตัดหัว `data:<mime>;base64,` ออกก่อนส่งให้ Apps Script #1 ซึ่ง Apps Script ตัวที่รันอยู่จริงแยก `contentType` จากส่วนหัว `data:...;` ทำให้ JPEG พรีวิว (base64 ขึ้นต้น `/9j/4` มี `/`) บังเอิญหลุดผ่าน แต่ PNG (`iVBOR...`) และ WebP (`UklGR...`) ที่อัปโหลดใหม่ถูก Apps Script ตีกลับด้วย `Exception: อาร์กิวเมนต์ไม่ถูกต้อง`
  4. **จุดบนปุ่ม `บันทึก` ใน Studio 3D**: เดิม [`TopBar.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/TopBar.jsx) แสดงจุดเขียวเมื่อ `syncStatus === 'synced'` ทำให้ผู้ใช้เข้าใจผิดว่ายังไม่ได้บันทึก และ [`useSceneStore.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/store/useSceneStore.js) ไม่ได้เปลี่ยน `syncStatus` กลับเป็น `'dirty'` เมื่อมีการแก้ไขฉาก
- **สิ่งที่แก้ไข**:
  1. **[`studio3d/src/components/ui/RightInspectorPanel.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/RightInspectorPanel.jsx)**:
     - ปรับ `NumberStepper` (และ `WattagePickerBlock`) ให้เก็บค่าชั่วคราวเป็น `draft` string ระหว่างโฟกัส (`type="text"` + `inputMode`), ไม่ clamp ระหว่างพิมพ์ (พิมพ์ว่าง, `1`, `240`, `400`, `-90` ได้อิสระ), ค่อย clamp และ commit เมื่อกด `Enter`, คลิกออก (`onBlur`), กด `ArrowUp/ArrowDown`, หรือกดปุ่ม `−`/`+` (พร้อมรับค่าที่กำลังพิมพ์อยู่ก่อนบวก/ลบสเต็ป), และกด `Escape` เพื่อยกเลิกคืนค่าเดิม
  2. **[`src/Staff.jsx`](file:///D:/WebappDreame/Flower2U/src/Staff.jsx), [`src/components/modals/SuspendStaffModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/SuspendStaffModal.jsx), [`src/components/staff/StaffAttendanceTab.jsx`](file:///D:/WebappDreame/Flower2U/src/components/staff/StaffAttendanceTab.jsx)**:
     - ห่อ Modal ทั้ง 5 ตัวด้วย `createPortal(..., document.body)` พร้อม `role="dialog" aria-modal="true"` และถอด `animate-fadeIn` ออกจาก root wrapper ของ `Staff.jsx` และ `StaffAttendanceTab.jsx` ให้สอดคล้องกับหน้าอื่น (`Customers`, `Artists`, `Locations`) โดยคง `useModalCloseGuard` และลำดับ `z-index` เดิมครบถ้วน
  3. **[`studio3d/src/services/mediaCacheService.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/mediaCacheService.js) & [`studio3d/tests/cloudSync.test.mjs`](file:///D:/WebappDreame/Flower2U/studio3d/tests/cloudSync.test.mjs)**:
     - เปลี่ยน `uploadImageDataUrlToDrive` ให้ส่ง full canonical Data URL (`data:${parsed.mimeType};base64,${parsed.base64}`) ให้สอดคล้องกับทุกหน้าในเว็บหลักและรองรับทั้ง Apps Script #1 ตัวที่รันอยู่จริงและ `appscript_drive_uploader.gs` พร้อมเพิ่ม `console.warn` กรณีอัปโหลดถูกปฏิเสธ (ไม่แสดงข้อความเทคนิคใน Toast) และอัปเดต unit test ครอบคลุมทั้ง PNG และ WebP ชื่อไฟล์ภาษาไทย
  4. **[`studio3d/src/store/useSceneStore.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/store/useSceneStore.js), [`studio3d/src/components/ui/TopBar.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/TopBar.jsx), [`studio3d/src/App.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/App.jsx)**:
     - เพิ่ม `markCloudDirty()` ในทุก action ที่แก้ไขเนื้อหาฉากจริง (เพิ่ม/ลบ/ย้าย/หมุน/ปรับขนาด/เปลี่ยนสี/เปลี่ยนห้อง-ไฟ/แก้ชื่อ/Undo/Redo/นำเข้า JSON) โดยเว้น action มุมกล้อง, เลือกชิ้นงาน, โหมดคุณภาพ, และสวิตช์ตัวช่วยมุมมอง (`showDimensions`, `showHumanRef`, `showGrid`)
     - กลับเงื่อนไขจุดเขียว (`data-testid="save-unsaved-dot"`) บนปุ่ม `บันทึก` ให้ขึ้นเฉพาะตอนยังไม่บันทึกหรือมีการแก้ไขใหม่ (`!loadingCloudScene && cloudMeta?.syncStatus !== 'synced'`) และหายไปทันทีหลังบันทึกสำเร็จ พร้อมสลับลำดับ `setMeta({ sceneCode })` ก่อน `setCloudMeta(res.cloudMeta)` เพื่อไม่ให้รีเซ็ตเป็น dirty หลังเซฟงานใหม่
  5. เพิ่มชุดทดสอบป้องกันบั๊กซ้ำ: [`tests/studio3dNumberStepper.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/studio3dNumberStepper.test.cjs) (`9/9 PASS`), [`tests/staffModalPortal.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/staffModalPortal.test.cjs) (`2/2 PASS`), [`studio3d/tests/sceneStore.test.mjs`](file:///D:/WebappDreame/Flower2U/studio3d/tests/sceneStore.test.mjs) (`dirty-state lifecycle`), และ [`tests/studio3dIntegration.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/studio3dIntegration.test.cjs) (`TopBar save-unsaved-dot` & save ordering)
- **ผลการตรวจสอบ**:
  - `npm --prefix studio3d test`: **100/100 PASS**
  - Targeted tests (`studio3dNumberStepper`, `staffModalPortal`, `studio3dIntegration`): **48/48 PASS**
  - Live Drive Round-Trip จริง (`uploadImageDataUrlToDrive` → Apps Script #1 → Apps Script #2 `getAsset` → `deleteDriveFileQuietly`): อัปโหลด `image/webp` ชื่อ `ชิ้นหลัก-400x240cm.png` สำเร็จ, อ่านกลับได้ `readStatus: 'success', readMime: 'image/webp'`, และลบไฟล์ทดสอบสะอาดเรียบร้อย
  - Unified `npm run build`: **PASS** (exit code 0 ทั้ง Main App และ Studio 3D), ESLint ไฟล์ที่แก้ 0 error ใหม่
  - Live Chrome DevTools MCP บน `/studio-3d-app/`:
    - ช่อง `กว้าง (ซม.)`: ล้างค่า → พิมพ์ `1` ค้าง `"1"` ไม่เด้งไป 5 → พิมพ์ `240`+Enter ได้ `240×144` → พิมพ์ `400`+Blur ได้ `400×240` → พิมพ์ `1`+Enter clamp เป็น `5` ตอนยืนยัน → พิมพ์ `240` แล้วกด `+` ได้ `245`
    - ปุ่ม `บันทึก`: งานที่ยังไม่เซฟแสดง `save-unsaved-dot` สีเขียวพร้อม tooltip `มีการแก้ไขที่ยังไม่ได้บันทึก (กดเพื่อบันทึก • Ctrl+S)` และ Console Errors = `0`

### [2026-12-07 (เย็น) - ลดภาระ GPU และแก้ปัญหาเครื่องร้อนบน Mobile & Tablet ใน Studio 3D (`frameloop="demand"` + Baked Shadows + โหมดประหยัดเครื่อง)]
- **สิ่งที่แก้ไข**:
  1. **ระบบโปรไฟล์ประสิทธิภาพและตัวตรวจจับ Mobile/Tablet ([`renderQuality.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/utils/renderQuality.js), [`useSceneStore.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/store/useSceneStore.js))**:
     - เพิ่ม `detectPortableDevice()` ครอบคลุมทั้งมือถือและแท็บเล็ต/iPad (`< 1024px`, `pointer: coarse`, `iPadOS MacIntel + maxTouchPoints > 1`) ตั้งค่าเริ่มต้นเป็นโหมด **`eco` (`ประหยัดเครื่อง`)** (`dpr: [1, 1.25]`, `powerPreference: 'low-power'`, เงาไฟหลัก `512×512`, จำกัดสปอตไลท์ที่สร้างเงาเรียลไทม์ไม่เกิน `1` ดวง, `ContactShadows` `128px / frames=1 / smooth=false`) และเก็บแยกต่ออุปกรณ์ใน `localStorage` ไม่รั่วเข้า `scene_json`
  2. **เรนเดอร์ตามการใช้งานและ Bake เงาเฉพาะตอนฉากเปลี่ยน ([`StudioCanvas.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/scene/StudioCanvas.jsx), [`StudioEnvironment.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/scene/StudioEnvironment.jsx), [`LightFixtureMesh.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/scene/LightFixtureMesh.jsx))**:
     - เปลี่ยน `<Canvas>` เป็น **`frameloop="demand"`** + **`preserveDrawingBuffer: false`** + **`gl.shadowMap.autoUpdate = false`** พร้อมต่อ `invalidate()` และ `shadowMap.needsUpdate = true` ครบทุกจังหวะ (OrbitControls, TransformControls ลากสด, แอนิเมชันมุมกล้อง, เปลี่ยนวัตถุ/ไฟ/โหมด, Video Studio)
     - ล็อก `<ContactShadows frames={1} />` แทน `frames={Infinity}` ตัดการเรนเดอร์เบลอเงาซ้ำ 5 รอบ/เฟรมทิ้งถาวร
  3. **รักษาความคมชัดภาพส่งออก + ป้องกันวิดีโอค้างโหมด `always` ([`exportStudioImage.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/engine/exportStudioImage.js), [`videoExporter.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/engine/videoExporter.js), [`VideoStudioOverlay.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/VideoStudioOverlay.jsx))**:
     - สั่ง `gl.shadowMap.needsUpdate = true` ก่อน `gl.render()` ทุกจุดจับภาพ/ส่งออก และเปลี่ยนทุกจุดคืนค่า `setFrameloop('always')` เป็น `setFrameloop('demand')`
  4. **ลด Blur มือถือ + เพิ่มปุ่มสลับโหมดในแผง `ห้อง/ไฟ` + จัดแถบปุ่มแท็บเล็ตแนวตั้ง ([`MobileBottomSheet.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/MobileBottomSheet.jsx), [`TopBar.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/TopBar.jsx), [`RightInspectorPanel.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/RightInspectorPanel.jsx))**:
     - ถอด `backdrop-blur-xl` ออกจากแถบลอยและหัวจอบนมือถือ/แท็บเล็ต (`lg:backdrop-blur-xl` บนจอคอม) และเพิ่มการ์ด **`โหมดประสิทธิภาพภาพ 3D`** (`ประหยัดเครื่อง` / `คมชัดสูงสุด`) ในแผง `ห้อง/ไฟ`
     - ย้ายชุดปุ่มมุมกล้อง (`พอดีจอ / หน้าตรง / ซ้าย / ขวา / บน`) ขึ้นไปแทรกบนแถว 1 ข้างแถบโหมดควบคุมสำหรับแท็บเล็ตแนวตั้ง (`min-[680px]:flex` ถึง `< lg`) พร้อมปรับความสูงปุ่ม `ย้อนกลับ/ทำซ้ำ` เป็น `h-8` เท่ากันทั้งแถว ทำให้ไม่มีช่องว่างกลางแถว 1 และปุ่มสลับฉากทั้ง 6 ตัวบนแถว 2 แสดงครบไม่ตัดขอบ (`768px` / `680px` / `375px` ผ่านครบ)
  5. เพิ่มชุดทดสอบ [`studio3d/tests/renderQuality.test.mjs`](file:///D:/WebappDreame/Flower2U/studio3d/tests/renderQuality.test.mjs) (`9/9 PASS`)
- **ผลการตรวจสอบ**:
  - `studio3d` unit tests **99/99 PASS**, `tests/studio3dIntegration.test.cjs` **35/35 PASS**, Unified `npm run build` **PASS** (exit code 0)
  - Live Chrome DevTools MCP วัด WebGL draw call จริงบน `375×812` (Mobile) และ `768×1024` (Tablet):
    - **ตอนอยู่เฉยๆ 1.5 วินาที**: `clearDelta: 0`, `drawDelta: 0` (**0 FPS จริง**)
    - **ตอนกดเปลี่ยนมุมกล้อง `หน้าตรง`**: เรนเดอร์ลื่น (`14,800 draw calls`) แล้วหยุดกลับเป็น `0` ทันทีเมื่อกล้องนิ่ง
    - **ตอนกด `จับภาพพรีวิว` ใน `ExportModal`**: ได้ภาพ Full HD **`1920×1080`** คมชัดไม่ดำแม้ปิด `preserveDrawingBuffer`
    - **สลับ `ประหยัดเครื่อง` ↔ `คมชัดสูงสุด`**: DPR สลับสด `1.25 ↔ 2.0` โดยไม่หลุด WebGL และ Console Errors = `0`

### [2026-12-07 (บ่าย) - แก้เปิด Studio 3D บน LAN HTTPS (`:5174`) อัตโนมัติ + จัด Modal ทุกตัวให้อยู่กลางจอบนมือถือ]
- **ต้นเหตุที่พบ**:
  1. `package.json` `"dev": "vite"` รันเฉพาะเว็บหลักบนพอร์ต `5174` ขณะที่ `vite.config.js` proxy `/studio-3d-app` ไปยัง `http://127.0.0.1:5175` เมื่อไม่ได้เปิดเทอร์มินัลรัน `studio3d` แยก ทำให้เปิด `https://192.168.50.143:5174/` เข้าหน้าเว็บหลักได้ แต่กดเปิดแก้ไข 3D แล้ว `ECONNREFUSED`
  2. `ModalShell.jsx` และ Modal ใน `studio3d` (`PricingSummaryModal`, `ExportModal`, `ConfirmDialog`) ใช้ `items-end p-0 rounded-t-3xl` บนมือถือ ทำให้หน้าต่างลงไปชิดขอบล่างแทนที่จะลอยอยู่กลางจอเหมือนบนคอม
- **สิ่งที่แก้ไข**:
  - [`vite.config.js`](file:///D:/WebappDreame/Flower2U/vite.config.js): เพิ่มปลั๊กอิน `studio3dDevBridgePlugin()` เปิด `studio3d` Vite dev server (`127.0.0.1:5175`) อัตโนมัติผ่าน `process.execPath` (ปิดลูกตามอัตโนมัติไม่ทิ้งโปรเซสค้าง) พร้อม redirect `/studio-3d-app` → `/studio-3d-app/` และ fallback ไป `dist/studio-3d-app/` หากพอร์ต `5175` ไม่พร้อม
  - [`studio3d/vite.config.js`](file:///D:/WebappDreame/Flower2U/studio3d/vite.config.js): เพิ่ม `allowedHosts: true` รองรับ Host ที่เป็น LAN IP (`192.168.x.x`)
  - [`src/services/studio3dService.js`](file:///D:/WebappDreame/Flower2U/src/services/studio3dService.js): เพิ่มตัวกันใน `buildStudio3DEditorUrl` แปลง URL ที่เคยบันทึกเป็น `localhost`/`127.0.0.1` ให้เป็น `/studio-3d-app/` อัตโนมัติเมื่อเปิดจากเครื่องอื่นผ่าน LAN IP
  - [`src/components/common/ModalShell.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/ModalShell.jsx), [`PricingSummaryModal.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/PricingSummaryModal.jsx), [`ExportModal.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/ExportModal.jsx), [`ConfirmDialog.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/common/ConfirmDialog.jsx): เปลี่ยนทุกตัวเป็น `items-center justify-center p-3` + `rounded-2xl` ลอยกลางจอบนมือถือเหมือนบนคอม
  - เพิ่ม 3 regression tests ใน [`tests/studio3dIntegration.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/studio3dIntegration.test.cjs)
- **ผลการตรวจสอบ**:
  - `studio3d` **90/90 PASS**, `tests/studio3dIntegration.test.cjs` **35/35 PASS**, Unified `npm run build` **PASS** (exit 0)
  - ทดสอบยิงจริงเข้าเซิร์ฟเวอร์ LAN `https://192.168.50.143:5174/studio-3d-app/` (และ `/@vite/client`, `/src/main.jsx`): ได้ **HTTP 200** (`Flower2U Studio 3D`) โดยไม่ต้องเปิดเทอร์มินัลแยก
  - Chrome DevTools MCP (`375×812`): `ExportModal` (`top: 60, bottomGap: 60, centerDelta: 0, borderRadius: 16px`) และ `PricingSummaryModal` (`top: 16, bottomGap: 16, centerDelta: 0, borderRadius: 16px`), `overflowX: false`, Console Errors = `0`

### [2026-12-07 - ปรับ UX/UI บนมือถือของหน้า Studio 3D Editor และ Modals ให้ไม่ทับซ้อนและจัดวางลงตัว]
- **สิ่งที่แก้ไข**:
  1. **Studio 3D Mobile Editor & Modals (`studio3d/`)**:
     - [`TopBar.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/TopBar.jsx): ยุบปุ่มรอง (`คิดราคา`, `วิดีโอ`, และตัวเลือก 4 ฉากเริ่มต้น) เข้าเมนู `[⋯]` (`mobile-topbar-more`) เฉพาะ `< sm`, ย่อปุ่มบันทึกเป็นไอคอนพร้อมจุดเขียวซิงก์มุมบนขวา, ย่อปุ่ม Export เป็น `รูป`, ล็อก `overflow-hidden` ให้ฝั่งซ้ายไม่ไหลทับขวา, และทำแถบแก้รหัส/ชื่อโปรเจกต์เป็น overlay เต็มความกว้างหัวจอบนมือถือ (`absolute inset-0`) พร้อมปุ่มยกเลิก `X`
     - [`MobileBottomSheet.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/MobileBottomSheet.jsx): จัดแถวบน (Row 1) เป็น `โหมดควบคุม (หมุนดู/เลื่อน/หมุนแกน/ย่อ-ขยาย)` คู่กับ `ย้อนกลับ/ทำซ้ำ` ให้พอดีเต็มจอตั้งแต่ `360px` โดยไม่ตัดขอบ และรวม `มุมกล้อง 5 มุม` + ปุ่มสวิตช์ฉาก (`ล็อกพื้น`, `เส้นขนาด`, `หุ่นคน`, `ตาราง`, `ฉากห้อง`, `ไฟ`) ไว้ในแถบเลื่อนแถว 2 ที่ความสูง `h-8` เท่ากัน
     - [`StudioCanvas.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/scene/StudioCanvas.jsx) & [`Toast.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/common/Toast.jsx): ขยับป้าย Multi-select (`bottom-[6.5rem] lg:bottom-3`) พ้นแถบเมนูล่าง และขยับ Toast มือถือ (`top-[8.4rem] lg:top-[4.25rem]`) พ้นแถบเครื่องมือ 2 แถวด้านบน
     - [`ExportModal.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/ExportModal.jsx), [`PricingSummaryModal.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/PricingSummaryModal.jsx), [`VideoStudioOverlay.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/VideoStudioOverlay.jsx): กระชับแท็บ/การ์ด KPI 2 คอลัมน์/ปุ่มปิดใน footer (`min-w-[76px..80px]` ไม่แย่งพื้นที่ปุ่มหลัก) และจัดหัว Cinema Bar บนมือถือให้เหลือ 2 แถวพอดี
  2. **Flower2U Main App Studio 3D Modals (`src/components/modals/`)**:
     - [`Studio3DDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/Studio3DDetailModal.jsx): เปลี่ยน Footer มือถือเป็น 2 แถวเต็มขอบ (`เปิดแก้ไขใน Studio 3D` เต็มแถวบน + `ลบ | คัดลอกงาน | ปิด` สมดุลแถวล่าง พร้อม `sm:contents` คงแถวเดียวบนจอใหญ่), จัด `#code` + ชื่องานแบบ `line-clamp-2 sm:truncate`, ยุบแท็กที่เกิน 4 อันบนมือถือเป็นปุ่ม `+{N} แท็ก / ย่อแท็ก`, และจัดปุ่มด่วน (`ก๊อปสรุปส่ง LINE` / `ส่งเช็กลิสต์`) แบบ 2 คอลัมน์ 50/50 บนมือถือ
     - [`CreateStudio3DModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/CreateStudio3DModal.jsx): เปลี่ยน Footer มือถือเป็น `grid-cols-[auto_1fr]` พร้อมข้อความกระชับ `สร้างและเปิด 3D` บน `< sm` ไม่ให้ตัดบรรทัดซ้อน
     - เพิ่ม 4 regression tests ใน [`tests/studio3dIntegration.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/studio3dIntegration.test.cjs)
- **ผลการตรวจสอบ**:
  - `studio3d` unit tests **90/90 PASS**, `tests/studio3dIntegration.test.cjs` **32/32 PASS**, Unified `npm run build` **PASS** (exit code 0)
  - Live Chrome DevTools MCP (`360×800`, `375×812`, `768×1024`, `1440×900`): ยืนยัน `headerOverlaps: []`, `row1Clipped: []`, `docOverflowX: false`, Popover `[⋯]` / `PricingSummaryModal` / `ExportModal` / แถบแก้ชื่อเต็มหัวจอ ไม่มีส่วนทับซ้อนหรือล้นขอบ และ Console Errors = `0`

### [2026-12-06 - อัปเกรดภาพตัวอย่างตอนบันทึก Studio 3D เป็น Full HD 1920×1080 + เติม `=s0` บนลิงก์ Drive `lh3`]
- **สิ่งที่แก้ไข**:
  - อัปเกรดการถ่ายภาพมุมหน้าตรงใน [`sceneSyncService.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/sceneSyncService.js) จาก `scale: 0.5` + `640×360` เป็น **`scale: 1` + `1920×1080` JPEG (quality `0.92`)**
  - เติม `=s0` ต่อท้ายลิงก์ `https://lh3.googleusercontent.com/d/<fileId>` ใน `resolveThumbUrl` ของ [`Studio3DHub.jsx`](file:///D:/WebappDreame/Flower2U/src/Studio3DHub.jsx) และ [`Studio3DDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/Studio3DDetailModal.jsx) หลังตรวจผ่าน MCP แล้วพบว่าลิงก์ `lh3` เปล่าถูก Google จำกัดไว้ที่ `1600×900` แต่ `=s0` คืนภาพเต็ม `1920×1080`
- **ผลการตรวจสอบ**:
  - MCP Chrome DevTools: อัปโหลด `1920×1080` JPEG (~80 KB) ขึ้นโฟลเดอร์ `studio3d` จริง → `plainLh3` ได้ `1600×900` ส่วน `=s0` ได้ **`naturalWidth: 1920, naturalHeight: 1080`** เต็มความละเอียด → ลบไฟล์ทดสอบเรียบร้อย (`cleanedUp: true`, Console Errors = `0`)
  - Unit & Integration Tests: `studio3d` **75/75 PASS** + root **26/26 PASS** + Unified `npm run build` **PASS** (exit code 0)

### [2026-12-06 - แก้ต้นเหตุจริงรูปตัวอย่างไม่ขึ้น (`.env.local` ซ้ำคีย์ + `studioCloudConfig`) และป้องกันชื่อ/เมตาข้อมูลข้ามงาน (`importSceneJson` + `duplicateStudio3DScene`)]
- **ต้นเหตุที่ตรวจพบจากการเช็ก DB จริง + Apps Script จริง + MCP Chrome DevTools**:
  1. **`.env.local` มีบรรทัด `VITE_GOOGLE_APPS_SCRIPT_URL=` ซ้ำ 2 บรรทัด**: บรรทัดที่ 2 เป็น URL ของ Apps Script #2 (`Studio 3D Media & Music Reader`) ซึ่งไปทับบรรทัดที่ 1 (Apps Script #1 ตัวอัปโหลด `uploadAsset`) ทำให้ทุกครั้งที่กดบันทึกแล้วสั่ง `uploadAsset` ถูกตอบ `Unknown action: uploadAsset` → รูปตัวอย่างไม่เคยอัปโหลดสำเร็จ → แก้เปลี่ยนบรรทัดที่ 2 เป็น `VITE_STUDIO3D_MEDIA_SCRIPT_URL=` เรียบร้อย
  2. **[`studioCloudConfig.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/studioCloudConfig.js)**: แก้คิวรี `shop_settings` ลบคอลัมน์ที่ไม่มีจริง (`studio3d_image_folder_id`, `studio3d_music_folder_id`), แก้ `extractFolderIdFromDriveFolders` ไม่ให้ fallback ไปเอา `item.id` (เช่น `f_assets`) แทน `folderId`, จัดลำดับให้ใช้โฟลเดอร์ `type: 'studio3d'` ก่อน `assets`/`reference`, และเพิ่มตัว self-heal ถ้า `localStorage` เคยแคช `uploadScriptUrl` ชนกับ `mediaScriptUrl`
  3. **[`useSceneStore.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/store/useSceneStore.js) + [`studio3dService.js`](file:///D:/WebappDreame/Flower2U/src/services/studio3dService.js) + [`sceneSyncService.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/sceneSyncService.js) + [`studio3d/src/App.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/App.jsx)**:
     - แก้ `loadInitialScene()` ไม่ให้แฟลชชื่อ/รหัสงานเก่าจาก `localStorage` ตอนเปิด `?sceneId=...`
     - แก้ `importSceneJson()` ไม่ให้ `...state.meta` พา `tags`/`notes`/`starterTemplate` ของงานเก่ารั่วข้ามไปงานใหม่
     - แก้ `duplicateStudio3DScene()` ให้อัปเดต `scene_json.meta.sceneCode` และ `scene_json.meta.title` ตรงกับงานที่คัดลอก
     - แจ้งเตือน toast ทันทีหาก `res.thumbnailSkipped` เกิดขึ้นตอนบันทึก (ไม่กลืนเงียบอีกต่อไป)
- **ผลการตรวจสอบจริง (End-to-End MCP Chrome DevTools + Tests + Build)**:
  - `studio3d` unit tests **75/75 PASS** + root integration/font/print tests **26/26 PASS** + Unified `npm run build` **PASS** (exit code 0)
  - **MCP Chrome DevTools (หน้าจริงบน `5175`)**:
    - เปิด `?sceneId=...&sceneCode=0001&title=ทดสอบ`: TopBar ขึ้น `#0001 ทดสอบ` ทันที ไม่มีแฟลชงานเก่า (`topBarHasStaleBackdrop: false`, `stuckLoadingBanner: false`), `uploadScriptUrlLen: 112` แยกจาก `mediaScriptUrlLen: 114`
    - ทดสอบจับภาพมุม **หน้าตรง (`640×360` JPEG)** → อัปโหลดผ่าน `uploadImageDataUrlToDrive` เข้าโฟลเดอร์ `studio3d` จริง → โหลด `https://lh3.googleusercontent.com/d/<fileId>` ใน `<img>` จริงได้ `naturalWidth: 640, naturalHeight: 360` → ลบไฟล์ทดสอบออกจาก Drive เรียบร้อย (`cleanedUp: true`) และ Console Errors = `0`

### [2026-12-06 - แก้บั๊กกดบันทึกงานเดิมแล้วสร้างงานใหม่ซ้ำ + แก้ช่องค้นหา `DbCombobox` กระพริบไม่หยุด + แก้รูปตัวอย่างไม่ขึ้นและถ่ายมุมหน้าตรง]
- **สิ่งที่แก้ไข**:
  1. **แก้กดแก้ไขงานเดิมแล้วบันทึกซ้ำเป็นงานใหม่ ([`studio3d/src/App.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/App.jsx), [`studio3d/src/components/ui/TopBar.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/TopBar.jsx), [`studio3d/src/store/useSceneStore.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/store/useSceneStore.js))**:
     - แก้บั๊ก React `<StrictMode>` ที่ยกเลิก `loadSceneFromCloud` รอบแรกแล้วบล็อกรอบสองจนป้าย `กำลังโหลดแบบงาน 3 มิติ...` ค้างและ `cloudMeta.id` เป็น `null` ด้วย `completedUrlKeyRef` + `loadingCloudSceneRef` (ล็อกไม่ให้บันทึกซ้ำเมื่อยังมี `?sceneId=` ค้างโหลด และปิดปุ่มบันทึกชั่วคราวระหว่างโหลด)
     - เพิ่ม `loadTemplate(templateId, { preserveIdentity })` ให้การเปลี่ยนเทมเพลตในงานเดิมคง `cloudMeta.id`, `sceneCode`, `title`, และ `linkedProjectId` ไว้แทนที่จะแยกเป็นงานใหม่
  2. **แก้ `DbCombobox` กระพริบค้นหาไม่หยุด ([`src/components/common/DbCombobox.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/DbCombobox.jsx))**:
     - เอา `mergedOptions`, `options`, และ `dbItems.length` ออกจาก dependency array ของ remote search `useEffect` และกันยิงซ้ำด้วย `lastFetchedKeyRef` ทำให้ค้นหาคำเดิมแค่ครั้งเดียวแล้วหยุดหมุนทันที
  3. **แก้รูปตัวอย่างไม่ขึ้นและเปลี่ยนมุมถ่ายเป็นหน้าตรง ([`studio3d/src/services/mediaCacheService.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/mediaCacheService.js), [`studio3d/src/services/studioCloudConfig.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/studioCloudConfig.js), [`studio3d/src/services/sceneSyncService.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/sceneSyncService.js))**:
     - แก้ `uploadImageDataUrlToDrive` ให้ส่ง raw base64 (`parsed.base64`) แทน `data:image/...;base64,...` ให้ตรงกับ Apps Script #1 (`uploadAsset`) และเพิ่ม `extractDriveFolderId` รองรับลิงก์โฟลเดอร์ Google Drive แบบเต็ม
     - เปลี่ยนมุมถ่ายรูปตัวอย่างตอนกดบันทึกเป็น **`viewName: 'front'`** (หน้าตรง) ขนาด `640×360` (16:9 เต็มกรอบไม่มีแถบดำ)
- **ผลการตรวจสอบ**:
  - `studio3d` unit tests **72/72 PASS** (รวมเทสใหม่ `preserveIdentity`, `extractDriveFolderId`, `uploadImageDataUrlToDrive` raw base64, และ `viewName: 'front'`)
  - Root integration/font/print tests **25/25 PASS**, ESLint `DbCombobox.jsx` **0 errors**, Unified `npm run build` **PASS** (exit code 0)
  - ตรวจหน้าจริงผ่าน `chrome-devtools`: ป้าย `กำลังโหลดแบบงาน 3 มิติ...` ไม่ค้างภายใต้ StrictMode และตัวกันบันทึกซ้ำทำงานแสดงแจ้งเตือนถูกต้อง

### [2026-12-06 - เปลี่ยน Dropdown ทั้งหมดของ Studio 3D Hub & Modals เป็นคอมโพเนนต์ของเว็บหลัก (`DbCombobox` & `StatusDropdown`)]
- **สิ่งที่แก้ไข**:
  - เปลี่ยนช่องเลือกโปรเจกต์ใน [`CreateStudio3DModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/CreateStudio3DModal.jsx) และ [`Studio3DDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/Studio3DDetailModal.jsx) จาก native `<select>` เป็น `<DbCombobox dbTable="projects" />` (ค้นหาได้ทั้งรหัสงาน, ชื่อโปรเจกต์, ศิลปิน, ลูกค้า พร้อมปุ่มล้าง `[✕]` และดึงรายชื่อโปรเจกต์จาก Dexie/Supabase ได้ทันทีแม้เปิดตรงเข้าหน้า `/studio3d` โดยยังไม่ได้เปิดหน้าแผนงานก่อน)
  - เพิ่ม `id.ilike` ในตัวกรองค้นหาโปรเจกต์ของ [`DbCombobox.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/DbCombobox.jsx) ให้พิมพ์รหัสงานอย่าง `P-0386` หาเจอทันที
  - เปลี่ยนตัวกรองโปรเจกต์และแท็กใน [`Studio3DHub.jsx`](file:///D:/WebappDreame/Flower2U/src/Studio3DHub.jsx) เป็น `<StatusDropdown />` พร้อมดึงโปรเจกต์จาก IndexedDB มาเสริมเมื่อ `allProjects` ยังว่าง
  - เพิ่ม regression test ใน [`tests/studio3dIntegration.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/studio3dIntegration.test.cjs) ตรวจว่าไร้ native `<select>` ในทั้ง 3 ไฟล์
- **ผลการตรวจสอบ**:
  - Integration/font/print tests **23/23 PASS**, Studio 3D tests **68/68 PASS**, ESLint 0 error ใหม่, และ `npm run build` ผ่านสำเร็จ (exit code 0)

### [2026-12-06 - เพิ่ม Modal สร้างแบบงาน 3D ใหม่ + แก้ปุ่มล้างตัวกรองซ้ำ + แก้ Proxy `/studio-3d-app/` วนกลับเว็บหลัก + ใช้ Favicon เดียวกับเว็บหลัก]
- **สิ่งที่แก้ไขและเพิ่มเติม**:
  1. **สร้าง Modal เพิ่มแบบงาน 3D ใหม่ ([`src/components/modals/CreateStudio3DModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/CreateStudio3DModal.jsx), [`src/services/studio3dService.js`](file:///D:/WebappDreame/Flower2U/src/services/studio3dService.js), [`src/Studio3DHub.jsx`](file:///D:/WebappDreame/Flower2U/src/Studio3DHub.jsx))**:
     - กด `+ สร้างงาน 3D ใหม่` (ทั้งแถบบนและหน้าว่าง) จะเปิด `<CreateStudio3DModal />` (ใช้ `ModalShell` + Pinned Footer `h-11`) ให้กรอกชื่องาน 3D, เลือกผูกโปรเจกต์ (เติมชื่ออัตโนมัติถ้ายังว่าง), เลือกรูปแบบฉากเริ่มต้น 4 แบบ (`blank_studio`, `midnight_backdrop`, `money_cake_giftbox`, `combo_giant_cake_booth`), เลือกแท็กด่วน, และหมายเหตุ แล้วกด **`สร้างและเปิดหน้า Studio 3D`** เพื่อบันทึกเรคอร์ดเริ่มต้น (`createInitialStudio3DScene` พร้อม fallback อัตโนมัติหากตารางยังไม่สร้าง) และเปิดเข้าหน้า Editor ทันที
     - อัปเดต [`studio3d/src/App.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/App.jsx) ให้รับ `title`, `template`, `notes` ตอนเปิดงานใหม่ และเติมฉากเริ่มต้นให้เรคอร์ดใหม่ที่ `objects` ยังว่างอยู่โดยไม่ทับ `meta` และ `cloudMeta`
  2. **แก้ปุ่มรีเซ็ตตัวกรองซ้ำในหน้า Hub ([`src/Studio3DHub.jsx`](file:///D:/WebappDreame/Flower2U/src/Studio3DHub.jsx))**:
     - ลบปุ่ม `ล้างตัวกรอง` ซ้ำภายใน `<HeaderFilterPortal>` (เหลือปุ่ม `รีเซ็ตการกรอง` ของ `HeaderFilterPortal` ตัวเดียว) และปรับกริดเป็น `sm:grid-cols-2`
  3. **แก้เปิด `/studio-3d-app/` แล้ววนกลับ `/studio3d?action=new&returnUrl=...` ซ้อนกัน**:
     - ตั้ง `base: '/studio-3d-app/'` ถาวรใน [`studio3d/vite.config.js`](file:///D:/WebappDreame/Flower2U/studio3d/vite.config.js) (พร้อม plugin redirect `/` → `/studio-3d-app/` สำหรับเปิดพอร์ต 5175 ตรง) และเอา `rewrite` ที่ตัด prefix ออกใน [`vite.config.js`](file:///D:/WebappDreame/Flower2U/vite.config.js) เพื่อไม่ให้ `studio3d` ไปโหลด `/src/main.jsx` ของเว็บหลักชนกันตอน dev
     - เพิ่ม `sanitizeHubReturnUrl` และ normalized `/studio3d` → `/studio-3d-app/` ใน `buildStudio3DEditorUrl`, ใช้ `origin + pathname` แทน `window.location.href` และล้าง query `returnUrl`/`action=new` ค้างบน address bar อัตโนมัติ
  4. **เปลี่ยน Favicon ของ Studio 3D ให้ใช้ไอคอนเดียวกับเว็บหลัก**:
     - คัดลอก `icon-192.png` และ `apple-touch-icon.png` ไปไว้ใน `studio3d/public/` และเปลี่ยนลิงก์ใน [`studio3d/index.html`](file:///D:/WebappDreame/Flower2U/studio3d/index.html) เป็น `./icon-192.png` และ `./apple-touch-icon.png`
- **ผลการตรวจสอบ**:
  - `studio3d` unit tests **68/68 PASS** + root integration/font/print tests **22/22 PASS** (เพิ่ม 5 regression tests ใน [`tests/studio3dIntegration.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/studio3dIntegration.test.cjs))
  - `npm run build` ผ่านสำเร็จ (exit code 0) สร้างครบทั้ง `dist/index.html`, `dist/studio-3d-app/index.html`, และ `dist/studio-3d-app/icon-192.png`
  - ตรวจหน้าจริงผ่าน `chrome-devtools`: `http://127.0.0.1:5175/` redirect ไป `/studio-3d-app/` สมบูรณ์, โหลด `icon-192.png` & `apple-touch-icon.png` (`200 image/png`), เปิดด้วย `?action=new&title=ทดสอบบูธ3D&template=midnight_backdrop&projectId=P-0386&returnUrl=%2Fstudio3d` ชื่อและฉากขึ้นครบ ไร้ Console Error

### [2026-12-06 - ดำเนินการ Flower2U Studio 3D ครบ Phase 4 → Phase 5 → Phase 6 สมบูรณ์ 100%]
- **Phase 4 (Apps Script #2 + IndexedDB Cache + Supabase Zero-Egress Sync + คลังเพลง Google Drive):**
  - สร้าง [`appscript_studio3d_media.gs`](file:///D:/WebappDreame/Flower2U/appscript_studio3d_media.gs) แยกจากตัวอัปโหลดเดิม รองรับ 5 คำสั่ง (`getAsset`, `getAssetsBatch` สูงสุด 4 ไฟล์/6MB, `listAudio`, `getAudio`, `uploadAudio`) พร้อมตัวล็อกโฟลเดอร์ `ALLOWED_IMAGE_FOLDER_ID` / `ALLOWED_MUSIC_FOLDER_ID`
  - สร้าง [`database_scripts/add_studio3d_scenes.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_studio3d_scenes.sql) (idempotent + ทดสอบซ้ำบน PGlite ผ่าน 100%): ตาราง `public.studio3d_scenes` (`project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL`, `chk_studio3d_scene_json_no_base64` บังคับ Zero-Base64 + ≤512KB, `version` lock, `asset_drive_ids TEXT[]` + GIN index), คอลัมน์ `studio3d_app_url` & `studio3d_media_script_url` ใน `shop_settings`, RLS `fn_can_access_studio3d`, RPC `studio3d_check_unused_assets`, และอัปเดตสิทธิ์ `Studio3D` ให้ role เดิมแบบไม่ทับของเก่า
  - ติดตั้ง `dexie` + `@supabase/supabase-js` ใน `studio3d/` + ตั้ง `envDir: '..'` ใน [`studio3d/vite.config.js`](file:///D:/WebappDreame/Flower2U/studio3d/vite.config.js)
  - สร้าง [`studioDb.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/studioDb.js), [`studioCloudConfig.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/studioCloudConfig.js), [`mediaCacheService.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/mediaCacheService.js) (LRU 250MB + batch concurrency 3 + Drive music library), [`checklistSmartDiff.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/utils/checklistSmartDiff.js), [`sceneSyncService.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/services/sceneSyncService.js) (รองรับครบทั้ง 6 asset slots รวม `faceImages`, Auto-Thumbnail, Version Conflict lock, Zero-Base64 guard, และ Sync เช็กลิสต์พร้อมรูปแยกชิ้น), และอัปเดต [`useSceneStore.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/store/useSceneStore.js)
  - อัปเกรด UI ฝั่ง Studio 3D: [`studio3d/src/App.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/App.jsx) (URL params `?sceneId/sceneCode/projectId/returnUrl` + Cloud Save + `Ctrl+S` + Conflict ConfirmDialog), [`TopBar.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/TopBar.jsx) (`← กลับ` + ปุ่ม `บันทึก`), [`LeftCatalogPanel.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/LeftCatalogPanel.jsx) (`นำเข้าจากลิงก์ Google Drive` แบบ inline ไม่มี `window.prompt`), [`PricingSummaryModal.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/PricingSummaryModal.jsx) (`ส่ง/อัปเดตเข้าเช็กลิสต์ของโปรเจกต์` + แนบรูป 3D แยกทีละชิ้น), และ [`VideoStudioOverlay.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/VideoStudioOverlay.jsx) (แท็บ **`คลังเพลงร้าน (Google Drive)`** + อัปโหลดเข้าคลังร้าน)
- **Phase 5 (Flower2U Main App Hub, Detail Modal, Sidebar/Bottom Nav, Settings, Vercel Single-Project Deploy & Checklist Smart Diff):**
  - สร้าง [`src/services/studio3dService.js`](file:///D:/WebappDreame/Flower2U/src/services/studio3dService.js) (ดึงเฉพาะคอลัมน์เบาไม่ดึง `scene_json` + Duplicate 1 คลิก + Safe Asset Delete), [`src/utils/studio3dChecklistSync.js`](file:///D:/WebappDreame/Flower2U/src/utils/studio3dChecklistSync.js) (Smart Diff คงรายการเดิมและสถานะติ๊กถูก `ready` 100%), [`src/Studio3DHub.jsx`](file:///D:/WebappDreame/Flower2U/src/Studio3DHub.jsx) (ตาราง + การ์ดแกลเลอรี + `HeaderFilterPortal` + รูป Thumbnail ซูมได้), และ [`src/components/modals/Studio3DDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/Studio3DDetailModal.jsx) (โหลด 0ms จาก `summary_json`, แยกยอดเงินธนบัตร/ค่าชิ้นงาน, Pinned Footer ปุ่ม `h-11` เท่ากันทุกตัว, ส่งเข้าเช็กลิสต์ & เปิดแก้ไขใน Studio 3D)
  - เชื่อมเข้า [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) (Sidebar + Mobile Bottom Nav + URL `/studio3d` + ปุ่มลัด **`แบบ 3D`** ใน Project Modal), [`src/Settings.jsx`](file:///D:/WebappDreame/Flower2U/src/Settings.jsx) & [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js) (สิทธิ์ `Studio3D`, ประเภทโฟลเดอร์ `studio3d` & `studio3d_music`, การ์ดตั้งค่า URL), [`vercel.json`](file:///D:/WebappDreame/Flower2U/vercel.json) (`/studio-3d-app` rewrites + installCommand), [`package.json`](file:///D:/WebappDreame/Flower2U/package.json) (Unified `npm run build`), และ [`vite.config.js`](file:///D:/WebappDreame/Flower2U/vite.config.js) (dev proxy `/studio-3d-app`)
- **Phase 6 (Verification, Stress Test & Security Audit):**
  - Unit Tests: `studio3d` ผ่านครบ **68/68** (รวม [`studio3d/tests/cloudSync.test.mjs`](file:///D:/WebappDreame/Flower2U/studio3d/tests/cloudSync.test.mjs) 9/9) + Root Integration ผ่านครบ **17/17** (รวม [`tests/studio3dIntegration.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/studio3dIntegration.test.cjs) 14/14 และ [`tests/financePrintAndFont.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/financePrintAndFont.test.cjs) 3/3)
  - Unified `npm run build`: **PASS** ทั้ง `dist/index.html` (`Studio3DHub` lazy `15.41 kB gzip`) และ `dist/studio-3d-app/index.html` ในคำสั่งเดียว
  - Live Chrome DevTools: Stress test สลับฉาก 10 รอบผ่าน (`webglOk: true`), Responsive `1920px` / `1024px` / `390px` `overflowX: false`, Console Errors = **`0`**, Anti-pattern Audit ผ่าน 100% (ไร้ native dialogs / ไร้ข้อความเทคนิคใน UI / ไร้ Base64 ลง Supabase)

### [2026-12-05 (ค่ำ) - ปรับฟอนต์เว็บหลักเป็น Variable Noto Sans + Noto Sans Thai พร้อมจูนน้ำหนักทุกคลาส + แก้บั๊กกดพิมพ์หน้าการเงินขึ้นหน้าขาว]
- **สิ่งที่แก้ไข**:
  1. **เปลี่ยนฟอนต์เว็บหลัก Flower2you เป็นคู่ Variable Font ของ Google (`Noto Sans` + `Noto Sans Thai`, `wght@300..800`) และปรับจูนสเกลน้ำหนัก Tailwind v4 (ไม่แตะ `studio3d/`):**
     - [`index.html`](file:///D:/WebappDreame/Flower2U/index.html): โหลด `Noto+Sans+Thai:wght@300..800&family=Noto+Sans:wght@300..800`
     - [`src/index.css`](file:///D:/WebappDreame/Flower2U/src/index.css): ตั้ง `--font-sans: "Noto Sans", "Noto Sans Thai", system-ui, -apple-system, sans-serif;`, ปรับน้ำหนักใน `@theme` ให้ไล่ระดับสวยไม่หนาเทอะทะ (`light: 300`, `normal: 400`, `medium: 450`, `semibold: 500`, `bold: 600`, `extrabold: 650`, `black: 700`), ปิด `font-synthesis-weight: none` และตั้ง `b, strong { font-weight: var(--font-weight-bold); }`
     - คง [`studio3d/src/index.css`](file:///D:/WebappDreame/Flower2U/studio3d/src/index.css) (`IBM Plex Sans Thai`) และหน้าพิมพ์การเงินใน [`src/Finance.jsx`](file:///D:/WebappDreame/Flower2U/src/Finance.jsx) (`Sarabun`) ไว้ตามเดิม
  2. **แก้บั๊กกด `พิมพ์ / บันทึก PDF` ในหน้าการเงินขึ้นหน้าขาว ([`src/Finance.jsx`](file:///D:/WebappDreame/Flower2U/src/Finance.jsx))**:
     - **สาเหตุ**: แท็ก `<div class="top-action-bar no-print">` ลืมปิด `</div>` ทำให้ `<div class="paper-container">` ถูกกลืนเข้าไปอยู่ใน `.no-print` พอสั่งพิมพ์ `@media print { .no-print { display: none !important; } }` จึงซ่อนเนื้อหาทั้งหน้า และแท็ก `<div id="accountingSection">` ลืมปิด `</div>` ทำให้ `#slipsSection` ถูกกลืนไปด้วยตอนสลับไปโหมด `แบบสลิป`
     - **วิธีแก้**: เติมแท็กปิด `</div>` ครบทั้ง 2 จุด และเพิ่มเทสกันหลุด [`tests/financePrintAndFont.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/financePrintAndFont.test.cjs)
- **ผลการตรวจสอบ**: [`tests/financePrintAndFont.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/financePrintAndFont.test.cjs) ผ่าน **3/3**, ตรวจบน Chrome จริงยืนยัน `Noto Sans` และ `Noto Sans Thai` (`300 800`) โหลดครบและน้ำหนักคำนวณตรง (`400/450/500/600/650/700`) คมสะอาดตา, ตรวจจำลอง `@media print` ผ่านครบทั้ง 3 โหมด (`detailed: 311px`, `compact: 279px`, `slips: 335px`, `.no-print` ซ่อนถูกต้อง, ฟอนต์ `Sarabun`), Studio 3D ยังเป็น `IBM Plex Sans Thai`, และ Production Build ผ่านครบทั้ง Root (`dist/index.html`) และ `studio3d` (`dist/studio-3d-app/index.html`)

### [2026-12-05 - สร้าง Flower2U Studio 3D ครบ Phase 1 → Phase 3 (`studio3d/` Sub-project — พร้อมใช้งานจริง + ผ่านการตรวจจอ PC/iPad/Mobile)]
- **เอกสารสเปกหลัก**: [`แผน Studio 3D.md`](file:///D:/WebappDreame/Flower2U/%E0%B9%81%E0%B8%9C%E0%B8%99%20Studio%203D.md) (v1.3)
- **สิ่งที่สร้างเสร็จและตรวจสอบผ่านแล้ว (Phases 1–3 ใน `D:\WebappDreame\Flower2U\studio3d\`)**:
  - **Phase 1 (Core 3D & PNG-to-3D Die-Cut Engine)**: ขึ้นโครง Sub-project [`studio3d/package.json`](file:///D:/WebappDreame/Flower2U/studio3d/package.json) (React 19 + Vite 7 + Tailwind v4 + Three.js + `@react-three/fiber` v9 + `@react-three/drei` v10 + Zustand v5, `base: '/studio-3d-app/'`, `outDir: '../dist/studio-3d-app'`) + เพิ่ม `'studio3d'` ใน root [`eslint.config.js`](file:///D:/WebappDreame/Flower2U/eslint.config.js) `globalIgnores`; สร้าง [`studio3d/src/engine/pngContourTracer.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/engine/pngContourTracer.js) (Marching Squares + Ramer-Douglas-Peucker + เจาะรูทะลุ `holePolygons` + `ExtrudeGeometry` UV ตรงพิกเซล), [`studio3d/src/components/scene/PngBoardMesh.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/scene/PngBoardMesh.jsx) (โฟม/ฟิวเจอร์บอร์ด/อะคริลิก/พลาสวูด, ขาตั้ง 5 แบบรวมขาตั้งไม้ Easel & คานค้ำ & ก้านปักเค้ก, ไฟ LED หลังแผ่น, โหมดร่างเปล่าแทนที่ PNG ทีหลัง), [`PrimitiveMesh.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/scene/PrimitiveMesh.jsx), และ [`StudioEnvironment.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/scene/StudioEnvironment.jsx) (3 โทนห้อง + หุ่นคนเทียบสเกล `150–185 cm`)
  - **Phase 2 (Money Cake, Recolorable 3D Florals & Smart Snap)**: สร้าง [`MoneyCakeMesh.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/scene/MoneyCakeMesh.jsx) + [`banknoteTextures.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/engine/banknoteTextures.js) (1–12 ชั้น, แบงค์ม้วน 20/50/100/500/1000, ไข่มุก/ม่านมุก/เม็ดโฟม, ริบบิ้น, กล่องอะคริลิกใสพร้อมฐาน+โบว์), [`floralProcedural.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/engine/floralProcedural.js) + [`FloralClusterMesh.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/scene/FloralClusterMesh.jsx) + [`glbFloralLoader.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/engine/glbFloralLoader.js) (`InstancedMesh` กุหลาบ/ไฮเดรนเยีย/คาร์เนชัน/ใบแซมเปลี่ยนสี 1 คลิก + ช่องรองรับ `.glb`), และ [`snapEngine.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/engine/snapEngine.js)
  - **Phase 3 (Multi-Device UX, WebGL Dimensions, BOM Pricing & 4-View Spec Sheet Export)**: สร้าง [`TopBar.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/TopBar.jsx), [`LeftCatalogPanel.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/LeftCatalogPanel.jsx), [`RightInspectorPanel.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/RightInspectorPanel.jsx), [`MobileBottomSheet.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/MobileBottomSheet.jsx), [`DimensionGuides.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/scene/DimensionGuides.jsx) + [`StudioBadgeSprite.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/scene/StudioBadgeSprite.jsx) (WebGL Sprites แสดงผลติดไปในภาพ Export ด้วย), [`PricingSummaryModal.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/PricingSummaryModal.jsx) + [`bomPricingCalculator.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/utils/bomPricingCalculator.js) (แยกยอดเงินธนบัตรกับค่าชิ้นงานชัดเจน + ก๊อปส่ง LINE), และ [`ExportModal.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/ExportModal.jsx) + [`exportStudioImage.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/engine/exportStudioImage.js) (ถ่าย 1 มุมล็อกสัดส่วน 2K/4K + ถ่าย 4 มุมอัตโนมัติ + ใบสเปก `2400×1500`)
- **บั๊กที่จับได้และแก้จบระหว่างตรวจหน้าจอจริง (Chrome DevTools MCP)**:
  1. ย้าย `<color attach="background">` & `<fog>` ออกเป็นลูกตรงของ Scene ใน `StudioEnvironment.jsx` (แก้แถบฟ้ามืดในโหมด `ห้องสว่าง`/`พื้นขาว`)
  2. ถอด `<EffectComposer>` ที่ทำให้ `postprocessing@6.36.6` เรนเดอร์มืดบน `three@0.174` เปลี่ยนเป็น `ACESFilmicToneMapping` + Soft Glow Halos (ลื่นกว่า 2–3x บนมือถือและ Export ตรง 100%)
  3. เปลี่ยนป้ายบอกขนาดจาก Drei `<Html>` (ที่ชน React 19 `unmount` error และไม่ติดในรูป Export) เป็น WebGL `<StudioBadgeSprite />` → Console Errors เหลือ **0** และป้ายขนาดติดในภาพ Export ครบ
  4. Memoize `args` บน `<instancedMesh>` ใน `MoneyCakeMesh.jsx` & `FloralClusterMesh.jsx` (แก้ปัญหา R3F recreate `InstancedMesh` ตอนกดเลือกวัตถุจนขนาดรีเซ็ตเป็น `1m`)
  5. ปรับ responsive `TopBar.jsx` ที่ `1024px` และ `390px` ให้ไม่ซ้อนทับและไม่ตัดบรรทัด (`overflowX: false` ทุกจอ)
- **อัปเกรด UX รอบปรับละเอียดจากการลองใช้งานจริง**:
  - **โหมด `ย่อ-ขยาย` 3D (`S`) + ปุ่ม `ย่อ -10% / ขยาย +10% / ดึง 3D`:** ปรับขนาดดอกไม้, แผ่นฉาก, โพเดียม, ซุ้มโค้ง และเค้กเงินได้ทั้งดึงแกนบนจอ 3D และกดปุ่มลัด พร้อมอัปเดตหน่วย `cm` และคำนวณราคาสดทันที
  - **ปุ่ม `− / +` กดค้างไหลต่อเนื่อง:** `NumberStepper` รองรับกดค้างทั้งเมาส์และนิ้วสัมผัส (เร่งสปีดอัตโนมัติ) พร้อมปรับช่องตัวเลขไม่ให้ตัวเลขติดลบตัดขอบ
  - **หมุนอิสระ 360° ครบ 3 แกน (`X / Y / Z` + แนวทะแยง) + กด `Shift` ล็อกมุมแม่เหล็ก `45°`:** ปลดล็อกวงแหวน 3 แกนใน `StudioCanvas.jsx` (ไม่เขียนทับ Euler ระหว่างลาก กัน gimbal lock) กด **`Shift`** ค้างเพื่อล็อกมุม `0° → 45° → 90° → ... → 315° → 0°` วนรอบ 360° พร้อมแถบแจ้งสถานะด้านล่างจอ
  - **แผ่น PNG ไดคัทแสดงรูปด้านเดียว + รองรับใส่รูปด้านหลัง (2 หน้า):** แยก `ExtrudeGeometry` เป็น 3 กลุ่ม (`0: ด้านหน้า PNG`, `1: ขอบโฟม`, `2: ด้านหลังสีพื้น หรือรูปด้านหลังที่ไม่กลับด้าน`) และถอดขาตั้ง `fold_stand` แปลก ๆ ออกเป็น `none` ค่าเริ่มต้น
  - **แปะรูปศิลปิน / ลวดลาย & พิมพ์ตัวหนังสือบนโพเดียม/ทรงกระบอก/พรม/ซุ้มโค้ง (`PrimitiveMesh.jsx`):** รองรับทั้งอัปโหลดรูป (`แปะด้านหน้า` หรือ `หุ้มเต็มรอบด้าน`), พิมพ์ข้อความหลัก+รอง, เลือกตำแหน่งบน/กลาง/ล่าง, สี, ขนาดรูปและตัวหนังสือ ใส่คู่กันได้บนโพเดียมเดียวโดยภาพไม่ยืดเพี้ยน
- **อัปเกรด UX รอบปรับละเอียด รอบที่ 2 (7 รายการหลัก — ผ่านการตรวจจริง 30/30 Tests + Live Chrome DevTools)**:
  1. **ไดคัท PNG ขอบคลื่น/โค้งเนียนขึ้นระดับเลเซอร์ (`pngContourTracer.js`, `imageProcessor.js`, `PngBoardMesh.jsx`):** อัปเกรด `TRACE_MAX_EDGE_PX` `220 → 420px`, `alphaThreshold` `40 → 115`, เพิ่ม Sub-pixel Marching Squares interpolation + corner-preserving Chaikin smoothing (`smoothClosedPolygon`), ปิด `bevelEnabled: false` (ตัดขอบขาว 2mm ยื่นเกินคลื่น) และเพิ่ม Auto-Retrace `contourVersion: 2` ให้แผ่นเดิมใน draft เนียนทันทีโดยไม่ต้องอัปโหลดใหม่
  2. **กันภาพทะลุด้านหลัง + โหมดพิมพ์ 2 หน้า + ถอดแง่งขาตั้ง (`PngBoardMesh.jsx`, `RightInspectorPanel.jsx`):** ปรับวัสดุทึบเป็น `transparent: false` + `alphaTest: 0.35` + `FrontSide` (ไม่ทะลุหลัง), เพิ่ม 3 โหมดด้านหลัง (`สีพื้นเรียบ` / `2 ด้าน (ลายหน้า)` / `2 ด้าน (รูปแยก)` + สวิตช์กลับซ้าย-ขวา), ถอดแง่งคานเฉียงออกจากขาตั้งเหล็ก (`metal_frame`/`spacer_struts`) เหลือโครงเหล็กฐานเรียบสะอาดตา และแก้ทิศมุมขาหลังของขาตั้งไม้ `wood_easel`
  3. **Texture โพเดียมหลายด้าน & รูปยาวหุ้มต่อกัน 4 ด้าน (`podiumTextureUtils.js`, `PrimitiveMesh.jsx`, `RightInspectorPanel.jsx`):** ทรงกระบอกใส่รูปฝาบนวงกลม (`topImage`) + รูปรอบวง 360° พร้อมสไลเดอร์หมุนตำแหน่งลาย (`sideOffsetDeg`), สี่เหลี่ยมเลือกได้ 4 โหมด (`แยกทีละด้าน` 5 ด้าน บน/หน้า/ขวา/หลัง/ซ้าย, `รูปยาวหุ้มต่อกัน 4 ด้าน` ตัดแบ่งตามสัดส่วนจริง กว้าง:ลึก ไร้รอยต่อ + ใส่รูปด้านบนแยกได้, `รูปเดียวซ้ำ 4 ด้าน`, `แปะเฉพาะด้านหน้า`)
  4. **ปุ่มเปิด/ปิดไฟทีละดวง & เปิด/ปิดไฟทั้งหมด (`useSceneStore.js`, `LightFixtureMesh.jsx`, `TopBar.jsx`, `LeftCatalogPanel.jsx`, `MobileBottomSheet.jsx`, `RightInspectorPanel.jsx`):** สวิตช์ไฟครบทั้ง TopBar, แถบลอยมือถือ, แท็บเลเยอร์ (มีปุ่มปิด/เปิดแยกแต่ละดวง + แถบปิด/เปิดทั้งหมด), การ์ด `ควบคุมไฟในฉาก` ในตั้งค่าห้อง และในตัวดวงไฟที่เลือก (รวมไฟหลังแผ่น `backlitLed` พร้อมคืนสถานะเดิมอัตโนมัติ); ตอนปิดไฟตัวโคมยังอยู่เลือกย้ายได้
  5. **ปุ่มกดค้าง `− / +` ลื่นจริง & ตัวเลขติดลบไม่ตัดขอบ (`RightInspectorPanel.jsx`, `App.jsx`, `useSceneStore.js`):** ใช้ `setPointerCapture` + global `pointerup`/`blur` (ไม่หลุดตอนเมาส์ขยับ 1px), เก็บ Undo แค่ 1 ครั้งตอนเริ่มกด (`recordUndoSnapshot`) + เปลี่ยน `cloneObjects` ไม่ JSON-stringify base64 ซ้ำ, เร่งสปีด 1x/2x/4x และขยายแผงขวาเป็น `336px`
  6. **หมุนวัตถุ 360° อิสระครบแกน X/Y/Z (`StudioCanvas.jsx`):** ย้ายจุดหมุน `TransformControls` ผ่าน `studio-rotate-pivot` ขึ้นมากลางชิ้นงาน (ไม่จมใต้พื้น) ขยายขนาดวงแหวนแดง (X) / เขียว (Y) / น้ำเงิน (Z) + หมุนอิสระกลางวง พร้อม Shift ล็อกทีละ 45°
  7. **แก้ตัวเลือกสี (`ColorSwatchInput`) กระตุกเป็น 120 FPS (`RightInspectorPanel.jsx`):** เปลี่ยน `<input type="color">` เป็น uncontrolled `defaultValue` + อัปเดต hex ผ่าน DOM ref 0ms + trailing throttle 90ms + เก็บ Undo 1 ครั้งตอนเริ่มลาก (15 เหตุการณ์ลากสีใช้เวลารวม `1 ms`)
  8. **ระบบเลือกอุณหภูมิแสง Kelvin (`1800K–10000K`) + สีสันไฟเวที RGB (`studioCatalog.js`, `useSceneStore.js`, `StudioEnvironment.jsx`, `RightInspectorPanel.jsx`):** เพิ่มสูตร `kelvinToHex` + `hslToHex`/`hexToHsl` + สวิตช์สลับ 2 โหมด **`เควิล (Kelvin)` ⇄ `สีสัน (RGB)`** (สไลเดอร์แถบรุ้ง Hue `0°–360°`, ความสดสีพาสเทล↔นีออน, ปุ่มสีเวที 8 สี, และเลือกเฉดละเอียด) ใช้ได้ครบทั้งไฟทีละดวง, ปรับทุกดวงพร้อมกัน (`setAllLightsKelvin` / `setAllLightsColor`), ย้อมสีไฟห้องหลัก (`roomLightKelvin` / `roomLightColor`), และไฟซ่อนขอบหลังแผ่น (`backlitLed`)
  9. **เลือกหลายชิ้นในเลเยอร์ & ขยับ/หมุนพร้อมกันเป็นกลุ่ม (`useSceneStore.js`, `LeftCatalogPanel.jsx`, `StudioCanvas.jsx`, `RightInspectorPanel.jsx`, `App.jsx`):** เพิ่ม `selectedIds` + ช่องติ๊กถูกหน้าทุกเลเยอร์ + `Ctrl/Shift` คลิกเลือกหลายชิ้น/ช่วง + `Shift+คลิก` บนจอ 3D; ดึงแกน **เลื่อน (`G`) / หมุน (`R`)** ผ่าน `studio-group-pivot` ย้ายและหมุนทั้งกลุ่มพร้อมกัน 60 FPS พร้อมแถบ Multi-Select Inspector (ขยับ X/Y/Z กดค้างไหลต่อ, หมุนกลุ่มรอบจุดกลาง `-45°/+15°/+45°/+90°`, ติดพื้นทั้งหมด, ทำซ้ำกลุ่ม, ล็อก/ลบกลุ่ม, และ `Ctrl+Z` ย้อนกลับทั้งกลุ่มในครั้งเดียว)
  10. **ลากลิ้นชักด้านล่างมือถือ/แท็บเล็ตขึ้น-ลงอิสระ 3 ระดับ (`MobileBottomSheet.jsx`):** รองรับลากขึ้น-ลงแบบ 60 FPS ทั้งจากแถบขีดจับ (Pill Handle) และลากจากแถบเมนู 4 แท็บด้านล่าง ด้วย `PointerEvent` (เมาส์ + นิ้วสัมผัส) พร้อมล็อกความสูง 3 ระดับตามแรงสะบัด (`พับเก็บ` ↔ `เปิดครึ่งจอ 52%` ↔ `เปิดสูงเต็ม 82%`) โดยเนื้อหาเลื่อนขึ้นตามมือสด และเพิ่มระยะขอบล่างไม่ให้ชื่อแท็บชิดขอบจอ
  11. **ปรับความสว่างไฟเป็นหน่วยวัตต์จริง `W` + ประมาณค่าลูเมน `≈ lm` + สรุปวัตต์ใน BOM (`studioCatalog.js`, `LightFixtureMesh.jsx`, `PngBoardMesh.jsx`, `RightInspectorPanel.jsx`, `LeftCatalogPanel.jsx`, `bomPricingCalculator.js`, `PricingSummaryModal.jsx`):** แทนที่ค่าความสว่างนามธรรม (`0.1–6.0`) ด้วยระบบวัตต์หลอด LED จริง (`LIGHT_WATTAGE_SPECS`, `wattsToIntensity`, `intensityToWatts`, `wattsToLumens`, `resolveLightWatts`) พร้อมปุ่มเลือกวัตต์ยอดนิยมในไทย 1 คลิก (สปอตไลต์ `10W–150W`, ไฟพื้น/ไฟเสริม `10W–100W`, ไฟเส้น LED หลังแผ่น `10W–50W`) + ช่องพิมพ์วัตต์เอง + แสดงกำลังไฟรวมในตั้งค่าห้อง เลเยอร์ และใบสรุปราคา/ส่ง LINE พร้อมแปลงฉากเก่าที่เก็บเฉพาะ `intensity` ให้อัตโนมัติ
  12. **แก้แสงมืด/เหมือนมีอะไรบังเวลาซูมออกไกล (`StudioEnvironment.jsx`, `StudioCanvas.jsx`, `StudioBadgeSprite.jsx`, `studioCatalog.js`):** ดันระยะหมอก (`fogNear: 36–44m, fogFar: 88–100m`) ออกไปไกลกว่าระยะซูมสูงสุดของกล้อง (`22m`), ขยายพื้นสตูดิโอเป็น `180×180m` + `camera.far = 180` และตั้ง `fog={false}` บนป้ายบอกขนาด ทำให้ซูมสุดระยะแล้วบูธและแสงไฟยังสว่างคมชัด 100%
  13. **เพิ่มปุ่มมุมกล้องครบ 5 มุมบน Tablet/iPad แนวตั้ง, มือถือ และ Desktop ทุกระยะ (`MobileBottomSheet.jsx`, `TopBar.jsx`):** เพิ่มแถบแคปซูลมุมกล้องแถวที่ 2 (`พอดีจอ`, `หน้าตรง`, `ซ้าย`, `ขวา`, `บน`) ในโหมด `< lg` เห็นครบทั้ง 5 ปุ่มทันทีไม่ต้องปัดซ้าย-ขวา และเปิดแสดงครบทั้ง 5 มุมบน `TopBar` ตั้งแต่ `1024px+` โดยไม่ตัดขอบซ้าย-ขวาที่ `1440px`
  14. **ไดคัท PNG คลื่นโค้ง/วงกลม/ร่องเว้าคมเนียนระดับ CNC + สีเผื่อขอบ 5px (`pngContourTracer.js`, `imageProcessor.js`, `PngBoardMesh.jsx`):** ดันความละเอียดแกะเส้นเป็น `900px` + `maxPointsPerLoop = 1600` + `taubinSmoothClosedPolygon` (เกลี่ยขอบโค้ง/วงกลมไม่ยุบและล็อกมุม/ร่องเว้า V-notch ไม่ปิดทับ) + สร้าง `createBledOpaqueTextureCanvas` เผื่อสีภาพออกรอบขอบ 5px พร้อมปลด `alphaTest` บนแผ่นทึบ (ตัดรอยแหว่งสีดำและรอยหยักขั้นบันไดทิ้ง 100%) และดัน `contourVersion: 3` ให้ฉากเดิมอัปเกรดอัตโนมัติทันที
  15. **ลิ้นชักล่างบน Tablet/iPad/มือถือลื่นระดับ GPU `translate3d` (`MobileBottomSheet.jsx`):** แยกแถบ 4 แท็บ `<nav>` ปักคงที่ด้านล่าง (`touch-action: none` กัน Safari แย่งลาก), เปลี่ยนตัวลิ้นชักเป็นความสูงคงที่เลื่อนด้วย GPU `transform: translate3d` + `requestAnimationFrame` โดยไม่มี React re-render ระหว่างลาก, ถอด `backdrop-blur-xl` ที่ดึง WebGL หน่วงออก, และคงเนื้อหาแท็บที่เลือกไว้ล่วงหน้าไม่ให้สะดุดตอนเริ่มดึง
  16. **เค้กเงินแยกธนบัตรรายชั้น + เส้นรอบวงทุกชั้น/โพเดียม + ปรับฐานตามสัดส่วน (`bomPricingCalculator.js`, `RightInspectorPanel.jsx`, `DimensionGuides.jsx`, `PricingSummaryModal.jsx`):**
      - เพิ่ม `computeCircumferenceCm`, `computeBoxPerimeterCm`, `scaleCakeTiersFromBase` พร้อมสวิตช์ **`ปรับฐานชั้น 1 แล้วสัดส่วนทุกชั้นปรับตาม`** (เปิด = ขยายฐานแล้วชั้นบนย่อ/ขยายตามสัดส่วน, ปิด/ชั้นอื่น = ปรับแยกอิสระได้เหมือนเดิม)
      - แสดงเส้นรอบวง (`รอบวง π×Ø`) ของเค้กทุกชั้นและโพเดียมทรงกระบอก + ความยาวรอบ 4 ด้าน (`2×(กว้าง+ลึก)`) ของโพเดียมสี่เหลี่ยม ครบทั้งใน Inspector, ป้ายบอกขนาดบนจอ 3D, หน้าคิดราคา และข้อความก๊อปส่ง LINE
      - หน้าคิดราคาแสดง **รายการธนบัตรแยกชั้น (`ชั้น 1..N` พร้อมรอบวง + ชนิดแบงค์ `20/50/100/500/1,000` + จำนวนใบ + ยอดเงิน)** คู่กับแถบสรุปแยกชนิดแบงค์รวม
  17. **สรุปวัสดุเตรียมของ + ถ่ายภาพ 3D แยกทีละชิ้น (`bomPricingCalculator.js`, `PricingSummaryModal.jsx`, `exportStudioImage.js`, `ExportModal.jsx`):** เพิ่มการ์ด **`สรุปวัสดุและรายการเตรียมของ`** (`materialsSummary` + ปุ่มก๊อปรายการวัสดุ) ในหน้าคิดราคา และเพิ่มแท็บที่ 3 **`ถ่ายแยกทีละชิ้น`** (`capturePerObjectShowcase`) ในหน้า `บันทึกรูป` แยกถ่ายทุกชิ้นงานพร้อมขนาด/รอบวงและปุ่มดาวน์โหลดแยกหรือโหลดครบทุกชิ้น
  18. **สตูดิโอทำวิดีโอ 3D สไตล์ Blender + Export `.MP4` พร้อมเพลงประกอบ (`videoCameraSpline.js`, `videoExporter.js`, `VideoStudioOverlay.jsx`, `StudioCanvas.jsx`, `TopBar.jsx`, `App.jsx`):** เพิ่มปุ่ม **`วิดีโอ`** เปิดโหมด Cinema เต็มจอบนจอ 3D สด พร้อมกรอบ Safe-Frame (`16:9 / 9:16 / 1:1 / 4:3`), พรีเซ็ตมุมกล้องอัตโนมัติ 3 แบบ (`ซีนเปิดตัวครบชุด` สไตล์วิดีโอตัวอย่าง, `หมุน 360°`, `ซูมเจาะทีละชิ้น`), ไทม์ไลน์คีย์เฟรมลากสครับ + เส้นโค้งกล้อง Centripetal Catmull-Rom + ใส่/แก้/ลบคีย์เฟรมอิสระ + มิกเซอร์เพลงประกอบจากเครื่อง (MP3/M4A/WAV, ตั้งวินาทีเริ่ม/ความดัง/Fade) + พรีวิวสดซิงก์เสียง + Export ไฟล์ `.mp4` (H.264+AAC เล่นใน LINE/iPhone ได้)
  19. **บันทึกแผน Phase 4–5 เพิ่มเติมลง [`แผน Studio 3D.md`](file:///D:/WebappDreame/Flower2U/%E0%B9%81%E0%B8%9C%E0%B8%99%20Studio%203D.md):** เพิ่มสเปก **คลังเพลง Google Drive (`studio3d_music` ใน Apps Script #2 + Settings)** ใน Phase 4 และ **ปุ่มส่ง/อัปเดตวัสดุ+รูปแยกชิ้นเข้าเช็กลิสต์ Flower2U (Smart Diff คงสถานะติ๊กถูกเดิม)** ใน Phase 5 ไว้รอทำพร้อมกันตอนเริ่ม Phase 4–6
  20. **ปุ่มเปิด/ปิดเส้นตารางทุกหน้าจอ + ฉากห้องจัดงาน 3D ประหยัดการ์ดจอ (`studioCatalog.js`, `VenueBackdropMesh.jsx`, `StudioEnvironment.jsx`, `VenueScenePickerButton.jsx`, `TopBar.jsx`, `MobileBottomSheet.jsx`, `RightInspectorPanel.jsx`, `VideoStudioOverlay.jsx`, `exportStudioImage.js`):**
      - เพิ่มปุ่มสลับเส้นตาราง (`ตาราง`) + ตัวเลือกฉากห้องจัดงาน (`ฉากห้อง` แบบ `fixed` popover ไม่โดน `overflow-x-auto` ตัด) ครบทุกจุด: `TopBar`, แถบด่วนมือถือ/แท็บเล็ต, ตั้งค่าห้อง (`ห้อง/ไฟ`), และโหมด `วิดีโอ`
      - ค่าเริ่มต้นปิดฉาก (`venueScene: 'none'`, 0 mesh / 0 texture / 0 draw call เพื่อประหยัดการ์ดจอตอนจัดวาง) และเลือกเปิดได้ 3 ฉาก low-poly ไร้ shadow light เพิ่ม (`ห้องบอลรูมโรงแรม`, `ลานอีเวนต์ห้าง`, `แกลเลอรีเรียบหรู`) ที่ปรับโทนตามห้องมืด/ห้องสว่างอัตโนมัติ พร้อมไฟส่องจริงแบบไม่สร้างเงาหนัก (`castShadow={false}` point lights + ลำแสงไฟกิ่งผนังและวงแสงโคมระย้าแบบ Instanced Additive), ผนัง/เพดาน `FrontSide` หันเข้าไม่บังกล้องตอนซูมออกหรือมุมบน (`top`), และซ่อนอัตโนมัติตอน `ถ่ายแยกทีละชิ้น`
      - ถอดคำว่า `Flower2U` ออกจากปุ่ม `กลับ` และลบป้าย `Studio 3D` บน `TopBar.jsx` เพิ่มพื้นที่ให้แถบเครื่องมือด้านบนแสดงครบทุกปุ่มและ 5 มุมกล้องโดยไม่เลื่อนซ้าย-ขวาที่ `1920px`
  21. **รูปโพลิก้อนตัวอย่าง 3D ในคลังชิ้นงาน + จับลากไปวางบนพื้น 3D (`catalogItems.js`, `CatalogPolygonPreview.jsx`, `LeftCatalogPanel.jsx`, `StudioCanvas.jsx`, `App.jsx`):**
      - สร้างรูปตัวอย่างสไตล์โพลิก้อน 3D (Isometric Low-Poly SVG 0% GPU/WebGL overhead) ครบทั้ง 17 ชิ้นงาน (เค้ก 3 แบบ, ดอกไม้ 4 แบบเปลี่ยนสีตามโทนสีฉากสด, โครงสร้าง/พร็อพ 6 แบบ, ไฟ 3 แบบ, แผ่นร่างเปล่า)
      - รองรับทั้ง **คลิก/แตะวางทันที** และ **ลากจากคลังไปวางลงบนจุดที่ต้องการบนพื้น 3D** พร้อมวงแหวนเป้ารับและพิกัด X/Z สด (raycast พื้น `Y=0` + Snap กริด + ตั้งความสูงอัตโนมัติสำหรับสปอตไลต์บน `330 ซม.` และไฟเสริม `140 ซม.`) โดยไม่ชนกับการลากวางไฟล์ PNG
  22. **ตรึงปุ่ม Undo/Redo ไม่ให้หาย + แก้คีย์ลัดมาตรฐานรองรับแป้นพิมพ์ภาษาไทย (`TopBar.jsx`, `MobileBottomSheet.jsx`, `App.jsx`):**
      - ย้ายปุ่ม `Undo / Redo` ออกจากแถบ `overflow-x-auto` (แก้บั๊ก `2xl:justify-center` ดันปุ่มหลุดขอบซ้ายบนจอ `1920px` + ย้ายปุ่ม Undo/Redo มือถือมาแถว 2 ติดมุมกล้องให้เห็นทันที) และจัดระยะแถบเครื่องมือ `TopBar` ให้ครบ 5 มุมกล้องโดยไม่เลื่อนซ้าย-ขวาที่ `1920px` (`overflowPx = 0`)
      - อัปเกรดคีย์ลัดใน `App.jsx` ให้ตรวจ `event.code` (`KeyZ/KeyY/KeyD/KeyA/KeyS/KeyG/KeyR/KeyF`) คู่กับ `event.key` ทำให้ `Ctrl+Z`, `Ctrl+Shift+Z`, `Ctrl+Y`, `Ctrl+D`, `Ctrl+A`, `Ctrl+S` ใช้งานได้สมบูรณ์ทั้งตอนเปิดภาษาไทย (`ผ`/`ั`) และอังกฤษ พร้อมแก้ `isTextInputElement` ไม่ให้สไลเดอร์ (`type="range"`) หรือจานสี (`type="color"`) ขวาง `Ctrl+Z`
  23. **อัปเกรดระบบส่งออกวิดีโอเป็น Offline Frame-Accurate WebCodecs MP4 (1080p @ 60fps คมชัดระดับ High Profile ไม่แตกและไม่ดรอปเฟรม — `videoExporter.js`, `VideoStudioOverlay.jsx`, `package.json`):**
      - ติดตั้ง `mp4-muxer` และอัปเกรด [`videoExporter.js`](file:///D:/WebappDreame/Flower2U/studio3d/src/engine/videoExporter.js) ใช้ **WebCodecs (`VideoEncoder` + `AudioEncoder`) เรนเดอร์ทีละเฟรมแบบ Offline Constant-Framerate** ด้วย **H.264 High Profile (`avc1.640032` / `avc1.64002A`)** แทน Baseline L3.0 (`avc1.42E01E`) เดิม พร้อมบิตเรตสูง **24 Mbps (`1080p60`) / 16 Mbps (`1080p30`) / 14 Mbps (`720p60`)**, zero-copy GPU `VideoFrame`, และ `OfflineAudioContext` + AAC Stereo 48kHz (พร้อมอัปเกรด `MediaRecorder` fallback เป็น High Profile เช่นเดียวกัน)
      - เพิ่มตัวเลือก **`30fps` / `60fps`** (ค่าเริ่มต้น **`60fps`**) ใน [`VideoStudioOverlay.jsx`](file:///D:/WebappDreame/Flower2U/studio3d/src/components/ui/VideoStudioOverlay.jsx) แสดงเลขเฟรมขณะเรนเดอร์และขนาดไฟล์ MB ในหน้าพรีวิว
  24. **เปิดระบบแปะรูปและพิมพ์ข้อความบน `ผนังโค้ง` (`wall_curve`) ครบทั้งด้านหน้าโค้งและพิมพ์ 2 ด้าน (`PrimitiveMesh.jsx`, `RightInspectorPanel.jsx`):** ปลดเงื่อนไขที่เคยปิด `wall_curve` ออก, สร้างผิวจอโค้ง `frontFaceGeo` / `backFaceGeo` แบบ Arc-UV แม่นยำ (ไม่กลับด้าน ไม่ซ้อนกะพริบ คมชัด 1536px) รองรับทั้งโหมด `เต็มแผ่นโค้ง (ชนขอบ)` (ค่าเริ่มต้นเมื่ออัปโหลดรูป), `แปะกลางแผ่น (ย่อ-ขยาย)`, พิมพ์ข้อความทับ และสวิตช์ `แสดงรูป/ข้อความทั้ง 2 ด้าน (หน้า-หลัง)`
  25. **แก้ปัญหาวิดีโอ MP4 กระตุก/ภาพแตกในคลิปยาว และบังคับมาตรฐาน 60fps Level 4.2 แท้เต็มบิตเรต (`StudioCanvas.jsx`, `VideoStudioOverlay.jsx`, `videoExporter.js`, `videoExporter.test.mjs`):**
      - **สาเหตุจริงที่พิสูจน์ได้บน Chromium**: (1) ลูป R3F `frameloop="always"` และ `OrbitControls` damping ยังแอบเรนเดอร์แทรกทุกจังหวะ `yieldControl` ระหว่างส่งออกวิดีโอ, (2) การส่ง `gl.domElement` เข้า `new VideoFrame(gl.domElement)` โดยตรงทำให้เกิด GPU backbuffer read-after-write race, (3) ตัวเข้ารหัสการ์ดจอ Windows MediaFoundation (`prefer-hardware`) เมินค่าบิตเรต 20 Mbps บนคลิปยาว (บีบลงเหลือ 1–5 Mbps) และแปะหัวไฟล์เป็น `avcC level_idc = 40` (Level 4.0 = 1080p30), และ (4) ไฟล์ที่มีเพลงประกอบเดิมเขียนก้อนเสียงทั้งหมดต่อท้ายก้อนวิดีโอโดยไม่สลับแทรก
      - **วิธีแก้**: ส่ง `setFrameloop` ผ่าน `exportBridgeRef` เพื่อพัก R3F (`setFrameloop('never')`) + ปิด `controls.enableDamping` ระหว่างส่งออกและขณะเปิดดูวิดีโอใน Result Modal (คืนค่า `'always'` ใน `finally`/cleanup), คัดลอกเฟรม WebGL ลง 2D snapshot canvas (`compCtx.drawImage`) ก่อนสร้าง `VideoFrame`, เพิ่ม `WEBCODECS_HW_MODES` (`['prefer-software', 'no-preference', 'prefer-hardware']`) + `collectWebCodecsVideoConfigs` ลองทุกคอนฟิก WebCodecs ก่อนตกไป `MediaRecorder`, ถ่วงจังหวะ `onProgress`, และเข้ารหัสเสียง AAC ล่วงหน้าเพื่อสลับแทรกคู่กับก้อนวิดีโอทีละช่วงเวลา (`muxer.addAudioChunkRaw`)
      - **ผลพิสูจน์บน Chrome จริง**: ทดสอบคลิปยาว **27.5 วินาที (`cinematic_showcase`, `1920×1080 @ 60fps`)** ได้ **`avcC.level = 42` (`640c2a` — H.264 High Profile Level 4.2 แท้)**, เฟรมครบ **`1650/1650` (`droppedFrames: 0`, `maxDeltaMs: 16.67`, `stts: 1650 × delta 1`)**, บิตเรตช่วงแพนนิ่งที่ **`19.7–20.2 Mbps`** (เฉลี่ย `15.99 Mbps`), PSNR ระดับ Native Crop **`36.8–48.9 dB`**, พรีวิวใน Modal เล่น 60fps นิ่ง, ไฟล์ที่มีเพลงประกอบยืนยัน **`audioInterleaved: true`** (`videoError: null`), และกลับมาหมุนฉาก 3D ต่อได้ปกติ (`postExportCanvasResumed: true`)
- **ผลการตรวจสอบจริง**: Unit Tests **59/59 PASS** (รวม [`videoExporter.test.mjs`](file:///D:/WebappDreame/Flower2U/studio3d/tests/videoExporter.test.mjs) 3/3), `Flower2U` Root Build **PASS**, `studio3d` Build **PASS** (ครบทั้ง `dist/index.html` และ `dist/studio-3d-app/index.html`), Console Errors = `0`
- **ก้าวถัดไป**: ปรับ Phase 1–3 ตามฟีดแบ็กเพิ่มเติมจนพอใจ แล้วจึงเริ่ม **Phase 4 → Phase 6** ตาม [`แผน Studio 3D.md`](file:///D:/WebappDreame/Flower2U/%E0%B9%81%E0%B8%9C%E0%B8%99%20Studio%203D.md)

### [2026-12-04 - ยกเครื่อง UI/UX, Design System, Accessibility (Lighthouse 61 → 100), Route Code-Splitting (-64.5% Boot JS) และอัปเดตเครื่องมือ Impeccable v4.13.2 + modern-web-guidance v1.0.3]
- **1. อัปเดตเครื่องมือ & การตั้งค่า (`Impeccable` + `modern-web-guidance`)**:
  - อัปเดต `impeccable` เป็น **v4.13.2** (engine `v0.1.36`), ตั้งค่า [`.impeccable/config.json`](file:///D:/WebappDreame/Flower2U/.impeccable/config.json) เป็น `{"buildPath": "code"}` (`impeccable doctor` ผ่านไม่มี drift), และอัปเดตปลั๊กอิน `modern-web-guidance` เป็น **v1.0.3 (`2026_11_26-0b45137d`)**
- **2. Core Theme, Typography ไทย, CSS Layering & Bundle Code-Splitting (`-64.5% Initial JS`)**:
  - [`index.html`](file:///D:/WebappDreame/Flower2U/index.html): เปลี่ยน `<html lang="th">`, ปลดล็อก pinch-zoom (`viewport-fit=cover`), เพิ่ม `<meta name="description">`, เปลี่ยน favicon หลักเป็น `/icon-192.png` แทน SVG `412 KB`, และโหลดฟอนต์คู่ `Inter + IBM Plex Sans Thai`
  - [`src/index.css`](file:///D:/WebappDreame/Flower2U/src/index.css): เพิ่ม Tailwind v4 `@theme` design tokens, ย้าย base resets + `:focus-visible` + themed `::selection`/`caret-color` เข้า `@layer base` (ลบ unlayered `.border-slate-*` ที่ทับ utilities), นิยาม `@utility pb-safe`, `.no-scrollbar`, `.cv-auto`, ลบ `filter: blur()` ออกจาก modal keyframes, เพิ่ม keyframes จริงให้ 114 `animate-in`/`animate-fadeIn`/`animate-scaleUp`, เพิ่ม `@media (prefers-reduced-motion: reduce)` แบบ crossfade, จำกัด `will-change` บน sidebar label เฉพาะตอนลาก/สไลด์, และปรับ `.done-item` เป็น `#64748b` (AA PASS); ลบไฟล์ร้าง `src/App.css`, `tailwind.config.js` และ `autoprefixer` ใน [`postcss.config.js`](file:///D:/WebappDreame/Flower2U/postcss.config.js)
  - [`src/constants/appConstants.js`](file:///D:/WebappDreame/Flower2U/src/constants/appConstants.js) & [`src/utils/themeManager.js`](file:///D:/WebappDreame/Flower2U/src/utils/themeManager.js): อัปเกรดสีธีมหลัก (`violet #7c3aed` `5.70:1`, `emerald #047857`, `amber #b45309`) + `systemStatusTypes` ให้ผ่าน WCAG AA, ผูก `--theme-on-main` และ `--theme-ink` เข้ากับคลาสธีม, แยกเฉด border ด้วย `color-mix(in oklab, ...)`, และแก้บั๊ก `.hover:border-*-300` ที่เคยทำทั้ง element ดรอป `opacity: 0.8`
  - [`vite.config.js`](file:///D:/WebappDreame/Flower2U/vite.config.js) & [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) & [`src/components/common/PersistentPage.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/PersistentPage.jsx): แยก `React.lazy` ครบ 20 หน้า/โมดอล + `<Suspense>` ใน `PersistentPage` + ลบ catch-all `'vendor'` chunk ทำให้ JS ที่โหลดตอนบูตลดจาก **3,354.6 KB → 1,189.9 KB (`-64.5%`)** และแยก Leaflet CSS (`15.61 KB`) ออกจากหน้าแรกได้สมบูรณ์
- **3. Design System Primitives, Bug Fixes & Rule #11/#14 Compliance**:
  - สร้างตัวกลางใหม่: [`src/utils/sanitizeUserError.js`](file:///D:/WebappDreame/Flower2U/src/utils/sanitizeUserError.js), [`src/hooks/useFocusTrap.js`](file:///D:/WebappDreame/Flower2U/src/hooks/useFocusTrap.js), [`src/hooks/useMediaQuery.js`](file:///D:/WebappDreame/Flower2U/src/hooks/useMediaQuery.js), [`src/components/common/ModalShell.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/ModalShell.jsx), [`src/components/common/FormField.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/FormField.jsx)
  - แก้บั๊กหลัก: [`Toast.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/Toast.jsx) (รองรับครบ 4 โทน + ref timer + pause on hover + ไม่ตัดคำ + `aria-live`), [`ModernDateTimePicker.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/ModernDateTimePicker.jsx) (แก้ `isToday` ผิดทุกเดือน + แยกคลาสวันเลือก + `<button>` + `Esc` + custom HH/MM แทน `<input type="time">`), [`VenueDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/VenueDetailModal.jsx) (แก้ Rules of Hooks crash ที่ L20), [`StockTable.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/StockTable.jsx) (แยกสีปุ่ม `เลือกแล้ว` vs `เบิกใช้`), [`Home.jsx`](file:///D:/WebappDreame/Flower2U/src/Home.jsx) (Hero Card ใช้ `--theme-logo-bg` + shimmer skeleton กันแวบ `฿0` + ยุบ lightbox ไปใช้ `<ImageViewer />`), [`LoginScreen.jsx`](file:///D:/WebappDreame/Flower2U/src/components/auth/LoginScreen.jsx) (`overflow-y-auto`, `htmlFor`/`autoComplete`, ปุ่มลูกตา `44×44px`, checkbox `accent-indigo-600`, ลบ `gradient-text`)
  - ปูพรม Accessibility, Thai Typography (`tabular-nums`, ลบ `uppercase tracking-wider`/`leading-none`, ขยาย `44×44px` & Safe-Area), ลด DOM ซ้ำ 2 เท่าด้วย `useMediaQuery` ใน 7 หน้าหลัก, แทน `handleScroll` `getBoundingClientRect` ใน `App.jsx` ด้วย `IntersectionObserver`, และล้างข้อความ `.sql`/`Supabase`/`IndexedDB`/`window.prompt` ออกครบ 100% (`Rule #11` & `Rule #14`) พร้อมอัปเดตเทสที่ตรงกันใน `inventoryImageUi.test.cjs`, `inventoryUi.test.cjs`, `productionUiSafety.test.cjs`
- **4. ผลการตรวจสอบจริง**:
  - `npm run build`: **PASS (`12.01s`, 0 errors)**; Initial JS ลด **64.5%** (`3,354.6 KB → 1,189.9 KB`)
  - Lighthouse Mobile Snapshot (`Chrome DevTools MCP`): Accessibility พุ่งจาก **61/100 → 100/100**, Best Practices **100/100**, SEO **60 → 80**, Console Issues **0**
  - ชุดทดสอบที่เกี่ยวข้องผ่านครบ: `inventoryTheme` (2/2), `inventoryUi` (17/17), `inventoryImageUi` (2/2), `inventoryComponents` (9/9), `productionUiSafety` (18/18), `passwordResetSystem` (12/12), `projectChecklistSystem` (6/6), `realtimePermissionsSync` (4/4), `helperPayroll` (5/5), `rolePermissions` (7/7), `qrLabelPrint` (3/3); `impeccable detect` ลดจาก 71 → 53 (`0` bounce-easing / overused-font / gradient-text)
- **5. ย่อขนาด Mobile Header & Bottom Nav สไตล์ Facebook + ซ่อน/แสดงอัตโนมัติตามจังหวะเลื่อนจอ (Facebook / IG / YouTube GPU Ultra-Smooth)**:
  - สร้าง [`src/hooks/useMobileScrollChrome.js`](file:///D:/WebappDreame/Flower2U/src/hooks/useMobileScrollChrome.js) (`createScrollChromeTracker` + `useMobileScrollChrome`, 0 React re-render ระหว่างเลื่อนจอ, คลุมทั้ง `window` และ inner vertical scrollers ผ่าน `WeakMap`, กัน iOS rubber-band overscroll bounce, ล็อกไม่ซ่อนตอนกางเมนู/ค้นหา/เปิดโมดอล/โฟกัสคีย์บอร์ด) + ชุดทดสอบ [`tests/mobileScrollChrome.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/mobileScrollChrome.test.cjs) (`7/7` ผ่าน)
  - ปรับความสูงบนมือถือ (`< md`) ใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) และ [`src/components/common/HeaderFilterPortal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/HeaderFilterPortal.jsx): Header ย่อจาก `72–76px` → **`49px`** (ปุ่ม `36–40px`), Bottom Nav ย่อให้กะทัดรัด (คงขอบบนมน `rounded-t-3xl` ทั้งตอนพับและตอนลากกางลิ้นชัก, ขีดจับ `w-10 h-[5px]` สไตล์ IG bottom sheet, ไอคอน `22px`, ปุ่ม `+` `36px`, อวาตาร์ `24px`) และปรับ `<main>` bottom clearance เป็น `60px` + safe-area
  - เพิ่ม GPU compositor transition ใน [`src/index.css`](file:///D:/WebappDreame/Flower2U/src/index.css) (`transform: translate3d(...)`, ซ่อน `320ms cubic-bezier(0.22, 1, 0.36, 1)`, โผล่ `360ms cubic-bezier(0.16, 1, 0.3, 1)`, รองรับ `prefers-reduced-motion: reduce`, ล็อกเฉพาะ `< 768px`)
  - ตรวจสอบจริงครบ: ชุดทดสอบ **66/66 ผ่าน** + `HeaderFilterPortal` ผ่าน, `npm run build` ผ่าน (`11.33s`), และจำลอง iPhone `390×844` บน Chrome DevTools MCP วัดความสูงจริง `49px / 54px` + ยืนยันเลื่อนลงซ่อน (`-53px / +58px`, `opacity: 0`, `pointer-events: none`) และเลื่อนขึ้นโผล่ (`0px`, `opacity: 1`) สมบูรณ์
  - **แก้บั๊กเลื่อนจอข้างหลังได้ตอนกางลิ้นชัก Mobile Bottom Nav**: เพิ่ม `mobile-nav-scroll-lock` (`overflow: hidden; overscroll-behavior: none; touch-action: none` + `#main-scroll-container { pointer-events: none }`) พร้อม `touchmove`/`wheel` passive-false guard บน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) & [`src/index.css`](file:///D:/WebappDreame/Flower2U/src/index.css), ใส่ `touch-none overscroll-none` บนทั้ง `#mobile-bottom-nav` และ Backdrop (รวมทั้ง Backdrop ของเมนูโปรไฟล์มือถือ) และรองรับการลากลงจาก Backdrop เพื่อพับเก็บได้ทันทีโดยไม่โดนเบราว์เซอร์แย่ง gesture (`27/27` เทสผ่าน, `npm run build` ผ่าน `13.49s`)
- **6. มาตรฐานสัดส่วน Modal & Footer ปุ่มกดทั้งระบบ (35 ไฟล์ / 50+ Modals & Drawers)**:
  - **ต้นเหตุที่ตรวจพบ**: ปุ่มข้างกันสูงไม่เท่ากัน (เช่น Project Modal ปุ่ม `ลบ` `text-sm` สูง `50px` ไม่มีขอบ แต่ `แก้ไข` inherit `16px` สูง `54px` มีขอบ, `Quotations` ผสม 4 ขนาด/มุม/ความสูง, `SuspendStaff` & `VenueDetail` & `HelperPayroll` ตัดขึ้น 2 บรรทัดบนมือถือ 375px จนสูงต่างกัน `40px` vs `56–64px`), มุมปุ่ม `rounded-2xl` ใหญ่กว่ามุมการ์ด `rounded-xl`, `.safe-area-bottom-modal` ทับ `sm:py-6`, ฟอร์ม `StaffAttendanceTab` / `HelperPayrollView` / `ProductionHubView` / `PersonPicker` / `GameBackpackGrid` ขาด `max-h` หรือฝัง footer ไว้ใน `<form>` ที่เลื่อนหาย, และปุ่ม `ยกเลิก` ใน Inventory ลืม `bg-white` บนพื้น `bg-slate-50/60`
  - **มาตรฐานเดียวกันทุก Modal**: Card `rounded-2xl sm:rounded-3xl` + `max-h-[90–92dvh] flex flex-col overflow-hidden`, Pinned Footer `px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-100 bg-white shrink-0` (รวม `safe-area-inset-bottom` เฉพาะ Modal/Sheet ที่ชิดขอบล่างมือถือ), ปุ่มทุกตัว `h-11` (`44px` เป๊ะ `heightDelta = 0px`) `rounded-xl text-sm font-bold whitespace-nowrap border` + ไอคอน `w-4 h-4 shrink-0`, มือถือจัดสัดส่วนสมดุล (`flex-1 sm:flex-none` + ป้ายสั้นกันตัดบรรทัดที่ `375px`), เดสก์ท็อปจัดกลุ่ม `ยกเลิก + บันทึก` ชิดขวา (`sm:justify-end`) แยกปุ่มลบไว้ซ้าย, และแปลง `.safe-area-bottom` / `.safe-area-bottom-modal` ใน [`src/index.css`](file:///D:/WebappDreame/Flower2U/src/index.css) เป็น `@utility`
  - **ผลตรวจสอบ**: `npm run build` ผ่าน (`11.41s`, 0 errors), ชุดเทสรวม **97/97 ผ่าน** (`inventoryUi`, `inventoryComponents`, `inventoryImageUi`, `inventoryTheme`, `productionUiSafety`, `qrLabelPrint`, `HeaderFilterPortal`, `projectChecklistSystem`, `passwordResetSystem`, `mobileScrollChrome`, `helperPayroll`, `rolePermissions`, `realtimePermissionsSync`), และวัดกล่องจริงผ่าน Chrome DevTools MCP ที่ `375×812` & `1280×800` ยืนยันทุกปุ่มสูง `44px` (`heightDelta: 0px`), Footer `69px / 73px`, มุมการ์ด `16px / 24px` รับมุมปุ่ม `12px` และ `overflowX: false` ทุกเคส
- **7. ปรับสูตรเลือกสีตัวอักษรบนปุ่มธีมเป็น APCA Perceptual Contrast (`src/utils/themeManager.js`)**:
  - เปลี่ยน `getContrastYIQ` จากสูตร WCAG 2.1 เดิม (ที่จุดตัด `L ≈ 0.179` ต่ำเกินไปจนสีม่วงสด/พาสเทลกลางอย่าง `#8b5cf6`, `#a855f7`, `#c084fc`, `#f472b6` โดนสลับเป็นตัวอักษรดำ) มาใช้ **APCA perceptual contrast** (`lcDark > lcWhite ? '#0f172a' : '#ffffff'`) พร้อมขยาย CSS selector ให้ครอบคลุมปุ่ม gradient (`.bg-gradient-to-r.from-indigo-600.text-white`, `.bg-gradient-to-r.from-violet-600.text-white`, `.from-violet-600.to-purple-600.text-white`) ด้วย ทำให้โทนสด/พาสเทลกลางใช้ตัวอักษรขาวคมชัด ส่วนโทนสว่างจัด (เหลืองอ่อน ลาเวนเดอร์จาง ชมพูจาง ฟ้าอ่อน ขาว) สลับเป็นสีเข้ม `#0f172a` อัตโนมัติ (`inventoryTheme.test.cjs` ผ่าน 2/2)

### [2026-12-01 - ระบบคิดค่าจ้างทีมช่วยงาน & พาร์ทไทม์ครบวงจร (`HelperPayroll`) + บังคับใช้สิทธิ์บทบาทกำหนดเอง (`Action Permissions`) ทั้งระบบ]
- **1. ระบบคิดค่าจ้างทีมช่วยงาน & พาร์ทไทม์ (`Daily Wage + Per-Project Wage + Early Payout + Advance Carry-Over`)**:
  - **ฐานข้อมูล & IndexedDB (`Dexie v8/v9`)**: สร้าง [`database_scripts/add_employee_payroll_system.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_employee_payroll_system.sql) เพิ่ม `helper_staff_id`, `payout_status`, `settlement_id` บน `public.project_expenses` (อัปเดต `save_project_with_items` + Partial Index) และสร้างตาราง `public.employee_payroll` (`DAILY_WAGE`, `ADVANCE`, `SETTLEMENT`) พร้อม RLS ล็อกด้วย `fn_can_manage_cash`; อัปเดต [`src/services/db.js`](file:///D:/WebappDreame/Flower2U/src/services/db.js) เป็น `db.version(9)` และ [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js) (พร้อม Fallback อัตโนมัติกรณีคอลัมน์ยังไม่ถูก migrate)
  - **เครื่องยนต์คำนวณยอดทบอัตโนมัติ (Zero Double-Counting)**: สร้าง [`src/utils/helperPayrollMath.js`](file:///D:/WebappDreame/Flower2U/src/utils/helperPayrollMath.js) และ [`src/services/helperPayrollService.js`](file:///D:/WebappDreame/Flower2U/src/services/helperPayrollService.js) แยกต้นทุนงาน (`DAILY_WAGE` + `PROJECT_WAGE`) ออกจากรายการหักหนี้ค่าแรง (`ADVANCE` + `SETTLEMENT` + รายการที่ติ๊ก `จ่ายแล้ว` รายชิ้น) รองรับการยกยอดเบิกเกินติดลบข้ามเดือนอัตโนมัติ และตรวจจับวันที่มีทั้งเหมาวัน + รายโปรเจกต์ (`detectSameDayWageOverlap`)
  - **เชื่อมครบ 4 หน้าจอ**:
    1. **Modal โปรเจกต์ หมวด 3.3 ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx))**: ปุ่มลัด `+ ค่าจ้างคนช่วย`, Dropdown เลือกผู้รับค่าจ้าง, สลับ `⏳ รอรวมจ่ายสิ้นเดือน` ⇄ `✅ จ่ายงานนี้แล้ว` และป้ายเตือน `⚡ วันนี้มีลงค่าจ้างเหมาทั้งวันไว้แล้ว`
    2. **หน้าการเงิน ([`src/Finance.jsx`](file:///D:/WebappDreame/Flower2U/src/Finance.jsx) + [`src/components/finance/HelperPayrollView.jsx`](file:///D:/WebappDreame/Flower2U/src/components/finance/HelperPayrollView.jsx))**: เพิ่มแท็บ `ค่าจ้างทีมงาน` (กรองเดือน/ช่วงวันที่ด้วย `<ModernDateTimePicker />`, ลงรายวันหลายวันรวดเดียว, บันทึกเบิกล่วงหน้า, กดโอนเคลียร์ยอดสุทธิ, ก๊อปสรุปส่ง LINE) และรวมเฉพาะ `DAILY_WAGE` เข้า `รายจ่ายจริง` & หัก `กำไรสุทธิ` ทั้งในหน้า `Finance.jsx` และ `Analytics.jsx` (ไม่เบิ้ลยอด `ADVANCE`/`SETTLEMENT`)
    3. **Modal ดูข้อมูลพนักงาน ([`src/Staff.jsx`](file:///D:/WebappDreame/Flower2U/src/Staff.jsx))**: อัปเกรดแสดงข้อมูลครบทุกหมวดเหมือนหน้าแก้ไข และเพิ่มหมวดที่ 5 `ประวัติงาน & สรุปค่าจ้าง (เรียงตามวันที่)` พร้อมตัวกรองวันที่และปุ่มลงรายวัน/เบิกงวด/เคลียร์ยอด (ซ่อนสนิทสำหรับผู้ไม่มีสิทธิ์การเงิน `viewerPerms.canManageCash`)
- **2. บังคับใช้สิทธิ์บทบาทกำหนดเอง (`Custom Roles` เช่น `dev`) & Action Permissions ครบทั้งระบบ**:
  - สร้างตัวกลาง [`src/utils/rolePermissions.js`](file:///D:/WebappDreame/Flower2U/src/utils/rolePermissions.js) + เชื่อม [`src/hooks/useWarehouseData.js`](file:///D:/WebappDreame/Flower2U/src/hooks/useWarehouseData.js), [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx), [`src/Quotations.jsx`](file:///D:/WebappDreame/Flower2U/src/Quotations.jsx), [`src/Inventory.jsx`](file:///D:/WebappDreame/Flower2U/src/Inventory.jsx), [`src/components/inventory/GameBackpackGrid.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/GameBackpackGrid.jsx) บังคับใช้ `can_delete_project`, `can_edit_pricing`, `can_borrow_tools`, `can_manage_users`, และสิทธิ์คลังธนบัตร (`canManageCash`) พร้อมสคริปต์ SQL [`database_scripts/fix_custom_role_cash_access.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/fix_custom_role_cash_access.sql) และ [`database_scripts/enforce_action_permissions.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/enforce_action_permissions.sql)
- **3. อัปเกรดระบบ ERP เบิกจ่ายค่าจ้าง + ลงเวลาเข้า-ออกงาน (`staff_attendance`) + ครอบคลุม React Hook Form & Zod ทุกฟอร์มหลัก**:
  - **SQL & Dexie (`v10`)**: สร้าง [`database_scripts/add_erp_payroll_and_attendance.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_erp_payroll_and_attendance.sql) เพิ่ม `default_daily_wage` บน `staff_users`, `voucher_no` & `slip_url` บน `employee_payroll`, และสร้างตาราง `staff_attendance` พร้อม RLS; อัปเกรด `db.version(10)` ใน [`src/services/db.js`](file:///D:/WebappDreame/Flower2U/src/services/db.js) และสร้าง [`src/services/attendanceService.js`](file:///D:/WebappDreame/Flower2U/src/services/attendanceService.js)
  - **ERP ใบเบิกจ่าย & พิมพ์ A4**: สร้าง [`src/components/finance/PayrollVoucherPrintSheet.jsx`](file:///D:/WebappDreame/Flower2U/src/components/finance/PayrollVoucherPrintSheet.jsx) และอัปเกรด [`src/components/finance/HelperPayrollView.jsx`](file:///D:/WebappDreame/Flower2U/src/components/finance/HelperPayrollView.jsx) รองรับติ๊กเลือกหลายงาน/หลายวันออกใบเบิกจ่ายเป็นงวด, เลขที่ใบสำคัญจ่ายอัตโนมัติ (`PAY-YYMM-001`), อัปโหลดสลิปโอนเงินขึ้น Google Drive โฟลเดอร์ `slips`, Lightbox ดูสลิป, พิมพ์ใบสำคัญจ่าย A4, และดึงเรท `default_daily_wage` อัตโนมัติ
  - **ลงเวลาเข้า-ออกงานในหน้าพนักงาน**: สร้าง [`src/components/staff/StaffAttendanceTab.jsx`](file:///D:/WebappDreame/Flower2U/src/components/staff/StaffAttendanceTab.jsx) เพิ่มแท็บ `เวลาเข้า-ออกงาน` ใน [`src/Staff.jsx`](file:///D:/WebappDreame/Flower2U/src/Staff.jsx) (กดเข้า-ออก 1 คลิก, คำนวณชั่วโมง, ปุ่มลัด 1 คลิก `ส่งลงค่าจ้างรายวัน` ผูก `payroll_entry_id` กันซ้ำ) และเพิ่มช่อง `เรทค่าจ้างเหมาวัน (บาท/วัน)`
  - **React Hook Form + Zod ครบทุกฟอร์ม**: สร้าง [`src/schemas/payrollAndAttendanceSchema.js`](file:///D:/WebappDreame/Flower2U/src/schemas/payrollAndAttendanceSchema.js) และ [`src/schemas/miscFormsSchema.js`](file:///D:/WebappDreame/Flower2U/src/schemas/miscFormsSchema.js) พร้อมอัปเกรด 13 ฟอร์ม (`HelperPayrollView`, `StaffAttendanceTab`, `LoginScreen`, `ResetPasswordView`, `UserProfileModal`, `Settings`, `ItemFormModal`, `CategoryManageModal`, `AddAssetUnitModal`, `AddRecipientModal`, `StockAdjustModal`, `Quotations`, `Finance`) ให้ใช้ `useForm` + `zodResolver` และ `validatePayload` ก่อนส่งเข้า DB
  - **หน้าหลักพนักงานสไตล์แอปธนาคาร (`Home.jsx`)**: สร้าง [`src/Home.jsx`](file:///D:/WebappDreame/Flower2U/src/Home.jsx) ตั้งเป็นเมนูแรกและหน้าเริ่มต้นหลังล็อกอินใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) แสดงกระเป๋าเงินค่าจ้างส่วนตัวพร้อมปุ่มซ่อน/แสดงยอด, ปุ่มกดเข้า-ออกงานวันนี้ 1 คลิก, สเตตเมนต์แยกดูรายการรอรับเงิน/รับแล้ว และกดดูสลิปโอนเงินได้เอง พร้อมสคริปต์ SQL สิทธิ์อ่านเฉพาะของตัวเอง [`database_scripts/add_staff_home_self_read_rls.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_staff_home_self_read_rls.sql)
- **ผลการตรวจสอบ**: ชุดทดสอบ `helperPayroll.test.mjs` (`5/5`), `rolePermissions.test.mjs` (`7/7`), `inventoryUi.test.cjs` (`18/18`), `projectChecklistSystem.test.cjs` (`8/8`) ผ่านครบ **38/38** และ `npm run build` ผ่านสำเร็จ (`0 errors`)

### [2026-11-30 - ระบบเช็กลิสต์เตรียมงานอัจฉริยะ (`Checklists`) + Modal 2 โหมด + Sub-Checklist แม่-ลูก + IndexedDB v7 + สแกนยืม-คืนเครื่องมือ]
- **ฐานข้อมูล Supabase (0 ตารางใหม่ — Compact v2) & IndexedDB (`Dexie v7`)**:
  - สร้างสคริปต์รันครั้งเดียว [`database_scripts/add_project_checklist_system.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_project_checklist_system.sql) ต่อยอดบน `inventory_documents` (`doc_type = 'CHECKLIST'`) + `inventory_document_lines` (`line_type = 'CHECKLIST'`, ใช้ `source_line_id` ผูกหัวข้อหลัก-รายการย่อย), เพิ่ม Partial Indexes 2 ตัว, `fn_can_access_checklist`, อัปเกรด `fn_can_access_inventory` + `roles.allowed_pages`, และสร้าง 6 SECURITY DEFINER RPCs (`checklist_list_documents`, `checklist_get_project_import_preview`, `checklist_get_document_detail` พร้อม Auto-Sync ยอดรวมใบตามชนิดธนบัตร `SUM(quantity)` เมื่อโปรเจกต์ลงเงินซัพพอร์ตเพิ่มทีหลัง, `checklist_save_document`, `checklist_toggle_ready` แบบ 2-way Cascade แม่-ลูก, `checklist_delete_document`) โดยตัดฟิลด์รายได้-ต้นทุน-กำไรสุทธิออก 100%
  - อัปเกรด [`src/services/db.js`](file:///D:/WebappDreame/Flower2U/src/services/db.js) เป็น `db.version(7)` (`checklist_documents` PK `id` รองรับทั้งผูกโปรเจกต์และลิสต์ทั่วไป `project_id = null`, และอัปเกรดดัชนี `project_checklist_items` รองรับ `document_id`, `parent_id`, `[document_id+section]`) พร้อมสร้าง [`src/services/checklistService.js`](file:///D:/WebappDreame/Flower2U/src/services/checklistService.js) (Local-First 0ms + Ghost-Row Purge + Optimistic 2-Way Toggle Rollback + กล้องสแกนยืมรองรับทั้ง `PRODUCTION_ISSUE` และ `FIELD_ISSUE`)
- **UI, สิทธิ์การใช้งาน & คลังพัสดุ**:
  - สร้าง [`src/Checklists.jsx`](file:///D:/WebappDreame/Flower2U/src/Checklists.jsx) (แสดงเฉพาะลิสต์ที่สร้างเอง พร้อมปุ่ม `+ เพิ่มลิสรายการ`), [`src/components/modals/ProjectChecklistModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/ProjectChecklistModal.jsx) (แถบสลับด้านบน `เตรียมชิ้นงาน & ธนบัตร | เครื่องมือ / อุปกรณ์`, เปิดมาเป็นโหมดดูที่กดติ๊กถูก `✓` เข้า-ออกได้ทันที, ปุ่มขวาล่างปุ่มเดียวสลับ `แก้ไข ⇄ บันทึก`, Dropdown เลือกโปรเจกต์ไม่บังคับ, แตกย่อย Sub-item ได้ทั้งรายการธรรมดาและธนบัตร, ปุ่ม `+ เพิ่มรายการ` ปุ่มเดียวเลือกเพิ่มเอง/ดึงชิ้นงาน/ดึงธนบัตรบนโปรเจกต์), [`src/components/checklists/ChecklistPhotoPickerModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/checklists/ChecklistPhotoPickerModal.jsx) (เลือกจากอัลบั้มโปรเจกต์ใน 1 คลิก หรืออัปโหลดแยกเฉพาะเช็กลิสต์), และ [`src/components/checklists/ChecklistPrintSheet.jsx`](file:///D:/WebappDreame/Flower2U/src/components/checklists/ChecklistPrintSheet.jsx) (พิมพ์ใบเช็กของ A4)
  - อัปเดต [`src/Settings.jsx`](file:///D:/WebappDreame/Flower2U/src/Settings.jsx), [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js), [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) (ลงทะเบียนเมนู `Checklists`, โฟลเดอร์ Drive `'checklists'`, ปรับ `EXPAND_TARGET_H` ลิ้นชักเมนูมือถือแบบไดนามิกตามจำนวนแถวจริง), และอัปเกรด [`src/Inventory.jsx`](file:///D:/WebappDreame/Flower2U/src/Inventory.jsx) ให้ทั้งโหมด Game และ Classic สแกนซ้ำเครื่องมือที่ยืมอยู่เพื่อตัดคืนเข้าคลังอัตโนมัติพร้อมส่งสัญญาณ `CHECKLIST_UPDATED`
- **ผลการตรวจสอบ**:
  - [`tests/projectChecklistSql.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/projectChecklistSql.test.cjs) (`9/9` ผ่านบน PGlite), [`tests/projectChecklistSystem.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/projectChecklistSystem.test.cjs) (`6/6` ผ่าน), ชุดทดสอบทั้งโปรเจกต์ผ่านครบ, `npm run build` ผ่านสำเร็จ, และตรวจหน้าจอจริงใน Chromium (`chrome-devtools` MCP)
- **UX Polish รอบ 2 (Modal เช็กลิสต์เตรียมงาน + รหัสงานกำหนดเอง)**:
  - ย้ายปุ่มสแกน QR / Barcode ออกจากแบนเนอร์ใหญ่ในแท็บเครื่องมือ มาไว้เป็นปุ่มไอคอนมุมขวาบนข้าง `✕` (กดได้ทั้งโหมดดูและโหมดแก้ไข)
  - เพิ่มช่อง **รหัสงาน / เช็กลิสต์** (`doc_number`) ให้กรอก/แก้ไขได้ตอนสร้างและแก้ไขเช็กลิสต์ (ขึ้นค่าเริ่มต้น `CHK-YYMMDD-XXXX` ให้อัตโนมัติ พร้อมตรวจรหัสซ้ำใน `checklist_save_document` + แสดงในป้ายทั้งเดสก์ท็อปและมือถือใน [`src/Checklists.jsx`](file:///D:/WebappDreame/Flower2U/src/Checklists.jsx))
  - ปรับปุ่ม `+ เพิ่มรายการ` (และ `+ ธนบัตร`, `+ เพิ่มรายการเครื่องมือที่ต้องเตรียม`) เป็นการเพิ่มแถวแก้ไขในลิสต์ทันทีใน 1 คลิก พร้อม Auto-focus และกด `Enter` เพิ่มแถวถัดไปได้ต่อเนื่องแบบ Google Tasks / Apple Reminders
  - ล็อกความสูง Modal คงที่ (`sm:h-[86dvh] sm:max-h-[860px]`) และขยายความกว้างบนจอคอมเป็น `sm:max-w-5xl xl:max-w-6xl` (`1152x774` คงที่ 0px jump ทุกจังหวะเพิ่ม/ลดรายการหรือสลับแท็บ)

### [2026-11-26 - อัปเดตเมนูตามสิทธิ์บทบาทและตำแหน่งพนักงานแบบ Realtime ทันทีไม่ต้องรีเฟรช]
- **สาเหตุที่พบ**:
  1. `broadcastPermissionsUpdated` ใน [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js) ยิงสัญญาณเข้าช่อง `flower2u_global_sync` แต่ฝั่งรับ `subscribeToRolesRealtime` ฟังอยู่ที่ช่อง `realtime-roles-channel` ทำให้ข้ามเครื่องรับสัญญาณไม่ได้
  2. เมื่อเปลี่ยนตำแหน่ง/สิทธิ์พนักงานในหน้า `Staff.jsx` (`saveStaffSync`) ตาราง `staff_users` ส่ง `postgres_changes` ที่มีแค่ `role_id` (ไม่มีชื่อ `role`) และ `subscribeToStaffRealtime` ใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) ตรวจเฉพาะสถานะแบน ไม่ได้อัปเดต `userProfile.role` / `allowedPages` ของผู้ใช้ที่ล็อกอินอยู่
  3. `fetchSettings` ใน `App.jsx` อ่าน `nexus_profile` เฉพาะจาก `localStorage` ไม่ครอบคลุมกรณีล็อกอินผ่าน `sessionStorage`
- **สิ่งที่แก้ไข**:
  - [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js): เก็บ reference ช่องสัญญาณที่ subscribe อยู่ (`activeRolesChannel`, `activeStaffChannel`), แก้ `broadcastPermissionsUpdated` ให้ส่งตรงเข้า `realtime-roles-channel`, เพิ่ม `broadcastStaffUpdated` (แจ้งทั้งแท็บเดิม `f2u_staff_updated`, ข้ามแท็บ `STAFF_UPDATED`, และข้ามเครื่องผ่าน `realtime-staff-monitor`) และเรียกใน `saveStaffSync`, อัปเกรด `subscribeToStaffRealtime` ให้แปลง `role_id` → `roles` (`name`, `label`, `code`, `allowed_pages`) และรองรับ broadcast `STAFF_UPDATED`
  - [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx): เพิ่ม `applyRealtimeStaffProfile` อัปเดต `userProfile` + `localStorage`/`sessionStorage` ทันทีเมื่อได้รับ `STAFF_UPDATED`, `f2u_staff_updated`, หรือ `subscribeToStaffRealtime` (ทำให้ `allowedNavItems`, Sidebar, เมนูมือถือ และ Route Guard อัปเดตทันทีโดยไม่ต้องรีเฟรช), พร้อมแก้ `fetchSettings` ให้รองรับ `sessionStorage` ด้วย
  - เพิ่มชุดทดสอบ [`tests/realtimePermissionsSync.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/realtimePermissionsSync.test.cjs) (`4/4` ผ่าน) ร่วมกับ `syncService.test.cjs` (`48/48` ผ่าน, รวม `52/52`) และ `npm run build` ผ่านสำเร็จ

### [2026-11-24 - แก้ Modal ซ้อนใต้ Header/Sidebar ทั้งระบบ + ถอด `database_scripts/` และ Hardcoded APIs ออกจาก Git]
- **บังคับใช้สิทธิ์บทบาท (Role-Based Page Access) ครบทุกจุด**: แก้ `allowedNavItems` ใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) ให้รองรับ fallback จาก `userProfile.allowedPages`, แมป `'Venues'` ↔ `'Locations'`, เปรียบเทียบชื่อบทบาทแบบ case-insensitive, เพิ่ม Route Guard ดัก `handleSelectTab` และ redirect อัตโนมัติเมื่อ `activeTab` อยู่นอกสิทธิ์, กรองเมนูแถบล่างมือถือ + ลิ้นชักมือถือด้วย `allowedNavItems` ทั้งหมด (ลดโค้ดซ้ำ 123 บรรทัด), และแก้ [`src/Settings.jsx`](file:///D:/WebappDreame/Flower2U/src/Settings.jsx) ให้ตรวจ `upsertError` จาก Supabase แทนการข้ามเงียบๆ และรองรับการบันทึก `allowed_pages: []`
- **Auto-Sync Staff ↔ Supabase Auth ครบวงจร (เพิ่ม / แก้สิทธิ์ / ลบ)**: เพิ่ม [`database_scripts/add_staff_auth_provision_rpc.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_staff_auth_provision_rpc.sql) (`provision_staff_auth_user` RPC), [`database_scripts/fix_fn_is_admin_custom_roles.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/fix_fn_is_admin_custom_roles.sql) (รองรับบทบาทกำหนดเองที่ `can_manage_users = true` ใน `fn_is_admin`), [`database_scripts/add_staff_auth_delete_trigger.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_staff_auth_delete_trigger.sql) (ลบ `auth.users` เฉพาะบัญชีที่ผูก `OLD.auth_user_id` เมื่อลบพนักงานหน้าบ้าน โดยไม่แตะบัญชีเงียบ/Admin ฉุกเฉิน), และแก้ `saveStaffSync` / `deleteStaffSync` ใน [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js) + `<Controller name="role" />` ใน [`src/Staff.jsx`](file:///D:/WebappDreame/Flower2U/src/Staff.jsx) ไม่ให้กลืน Error จาก Supabase เงียบๆ
- **แก้ Modal ถูกขังใต้ Header/Sidebar ทั้งระบบ**: ย้าย `contain: layout style;` บน `#main-scroll-container` ใน [`src/index.css`](file:///D:/WebappDreame/Flower2U/src/index.css) ไปทำงานเฉพาะตอน `body.is-dragging-sidebar` / `body.is-sidebar-animating` (เพราะ `contain: layout` สร้าง containing block + stacking context ขัง `position: fixed` ทุก Modal ในทุกหน้าให้อยู่ใต้ `<header>` และ `<aside>`), พร้อมดัน `z-index` ของ Modal ที่ต่ำกว่า Mobile Bottom Nav (`z-[90]`) ใน [`src/Calendar.jsx`](file:///D:/WebappDreame/Flower2U/src/Calendar.jsx) (`z-[55]` → `z-[100]`), [`src/Inventory.jsx`](file:///D:/WebappDreame/Flower2U/src/Inventory.jsx) (`z-50` → `z-[110]`), และ [`src/components/inventory/GameBackpackGrid.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/GameBackpackGrid.jsx) (`z-50` → `z-[110]`)
- **ถอด `database_scripts/` ออกจาก Git & ลบ Hardcoded APIs**: ตรวจสอบ Git tracking และประวัติ commit ทั้งหมด ไม่พบ `service_role` / `sb_secret_` / `.env` / LINE/Telegram token หลุดขึ้น Git; ลบค่า fallback 3 ตัว (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_GOOGLE_APPS_SCRIPT_URL`) ออกจาก 6 ไฟล์; เพิ่ม `database_scripts/` ใน `.gitignore` และรัน `git rm -r --cached database_scripts` (คงไฟล์ในเครื่องครบ 23 ไฟล์)

### [2026-11-24 - Zero-Knowledge Staff Password Reset Link + QR System (`?reset_token=rst_...`), Anping Sidebar Engine (`80px` <-> `256px`), Cross-Device Sync & Zero-Egress Hardening]
- **1. Zero-Knowledge Staff Password Reset Link + QR System (`?reset_token=rst_...`) & Consolidated SQL Script**:
  - เพิ่มสคริปต์ฐานข้อมูล [`database_scripts/add_password_reset_system.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_password_reset_system.sql) และสคริปต์รันจบในครั้งเดียว [`database_scripts/run_all_updates_once.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/run_all_updates_once.sql) (`public.staff_password_resets` เก็บเฉพาะ SHA-256 `token_hash`, อายุลิงก์ 15 นาที TTL, ฟังก์ชันใช้ได้ครั้งเดียวแบบ atomic `consume_staff_reset_token`, ซิงก์รหัสผ่าน bcrypt ไปยัง `auth.users`, และรวมการอัปเดตโครงสร้างตารางล่าสุดครบในไฟล์เดียว) คู่กับฟังก์ชัน `createStaffResetTokenSync` / `validateStaffResetTokenSync` / `consumeStaffResetTokenSync` ใน [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js) (พร้อมระบบสำรอง SHA-256 ฝั่งเครื่องเมื่อเจอ `PGRST202`) และชุดทดสอบ [`tests/passwordResetSystem.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/passwordResetSystem.test.cjs)
  - สร้าง [`src/components/modals/PasswordResetLinkModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/PasswordResetLinkModal.jsx) (แสดง QR Code + ป้ายแจ้งหมดอายุ 15 นาที + ปุ่มคัดลอกลิงก์ + ปุ่มเปิดในแท็บใหม่) และหน้าสาธารณะแยกอิสระ [`src/components/auth/ResetPasswordView.jsx`](file:///D:/WebappDreame/Flower2U/src/components/auth/ResetPasswordView.jsx) (โลโก้ร้าน, ข้อมูลสรุปพนักงาน, นาฬิกานับถอยหลังสด `MM:SS`, รายการตรวจสอบเงื่อนไขรหัสผ่าน 2 ข้อ) เชื่อมกับพารามิเตอร์ `/?reset_token=` ใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx)
  - ถอดการแสดงและส่งต่อรหัสผ่านแบบข้อความดิบ (plaintext password) ออกจาก [`src/Staff.jsx`](file:///D:/WebappDreame/Flower2U/src/Staff.jsx) และ [`src/components/modals/UserProfileModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/UserProfileModal.jsx) (`loadStaffLocalFirst` / `saveStaffSync` แบบ zero-leakage), ถอดปุ่มด่วนรูปโล่ (`Shield`) และกุญแจ (`Key`) ออกจากแถวตารางและการ์ดพนักงานใน `Staff.jsx` (คงไว้เฉพาะภายใน Modal รายละเอียด/แก้ไขพนักงานเท่านั้น), ลบกล่องคำอธิบายสิทธิ์ภายใน (`💡 สิทธิ์ของตำแหน่ง...`) ออกจาก `Staff.jsx`, และเปลี่ยนช่องวาง URL รูปโปรไฟล์พนักงานเป็นการกดอัปโหลดไฟล์จากเครื่องขึ้นโฟลเดอร์ Google Drive `'profiles'` โดยตรง
- **2. Smooth 60–120fps Mouse & Touch Drag Sidebar ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx))**:
  - ถอดปุ่มสลับแถบข้าง `[◧]` (`PanelLeft`) บนแถบหัวด้านบนออก และเปลี่ยนมาใช้ระบบลาก/ปัดขอบและรางแถบข้างด้วย `PointerEvent` ชุดเดียวทั้งเมาส์และนิ้วสัมผัส พร้อมแรงดีดเข้าล็อกตามความเร็วและจุดกึ่งกลาง (`80px` <-> `288px`), ตรึงแกนไอคอนคงที่ที่ `x = 40px` ร่วมกับ `shrink-0` และ `whitespace-nowrap` เพื่อไม่ให้ข้อความตัดบรรทัดกระตุกระหว่างยืด-หด
- **3. Strict Clean Production UI Policy ([`GEMINI.md`](file:///D:/WebappDreame/Flower2U/GEMINI.md) Rule #14)**:
  - เพิ่มกฎเหล็กข้อที่ 14 ห้ามแสดงข้อความแจ้งเตือนเชิงเทคนิคหรือคำสั่งสำหรับนักพัฒนาบนหน้าเว็บ/แอปหรือใน Toast เด็ดขาด (เช่น `"กรุณารันสคริปต์ .sql บน Supabase"`, `"โหมดสำรองในเครื่อง"`, `"Zero-Egress"`, ชื่อไฟล์โค้ด/ตาราง DB) หากมีขั้นตอนที่ต้องรัน SQL หรือตั้งค่า Infrastructure ให้แจ้งเฉพาะในข้อความสรุปส่งงานในแชตเท่านั้น
- **4. Anping Sidebar Engine + Deterministic Rapid-Slide Fix (MCP Stress-Tested)**:
  - พอร์ตเครื่องยนต์สไลด์ `.sidebar-text-label` RAF 60–120fps ของ `anping` (`80px` <-> `256px`), ถอดเคอร์เซอร์ลูกศรย่อ-ขยาย แถบสีตรงขอบ และเส้นคั่นใต้โลโก้ออก ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx), [`src/index.css`](file:///D:/WebappDreame/Flower2U/src/index.css))
  - แก้ปัญหาการชนกันระหว่างจังหวะดีดจบกลางทางกับแรงสะบัดตอนปล่อยนิ้ว/เมาส์, ตัด listener ซ้ำซ้อนของ pointer/touch, และป้องกันแอนิเมชันเก่าหรือ React VDOM เขียนทับค่าด้วยตัวนับลำดับ `sidebarOpIdRef` แบบ monotonic; ทดสอบรัวเร็วหลายจังหวะครบ 7 รูปแบบบน `chrome-devtools` MCP จริง (`0` อาการเด้งย้อนกลับ, `0` console errors)
- **5. Full Cross-Device IndexedDB Sync & Ghost-Row Elimination**:
  - แก้การสร้าง UUID (`crypto.randomUUID()`) และการโยน Error ใน `saveQuotationSync`, `saveMaterialRateSync`, `saveArtistSync`; แก้การกวาดล้างข้อมูลที่ถูกลบจนเป็นอาร์เรย์ว่าง (`[]`) ใน `loadQuotationsLocalFirst`, `loadMaterialRatesLocalFirst`, `fetchProjectDetailOnDemand`, และรายการข้อมูลหลักใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx); ถอดตัวสร้างข้อมูลจำลอง 40 แถว `qt-seed-*` ออกถาวร
  - เพิ่มการบันทึกสถานะ `is_voided` + ตรึง UUID รายการย่อยให้คงที่ (`save_project_with_items` + ดึงรายละเอียดก่อนแก้ไขสถานะใน [`src/Finance.jsx`](file:///D:/WebappDreame/Flower2U/src/Finance.jsx)), ปรับ `deleteProjectSync` ให้ลบฝั่งเซิร์ฟเวอร์สำเร็จก่อนเสมอ, เพิ่ม `allocateNextProjectCodeSync` (`allocate_next_project_code` RPC) ป้องกันรหัสโปรเจกต์ชนกันข้ามเครื่อง, ใช้ singleton `BroadcastChannel` ถาวร (`RECORD_DELETED` / `PERMISSIONS_UPDATED`), เพิ่ม `subscribeToRolesRealtime`, `subscribeToMasterDataRealtime` (`f2u-master-sync`), ซิงก์ตัวเลือก `shop_settings` สด, อัปเดต Realtime สดสำหรับ [`src/Staff.jsx`](file:///D:/WebappDreame/Flower2U/src/Staff.jsx) และคลังพัสดุ (`inventory_documents`), และผูกปุ่มล้างแคช IndexedDB จริงใน [`src/Settings.jsx`](file:///D:/WebappDreame/Flower2U/src/Settings.jsx)
  - รวม trigger (`record_generic_deletion`), `is_voided`, `allocate_next_project_code`, `REPLICA IDENTITY DEFAULT`, และการลงทะเบียน `supabase_realtime` ครบ 10 ตารางไว้ในสคริปต์รันครั้งเดียว [`database_scripts/run_all_updates_once.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/run_all_updates_once.sql)
- **6. Full-App Supabase Zero-Egress Hardening**:
  - บล็อกการเขียนภาพ `data:` / Base64 ลงฐานข้อมูลครบทุก service และ Modal อัปโหลด (`sanitizeRemoteImageUrl`), ถอด `primary_image_url` ออกจาก `PROJECT_LIST_COLUMNS`, เปลี่ยนหน้าก่อนล็อกอินและลิงก์สาธารณะ `?tracking=` / `?quotation=` ไปใช้ `loadPublicBrandingFromSupabase` / `fetchPublicProjectByToken` (ลบ fallback `.limit(350)` `select('*')` ทิ้ง), ลดความถี่ซิงก์เมื่อสลับกลับมาโฟกัสหน้าต่างเป็นทุก 5 นาที, โหลดสถิติสมุดรายชื่อและรายละเอียดหน้า [`src/Finance.jsx`](file:///D:/WebappDreame/Flower2U/src/Finance.jsx) โหมด `year` / `all` แบบเมื่อกดเปิดดู (lazy-load), ตัดเสียงสะท้อน Realtime จากการบันทึกของเครื่องตัวเอง (self-echo suppression), เพิ่มแคช 30 วินาทีใน `warehouseService`, และลดคอลัมน์ที่ดึงใน [`src/components/common/DbCombobox.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/DbCombobox.jsx)

### [2026-11-23 - Lead-Orchestrator & Gemini 4 Carbon Wave: Central `<StatusDropdown />` ทั้งระบบ + Mobile Header/CTA Redesign + Project/Staff Modal Redesign + Bug Audit 20 รายการ]
- **1. Strict Lead Orchestrator + Gemini 4 Carbon Only Policy ([`GEMINI.md`](file:///D:/WebappDreame/Flower2U/GEMINI.md) Rule #13)**:
  - Lead Agent ทำหน้าที่วางแผน กระจายงาน ตรวจทานโค้ด และรันชุดทดสอบเท่านั้น โดยมอบหมายการแก้ไฟล์ทั้งหมดให้ Subagent บน Gemini 4 (`Model: "inherit"`) และห้ามใช้ `flash` / `pro` / `flash_lite` (ซึ่งแมปไป Gemini 3) เด็ดขาด
- **2. Central `<StatusDropdown />` Rollout ทั้งแอป & Dynamic Payment Status**:
  - อัปเกรด [`src/components/common/StatusDropdown.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/StatusDropdown.jsx) (`createPortal`, `position: fixed` zero-flying, `zIndex: 300`, รองรับ `leftIcon` ทั้ง JSX element และ Component, ส่งต่อ `title`) และ [`src/components/common/DbCombobox.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/DbCombobox.jsx) (`zIndex: 300`) ขยายผลครบทั้งระบบ: `App.jsx`, `DateFilterControl.jsx`, `Settings.jsx`, `Finance.jsx`, `Quotations.jsx`, `Artists.jsx`, `Customers.jsx`, `Locations.jsx`, `Staff.jsx`, Modals และ 9 คอมโพเนนต์คลังพัสดุ (คง `<select>` ดั้งเดิมเฉพาะ 3 จุดที่ชุดทดสอบ DOM ล็อกไว้ใน `StockTable`, `IssueCartDrawer`, `QrLabelPrint`)
  - ใน Project Modal ตัดเหรียญออกจากตัวเลือกประเภทแบงค์ (เหลือเฉพาะธนบัตร `1000 / 500 / 100 / 50 / 20`), ผูกหมวดหมู่ `Quotation` กับ `projectCategories` และ `Expenses` กับ `expenseCategories`, พร้อมเพิ่มตั้งค่า `payment_statuses` แบบไดนามิกใน `Settings.jsx` + `syncService.js` (พร้อม Missing-Column Fallback) + `add_settings_columns.sql` + `Finance.jsx`
- **3. Mobile Header & Top-Right CTA Redesign ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx))**:
  - บนจอมือถือ (`< md`) ถอดปุ่ม `[☰]` Quick-Jump ซ้ายบนที่ซ้ำซ้อนกับเมนูแถบล่างออก และย้ายปุ่มค้นหา `[🔍]` มาไว้ Zone 1 (ซ้ายบน) เป็นเลย์เอาต์ `[🔍 ซ้าย] | [ชื่อหน้า กลาง] | [+ ขวา]`
  - ปุ่มสร้าง/เพิ่มมุมขวาบนทุกหน้าเปลี่ยนมาใช้ `theme-logo-bg` (เปลี่ยนสีตามธีมที่เลือกทั้ง Solid / Gradient / Custom) และปรับทรงเป็นสี่เหลี่ยมขอบมน (`rounded-xl`) แยกจากปุ่ม FAB วงกลม (`rounded-full`) ด้านล่างกลางชัดเจน
- **4. Project Modal & Staff Modal Redesign + KPI Card Filter Fix**:
  - ขยาย Project Modal เป็น `max-w-5xl` พร้อมปรับคอลัมน์ประเภทแบงค์เป็น `172px` (วันที่ `132px`, หมวดหมู่ `minmax(170px,1.25fr)`, ฟอนต์ `text-sm`, สูง `40px`)
  - ปรับโฉม Staff Modal (`max-w-4xl`), แก้การแสดงผล `StaffAvatar`, แก้บั๊กกดปุ่ม `แก้ไข` แล้วฟอร์ม auto-submit จากการ reuse ปุ่ม `<button>` เดิมในทุก Modal โหมดดูอย่างเดียว, และแก้ตัวกรอง KPI Card ให้แม่นยำ
- **5. Parallel Gemini 4 Carbon Bug Audit (#1 & #2) — แก้ครบทั้ง 20 รายการ**:
  - แก้ `leftIcon` ใน `Staff.jsx`, ปรับ `zIndex: 300` ของ Portal ใน `StatusDropdown` / `DbCombobox`, แก้ลำดับ Rules-of-Hooks ใน `VenueDirectoryModal`, แก้การอ่านค่าอีเวนต์ `birth_date` ใน `UserProfileModal`, แก้ `App.jsx` (toast ทับกัน / `setAssetLoans` / `setSearchQuery` / race condition ใน `fetchProjectDetailOnDemand` / ขอบเขตตัวกรอง KPI `total` / `onError` ของ popup โปรไฟล์), บังคับ flush `markClean()` ใน `useModalCloseGuard`, เพิ่ม `e.defaultPrevented` guard บนปุ่ม `Escape` ทุก Modal, รีเซ็ต draft ของ Modal คลังพัสดุ, ปรับมาตรฐานตัวกรอง `'cancelled'` และ CSV `_paymentStatus` ใน `Finance.jsx`, รักษาค่า `app_credentials` ใน `syncService.js`, และอัปเดตชุดทดสอบ [`tests/productionUiSafety.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/productionUiSafety.test.cjs) + [`tests/inventoryUi.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/inventoryUi.test.cjs)

### [2026-11-23 - ป้องกันการปิด Modal กรอกข้อมูลโดยไม่ตั้งใจ (Disable Backdrop Dismiss + Smart Dirty Close Guard ทุก Modal กรอกข้อมูลทั้งระบบ)]
- **ความต้องการ**: กดพื้นที่สีเทา (Backdrop) ของ Modal กรอกข้อมูลแล้วห้ามปิด ต้องกดปุ่ม `X` (หรือ `ยกเลิก` / `Esc`) เท่านั้น และจะขึ้น Modal ยืนยัน (`ยกเลิก` / `ตกลง`) เฉพาะเมื่อมีการกรอกหรือแก้ไขข้อมูลแล้ว (ถ้ายังไม่ได้กรอก/แก้ไข หรืออยู่ในโหมดดูอย่างเดียว ให้ปิดได้เลย) ขณะที่กดปุ่ม `บันทึก` ให้บันทึกและปิดตามปกติโดยไม่ถามยืนยันซ้ำ
- **สิ่งที่สร้างและแก้ไข**:
  - สร้าง Hook กลาง [`src/hooks/useModalCloseGuard.jsx`](file:///D:/WebappDreame/Flower2U/src/hooks/useModalCloseGuard.jsx) รองรับทั้ง `dirty` (จาก React Hook Form) และ `watch` snapshot เปรียบเทียบค่าเริ่มต้นตอนเปิด/ปลดล็อกแก้ไข + `markClean()` สำหรับกรณีโหลดรายละเอียดย้อนหลัง
  - นำ `useModalCloseGuard` ไปติดตั้งและถอด `onClick` ออกจากพื้นที่สีเทา (Backdrop) ครบทุก Modal กรอกข้อมูลทั้งระบบ (14 ไฟล์): แผนงาน ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx)), การเงิน ([`src/Finance.jsx`](file:///D:/WebappDreame/Flower2U/src/Finance.jsx)), ใบเสนอราคา & ราคากลาง ([`src/Quotations.jsx`](file:///D:/WebappDreame/Flower2U/src/Quotations.jsx)), ลูกค้า ([`src/Customers.jsx`](file:///D:/WebappDreame/Flower2U/src/Customers.jsx)), ศิลปิน ([`src/Artists.jsx`](file:///D:/WebappDreame/Flower2U/src/Artists.jsx)), สถานที่ & โกดัง ([`src/Locations.jsx`](file:///D:/WebappDreame/Flower2U/src/Locations.jsx)), พนักงาน ([`src/Staff.jsx`](file:///D:/WebappDreame/Flower2U/src/Staff.jsx)), เพิ่มบทบาทในตั้งค่า ([`src/Settings.jsx`](file:///D:/WebappDreame/Flower2U/src/Settings.jsx)), โปรไฟล์ผู้ใช้ ([`src/components/modals/UserProfileModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/UserProfileModal.jsx)), และ Modal คลังพัสดุทั้ง 5 ตัว (`ItemFormModal.jsx`, `StockAdjustModal.jsx`, `AddAssetUnitModal.jsx`, `AddRecipientModal.jsx`, `CategoryManageModal.jsx`)
  - เพิ่มชุดทดสอบอัตโนมัติ [`tests/modalCloseGuard.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/modalCloseGuard.test.cjs) ครอบคลุมทั้งกรณีไม่ได้กรอก/กรอกแล้ว/ลบกลับเป็นค่าเดิม/TDZ guard และอัปเดตตัวโหลดใน [`tests/inventoryUi.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/inventoryUi.test.cjs)
- **ผลการตรวจสอบ**: `modalCloseGuard.test.cjs` (`3/3`), `inventoryUi.test.cjs` (`17/17`), `searchComboboxAndModalLock.test.cjs` (`4/4`) ผ่านครบ **25/25 ข้อ** และ `npm run build` ผ่านสำเร็จ (`✓ built in 10.61s`)

### [2026-11-23 - แก้บั๊กบันทึกโฟลเดอร์ Google Drive (จัดเก็บไฟล์) ในหน้าตั้งค่าแล้วลิงก์หาย]
- **สาเหตุหลักที่พบ**:
  1. `saveSettingsToSupabase` ใน [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js) ไม่เคยเขียนคอลัมน์ `drive_folders` (JSONB) ลงตาราง `shop_settings` — เขียนเฉพาะ `reference_folder_id` / `assets_folder_id` / `slips_folder_id` (และข้ามเมื่อค่าว่าง) ทำให้โฟลเดอร์ `รูปสินค้าในคลัง` (`inventory`), โฟลเดอร์ที่เพิ่มเอง (`custom`), หรือค่าที่แก้ใหม่ถูกทับด้วยค่าเดิมใน `shop_settings.drive_folders` ทันทีที่มีการโหลดตั้งค่าใหม่
  2. `saveSettingsToSupabase` ไม่ได้ตรวจ `error` จากคำสั่ง `.update()` / `.insert()` จึงไม่แจ้งเตือนหากบันทึกไม่สำเร็จ และ `loadSettingsFromSupabase` ไม่ได้ตรวจ `shopRes.error` ทำให้ตอนอ่านพลาดจะคืนค่าเริ่มต้นว่างมาทับแคชในเครื่อง
  3. หากวางลิงก์ Google Drive เต็ม (เช่น `https://drive.google.com/drive/folders/...`) ระบบไม่ได้แยกเอาเฉพาะ Folder ID ให้อัตโนมัติ
- **สิ่งที่แก้ไข**:
  - เพิ่ม `extractGoogleDriveFolderId` และอัปเดต `saveSettingsToSupabase` / `loadSettingsFromSupabase` ใน [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js) ให้บันทึก `drive_folders` JSONB ครบทุกโฟลเดอร์ รวมถึงบันทึกตัวเลือกระบบทั้ง 4 ชุด (`project_categories`, `expense_categories`, `deal_statuses`, `transport_statuses`) ซิงก์คอลัมน์เดิมครบแม้ล้างค่าว่าง และโยน Error ทันทีเมื่อฐานข้อมูลปฏิเสธ
  - อัปเดต `saveSystemSettings` ใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) ให้ซิงก์ `driveFolderId` / `assetsDriveFolderId` ทันทีหลังบันทึก `drive_folders`
  - อัปเดตหมวด `โฟลเดอร์ Google Drive (จัดเก็บไฟล์)` ใน [`src/Settings.jsx`](file:///D:/WebappDreame/Flower2U/src/Settings.jsx) ให้รองรับการวางลิงก์เต็มหรือ Folder ID พร้อมแปลงอัตโนมัติตอน `onBlur` และตอนกดบันทึก, เพิ่ม Dropdown เลือกประเภทไฟล์ที่จะจัดเก็บในแต่ละแถวครบ 6 ช่องทาง (`reference`, `slips`, `inventory`, `profiles`, `artists`, `assets` + `custom`) และต่อเส้นทางอัปโหลดใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) (`getFolderIdByType`, รูปโปรไฟล์พนักงาน, โลโก้ร้าน, รูปศิลปิน พร้อม fallback ไป `assets`)
  - เพิ่มชุดทดสอบอัตโนมัติ 6 ข้อใน [`tests/syncService.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/syncService.test.cjs)
- **ผลการตรวจสอบ**: `npm test` / `tests/syncService.test.cjs` ผ่าน 100% (`fail 0`) และ `npm run build` ผ่านสำเร็จ

### [2026-11-16 - กะเช้า (Fix 5×5mm Micro QR Overlap + Fix 15×5mm Barcode Clipping & Ultra-Thin Bars + HTTPS Vite Dev Server + Filter Drawer Reset)]
- **สิ่งที่ปรับปรุงตามข้อกำหนดทั้ง 4 ส่วน**:
  1. **แก้ปัญหา QR จิ๋ว `5×5 มม.` (`micro_qr` `7×8.5 มม.`) พิมพ์ทับตัวเลขรหัส ([`src/utils/qrLabels.js`](file:///D:/WebappDreame/Flower2U/src/utils/qrLabels.js), [`src/components/inventory/QrLabelPrint.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/QrLabelPrint.jsx))**:
     - ต้นเหตุเกิดจาก Chromium บังคับ Minimum Font Size (`6–10px`) ทับค่า `font-size: 3.6pt` เดิมร่วมกับ `overflow: hidden` ใน Flexbox ทำให้ข้อความรหัสขยายตัวขึ้นไปทับมุมล่างของ QR
     - แก้โดยเรนเดอร์ `.label-code` ที่ `font-size: 10px` (เหนือเพดาน Min-Font ของเบราว์เซอร์) แล้วย่อด้วย `transform: scale(...)` ภายในกล่อง `.label-code-slot` (`flex: none`) พร้อมตั้ง `image-rendering: pixelated` บน `.qr-img` ได้ระยะห่างจริงใต้ภาพ `+1.2px` ไม่ทับและไม่ขาด
  2. **แก้ปัญหา Barcode จิ๋ว `15×5 มม.` ตัดครึ่งตัวอักษร + ปรับเส้นบาร์โค้ดให้บางคมชัดและเลือกความบางได้ 3 ระดับ ([`src/utils/qrLabels.js`](file:///D:/WebappDreame/Flower2U/src/utils/qrLabels.js), [`src/components/inventory/QrLabelPrint.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/QrLabelPrint.jsx))**:
     - ปรับงบความสูงของ `micro_barcode` (`15×5 มม.`) ให้แท่งบาร์โค้ดสูง `3.15 มม.` คู่กับช่องรหัส `.label-code-slot` สูง `1.12 มม.` ทำให้รหัส `ITEM0001` แสดงเต็มตัว 100% ไม่แหว่งครึ่งบรรทัด
     - อัปเกรด `generateBarcodeSvgString` รวมโมดูลติดกันเป็น `<rect>` เดียว ถอด `shape-rendering="crispEdges"` ออกเพื่อให้พิมพ์เส้น Vector บางระดับ Sub-pixel พร้อมทำ Symmetrical Bar Width Reduction และเพิ่มตัวเลือกความบางเส้น 3 ระดับในหน้าพิมพ์ฉลาก (`บางพิเศษ` `0.067 มม.` / `เส้นบางคมชัด` ค่าเริ่มต้น `0.083 มม.` / `มาตรฐาน` `0.116 มม.`) ที่ยังถอดรหัส `CODE_128` ผ่าน ZXing ได้ 100%
  3. **เปิดโหมด HTTPS อัตโนมัติเมื่อรัน `npm run dev -- --host` เพื่อให้มือถือเปิดกล้องสแกนผ่าน Wi-Fi ได้ทันที ([`vite.config.js`](file:///D:/WebappDreame/Flower2U/vite.config.js), [`package.json`](file:///D:/WebappDreame/Flower2U/package.json))**:
     - ติดตั้ง `@vitejs/plugin-basic-ssl` และตั้งค่า `vite.config.js` ให้อ่าน IP ในวงแลนทุกการ์ดเครือข่าย (`os.networkInterfaces()`) สร้างใบรับรอง HTTPS อัตโนมัติ ทำให้ `window.isSecureContext === true` และ `navigator.mediaDevices.getUserMedia` ใช้งานบนมือถือผ่าน `https://<LAN-IP>:5174` ได้ทันที
  4. **ตัดแถบล่างของถาดตัวกรองออกทั้งหมด + เพิ่มปุ่ม `รีเซ็ตการกรอง` ([`src/components/common/HeaderFilterPortal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/HeaderFilterPortal.jsx))**:
     - ลบแถบล่าง (`เลือกเงื่อนไขเพื่อกรองข้อมูลในหน้านี้` และปุ่ม `เสร็จสิ้น`) ออกจาก `#app-header-filter-drawer` ทั้งแถบ และเพิ่มปุ่ม **`รีเซ็ตการกรอง`** ไว้ด้านในถาดตัวกรองโดยตรง
- **ผลการตรวจสอบ**:
  - `impeccable detect --json`: `[]` (`0` issues)
  - `npm test`: ผ่านครบ **215/215 ข้อ** (`fail 0`)
  - `npm run build`: ผ่านสำเร็จ (`✓ built`) และวัดพิกัด DOM จริงใน Chromium (`getBoundingClientRect`) บน HTTPS ยืนยัน `overlapsGraphic: false`, `clipsBottom: false`, `isSecureContext: true`

### [2026-11-16 - กะเช้ามืด (Mobile Magnifying Glass Deferred Filter + Universal Clear `[✕]` + View-Only Modal Lock + DB-Backed `<DbCombobox />`)]
- **สิ่งที่ปรับปรุงตามข้อกำหนดทั้ง 4 ส่วน**:
  1. **ซ่อนไอคอนตัวกรองบน AppBar มือถือ (`< lg`) จนกว่าจะกดแว่นขยาย `[🔍]` ([`src/components/common/HeaderFilterPortal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/HeaderFilterPortal.jsx), [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx))**:
     - เมื่อหน้านั้นมีช่องค้นหา (`hasSearch === true`) จะไม่เรนเดอร์ปุ่ม `[🎚️]` แยกบน `#app-header-filter-slot` ข้างแว่นขยาย เพื่อคืนพื้นที่บน AppBar ให้ปุ่มคำสั่งหลัก (เช่น หน้า `Quotations` บนมือถือโชว์ `[🔍]` + `[⚙️ ตั้งค่าราคากลางวัสดุ]` + `[⊞+ คำนวณราคา]` ครบในแถวเดียวโดยไม่ต้องพึ่งเมนู `⋯`)
     - ปุ่ม `[🔍]` แสดงจุด/ป้ายแจ้งเตือนจำนวนตัวกรองที่เปิดอยู่ และเมื่อกด `[🔍]` แถบค้นหาจะกางออกเป็น `[←] [🔍 พิมพ์ค้นหา ... ✕] [🎚️]` กด `[🎚️]` จึงเปิดถาดตัวกรองใต้ `<header>` (`#app-header-filter-drawer`)
  2. **เพิ่มปุ่ม `[✕]` ล้างข้อความในทุกช่องค้นหาทั่วทั้งระบบ (100% Coverage)**:
     - ติดตั้งปุ่ม `[✕]` (`type="button"`, `aria-label="ล้างคำค้นหา"`) พร้อมระยะ `pr-8` / `pr-9` / `pr-14` ไม่ให้ตัวหนังสือทับไอคอน ครบทุกช่องค้นหาใน `HeaderFilterPortal.jsx`, `DbCombobox.jsx`, `Quotations.jsx`, `VenueDirectoryModal.jsx`, `GameActionModal.jsx`, `AddAssetUnitModal.jsx`, `CustodyFlowView.jsx`, `HistoryAuditView.jsx` (ทั้ง 3 แท็บ), `StockTable.jsx`, `ProductionHubView.jsx`, `PersonPicker.jsx`, และ `QrLabelPrint.jsx`
  3. **ล็อก Modal รายการที่บันทึกไว้แล้วให้ดูได้อย่างเดียว (View-Only Lock) จนกว่าจะกดปุ่ม `แก้ไข`**:
     - ล็อกฟิลด์ทั้งหมดเมื่อเปิดรายการเดิมใน `App.jsx` (Project Modal), `Finance.jsx` (`isEditTxModalOpen`), `Quotations.jsx` (ใบคำนวณราคา + ราคากลางวัสดุ), `Locations.jsx` (สถานที่จัดส่ง + ศูนย์ต้นทาง), `Customers.jsx`, `Artists.jsx`, `Staff.jsx`, และ `UserProfileModal.jsx` จนกว่าจะกดปุ่ม **`แก้ไข`**
     - คงข้อยกเว้นตาม Logic เฉพาะของระบบไว้ครบถ้วน: Project Modal หมวด `3.2 รายการเสนอราคา` และ `3.3 รายจ่ายจริง` + ปุ่ม `บันทึกยอดเงิน` ยังกรอกต้นทุนหน้างานได้ทันทีโดยไม่ต้องปลดล็อกทั้งโปรเจกต์ และ `ItemFormModal` ของคลังที่เปิดผ่านปุ่ม `แก้ไข` ใน `GameActionModal` อยู่แล้ว
  4. **รื้อ `<datalist>` แบบเดิมออก 100% เปลี่ยนเป็น `<DbCombobox />` ค้นหาจากฐานข้อมูลจริง ([`src/components/common/DbCombobox.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/DbCombobox.jsx))**:
     - สร้าง `<DbCombobox />` ดึงข้อมูลจาก Local Cache (`Dexie` IndexedDB) + คิวรี Supabase แบบ Zero-Egress (ระบุคอลัมน์ชัดเจน `.limit(20)` ไร้ `SELECT *`) รองรับค้นหาชื่อ/คำย่อ/โซน, ป้ายโซน, คีย์บอร์ดลูกศร, ปุ่ม `[✕]`, และสถานะล็อก `disabled`
     - แทนที่ `<datalist>` เดิมทั้งหมดใน `App.jsx` (`สถานที่จัดส่ง (Venue)`, `ศิลปิน`, `ลูกค้า`, `ผู้รับ`, หมวดหมู่และพัสดุในหมวดการเงิน) และ `Finance.jsx` จนไม่เหลือ `<datalist>` ใน `src/` แม้แต่จุดเดียว
- **ผลการตรวจสอบ**:
  - `impeccable detect --json`: `[]` (`0` issues)
  - ชุดทดสอบอัตโนมัติ `npm test` (รวมชุดทดสอบใหม่ [`tests/searchComboboxAndModalLock.test.cjs`](file:///D:/WebappDreame/Flower2U/tests/searchComboboxAndModalLock.test.cjs)): ผ่านครบ **214/214 ข้อ** (`fail 0`)
  - `npm run build`: ผ่านสำเร็จ (`exit code 0`) และตรวจสอบหน้าจริงด้วย `chrome-devtools` ครบทั้ง Mobile (`375×812`), Tablet (`768×1024`), และ PC (`1440×900`) ไร้ Console Error

### [2026-11-16 - กะดึก (Full-Screen Mobile QR/Barcode Scanner UX + Unified 3-Zone AppBar & Icon-Only Filter)]
- **สิ่งที่ปรับปรุงตามข้อกำหนดล่าสุด**:
  1. **รื้อหน้าสแกน [`src/components/inventory/QrScanner.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/QrScanner.jsx) เป็น Full-Screen Mobile Scanner เต็มจอ 100% (`100dvh`) สไตล์แอปสแกนไทย**:
     - แสดงภาพกล้องสดเต็มขอบหน้าจอ (`fixed inset-0 h-[100dvh] w-full bg-zinc-950 object-cover`) พร้อมเปิดกล้องหลัง (`environment`) ทันทีที่กดปุ่มสแกนจาก AppBar (`autoStart={true}` ใน [`src/Inventory.jsx`](file:///D:/WebappDreame/Flower2U/src/Inventory.jsx)) ไม่ต้องกดปุ่มซ้ำสองรอบ
     - **Top Floating AppBar (`16pt` = `px-4` + `safe-area-inset-top`)**: ซ้ายเป็นปุ่ม `<` ย้อนกลับ/ปิดหน้าสแกน, กลางเป็นหัวข้อ **`สแกน`** พร้อมป้ายรองรับ `QR Code` และ `Barcode 128`, ขวาเป็นปุ่มวงกลม **ไฟฉาย (`Torch`)** เชื่อมต่อ `controls.switchTorch` / `track.applyConstraints({ advanced: [{ torch }] })` และปุ่มสลับกล้องอัตโนมัติเมื่อมีหลายตัว
     - **Center Sweeping Laser Line**: เส้นสแกนแนวนอนสีขาวเรืองแสงพร้อมแถบไล่เฉดสีตามธีม (`--theme-main`) วิ่งขึ้น-ลงกลางหน้าจออย่างลื่นไหล (ปิดแอนิเมชันอัตโนมัติเมื่อตั้งค่า `prefers-reduced-motion: reduce`)
     - **เลือกรูปจากอัลบั้ม (`#qr-album-file-input`)**: ปุ่มแคปซูลโปร่งแสง **`เลือกรูปจากอัลบั้ม`** ถอดรหัสทั้ง QR Code และ Code 128 จากไฟล์ภาพในเครื่องผ่าน `decodeFromImageUrl` พร้อมคืนหน่วยความจำ `URL.revokeObjectURL` ทุกครั้ง
     - **แถบล่างสีขาว 2 แท็บ (`สแกน` | `พิมพ์รหัส`)**: สลับระหว่างกล้องเต็มจอ กับการ์ดพิมพ์รหัสเอง / ยิงด้วยปืนบาร์โค้ด USB/Bluetooth ได้ทันทีโดยคงระบบป้องกัน Stream Race (`generationTokenRef`) และคืนทรัพยากรกล้อง 100%
  2. **Unified 3-Zone AppBar (`16pt` Base Padding) + ปุ่มตัวกรองแบบ Icon-Only**:
     - ปรับ [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) และ [`src/components/common/HeaderFilterPortal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/HeaderFilterPortal.jsx) ให้ใช้โครงสร้าง 3 โซน (ซ้ายนำทาง / กลางชื่อหน้าหรือช่องค้นหา Spotlight / ขวาไม่เกิน 3 ปุ่ม + Overflow `⋯`) และย้ายปุ่มตัวกรองไปวางติดข้างขวาของแท็บค้นหาเป็นไอคอนล้วน (`w-10 h-10 rounded-full` ไร้คำว่า `"ตัวกรอง"`)
- **ผลการตรวจสอบ**:
  - `impeccable detect --json src/components/inventory/QrScanner.jsx`: `[]` (`0` issues)
  - `tests/qrScanner.test.cjs` (`14/14` ข้อ รวมทดสอบใหม่ `autoStart`, `switchTorch`, `decodeFromImageUrl`) และ `tests/inventoryUi.test.cjs` (`17/17` ข้อ) ผ่านครบ 100%
  - `npm run build` ผ่านสำเร็จ (`✓ built`) และตรวจสอบจอจริงผ่าน `chrome-devtools` บน Mobile (`375×812`), Tablet (`768×1024`), และ Desktop (`1440×900`) ไร้ Console Error

### [2026-11-15 - กะค่ำ (Mobile Navbar Profile Popover + Global Header Search/Filter Portal + 5mm Retail-Style Micro QR/Barcode Stickers)]
- **สิ่งที่ปรับปรุงตามข้อกำหนดทั้ง 3 ส่วน**:
  1. **Mobile Bottom Navbar Profile Popover ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx))**:
     - แทนที่ช่องขวาสุดช่องที่ 5 ของแถบล่างมือถือ (`#mobile-bottom-nav`) จากเดิมหน้า `วิเคราะห์` เป็นปุ่ม **Avatar โปรไฟล์** ที่กดแล้วเปิด **Profile Popover** สไตล์เดียวกับบน PC Sidebar (`โปรไฟล์ของฉัน` + `ออกจากระบบ`)
     - ย้ายหน้า `วิเคราะห์` (`Analytics`) ลงไปอยู่ในถาดเมนูเลื่อนขึ้นแถวที่ 2 (`grid-cols-4` ครบ `4 × 2 = 8` เมนูพอดี) พร้อมผูก Mutual Exclusion ไม่ให้ถาดเลื่อนขึ้นกับ Profile Popover เปิดซ้อนกัน
  2. **ย้ายช่องค้นหาและตัวกรองขึ้นไปรวมใน `<header>` ของทุกหน้า + ปุ่มแว่นขยายบนมือถือ ([`src/components/common/HeaderFilterPortal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/HeaderFilterPortal.jsx), [`src/components/common/PersistentPage.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/PersistentPage.jsx))**:
     - สร้าง `<HeaderFilterPortal />` เชื่อมกับ `PageActiveContext` ใน `PersistentPage` เพื่อส่งช่องค้นหาและปุ่มตัวกรองขึ้นไปแสดงใน `#app-header-filter-slot` เฉพาะแท็บที่กำลังเปิดอยู่ (ไม่ชนกับหน้าอื่นที่ซ่อนอยู่)
     - **หน้าจอคอมพิวเตอร์ (`lg+`)**: แสดงช่องค้นหากะทัดรัดใน `<header>` คู่กับปุ่ม `[🎚️]` เปิด/พับถาดตัวกรองรองใต้ `<header>` (`#app-header-filter-drawer`) และปุ่มรีเซ็ต `[↻]` ช่วยประหยัดพื้นที่แนวตั้งในตัวหน้า
     - **หน้าจอมือถือและแท็บเล็ตแนวตั้ง (`< lg`)**: แสดงเป็นปุ่มแว่นขยาย `[🔍]` คู่กับ `[🎚️]` เมื่อกดแว่นขยายจะขยายเป็นแถบค้นหาเต็มความกว้างของ `<header>` (`#app-header-mobile-search`) พร้อมโฟกัสพิมพ์ได้ทันที
     - อัปเกรดครบทุกหน้าที่มีระบบค้นหา/กรอง: `Plans` ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx)), [`src/Finance.jsx`](file:///D:/WebappDreame/Flower2U/src/Finance.jsx), [`src/Quotations.jsx`](file:///D:/WebappDreame/Flower2U/src/Quotations.jsx), `Inventory` ([`src/components/inventory/GameBackpackGrid.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/GameBackpackGrid.jsx)), [`src/Locations.jsx`](file:///D:/WebappDreame/Flower2U/src/Locations.jsx), [`src/Artists.jsx`](file:///D:/WebappDreame/Flower2U/src/Artists.jsx), [`src/Customers.jsx`](file:///D:/WebappDreame/Flower2U/src/Customers.jsx), [`src/Staff.jsx`](file:///D:/WebappDreame/Flower2U/src/Staff.jsx), และ [`src/Calendar.jsx`](file:///D:/WebappDreame/Flower2U/src/Calendar.jsx)
  3. **ปรับหน้าพิมพ์สติกเกอร์ QR / Barcode ให้เข้าใจง่ายในพริบตา + รองรับสติกเกอร์จิ๋ว `5 มม.` สไตล์บาร์โค้ดสินค้า ([`src/utils/qrLabels.js`](file:///D:/WebappDreame/Flower2U/src/utils/qrLabels.js), [`src/components/inventory/QrLabelPrint.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/QrLabelPrint.jsx))**:
     - พับฟอร์มสร้างรหัสด่วนเก็บไว้ใต้ปุ่ม `+ สร้างรหัสใหม่ด่วน` และเปลี่ยนฝั่งขวาเป็น 2 แท็บชัดเจน (`QR Code` | `Barcode แท่ง`) พร้อมปุ่มเลือกขนาดแบบกดทีเดียวเห็นทันทีไม่ต้องเปิดเมนูซ่อน
     - รองรับขนาดเล็กสุดติดด้ามกรรไกร: **Barcode จิ๋ว `15 × 5 มม.` (`1.5 × 0.5 ซม.`)** และ **QR จิ๋ว รูป QR `5 × 5 มม.` (ป้าย `7 × 8.5 มม.`)** รวมถึงตั้งขนาดเองได้ตั้งแต่ `5 มม.` ขึ้นไป
     - **ตัดชื่อสินค้า (เช่น `กรรไกร`) ออกจากสติกเกอร์ทั้งหมด 100%** เหลือเฉพาะภาพ QR (`margin: 0`) หรือแท่ง Barcode คู่กับตัวอักษรรหัสขนาดเล็ก (`3.6pt–6pt`) ขยับชิดติดใต้ภาพระยะเพียง `0.12–0.25 มม.` เหมือนบาร์โค้ดสินค้าจริง ไม่กินพื้นที่แปะ
- **ผลการตรวจสอบ**:
  - ชุดทดสอบอัตโนมัติ (`barcodeLabels`, `qrLabels`, `qrLabelPrint`, `inventoryUi`) ผ่านครบ 100% (`36/36 passed`)
  - `npm run build` ผ่านสำเร็จ (`exit code 0`) และตรวจสอบจอจริงผ่าน `chrome-devtools` ครบทั้ง Desktop (`1440×900`), Tablet (`768×1024`), และ Mobile (`375×812`) ไร้ Console Error/Warning

### [2026-11-15 - ย้ายปุ่มคลังทั้งหมดขึ้น AppBar + มาตรฐาน Padding 16pt + รื้อหน้าพิมพ์สติกเกอร์ QR/Barcode ใหม่ทั้งหมด]
- **สิ่งที่ปรับปรุงตามข้อกำหนดล่าสุด**:
  1. **ย้ายปุ่มควบคุมหน้าคลังทั้งหมดขึ้น AppBar (`src/App.jsx` ↔ `src/Inventory.jsx` ↔ `src/components/inventory/GameBackpackGrid.jsx`)**:
     - ย้ายปุ่ม `สแกนหยิบ / คืน`, `พิมพ์ฉลาก`, `ประวัติ` (สลับเป็น `กลับคลัง` เมื่อเปิดดูประวัติ), `รีเฟรช`, และ `เพิ่มพัสดุใหม่` ไปไว้บน `<header>` AppBar ใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) แถวเดียวครบทุกขนาดหน้าจอ (Mobile `375px`, Tablet `768px`, Desktop `1440px`)
     - ล้างปุ่มซ้ำซ้อนออกจากส่วนหัวของ [`src/components/inventory/GameBackpackGrid.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/GameBackpackGrid.jsx) เหลือเฉพาะช่องค้นหาและแถบหมวดหมู่ที่สะอาดตา พร้อมซ่อนแถบ Scrollbar แนวนอนของชิปหมวดหมู่
  2. **มาตรฐานระยะเว้นขอบและช่องว่าง 16pt (`16px` = `p-4` / `px-4` / `gap-4` / `space-y-4`)**:
     - ปรับระยะขอบซ้าย-ขวาของ AppBar หน้าคลัง (`px-4`), คอนเทนเนอร์หลักของ [`src/Inventory.jsx`](file:///D:/WebappDreame/Flower2U/src/Inventory.jsx) (`p-4 pb-28 md:pb-4 space-y-4`), กริดและการ์ดไอเทมใน [`src/components/inventory/GameBackpackGrid.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/GameBackpackGrid.jsx) (`p-4`, `gap-4`), และหน้าพิมพ์ฉลาก [`src/components/inventory/QrLabelPrint.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/QrLabelPrint.jsx) (`p-4`, `gap-4`) ให้ตรงกัน 16px ทุกจุด (ตรวจสอบผ่าน `getComputedStyle` ได้ `16px` ครบทุกแกน)
  3. **รื้อหน้าพิมพ์ฉลาก [`src/components/inventory/QrLabelPrint.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/QrLabelPrint.jsx) ใหม่เป็น Visual Sticker Studio**:
     - ตัดตารางแนวนอนขนาดใหญ่และฟอร์มตั้งค่าซับซ้อนออก เปลี่ยนเป็น **การ์ดแตะเลือกพิมพ์** พร้อมปุ่ม `- / +` ปรับจำนวนดวงบนการ์ดได้ทันที
     - รองรับทั้ง **`อุปกรณ์รายชิ้น`** (พร้อมแถบสร้างรหัสติดอุปกรณ์ด่วนในหน้าเดียว เช่น `EQ-001` ไม่ต้องเด้งออกหลายหน้าต่าง) และ **`ป้ายติดกล่องวัสดุ`** (พิมพ์ QR/Barcode จากรหัสสินค้า เช่น `ITM-3826` เพื่อสแกนหยิบลงกระเป๋าได้ทันที)
     - ฝั่งขวาเลือกเพียง 2 รูปแบบชัดเจน (`QR Code 30×40 มม.` vs `Barcode แนวยาว 50×15 มม.`), ปุ่มตั้งจำนวนดวงด่วน (`1 / 2 / 3 / 5`), เลือกกระดาษ (`A4` vs `Roll`), ตัวอย่างสติกเกอร์สัดส่วนจริงแบบสด, และซ่อนตั้งค่าขั้นสูงไว้ใน `<details>`
- **ผลการตรวจสอบ**:
  - `impeccable detect --json` บนไฟล์คลังทั้งหมด: `[]` (0 issues)
  - `npm test`: ผ่านครบ 206/206 tests (`fail 0`)
  - `npm run build`: ผ่านสมบูรณ์ (`✓ built`)
  - ทดสอบผ่าน `chrome-devtools` บน Desktop (`1440×900`), Tablet (`768×1024`), และ Mobile (`375×812`) ไร้ Console Error

### [2026-11-15 - รื้อระบบคลังสินค้าเป็น 1-Tap Game Backpack ของจริง + กวาดล้าง Mockup นอก Supabase + Auto-Sync การเงินไร้รอยต่อ]
- **สาเหตุที่ต้องรื้อใหม่ทั้งหมด**:
  - รุ่นแรกยังยึดติดกับโครงฟอร์ม ERP เดิม แปะปุ่มสลับ `โหมดตารางเดิม` ไว้ข้างบน มี Modal หลายแท็บซับซ้อน และยังมีข้อมูล Mockup ท้องถิ่น (`DEFAULT_INVENTORY_ITEMS_SPEC`, `DEFAULT_ASSET_UNITS`, บัญชีจำลอง `@nexusplan.com`, และการสร้างการ์ดธนบัตรจำลอง `x0 ใบ` ทั้งที่บน Supabase ยังไม่ได้เปิดใช้งาน) ปะปนจนสับสน
- **สิ่งที่แก้ไขและออกแบบใหม่ (Zero-Legacy Game Backpack UX + 100% Real Supabase Data)**:
  1. **กวาดล้าง Mockup นอก Supabase 100%**:
     - ล้าง `DEFAULT_INVENTORY_ITEMS_SPEC` และ `DEFAULT_ASSET_UNITS` ใน [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js) ให้เป็น `[]`
     - ปรับ `cacheCatalogRows` ใน [`src/services/warehouseService.js`](file:///D:/WebappDreame/Flower2U/src/services/warehouseService.js) ให้สั่ง `db.inventory_items.clear()` เมื่อรับข้อมูลชุดเต็มจาก Supabase เพื่อไม่ให้ของจำลองหรือของที่ลบไปแล้วฟื้นคืนชีพจาก IndexedDB
     - ตัดการสร้างการ์ดธนบัตรจำลอง `x0 ใบ` ใน [`src/components/inventory/GameBackpackGrid.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/GameBackpackGrid.jsx) เมื่อ `cash_vault_denominations` บน Supabase ยังเป็น `is_initialized: false, physical_count: 0`
     - แทนที่บัญชีจำลอง `@nexusplan.com` ใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) ด้วยบัญชีพนักงานจริงของ Flower2U (`DEFAULT_STAFF_MEMBERS`) เพื่อให้ยืนยันตัวตนกับ Supabase Auth ได้ทันที
  2. **1-Tap Game Backpack & Floating Bag Dock**:
     - รื้อ [`src/components/inventory/GameBackpackGrid.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/GameBackpackGrid.jsx), [`src/components/inventory/GameActionModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/inventory/GameActionModal.jsx) และ [`src/Inventory.jsx`](file:///D:/WebappDreame/Flower2U/src/Inventory.jsx): ตัดปุ่มสลับโหมดตารางเดิมออก เหลือแถบค้นหา + ปุ่มกล้องอัจฉริยะปุ่มเดียว **`สแกนหยิบ / คืน`** (สแกนของว่าง = หยิบใส่กระเป๋า, สแกนของที่ยืมไป = คืนเข้าคลังทันทีในขั้นตอนเดียว)
     - แตะการ์ดไอเทม 1 ครั้ง = หยิบลง **`กระเป๋าจัดของ` (`GameBagDock`)** ด้านล่างทันที พร้อมปุ่ม `- / +` บนการ์ด แนะนำของคู่กันอัตโนมัติ (เช่น ปืนกาว -> แท่งกาว, คัตเตอร์ -> ใบมีด), แบ่งธนบัตรให้คนพับหลายคนเท่าๆ กันอัตโนมัติ, และรองรับ **`พักกระเป๋าเตรียมไว้ก่อน`** (หากอีกทีมหยิบ `SC-001` ออกไปก่อน รายการจะขึ้นสีเทาพร้อมปุ่มกดสลับเป็น `SC-002` โดยไม่ลบทิ้งเอง)
     - จัดตำแหน่ง `GameBagDock` บนจอมือถือ (`< md`) ให้ลอยเหนือแถบเมนูหลักด้านล่าง (`bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[95]`) ไม่บังกัน
  3. **เชื่อมหน้าการเงิน ↔ หน้าโปรเจกต์ ↔ กระเป๋าคลังอัตโนมัติ (100% Seamless Auto-Sync)**:
     - เพิ่ม `shouldAutoSyncExpenseLine` และ `detectBanknoteDenomination` ใน [`src/utils/financeInventoryBridge.js`](file:///D:/WebappDreame/Flower2U/src/utils/financeInventoryBridge.js) และเปิดค่าเริ่มต้น Auto-Sync เป็น `true` ทั้งใน [`src/Finance.jsx`](file:///D:/WebappDreame/Flower2U/src/Finance.jsx) และ [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) (ซื้อวัสดุ/แลกธนบัตรปุ๊บ เติมเข้าคลังให้อัตโนมัติ ส่วนค่ารถ/ค่าแรง/ทางด่วนข้ามให้อัตโนมัติ และป้องกันบวกซ้ำด้วย Deterministic UUID Idempotency) โดยรักษาลำดับการเงิน 4 ขั้นตอน (`1. เงินศิลปิน -> 2. รายได้ -> 3. ค่าใช้จ่าย -> 4. กำไรสุทธิ`) ครบถ้วน
- **ผลการตรวจสอบ**:
  - `impeccable detect --json`: `[]` (0 issues)
  - `npm test`: ผ่านครบ 206/206 tests (`fail 0`)
  - `npm run build`: ผ่านสมบูรณ์ใน 10.64s
  - ตรวจสอบหน้าจริงด้วย `chrome-devtools` บน Supabase จริงทั้ง Desktop (`1440×900`), Tablet (`768×1024`), และ Mobile (`375×812`) แสดงเฉพาะรายการจริงบน Supabase 3 รายการ ไร้ Console Error

### [2026-11-10 - ติดตั้ง Compact Inventory Schema & Lossless Migration (Supabase Free Tier Optimization)]
- **ผู้รับผิดชอบงาน Schema & Lossless Migration**: พัฒนาและส่งมอบ `database_scripts/drafts/compact_schema.sql.part`, `tests/inventoryCompactMigration.test.cjs`, `tests/helpers/compactMigrationFixture.cjs` และ `docs/inventory-compact-migration.md`
- **สรุปผลงานและการปรับปรุงสำคัญ**:
  1. **Canonical 8 Tables (ตัดตารางซ้ำซ้อนเหลือ 8 ตารางหลักถาวร)**:
     - `inventory_categories` (เพิ่ม `is_active BOOLEAN NOT NULL DEFAULT true` ทั้งเส้นทางสร้างใหม่และอัปเกรด)
     - `inventory_items` (ใช้ `current_stock NUMERIC(10,2)` เป็น Single Source of Truth; ตัด shadow column `stock_quantity` ออก)
     - `asset_units` (รองรับสถานะเครื่องมือ `AVAILABLE`, `BORROWED`, `LOST`, `BROKEN` พร้อมผูก `active_custody_line_id` และ `active_recipient_id`)
     - `inventory_recipients` (รวมทีมและผู้ช่วย: `primary_recipient_id`, `primary_receiver_name`, `member_names`, `team_is_active`)
     - `inventory_documents` (Polymorphic Header สำหรับเบิกจ่าย, รอบงาน `FIELD_ROUND`, กู้คืน, เงินสดย่อย `CASH_*`, ใบสั่งงาน `WORK`, ส่งมอบ `SUBMISSION`, ตรวจรับ `INSPECTION`, รายงานเหตุการณ์ `INCIDENT`, ทะเบียนคำสั่ง `COMMAND`, และเอกสารประวัติเดิม `LEGACY_*`)
     - `inventory_document_lines` (Polymorphic Line Items รองรับ `recipient_id UUID REFERENCES inventory_recipients(id) ON DELETE RESTRICT` และ `due_at TIMESTAMPTZ` ตามสเปก core/cash)
     - `inventory_movements` (Immutable Audit Log สำหรับการเปลี่ยนแปลงสต็อก, เงินสด, และ Event สถานะงาน)
     - `cash_vault_denominations` (ธนบัตร 5 ชนิด 20, 50, 100, 500, 1000 บาท คงอยู่ 5 แถวจริง ไม่แตะต้อง/ไม่รีเซ็ตยอด)
  2. **Lossless Migration ครบทั้ง 22 ตารางเดิม**:
     - ย้ายข้อมูลครบทุก ID, จำนวน, ค่าใช้จ่าย, เวลา, และฟิลด์ประวัติศาสตร์ลงในคอลัมน์มาตรฐานหรือ `metadata` JSONB
     - ปลดชนวน Trigger เดิมก่อนย้ายข้อมูลเพื่อป้องกันการกระทบยอดสต็อกจริง (`trg_doc_production_issue_create`, `trg_cash_helper_batch_sync`, `trigger_procurement_stock_add`, `trigger_process_inventory_disposal`)
     - ชะลอการสร้าง Foreign Key `inventory_documents.round_id` จนกว่าจะคัดลอก `FIELD_ROUND` ครบ ป้องกันปัญหา `FIELD_ISSUE` เดิมที่อ้างอิง `round_id`
     - กำหนด Foreign Key สำหรับ Audit และประวัติให้เป็น `ON DELETE RESTRICT` ป้องกันการลบข้อมูลประวัติย้อนหลังโดยไม่ตั้งใจ
  3. **ระบบตรวจสอบความถูกต้องก่อนลบตาราง (Invariant Assertions in Section 6)**:
     - ตรวจสอบ ID Coverage ครบทุกเรคอร์ดจากทั้ง 22 ตาราง
     - ตรวจสอบยอดรวมเงินสดย่อย 4 ตัวแปรแยกเด็ดขาด (`v_target_issued`, `v_target_prepared`, `v_target_returned`, `v_target_handed`) ไม่มีการเขียนทับตัวแปร
     - ตรวจสอบยอดคงค้าง `cash_job_reservations` และ `cash_prepared_sets` ตรงตามต้นฉบับ 100%
     - สต็อกจริงใน `inventory_items` และยอดใน `cash_vault_denominations` คงเดิม 100%
     - ลบตารางเดิม 22 ตารางด้วย `RESTRICT` (ห้าม `CASCADE`) หากมี External Dependency จะ Rollback ทันที
  4. **ชุดทดสอบผ่านสมบูรณ์ 100% บน PGlite**:
     - `tests/inventoryCompactMigration.test.cjs`: ผ่านทั้ง 6 การทดสอบ (Full Migration, Idempotency Rerun, TEXT staff compatibility, Rollback safety on foreign dependency, Fresh master install + runtime smoke, Fail-closed build guard)
     - `tests/inventoryCompactProduction.test.cjs`: ผ่านทั้ง 7 การทดสอบในการประกอบรวม 3 ส่วน (Schema + Core + Production)


### [2026-11-10 - ปรับปรุงและส่งมอบระบบหลังบ้านคลังสินค้า Plan C (Plan C Backend Hardening, Operations Read RPC & Lifecycle Guarantees)]
- **ผู้รับผิดชอบงาน Backend**: แก้ไขและส่งมอบระบบ Backend ทั้งหมดใน `database_scripts/inventory_plan_c.sql`, `src/services/warehouseService.js`, `tests/warehouseSql.test.cjs`, `tests/warehouseService.test.cjs`, `tests/syncService.test.cjs` และ `docs/inventory-plan-c-backend.md`
- **การแก้ไขจุดบกพร่องและงานเชื่อมต่อทั้งหมด**:
  1. **แก้ไข Syntax Error 42601 ใน SQL**: ตัดบล็อก `SET low_alert_threshold... WHERE denomination=v_denom;` ที่ซ้ำซ้อนหลังคำสั่ง `UPDATE` ใน `inventory_plan_c.sql` ออกเรียบร้อย
  2. **ระบบอ่านข้อมูลการปฏิบัติการ (`warehouse_get_operations`)**:
     - พัฒนา RPC `warehouse_get_operations(p_filters jsonb)` และส่งออก `loadWarehouseOperations({ projectId, roundId, limit, offset })`
     - สัญญาณส่งกลับตรงตามสเปก UI: `{ issue_lines, recoveries, custodies, incidents, has_more }`
     - คำนวณยอดคงเหลือจริง: `remaining_qty = (issued_qty - returned_qty - recovered_qty)` และกรองเฉพาะแถวที่มียอดค้าง `remaining_qty > 0`
     - ตรวจสอบสิทธิ์ผ่าน `fn_can_access_inventory` บนเซิร์ฟเวอร์
  3. **โครงสร้างสถาปัตยกรรม Memory-Only สำหรับข้อมูลคลัง**:
     - ปรับ `loadWarehouseSummary` และการจัดการหมวดหมู่ให้อยู่ในหน่วยความจำ 100% (ไม่เขียนลง IndexedDB เพื่อตัดปัญหาข้อมูลค้างข้ามผู้ใช้/ข้ามเครื่อง)
     - จัดการ In-flight Deduplication ด้วย `{ epoch, promise }` ร่วมกัน พร้อมยกเลิกผลลัพธ์ที่ตกยุคข้ามรอบล็อกอิน (`resetWarehouseAuthSession`)
     - รองรับการบอกรับเหตุการณ์เปลี่ยนเซสชันผ่าน `onWarehouseAuthSessionChange` และตัวดักจับ `initWarehouseAuthListener`
  4. **การเงินและการปรับยอด**:
     - พัฒนาการปรับยอดธนบัตรผ่านการตรวจสอบ `cash_adjust_count` ใน SQL และฟังก์ชัน `adjustCashCount` ใน service
     - บังคับการส่งต่อเงินสด `handoverCashBatch` ให้มีค่าเริ่มต้น `accepted = false`
     - ส่งต่อ `roundId` ใน `borrowTools` และเชื่อมโยง `dueDate` / `expectedReturnAt` ใน `createIssue`
  5. **การแก้ไขชุดทดสอบและสิทธิ์**:
     - แก้ไข `tests/syncService.test.cjs` โดยเพิ่ม Synthetic Module Mock สำหรับ `./warehouseService.js` แก้ไขปัญหา VM Module Link SyntaxError ให้การทดสอบเดิมทั้ง 25 ข้อผ่านครบถ้วน
     - แก้ไข `tests/warehouseSql.test.cjs` โดยย้ายการ Seed ข้อมูล `projects` และ `inventory_items` ไปอยู่ก่อนคำสั่ง `setAuthUser(pg, ADMIN_AUTH_ID, 'authenticated')` ป้องกันข้อผิดพลาด PostgreSQL 42501 (Permission Denied)
     - เพิ่มการทดสอบเชิงบูรณาการสำหรับ `warehouse_get_operations` และ `cash_adjust_count` ครบถ้วน


### [2026-11-10 - ปรับปรุงความถูกต้องและความสมบูรณ์ UI คลังสินค้า Plan C (Plan C UI Hardening & Bug Fixes)]
- **ผู้รับผิดชอบงาน UI**: จัดการคอมโพเนนต์ UI ทั้งหมดใน `src/Inventory.jsx`, `src/components/inventory/*` (ยกเว้นไฟล์ของทีม QR), `src/hooks/useWarehouseData.js`, `tests/inventoryUi.test.cjs`, และ `docs/inventory-plan-c-ui.md`
- **การแก้ไขจุดบกพร่องตามการทบทวน (Review Fixes)**:
  1. **การเบิกตะกร้าแบบอะตอมิก (`createIssue`)**: รวมการเบิกวัสดุสิ้นเปลือง/ใช้ซ้ำ และยืมเครื่องมือไว้ในคำสั่งเดียว ไม่แยกยิงสองรอบ และไม่ตัด `materialLines` ทิ้งในรอบออกงาน (`FIELD_ISSUE`), ใช้ Stable Idempotency Key ป้องกันการกดซ้ำ และคงข้อมูลในตะกร้าไว้หากเซิร์ฟเวอร์ตอบปฏิเสธ
  2. **การจัดการสต็อกและรายการพัสดุ**:
     - สร้างพัสดุใหม่ใช้ `createItem` พร้อม `initial_stock` และ `opening_stock_reason`
     - แก้ไขพัสดุเดิมใช้ `saveItemMetadata` โดยตัด `current_stock` ออกเพื่อป้องกัน Stale Overwrite
     - ปรับยอดสต็อกใช้ `adjustStock` ส่งค่า Signed Delta (`+` สำหรับรับเข้า, `-` สำหรับปรับลด) พร้อมเหตุผลตรวจสอบได้ โดยตัดการ Clamp ฝั่ง Client ออก
     - เพิ่มรหัสเครื่องมือใช้ `addAssetUnit`
  3. **ทะเบียนผู้รับและทีม**: ยกเลิกการสร้าง ID จำลอง `rec-Date.now()` โดยเชื่อมโยง `createRecipient` และ `createTeam` ผ่าน RPC เซิร์ฟเวอร์จริง พร้อมบันทึก `primaryReceiverName` และ `memberNames`
  4. **หน้าเงินสดสำรอง (`CashVaultView.jsx`)**:
     - เชื่อมต่อ `releaseCashReservation`, `updateCashThresholds`, และ `handoverCashBatch` ครบถ้วน
     - ล้างค่า Default ตัวเลข 10, 20 ให้เริ่มต้นเป็นช่องว่างเพื่อให้ผู้ใช้ระบุจำนวนจริง พร้อมตรวจสอบ Positive Integer และแสดงมูลค่ารวมหน้าตั๋วแบบเรียลไทม์
     - หน้าต่างคืนเงินสดกำหนด `keepReservation` เป็น `true` โดยเริ่มต้น
     - รองรับการนับยอดเปิดคลังครั้งแรก (`recordCountedOpeningCash`)
     - คงค่าที่ผู้ใช้กรอกไว้ในฟอร์มหากเกิดข้อผิดพลาดจากเซิร์ฟเวอร์
     - แยกแบนเนอร์แจ้งเตือนตามประเภทความผิดพลาด (Permission, Migration, Network)
  5. **หน้าประวัติ (`HistoryAuditView.jsx`)**:
     - เชื่อมต่อ `loadWarehouseHistory` พร้อมระบบแบ่งหน้า (Pagination 50 แถว) และค้นหา/กรองประเภทธุรกรรม
     - แท็บเช็กลิสต์เดิมรองรับการเลือกโปรเจกต์งานจาก `activities` (รวมถึงงานที่เสร็จ/ยกเลิกแล้ว) โหลดผ่าน `loadProjectChecklistLocalFirst`
     - แสดงข้อความอธิบายการปรับยอดแก้ไข (Correction/Reversal) แทนการลบประวัติ
  6. **ระบบสแกน QR และ Lazy Loading**:
     - โหลด `QrScanner` และ `QrLabelPrint` แบบ Lazy Loading ผ่าน `React.lazy` และ `<Suspense>`
     - ถอดคอมโพเนนต์และคืนทรัพยากรกล้องทันทีเมื่อปิดหรือเมื่อ `isActive === false`
     - ตรวจสอบรหัสแบบ Exact Case Matching และเช็กความพร้อมก่อนนำเข้าตะกร้า พร้อมรองรับ Intent คืนเครื่องมือ
     - ย้าย `showToast` ออกจาก State Updater ป้องกัน Side-effect ใน React Pure Render
  7. **ชุดทดสอบ (`tests/inventoryUi.test.cjs`)**: ติดตั้งการทดสอบ 10 หัวข้อ ครอบคลุมการเรนเดอร์, สัญญาณ Payload การเบิก, การปฏิเสธสิทธิ์เงินสด (Fail-closed), และ Authoritative Empty State
  8. **เอกสารคู่มือ (`docs/inventory-plan-c-ui.md`)**: อัปเดตผังคอมโพเนนต์ สัญญาณ API และตัดข้อความอ้างผลการทดสอบล่วงหน้าออกทั้งหมด โดยมอบหมายให้ Codex Supervisor เป็นผู้รันคำสั่งตรวจสอบจริง

### [2026-11-10 - ติดตั้งระบบคลังสินค้า Plan C (Inventory UI Implementation Full Scope)]
- **ผู้ใช้อนุมัติ Plan C และมอบหมายงานสร้าง UI เต็มระบบ (ไม่ใช่ Mockup)**
- พัฒนาระบบคลังสินค้าใหม่ครบทั้ง 4 มุมมองตามแบบ `.impeccable/mocks/decision/warehouse-stock.html`:
  1. **ของในคลัง (Stock View)**: จำแนก 3 ประเภทการจัดการ (reusable, consumable, asset) พร้อมหมวดหมู่ผู้ใช้ (`inventory_categories`), ตัวกรองสี, ขนาด, สถานะ, จุดเก็บ และคำนวณยอดเครื่องมือพร้อมใช้จากรหัสชิ้นงานจริง (`asset_units` ที่ status เป็น AVAILABLE และไม่มีผู้ยืม)
  2. **ตะกร้าเบิกพัสดุ (Issue Cart Drawer)**: รองรับทั้งโหมดเบิกผลิตงาน (งานเดียว แจกผู้ช่วย 5–10 คน) และชุดสำรองออกหน้างาน (15 จุดส่ง ใช้ชุดร่วมชุดเดียว ไม่ถูกคืนอัตโนมัติเมื่อจบแต่ละจุด), ทะเบียนผู้ช่วยภายนอก, พรีวิวของคงเหลือหลังเบิก, ระบบป้องกันการกดซ้ำด้วย Stable Idempotency Key
  3. **เบิก–คืน (Custody Flow & Field Rounds)**: แสดงเครื่องมือค้างยืม, รอบออกงาน, รับคืนตามสภาพจริง (ดี, ชำรุด, สูญหาย) พร้อมข้อความคุ้มครองแรงงานตาม ม.76/77 ไม่เฉลี่ยหักเงินทีมอัตโนมัติ, ส่งต่อเครื่องมือข้ามคน/ทีมโดยไม่ยืมซ้ำ, และรับวัสดุเหลือใช้/กู้คืนดอกไม้พร้อมคิวตรวจคัดแยก
  4. **เงินสดสำรอง (Petty Cash Vault)**: ระบบความปลอดภัยระดับสูง (Strict RBAC), โหลดเฉพาะเมื่อเปิดแท็บเงินสด, **ห้ามบันทึกลงใน IndexedDB หรือ LocalStorage เด็ดขาด**, แสดงตารางธนบัตร 5 ชนิดพร้อมสูตรพร้อมเบิกสุทธิและเป้าหมายเตรียมเพิ่ม, บันทึกจ่ายผู้ช่วยพับ/ใส่ซอง, ตรวจรับชุดเงินเตรียมงานโดยไม่บวกเงินสดพร้อมเบิกซ้ำ, และรับคืนเงินสดเข้าตู้
  5. **ประวัติ (History Audit & Legacy Records)**: เก็บบันทึกประวัติการเคลื่อนไหวคลัง (ไม่มีปุ่มลบประวัติ เพื่อความโปร่งใส), เข้าถึงเช็กลิสต์โปรเจกต์เดิม, ประวัติการยืมเดิม และรายการงานบริการได้อย่างปลอดภัย
- **การเชื่อมต่อ QR Subsystem**:
  - เชื่อมต่อ `QrScanner.jsx` สแกนกล้อง ZXing continuous พร้อมช่องพิมพ์รหัสสำรอง คืนทรัพยากรกล้อง 100% เมื่อปิด
  - เชื่อมต่อ `QrLabelPrint.jsx` เวิร์กสเปซพิมพ์ฉลากด้ามกรรไกร (18x24 มม.) และขนาดปกติ (30x40 มม.) รองรับสติ๊กเกอร์ A4 และ Roll ผ่าน Hidden Iframe
- **ระบบ Migration Gate**:
  - มี `MigrationNoticeBanner` ดักจับเมื่อยังไม่ได้ติดตั้ง RPC บน Supabase และสลับไปดึงข้อมูลจากแคชเดิมอัตโนมัติ รับประกันหน้าจอไม่ขาว ไม่สูญเสียข้อมูล
- **ไฟล์ที่สร้าง/แก้ไข**:
  - `src/Inventory.jsx` (เขียนใหม่แทนที่ UX เดิม)
  - `src/hooks/useWarehouseData.js`
  - `src/components/inventory/*` (Header, NavTabs, StockTable, IssueCartDrawer, CustodyFlowView, CashVaultView, HistoryAuditView, ItemFormModal, StockAdjustModal, CategoryManageModal, AddRecipientModal, AddAssetUnitModal, MigrationNoticeBanner)
  - `src/App.jsx` (ส่ง `isActive` และ `userProfile` อย่างจำกัดขอบเขต)
  - `tests/inventoryUi.test.cjs` (การทดสอบ 7 รายการ)
  - `docs/inventory-plan-c-ui.md`
- **การตรวจสอบ**: ชุดทดสอบทั้งหมด 25 ข้อเดิมใน `syncService.test.cjs` ยังคงผ่าน 100%, การทดสอบใหม่ผ่านสมบูรณ์

### [2026-11-10 - ออกแบบคลังใหม่: รอผู้ใช้เลือกโครงหน้า]
- ผู้ใช้รายงานว่ารัน `save_project_with_items.sql` แล้ว; ยังไม่ได้ตรวจฐานจริงซ้ำ
- คลังต้องมี 3 กลุ่มหลัก: วัสดุสิ้นเปลือง, วัสดุใช้ซ้ำแยกสีและรับคืนดี/ชำรุด, เครื่องมือ QR รายชิ้นยืม–คืน
- ผู้ใช้ย้ำว่าหมวดหมู่จำเป็น เช่น ดอกไม้พลาสติก/กรรไกร สำหรับ filter; แยกจากประเภทการจัดการ สี/ขนาด และรหัส QR รายชิ้น กรรไกรสีเดียวกันหลายด้ามยังมีสถานะ/ผู้ถือแยก
- ตรวจ source แล้วมี inventory_categories ใน SQL/Dexie และ category_id ใน schema SQL แต่ Inventory.jsx ยังไม่กรองหมวดจริง และ projection/payload ของ inventory ยังไม่ส่ง category_id; เพิ่มเป็นข้อกำหนดและเกณฑ์ตรวจรับในสเปก ยังไม่ได้เชื่อมหน้าคลังจริง
- ขั้นตอนเพิ่มเติมจากผู้ใช้: งานผลิตหนึ่งงานเบิกของให้ผู้ช่วยหลายคน เช่น เพื่อน/ญาติที่ไม่ใช่พนักงานประจำ ต้องมีทะเบียนผู้รับของแยกจากบัญชีพนักงาน; ทีมส่ง/ติดตั้งเบิกชุดสำรองอีกชุดหลังผลิตเสร็จ
- เงินสดสำรองเป็นเงินจริงสำหรับชิ้นงาน ต้องนับแยกตามชนิดธนบัตร (ตัวอย่างผู้ใช้ แบงค์ 500 × 20 ใบ) มีเกณฑ์เตือนและจำนวนเตรียมเพิ่ม; เสนอแยกจากต้นทุนวัสดุและจำกัดสิทธิ์ดู/จ่ายเงิน
- ผู้ใช้ยืนยันเพิ่มเติม: จ่ายธนบัตรจริงให้ผู้ช่วยพับ/ใส่ซองก่อนทำของขวัญ เช่น 50 × 20 ใบ งานเดียวแบ่งให้ 5–10 คนหรือมากกว่า; เพิ่มชุดเงินเตรียมงานแยกผู้รับและการรับงานบางส่วน/หลายรอบในสเปก
- ธนบัตรที่ทำเป็นชุดงานกลับมาร้านยังเป็นเงินในชุดงานที่จองไว้ ไม่ใช่เงินสดสำรองพร้อมเบิก; เงินสดไม่ได้ใช้คืนต้องตรวจจำนวนและการปล่อยจองแยกกัน พร้อมประวัติส่งต่อ/ส่งมอบลูกค้า
- คำแนะนำล่าสุด: ใช้ C เป็นหน้าหลัก ผสานใบเบิกผลิตหลายผู้รับและรอบติดตั้งในหน้าเบิก–คืน เพิ่มหน้าเงินสดสำรอง; เป็นคำแนะนำจากข้อมูลใหม่ ยังไม่ถือว่าผู้ใช้เลือก C แล้ว
- ข้อมูลเพิ่มจากผู้ใช้: ผลิตงานเสร็จในโกดังแล้วไปส่ง/ติดตั้ง; เบิกเครื่องมือครั้งเดียวใช้ร่วมได้ 15 งานในรอบออกงาน; รองรับรายบุคคลและหลายทีม พร้อมผู้รับของหลักและสมาชิก ณ รอบนั้น
- วัสดุเช่นดอกไม้พลาสติกมักส่งไปกับงานและอาจไม่ได้เก็บกลับ การกู้คืนของที่ยังใช้ได้เป็นรับวัสดุกลับ ไม่สร้างหนี้ค้างคืนหรือความเสียหายของพนักงานโดยอัตโนมัติ
- ต้องมีหน้าพิมพ์ฉลาก QR รายชิ้น/หลายชิ้น ปรับขนาดมิลลิเมตรและขนาดเล็กสำหรับด้ามกรรไกร มีรหัสอ่านด้วยตาและทดสอบฉลากจริงก่อนใช้
- ผู้ใช้ถามเรื่องเฉลี่ยหักเงินทีมเมื่อของหาย: ยังไม่ใช่ฟีเจอร์ที่อนุมัติ ระบบออกแบบให้เก็บเหตุการณ์/หลักฐานและตรวจสอบแยกจาก payroll ไม่มีการหักเงินทีมอัตโนมัติ; ตรวจหลักเกณฑ์ ม.76/77 จากกระทรวงแรงงานแล้ว
- สร้างแบบหน้าจอ 3 ทิศทางที่ `.impeccable/mocks/decision/`; ผู้ใช้แจ้งว่าการเลือก B ในรอบ `499f4ce2` เป็นการกดผิด จึงยังไม่มีแบบที่ยืนยัน
- เปิดตัวเลือก A/B/C ใหม่ในรอบ `7f7a0026`; รอเลือกใหม่ก่อนยึดโครงหน้าใดเป็นแบบหลัก
- สเปก UX และกติกาที่เสนออยู่ใน `docs/inventory-redesign.md`; ข้อเท็จจริงที่ยืนยันอยู่ใน `PRODUCT.md`; ยังไม่ได้แก้ `src/Inventory.jsx` หรือฐานข้อมูลคลัง
- คำถามที่ยังรอ: ใครยืนยันเบิก–คืน, อนุญาตเศษหน่วยไหม, ต้องคัดแยกวัสดุรับกลับก่อนพร้อมใช้ไหม, มีวัสดุบางชนิดที่บังคับคืนหรือไม่, ผู้ช่วยรับของไปทำที่บ้านด้วยไหม และมีธนบัตรที่ลูกค้านำมาให้หรือไม่
- ไม่มี browser/native computer bridge ในรอบออกแบบ จึงยังไม่ได้ตรวจภาพ rendered/mobile; แบบที่เลือกเป็น static desktop sketch และไม่ใช่หน้าทำรายการจริง
- แก้ปัญหาหน้าตัวอย่าง `???` และหน้าขาว: ซ่อม UTF-8 ใน metadata/A/C และอัปเดตการให้บริการ sketch จนลิงก์ขยายทั้ง 3 คืน HTTP 200 แทน 404; เพิ่ม viewer สำรองแบบ self-contained ที่ `.impeccable/mocks/decision/inventory-preview.html` สร้างด้วย `node .impeccable/build-inventory-preview.cjs` และเปิดผ่าน dev server 5174 ได้
- Viewer สำรองฝัง HTML ทั้งสาม ไม่พึ่งรูปภาพที่ยังไม่ได้สร้าง สลับดูโดยไม่อนุมัติเลือกแบบ; ตรวจ JavaScript ของปุ่ม A/B/C ด้วย VM และตรวจ HTTP/UTF-8 ผ่านแล้ว ยังไม่มี browser bridge สำหรับตรวจภาพจริง

### [2026-11-10 - Supabase request deduplication และความถูกต้องของการซิงก์]
- รวม scoped project loaders ให้แชร์ request ระหว่างผู้เรียก รองรับผลว่างและส่ง deleted IDs ครบทุก callback; ไม่ถือว่า request ที่ล้มเหลวโหลดสำเร็จ
- โหลด Finance/Analytics/Plans เฉพาะแท็บที่เปิด, แยกการโหลดใบเสนอราคาจาก activities, ตัดการ sync รายการลบซ้ำบน focus และกันผล Analytics เก่าทับตัวกรองใหม่
- คงรายละเอียดโปรเจกต์ในแคชเมื่อโหลดแบบย่อ; reconcile เฉพาะเมื่อโหลดครบทุกหน้าและมี session; Realtime DELETE ส่ง IDs ให้ App ลบ state
- ย้ายการบันทึกไป RPC transaction `save_project_with_items`; ฟอร์มแสดง error และคงเปิดไว้เมื่อเซฟล้มเหลว; เขียนแคชหลัง server สำเร็จ
- **Deployment prerequisite:** รัน `database_scripts/save_project_with_items.sql` ใน Supabase SQL Editor ก่อน deploy frontend ใหม่ สคริปต์ใช้ SECURITY INVOKER และให้เฉพาะ authenticated เรียก; ยังไม่ได้รันบนฐาน production
- Verification: regression tests `npm test` ผ่าน 25/25; ทดสอบ SQL ด้วย PGlite/PostgreSQL จาก schema จริงผ่าน 7 checks รวม rollback และ RLS; build ผ่าน; lint ในไฟล์ที่ตรวจยังมีปัญหาเดิม ไม่มีการ stage/commit/push

### [2026-11-10 - รอบดึก (Missing Numbers Bug Fix, Filter Clean-up & Mobile Multi-Item Card UX Overhaul)]
- **1. แก้บั๊กตัวเลขรายจ่ายจริงไม่ขึ้นบนตาราง (Missing Financial Numbers Root-Cause Fix)**:
  - สาเหตุที่แท้จริง: โปรเจกต์ในฐานข้อมูลจำนวน 309 รายการมีคีย์ `expenses: []` (array ว่าง) ทำให้โค้ดเดิมรัน `[].reduce(...)` แล้วได้ 0 แทนที่จะดึงยอดสรุปจาก `project.totalExpenses` ที่บันทึกไว้
  - ดำเนินการแก้ไข Fallback Logic แบบครอบคลุม 100% ในทุกไฟล์: `src/App.jsx`, `src/Finance.jsx`, `src/services/syncService.js`, `src/Artists.jsx`, และ `src/Customers.jsx`
  - ตรวจสอบผ่าน DevTools: งาน `P-0004`, `P-0005`, `P-0010`, `P-0350` แสดงยอดรายจ่ายจริง `-795`, `-575`, `-2,293`, `-300` และคำนวณเงินสนับสนุนพร้อมกำไรสุทธิขึ้นบนตารางถูกต้องสมบูรณ์
- **2. ปรับปุ่มตัวกรอง: เอาคำว่า "ตัวกรอง" ออก เหลือไว้เฉพาะไอคอน (Filter Button Clean-up)**:
  - ปรับปุ่ม Toggle Filter ในหน้าแรก (`src/App.jsx`) และการเงิน (`src/Finance.jsx`) ให้เหลือเฉพาะไอคอน `<SlidersHorizontal />` พร้อม Badge นับจำนวนตัวกรองที่ใช้งาน สะอาดตา ไม่รก
- **3. ปรับปรุง UX รายการกรอกข้อมูลแบบไดนามิกบนมือถือ (Mobile Dynamic Item Card Header UX)**:
  - เพิ่มแถบหัวการ์ดแยกรายการบนหน้าจอมือถืออย่างชัดเจน ตาม Reference UX (Screenshot 002917):
    - หัวการ์ดสี Gradient สวยงามแยกตามหมวดหมู่ พร้อมไอคอน + ข้อความ **`รายการที่ 1`**, **`รายการที่ 2`**...
    - ปุ่มถังขยะลบรายการ (Trash2) สีขาวโปร่งแสงอยู่มุมขวาบนของหัวการ์ด กดง่ายบนมือถือ
    - ช่องกรอกข้อมูล (Inputs) และการคำนวณภายในคงเดิม 100% ไม่กระทบ Flow การทำงาน
    - บนหน้าจอคอมพิวเตอร์ (Desktop) ซ่อนหัวการ์ดมือถือ (`sm:hidden`) และแสดงตารางแนวนอนพร้อมปุ่มลบปกติ
  - ครอบคลุมฟอร์มแบบไดนามิกทุกจุดทั่วทั้งระบบ:
    1. **`src/App.jsx`**: รายการเงินสนับสนุนศิลปิน (`customerSupportItems`) - แถบสี Indigo (`from-indigo-600 to-indigo-700`)
    2. **`src/App.jsx`**: รายการเสนอราคาลูกค้า (`quotationItems`) - แถบสี Emerald (`from-emerald-600 to-emerald-700`)
    3. **`src/App.jsx`**: รายการจ่ายจริง/ต้นทุนเพิ่ม (`expenses`) - แถบสี Rose (`from-rose-500 to-rose-600`)
    4. **`src/Quotations.jsx`**: คำนวณ Backdrop & โครงสร้างป้าย (`calculatedBackdrops`) - แถบสี Blue/Indigo (`from-indigo-600 to-blue-600`)
    5. **`src/Quotations.jsx`**: รายการดอกไม้ กระดาษ และพร็อพ (`calculatedFloral`) - แถบสี Violet/Indigo (`from-violet-600 to-indigo-600`)
    6. **`src/Finance.jsx`**: รายการในบันทึกรับ-จ่าย (`newTxFormData.items`) - แถบสี Sky/Indigo (`from-sky-600 to-indigo-600`)
- **4. ปรับปรุงสี UI เงินสนับสนุนศิลปินให้อ่านง่าย คมชัดในทุกสีธีม (Customer Support Theme Contrast Fix)**:
  - **วิเคราะห์สาเหตุ**: 
    1. ใน `themeManager.js` มีการ override คลาส `.border-indigo-200` ด้วย `filter: brightness(0.9);` ส่งผลให้เบราว์เซอร์ดิมความสว่างของคอนเทนเนอร์และช่อง input ทั้งหมดลง 10-20% จนพื้นหลังกลายเป็นสีเทามืดมัว (`#cecece`) แทนที่จะเป็นสีขาวบริสุทธิ์
    2. `themeManager.js` เข้าไป override คลาส `indigo` ทับด้วยสีธีมปัจจุบัน ทำให้เวลาผู้ใช้สลับธีม (เช่น Slate หรือ Rose) เงินสนับสนุนศิลปินจะเปลี่ยนสีและกลืนกับสีอื่น
    3. เลเบลข้อความบนมือถือใช้ `text-indigo-400` ซึ่งเป็นสีม่วงพาสเทลอ่อนมาก ทำให้อ่านยากบนพื้นหลังสีสว่างหรือเมื่ออยู่ในธีมสีเทา
  - **แนวทางแก้ไข**:
    1. **แก้ `themeManager.js`**: ถอดการ override คลาส `indigo` ออกทั้งหมด และกำจัด `filter: brightness(...)` ออกจากทุกคลาส border ป้องกันการดิมพื้นหลังช่องกรอกข้อมูล
    2. **ปรับปรุง `src/App.jsx`**:
       - เปลี่ยนเลเบลบนมือถือทุกช่องเป็น `text-slate-700 font-bold` สีเข้ม คมชัด อ่านง่ายสบายตา 100% ในทุกสีธีม
       - กำหนดพื้นหลังช่องกรอกข้อมูลเป็น `bg-white` สว่าง คมชัด ไม่มืดหม่น
       - ปรับปุ่ม `+ เพิ่มรายการเงิน` และ Badge สรุปยอดรวม `รวม: ฿...` เป็นกล่องสีขาวขอบมนเงาเบา (`bg-white border-indigo-200 text-indigo-900 font-black`)
  - **การตรวจสอบผลลัพธ์**:
    - ตรวจสอบ Computed Style ผ่าน Chrome DevTools พบว่าเลเบลเป็นสี Dark Slate (`oklch(0.372 0.044 257.287)`) และพื้นหลัง Input เป็น `rgb(255, 255, 255)` โดยมี `filter: none` ไร้ปัญหาดิมมัว
    - `npm run build` ผ่าน 100%
- **5. ปรับปรุง UX/UI หน้าติดตามสถานะงาน และแก้ปัญหาการ์ดด้านล่างติดกับ Footer (Customer Tracking View UX/UI Overhaul)**:
  - **วิเคราะห์ปัญหา**: คอนเทนเนอร์หลักใน `CustomerTrackingView.jsx` และ `CustomerQuotationView.jsx` ถูกกำหนดคลาส `mb-3 md:mb-0` ทำให้บนหน้าจอคอมพิวเตอร์การ์ดหมายเหตุล่างสุดชนชิดติดกับขอบบนของ `ShopFooter` โดยไม่มีระยะเว้นวรรคหายใจ และบนมือถือคอลัมน์ข้อมูลทั่วไปกับการจัดส่งถูกบีบอัดเป็น 2 คอลัมน์แคบๆ ในการ์ดเดียวจนตัวหนังสือทับซ้อน
  - **แนวทางแก้ไข**:
    1. **แก้ปัญหาระยะเว้นวรรคด้านล่าง (Bottom Spacing Fix)**:
       - กำหนดระยะห่างระหว่างการ์ดล่างสุดกับ Footer ใหม่เป็น `mb-12 md:mb-20 pb-4 md:pb-8 flex-1` ทั้งใน `CustomerTrackingView.jsx` และ `CustomerQuotationView.jsx`
       - ให้หน้าจอมีพื้นที่เว้นระยะสบายตา (48px - 80px) ด้านล่าง ไม่มีการ์ดหรือเนื้อหาติดกับ Footer อีกต่อไป
    2. **ยกระดับ UX/UI หน้าติดตามสถานะงานให้โมเดิร์น สวยงามระดับพรีเมียม**:
       - **Hero Header**: ออกแบบแถบหัวข้อไล่เฉดสีนุ่มนวล `from-indigo-600 via-indigo-700 to-violet-800` พร้อม Ambient Glow และ Search Pill Badge
       - **Card 1 (โปรเจกต์ & ไทม์ไลน์)**: การ์ดขอบมนนุ่มนวล `rounded-3xl` ขยายขนาดชื่อโปรเจกต์คมชัด พร้อมป้ายรหัส `P-XXXX` และสถานะงาน โครงสร้างไทม์ไลน์เรียบหรู มีเส้นเชื่อมต่อและไอคอนระบุขั้นตอนการทำงานชัดเจน
       - **Card 2 (ตารางข้อมูล 2 คอลัมน์อิสระ)**: แยก "ข้อมูลทั่วไป" (วันที่, ศิลปิน, ลูกค้า) และ "การจัดส่ง" (กำหนดส่ง, สถานที่พร้อมปุ่มเปิด Google Map, ผู้รับ) ออกเป็น 2 กล่องการ์ดสวยงามบนเดสก์ท็อป และเรียงซ้อนกันอย่างโปร่งตาบนมือถือ
       - **Card 3 (หมายเหตุ)**: กล่องหมายเหตุโทนสีอำพันนุ่มนวล `bg-amber-50/50 rounded-3xl border-amber-200/80` อ่านง่าย
  - **การตรวจสอบผลลัพธ์**:
    - ตรวจสอบผ่าน Chrome DevTools ทั้ง Desktop (1440x900) และ Mobile Viewport (390x844) ด้วย URL `?tracking=P-0349141125691611` พบว่าหน้าจอสวยงาม โมเดิร์น และมีระยะเว้นวรรคระหว่างการ์ดหมายเหตุกับ Footer อย่างลงตัว ไม่ติดกันอีกต่อไป
    - `npm run build` ผ่าน 100% ไร้ข้อผิดพลาด
- **6. คืนค่าการเชื่อมโยงสีธีมระบบให้กับปุ่มและไอคอนทั้งหมด (Theme Color System Integrity Restored)**:
  - **วิเคราะห์สาเหตุ**: ในการแก้ไขปัญหาก่อนหน้านี้ มีการนำคลาส `indigo` ออกจาก `themeManager.js` ส่งผลให้ปุ่มหลัก (เช่น ปุ่ม "บันทึก" `bg-indigo-600`), ปุ่มย่อย (เช่น "+ เพิ่มรูปภาพ" `bg-indigo-50 text-indigo-600`), ไอคอนหัวการ์ด และปฏิทิน ไม่เปลี่ยนสีตามธีมระบบที่ผู้ใช้ตั้งค่าไว้ (กลับไปเป็นสี Indigo เริ่มต้นของ Tailwind)
  - **แนวทางแก้ไข**:
    - คืนค่าคลาส `indigo` เข้าสู่ `src/utils/themeManager.js` ทั้งหมด (`.bg-indigo-600`, `.text-indigo-600`, `.bg-indigo-50`, `.border-indigo-200`, `.accent-indigo-600`, ฯลฯ) เพื่อให้ปุ่ม ไอคอน และองค์ประกอบ UI ในระบบตอบสนองและเปลี่ยนสีตาม Dynamic Theme ของผู้ใช้ 100%
    - ยังคงตัด `filter: brightness(...)` ออกอย่างถาวร เพื่อให้พื้นหลังของช่อง Input คงความขาวบริสุทธิ์ ไม่มัวหมอง
  - **การตรวจสอบผลลัพธ์**:
    - ตรวจสอบผ่าน DevTools: ปุ่ม "บันทึก" กลับมามีสีพื้นหลังเป็นสีม่วงสด `rgb(139, 92, 246)` ตรงกับธีม Violet ที่ผู้ใช้ใช้งาน 100%
    - ปุ่ม "+ เพิ่มรูปภาพ" และไอคอนกระเป๋าเงินมีสีตามธีมตรงเป๊ะทุกจุด
    - `npm run build` ผ่านฉลุย 100%
- **7. แก้ไขข้อผิดพลาด Runtime Error: Cannot access 'Y' before initialization (Circular Chunk Fix in Vite)**:
  - **วิเคราะห์สาเหตุ (Root Cause)**:
    - ใน `vite.config.js` มีการกำหนด `manualChunks` แยกกลุ่ม React Core ออกไปเป็น `vendor-react` (`react`, `react-dom`) ในขณะที่ `scheduler` (ซึ่ง `react-dom` เรียกใช้) และ `react-hook-form` ถูกปล่อยให้อยู่ใน `vendor`
    - ส่งผลให้เกิด Circular Chunk Dependency: `vendor` -> `vendor-react` -> `vendor`
    - Rollup ส่งคำเตือน `Circular chunk: vendor -> vendor-react -> vendor. Please adjust the manual chunk logic for these chunks.`
    - เมื่อรันในบราวเซอร์ ตัวแปร `Y` (React) ใน `react-hook-form` โดนประเมินผลก่อนที่ `vendor-react` จะ Initialize สำเร็จ เกิดข้อผิดพลาด TDZ (Temporal Dead Zone): `Uncaught ReferenceError: Cannot access 'Y' before initialization at vendor-CYXWokaW.js:57:180970`
  - **แนวทางแก้ไข**:
    - ปรับปรุง `manualChunks` ใน `vite.config.js` ให้รวมกลุ่ม `vendor` และ `vendor-react` อยู่ใน Chunk เดียวกัน
    - แยกเฉพาะโมดูลอิสระที่ไม่สร้าง Cycle เช่น `icons` (`lucide-react`) และ `vendor-db` (`@supabase`, `dexie`)
  - **การตรวจสอบผลลัพธ์**:
    - รัน `npm run build`: การแจ้งเตือน `Circular chunk` หายไป 100%
    - รัน `vite preview` และตรวจสอบด้วย Chrome DevTools บน `http://127.0.0.1:4173/`: หน้าเว็บโหลดสมบูรณ์ ไร้ Console Error ใดๆ และหน้าติดตามงานโหลดข้อมูล Realtime สำเร็จ 100%
- **8. แก้ไขปัญหา Infinite Fetch Loop & net::ERR_INSUFFICIENT_RESOURCES ใน Calendar & SyncService**:
  - **วิเคราะห์สาเหตุ (Root Cause)**:
    - ใน `Calendar.jsx` มี `useEffect` คอยดักฟัง `[viewDate.getFullYear(), viewDate.getMonth(), onMonthChange]` เพื่อเรียก `onMonthChange(ym)` เมื่อผู้ใช้เปลี่ยนเดือน
    - แต่ใน `App.jsx` บรรทัดส่ง Props `<Calendar onMonthChange={(ym) => { ... }} />` ถูกเขียนเป็น Inline Anonymous Arrow Function ทำให้เกิดฟังก์ชัน Instance ใหม่ทุกรอบที่ `App` Render
    - เมื่อ `Calendar` ทำงาน `onMonthChange` เปลี่ยน Reference จึง Trigger ให้ `useEffect` ใน `Calendar` รันซ้ำทันที
    - `onMonthChange` ยิง `loadProjectsScoped` -> `applyProjectsData` -> `setAllActivities` ใน `App`
    - เมื่อ `allActivities` เปลี่ยน `App` ก็ Re-render ส่ง `onMonthChange` ใหม่เข้ามาอีกครั้ง ทำให้เกิด **Infinite Re-render / Fetch Loop** วนลูปยิง Supabase วินาทีละหลายสิบครั้ง จนเบราว์เซอร์ Connection Pool เต็มและแจ้งเตือน `net::ERR_INSUFFICIENT_RESOURCES` และ `TypeError: Failed to fetch`
  - **แนวทางแก้ไข 3 ชั้น (3-Layer Robust Fix)**:
    1. **`Calendar.jsx`**:
       - เก็บ `onMonthChange` ไว้ใน `useRef` ป้องกัน Effect รันใหม่เมื่อ Reference ฟังก์ชันภายนอกเปลี่ยน
       - เพิ่ม `lastNotifiedMonthRef` ดักจับเดือนที่เพิ่งเรียกไป หากเดือนเดิม (`currentYm`) จะไม่ยิงซ้ำเด็ดขาด
    2. **`App.jsx`**:
       - ใช้ `useCallback` ครอบฟังก์ชัน `handleCalendarMonthChange` ไม่ให้สร้างฟังก์ชันใหม่ในทุกรอบ Render
    3. **`syncService.js`**:
       - ติดตั้ง **Single-Flight In-Flight Request Deduplication** (`inFlightMonthLoads` Map) หากมี Request ของเดือนเดียวกันกำลังดาวน์โหลดอยู่ ตัวอื่นจะแชร์ Promise ร่วมกัน ไม่ยิงเน็ตเวิร์กซ้ำ
       - ติดตั้ง **Throttle Cache** (`lastFetchedMonthTime`) หากเพิ่งดึงข้อมูลสำเร็จภายใน 3 วินาที จะดึงจาก IndexedDB ทันทีโดยไม่ต้องยิงซ้ำ
  - **การตรวจสอบผลลัพธ์**:
    - `npm run build` ผ่าน 100%
    - ทดสอบผ่าน Preview และ Dev Server ด้วย Chrome DevTools: Loop หายสนิท 100%, Console สะอาด ปราศจาก `ERR_INSUFFICIENT_RESOURCES` หรือ Failed to fetch
- **9. การตรวจสอบความสมบูรณ์ (Verification)**:
  - Build ผ่านฉลุย 100% ด้วย `npm run build` ปราศจาก Circular Chunk Warning หรือ Error
  - ตรวจสอบผ่าน Chrome DevTools ทั้ง Mobile Viewport (390x844) และ Desktop Viewport (1440x900)
  - อัปเดตผัง Codebase Knowledge Graph ด้วย `python -m graphify update .` สำเร็จ เรียบร้อย 100%

### [2026-11-09 - กะดึก (Global Filter Card Modernization & Complete Typography Overhaul)]
- **1. ยกเครื่องแถบตัวกรอง (Filter Card Modernization) ทุกหน้าจอ**:
  - **ลดความหนาและเปลี่ยนปุ่ม Pill เป็น Dropdown**: เปลี่ยนปุ่มฟิลเตอร์สถานะและหมวดหมู่ที่เคยเป็นแถวปุ่มยาวหนาเตอะให้เป็น `<select>` dropdown กะทัดรัด แถวเดียว ทั้งใน `Quotations.jsx`, `Inventory.jsx`, `Staff.jsx`, `Locations.jsx`, `Customers.jsx`, `Finance.jsx`, `Analytics.jsx`
  - **ลบปุ่ม Action/สร้างรายการออกจาก Filter Bar**: นำปุ่มสร้างรายการออกจาก Filter Bar เพราะแต่ละหน้ามีปุ่มหลักในแถบ Header ประจำหน้าจออยู่แล้ว และปุ่มเฉพาะทางของตารางย้ายเข้าไปอยู่ใน Table Header
  - **ปุ่มรีเซ็ตตัวกรอง (`RotateCcw`) ทุกหน้าจอ**: เพิ่มปุ่มไอคอนหมุนรีเซ็ตตัวกรองคืนค่าเริ่มต้นอย่างเป็นมาตรฐานเดียวกัน
- **2. กวาดล้างและปรับปรุงขนาดตัวอักษรให้อ่านง่าย คมชัด ทั่วทั้งระบบ (Complete Legibility Overhaul)**:
  - กำจัดฟอนต์ตัวจิ๋ว (`text-[8px]`, `text-[9px]`, `text-[10px]`, `text-[11px]`) ออกจากโค้ดทั้งหมด 100% (จาก 240+ จุดเหลือ 0 จุดทั้งโปรเจกต์)
  - ปรับเป็น `text-xs` (12px) หรือ `text-sm` (14px) พร้อมน้ำหนัก `font-semibold` / `font-bold` และสีคอนทราสต์สูง (`text-slate-700` / `text-slate-800` / `text-slate-900`) ทำให้อ่านสระบน-ล่างและวรรณยุกต์ภาษาไทยได้อย่างคมชัดสบายตา ทั้งบนคอมพิวเตอร์และมือถือ
  - หน้าจอและคอมโพเนนต์ที่ปรับปรุงครบ 100%:
    - `Quotations.jsx`, `Finance.jsx`, `Inventory.jsx`, `Staff.jsx`, `Locations.jsx`, `Customers.jsx`, `Analytics.jsx`, `Calendar.jsx`, `Artists.jsx`, `Settings.jsx`, `Plans.jsx`, `App.jsx`
    - `BatchDeliveryBanner.jsx`, `ModernDateTimePicker.jsx`, `CustomerQuotationView.jsx`, `CustomerTrackingView.jsx`, `BannedUserModal.jsx`, `SharePreviewModal.jsx`, `UserProfileModal.jsx`, `VenueDetailModal.jsx`, `VenueDirectoryModal.jsx`
- **3. การตรวจสอบความสมบูรณ์ (Verification)**:
  - รัน `npm run build` ผ่าน 100% ภายใน 9.58s ปราศจาก Error หรือ Warning
  - ตรวจสอบผ่าน Chrome DevTools ทั้ง Desktop (1440x900) และ Mobile Viewport (390x844) แสดงผลสวยงาม ไม่ล้นจอ
  - อัปเดตผัง Knowledge Graph ด้วย `python -m graphify update .` เรียบร้อย


### [2026-11-06 - กะค่ำ (Customer Search, Markup High-Contrast UI, Mobile 4-Col Grid & Circular Swatches)]
- **1. ค้นหาลูกค้าเก่าอัตโนมัติในหน้าเสนอราคา ([`src/QuotationsView.jsx`](file:///D:/WebappDreame/Flower2U/src/QuotationsView.jsx))**:
  - ส่ง `customers={savedCustomers}` เข้าไปใน `QuotationsView`
  - ทำ Searchable Autocomplete Combobox ใต้ช่อง "ชื่อลูกค้า / ผู้ติดต่อ / บ้านเบส" ดึงประวัติลูกค้าเก่าทั้งจากฐานข้อมูลลูกค้าและประวัติโปรเจกต์ที่ผ่านมา (แสดงจำนวนงานที่เคยสั่งซื้อ และเบอร์โทร/โซเชียล)
  - กรองชื่อที่ไม่สมบูรณ์ (เช่น `-`) ออกอัตโนมัติ และคลิกเลือกเพื่อเติมชื่อได้ทันที หรือพิมพ์ชื่อลูกค้าใหม่ได้อย่างอิสระ
- **2. ปรับปรุง UX/UI การ์ดบวกอัตรากำไร (% Markup) & ราคาเสนอสุทธิ ([`src/QuotationsView.jsx`](file:///D:/WebappDreame/Flower2U/src/QuotationsView.jsx))**:
  - แก้ไขปัญหาสีหมอง/มืดเวลาเปลี่ยนธีม โดยเปลี่ยนจากพื้นหลังสีผสมมืดๆ มาเป็นการ์ดสีขาวสว่างคมชัด (`bg-white border-slate-200`)
  - ออกแบบปุ่มเลือกเปอร์เซ็นต์กำไรด่วน (`+20%`, `+30%`, `+40%`, `+50%`) เป็น Segmented Control ชัดเจน สว่างตา ไม่กลืนกับพื้นหลัง
  - กล่องราคาเสนอสุทธิ (Final Price) ปรับเป็นกรอบเด่น คมชัด ตัวเลขสีเข้มชัดเจนบนพื้นขาว พร้อมสัญลักษณ์ `฿` ขนาดใหญ่ อ่านง่ายในทุกธีมสี
- **3. โหมดมือถือ: ปรับ Drawer เมนูขยายเป็นตาราง 4 คอลัมน์ต่อแถว ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx))**:
  - ปรับเมนูรองตอนดึง Bottom Sheet ขึ้นมาจากเดิมที่อัดแน่น 7 ไอคอนในแถวเดียว ให้เป็นตาราง `grid-cols-4` (4 ไอคอนต่อแถว) สวยงาม เว้นระยะพอดี ไม่ชิดติดกัน
  - ขยาย `EXPAND_TARGET_H` เป็น 156px รองรับ 2 แถวอย่างลงตัว ลื่นไหล นุ่มนวล
- **4. สีไฮไลท์ปุ่ม (+) และแท็บที่เลือกในโหมดมือถือเปลี่ยนตามธีม ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx))**:
  - ปุ่ม `(+)` ลอยตรงกลางผูกเข้ากับ `theme-logo-bg` เปลี่ยนสี Gradient และเงาตามธีมสีที่เลือกทันที (เช่น Amber, Rose, Emerald ฯลฯ)
  - ไอคอน ข้อความ และจุดบอกสถานะ (Active Dot) ของทุกหน้าจอเปลี่ยนจาก Hardcoded Color เป็นคลาสที่ผูกกับ Dynamic Theme สีเดียวกับระบบ 100%
- **5. ปุ่มเลือกสีธีมทรงกลม พร้อมหลอดดูดสีและสลับ Gradient/Solid แบบลื่นไหล ไม่กระตุก ([`src/SettingsView.jsx`](file:///D:/WebappDreame/Flower2U/src/SettingsView.jsx))**:
  - ออกแบบปุ่มเลือกสีเป็นวงกลมมน (Circular Swatches) พร้อมเครื่องหมายถูก `✓` และวงแหวนสีขาวรอบปุ่มที่เลือก ตรงตาม Screenshot 183053
  - เพิ่มวงกลมหลอดดูดสี (Pipette) พร้อม Color Picker ให้เลือกผสมสีเองได้อย่างอิสระ
  - เพิ่มปุ่มเลือก Display Mode ระหว่าง "ไล่เฉดสี (Gradient)" และ "สีเดียว (Solid)"
  - แก้ปัญหาเลื่อนเลือกสีแล้วกระตุกด้วยการ Debounce การบันทึกลง Database 350ms ทำให้การลากเลือกสีใน Color Picker ลื่นไหลระดับ 60fps

### [2026-11-06 - กะค่ำ (Quotation Modal Add Button Relocation to Bottom UX)]
- **ย้ายตำแหน่งปุ่มเพิ่มรายการในหน้าคำนวณเสนอราคาลงมาไว้ด้านล่างตาม Screenshot 182401 ([`src/QuotationsView.jsx`](file:///D:/WebappDreame/Flower2U/src/QuotationsView.jsx))**:
  - **ส่วนที่ 2 (คำนวณ Backdrop & โครงสร้างป้าย)**:
    - นำปุ่ม `+ เพิ่มรายการป้าย/ฉาก` ออกจาก Header ด้านบน
    - วางแถบ Action Bar ด้านล่างรายการ Backdrop: ฝั่งซ้ายเป็นปุ่ม `+ เพิ่มรายการป้าย/ฉาก` สไตล์ Clean Text Button และฝั่งขวาเป็น Badge สรุปยอดรวม `รวม: ฿{totalBackdropCost}`
  - **ส่วนที่ 3 (รายการดอกไม้ กระดาษ พร็อพ และบริการเสริม)**:
    - นำปุ่ม `+ เพิ่มรายการเสริม` ออกจาก Header ด้านบน
    - วางแถบ Action Bar ที่ขอบล่างของกล่องตาราง: ฝั่งซ้ายเป็นปุ่ม `+ เพิ่มรายการเสริม` และฝั่งขวาเป็น Badge สรุปยอดรวม `รวม: ฿{totalFloralCost}`
  - **แก้ไขปัญหาไอคอนซ้ำซ้อน (+ +)**: ตัดเครื่องหมาย `+ ` หน้าชื่อข้อความออกให้เหลือเฉพาะ `<Plus className="w-4 h-4" />` เพื่อไม่ให้แสดงเครื่องหมายบวกซ้อนกันสองตัว
  - **การตรวจสอบผลงานจริง (Verification)**: ทดสอบเปิด Modal คำนวณเสนอราคา และคลิกเพิ่มทั้ง Backdrop และดอกไม้ผ่าน DevTools พบว่าเพิ่มแถวใหม่ได้ราบรื่น ยอดคำนวณ Subtotal อัปเดตถูกต้อง และ `npm run build` ผ่าน 100% ไร้ Error

### [2026-11-06 - กะค่ำ (Toast Text Cleanup & Multi-Window/Cross-Device Realtime Theme Sync)]
- **ลบชื่อเทคนิคหลังบ้าน (Supabase / Supabase & Realtime) ออกจาก Toast แจ้งเตือนผู้ใช้ทั้งหมด**:
  - ตัดคำว่า `(Supabase)`, `(Supabase & Realtime)`, `(Supabase Auth)` ออกจากข้อความแจ้งเตือนทั้งหมดใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) และ [`src/StaffView.jsx`](file:///D:/WebappDreame/Flower2U/src/StaffView.jsx) เช่น ปรับเป็น "บันทึกการตั้งค่าเรียบร้อยแล้ว", "บันทึกข้อมูลเรียบร้อยแล้ว", "ลบข้อมูลเรียบร้อยแล้ว" เพื่อให้เป็นภาษาสำหรับผู้ใช้งานจริง ไม่หลุดชื่อฐานข้อมูลหลังบ้าน
  - เพิ่ม Option `{ silent: true }` ในการคลิกเลือกธีมสี เพื่อไม่ให้แสดง Toast รบกวนขณะคลิกสลับสีไปมา และจะแสดงแจ้งเตือนเฉพาะเมื่อกดปุ่ม "บันทึกข้อมูลร้าน" จริงๆ เท่านั้น
- **แก้ปัญหาเปลี่ยนสีธีมแล้วหน้าจอ/แท็บอื่นหรือเครื่องอื่นไม่เปลี่ยนแบบ Real-time**:
  - **BroadcastChannel (`flower2u_sync_channel`)**: เพิ่มการส่งข้อความข้ามแท็บ/หน้าจอทันทีที่มีการเปลี่ยนสีหรือบันทึกข้อมูลร้านค้า ทำให้หน้าจออื่นบนเครื่องเดียวกันอัปเดตสีธีมทันทีแบบ 0ms ไม่ต้องรอรีเฟรช
  - **Storage Event Fallback**: ดักจับ `storage` event บน `window` สำรองสำหรับ Cross-Tab Sync
  - **Supabase Realtime for `shop_settings`**: เพิ่มฟังก์ชัน `subscribeToRealtimeSettings` ใน [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js) เพื่อดักจับการเปลี่ยนแปลงของตาราง `shop_settings` จากฝั่ง Supabase และต่อเข้ากับ Realtime Listener ใน `App.jsx` ทำให้เครื่องอื่น (Cross-Device) อัปเดตสีธีมพร้อมกันแบบ Real-time ทันที
  - **แก้ไข Bug Fallback สีธีม**: แก้ไขใน `syncService.js` จากที่เคย fallback เป็น `'rainbow'` ให้เป็น `'violet'` และใน `App.jsx` จากเดิมที่เคยแปลงสี `'rose'` กลับไปเป็น `'violet'` ให้แปลงเฉพาะ `'indigo'` เก่าเท่านั้น เพื่อไม่ให้ไปทับสีที่ผู้ใช้จงใจเลือก

### [2026-11-06 - กะค่ำ (Global Real-time Theme Synchronization & Icon Fix)]
- **แก้ปัญหาเปลี่ยนสีธีมแล้วหน้าจออื่นไม่ Real-time และไอคอนหัวข้อไม่เปลี่ยนสีตามธีม ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) & [`src/SettingsView.jsx`](file:///D:/WebappDreame/Flower2U/src/SettingsView.jsx))**:
  - **สาเหตุ**:
    1. ระบบ CSS Injector (`nexus-theme-styles`) ใน `App.jsx` เคยดักจับเฉพาะคลาส `.text-indigo-*`, `.bg-indigo-*` แต่คอมโพเนนต์และไอคอนรุ่นใหม่ใช้คลาส `violet` เช่น `text-violet-600`, `bg-violet-50` ทำให้เวลาเลือกธีม Amber, Rose, Emerald ไอคอนและหัวข้อเหล่านั้นไม่ยอมเปลี่ยนสีตาม
    2. ปุ่มเลือกธีมใน `SettingsView.jsx` เคยอัปเดตเฉพาะ State ท้องถิ่นโดยไม่อัปเดต `localStorage` และ `saveSystemSettings` แบบทันที ทำให้หน้าจออื่นไม่สะท้อนสีใหม่จนกว่าจะกดบันทึก
  - **การแก้ไข**:
    1. ขยาย `nexus-theme-styles` ใน `App.jsx` ให้ครอบคลุมทั้งคลาส `indigo` และ `violet` ทุกระดับ (text, bg, border, focus, ring, hover, gradient, shadow) เชื่อมโยงกับ CSS Variable `--theme-main`, `--theme-hover`, `--theme-light`
    2. ปรับปุ่มเลือกธีมสีใน `SettingsView.jsx` ให้เซฟลง `localStorage` และซิงค์ `saveSystemSettings` ในทันทีที่คลิกเลือก
  - **ผลลัพธ์**: ไอคอนหัวข้อ (`StoreIcon`, `Shield`, `Database`), Breadcrumb Pill, การ์ดสรุปยอดใน `QuotationsView` และปุ่มเมนูทั้งหมดเปลี่ยนสีตามธีมแบบ Real-time 100% ทันทีที่คลิกเลือก

### [2026-11-06 - กะค่ำ (Brand Logo Dynamic Theme Sync)]
- **แก้ไขสีพื้นหลัง Logo ให้เปลี่ยนตามธีมสีหลักของร้านค้าแบบ Real-time ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx))**:
  - สาเหตุเดิม: คลาสพื้นหลังกล่องโลโก้ถูก Hardcode ค่าสีม่วงไว้ ทำให้เมื่อเลือกธีมอื่น (เช่น Amber, Rose, Emerald, Blue) สีของโลโก้ไม่ยอมเปลี่ยนตาม
  - แก้ไข: ผูกคลาสกล่องโลโก้เข้ากับระบบ `.theme-logo-bg` ใน `nexus-theme-styles` ซึ่งดึงค่าสีจาก `shopInfo.themeColor` โดยตรง ทั้ง Gradient, Solid, และ Rainbow
  - ผลลัพธ์: กล่องโลโก้ `<Clipboard />` และข้อความชื่อร้านจะเปลี่ยนสีตามธีมที่เลือกทันทีแบบเรียลไทม์

### [2026-11-06 - กะค่ำ (Brand Logo & Settings Reversion to Original)]
- **กู้คืนไอคอนโลโก้หลักของร้านค้ากลับเป็น `<Clipboard />` เดิม 100% ([`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx))**:
  - เปลี่ยนไอคอนในกล่อง Sidebar Logo กลับเป็น `<Clipboard className="w-6 h-6 text-white" />` และพื้นหลังสีม่วงไวโอเล็ต `from-violet-500 to-purple-600 shadow-lg shadow-violet-200/50` ตรงตาม Screenshot 173425
  - ยึดมั่นกฎเหล็ก **Surgical Changes & Zero Bloat**: ห้ามเปลี่ยน แก้ หรือเพิ่มสิ่งใดที่ผู้ใช้ไม่ได้สั่งโดยเด็ดขาด

### [2026-11-06 - กะค่ำ (Settings Page UX/UI Layout & Alignment Redesign)]
- **แก้ปัญหาจัดเรียงแปลกๆ ไม่เป็นระเบียบในหน้าตั้งค่าระบบ ([`src/SettingsView.jsx`](file:///D:/WebappDreame/Flower2U/src/SettingsView.jsx)) ตรงตาม Screenshot 172056**:
  - **ปลดล็อกความกว้างหน้าจอ (Responsive Full Width)**:
    - เปลี่ยนจาก `max-w-7xl mx-auto` ที่บีบหน้าจอให้เหลือขอบขาวว่างเปล่าทางขวาเกือบ 500px มาใช้ `w-full flex-1 px-4 sm:px-8 lg:px-10` สอดคล้องกับหน้าอื่นๆ ในระบบ ทำให้ตารางสิทธิ์ (Permissions Matrix) มีพื้นที่แสดงผลครบทุกคอลัมน์ (รวมตำแหน่ง Dev ลูกหม้อจ้ะ) โดยไม่ถูกตัดขอบขวา
  - **กำจัดหัวเรื่องซ้ำซ้อน (Duplicate Title Removal)**:
    - นำบล็อก `<h2>ตั้งค่าระบบ</h2>` และคำอธิบายยืดยาวที่ซ้ำซ้อนกับ Sticky Header ด้านบนออก
    - แทนที่ด้วย **Context Breadcrumb Bar** ที่กระชับและบอกพิกัดชัดเจน: `ระบบ Flower2U / [ชื่อหมวดหมู่ที่เลือก] — คำอธิบายหมวดหมู่` พร้อม Sync Status Indicator
  - **จัดระเบียบปุ่มในหัวการ์ด (Header Actions Grid)**:
    - ปรับ Header ของ Permissions Matrix เป็น `flex flex-col xl:flex-row justify-between items-center`
    - ปุ่ม `+ เพิ่มบทบาทใหม่`, `ค่าเริ่มต้น`, และ `บันทึกสิทธิ์` เรียงแถวเดียวกันอย่างเป็นระเบียบ ไม่หล่นลงมาเป็น 2 แถวที่เกยกัน
  - **ปรับปรุงตารางสิทธิ์การใช้งาน (Permissions Matrix Table UX)**:
    - คอลัมน์แรก (ชื่อโมดูลและคำอธิบาย) เป็น **Sticky Column** (`sticky left-0 bg-white shadow`) พร้อมเส้นแบ่งชัดเจน ทำให้เวลาเลื่อนตารางในแนวนอนยังเห็นชื่อฟังก์ชันเสมอ
    - ปรับส่วนหัวคอลัมน์ของแต่ละบทบาทให้ความกว้างสมดุล (`min-w-[140px] sm:min-w-[160px]`) จัดกึ่งกลางสวยงาม พร้อมแสดง Badge รหัส 2 หลัก และปุ่มลบบทบาทแบบ Hover
    - เปลี่ยน Checkbox เดิมๆ เป็น **Custom Toggle Cells** พื้นหลังสีม่วง Violet พร้อมไอคอน Check สีขาว สะอาดตา สามารถคลิกได้ทั้งช่องตาราง สะดวกต่อการใช้งานบนจอสัมผัสและเมาส์
  - **Sticky Category Sidebar**:
    - เมนูหมวดหมู่ฝั่งซ้ายปรับให้ตรึงตำแหน่งขณะเลื่อนหน้าจอ (`lg:sticky lg:top-16 self-start`) ไม่หลุดจอ
    - ลบการ์ดสถานะส่วนเกินออกตามหลัก Zero Bloat (ไม่ใส่ของที่ไม่จำเป็น)
- **การตรวจสอบผลงานจริง (Verification)**:
  - `npm run build` ผ่าน 100% ไร้ข้อผิดพลาด
  - ตรวจสอบผ่าน DevTools: `tableWidth` 1170px แสดงผลครบทุกคอลัมน์บนหน้าจอ Desktop ไม่มีข้อความตกขอบ และ Console ไร้ Error 100%

### [2026-11-06 - กะค่ำ (Brand Primary Theme #8B5CF6 Violet Restoration & Quotation Section 4 Redesign)]
- **กู้คืนสีธีมหลักประจำแบรนด์ Flower2U เป็นสีม่วงไวโอเล็ต `#8B5CF6` (Violet)**:
  - ผู้ใช้ระบุเจตนาชัดเจนว่าสีเอกลักษณ์หลักของแบรนด์ Flower2U คือ `#8B5CF6` (Violet) สิ่งที่เคยขัดตาไม่ใช่เฉดสีนี้ แต่เป็นสไตล์ AI ที่มักใช้สีน้ำเงินมืด/นีออนม่วงไฟฟ้าตัดกับฉากหลังสีดำ Cyberpunk
  - กู้คืนและกำหนดให้ `#8B5CF6` (`violet`) เป็นอันดับ 1 ใน [`src/constants/appConstants.js`](file:///D:/WebappDreame/Flower2U/src/constants/appConstants.js) และ [`src/SettingsView.jsx`](file:///D:/WebappDreame/Flower2U/src/SettingsView.jsx)
  - เพิ่ม Auto-migration ใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx): หากพบข้อมูลเดิมเป็น `'indigo'` หรือไม่มีค่า จะปรับสู่ `'violet'` (`#8b5cf6`) โดยอัตโนมัติ
  - ปรับองค์ประกอบ UI ทั่วทั้งระบบ (Sidebar, Header Action Buttons, Mobile Navigation Plus, Settings Matrix) ให้ใช้สี `#8b5cf6` (Violet Gradient) ร่วมกับ Neutral White/Slate ที่สว่างและสบายตา
- **ยกเครื่องการ์ดสรุปยอดส่วนที่ 4 ในหน้าคำนวณเสนอราคา ([`src/QuotationsView.jsx`](file:///D:/WebappDreame/Flower2U/src/QuotationsView.jsx)) เป็น Light User-Centric Experience**:
  - ลบการ์ดมืดสไตล์ Cyberpunk (`from-slate-900 via-indigo-950 to-slate-900`) ที่อ่านยากและดูเหมือนวิดเจ็ตโปรแกรมเมอร์
  - ปรับโครงสร้างใหม่ทั้งหมดให้เป็น Flow ทางการเงินที่เข้าใจง่ายสำหรับคนทำงานจริง:
    1. **สรุปสัดส่วนต้นทุน 2 คอลัมน์**: แยกชัดเจนระหว่าง `ต้นทุนป้ายโครงสร้าง (ตร.ม.)` กับ `ต้นทุนดอกไม้ & พัสดุเสริม`
    2. **แถบต้นทุนจริงรวม (Total Cost)**: แถบสีอำพันอบอุ่น (Warm Amber) แสดงยอดรวมต้นทุนจริงทั้งหมดก่อนคิดกำไร
    3. **กำหนดกำไรขาย (% Markup & Final Price)**:
       - ปุ่มเลือกเปอร์เซ็นต์กำไรสำเร็จรูป (`+20%`, `+30%`, `+40%`, `+50%`) พร้อมช่องกรอก % แบบกำหนดเอง
       - ช่องกรอก `ราคาเสนอสุทธิ (Final Price)` เด่นชัด กรอบสีม่วง Violet ไฮไลท์ยอดรวมที่ใช้เสนอราคาลูกค้า
    4. **การ์ดสรุปกำไรสุทธิ (Net Profit & Margin)**: พื้นหลังสีเขียวมรกตสะอาดตา แสดงกำไรสุทธิเป็นจำนวนบาท (`+฿X,XXX`) และสัดส่วน `% margin`
- **การตรวจสอบผลงานจริง (Verification)**:
  - รัน `npm run build` ผ่าน 100% ไม่มีข้อผิดพลาด
  - ใช้ MCP `chrome-devtools` เปิดดูใบเสนอราคา QT-2026-041 บน Local Dev Server ยืนยันว่าการ์ดส่วนที่ 4 แสดงผลเป็นระเบียบ สว่าง ชัดเจน และสะท้อนสี `#8b5cf6` อย่างสมบูรณ์

### [2026-11-06 - กะค่ำ (Global Theme Overhaul to Rose Floral & Settings Page UI Redesign)]
- **แก้ปัญหา UI ดูเหมือน AI Template (กำจัดสีน้ำเงิน/ม่วง Indigo ไฟฟ้า และ Shadow เรืองแสง)**:
  - ผู้ใช้แจ้งว่า UI เดิมมีสีม่วง indigo/electric blue ที่ดูเหมือนเทมเพลตที่ AI เจนเนอเรตมา
  - ปรับระบบธีมหลักของทั้งเว็บไซต์กลับสู่แก่นแท้ของ Flower2U: **Rose / Floral Carmine (`#e11d48` Rose + `#db2777` Pink)** ร่วมกับ Neutral Slate ที่สะอาดตา สว่าง และดูประณีต
  - แก้ไข [`src/constants/appConstants.js`](file:///D:/WebappDreame/Flower2U/src/constants/appConstants.js):
    - ตั้งค่า `themeColors.rose` ให้อยู่ลำดับที่ 1 และเป็น Default หลักของทั้งระบบ
  - แก้ไข [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx):
    - ค่าเริ่มต้น `shopInfo.themeColor = 'rose'`
    - เพิ่ม Auto-migration ใน `localStorage` หากพบค่าเดิมเป็น `'indigo'` จะอัปเกรดเป็น `'rose'` ทันที
    - ซ่อมจุดบกพร่อง CSS syntax ใน CSS injector (`nexus-theme-styles`) สำหรับ `--tw-gradient-stops` พร้อมรองรับ `accent-color` และ `focus:ring` ให้สะท้อนธีมสีหลักทั้งระบบแบบ 100%
    - Sidebar Header Logo: เปลี่ยนจากกล่องสีม่วง AI เป็นกล่องไล่เฉด Rose/Pink พร้อมไอคอน `<Sparkles />`
    - Sidebar Nav Active Button: เปลี่ยนเป็น `bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-lg shadow-rose-200/60`
    - Header Action Buttons (เพิ่มแผนงาน, เพิ่มงาน, คำนวณเสนอราคา, เพิ่มพนักงาน): เปลี่ยนเป็น Rose Floral Gradient
    - Mobile Navigation Bar Center Plus Button: ปรับเป็น Rose Gradient พร้อมเงา Rose นุ่มนวล
  - ยกเครื่อง UI หน้าตั้งค่าระบบ ([`src/SettingsView.jsx`](file:///D:/WebappDreame/Flower2U/src/SettingsView.jsx)) ให้ตรงตามความต้องการ:
    - ปรับ Category Nav ด้านซ้ายให้ปุ่ม Active เป็น Rose Floral Card
    - ตารางสิทธิ์การใช้งาน (Roles & Permissions Matrix):
      - หัวเรื่องใช้ไอคอน `<Shield className="text-rose-600" />`
      - ปุ่ม `+ เพิ่มบทบาทใหม่`: Soft tinted rose พร้อมขอบ
      - ปุ่ม `บันทึกสิทธิ์`: Rose gradient button
      - Badge รหัสตำแหน่งในหัวคอลัมน์ (`รหัส 11`, `รหัส 21`, ...): Soft Rose/Pink pills
      - กล่องข้อความแจ้งเตือนด้านล่าง: กรอบและพื้นหลัง Rose โทนอบอุ่น
      - Checkboxes: เปลี่ยนสี Accent เป็น Rose แดงกุหลาบ
    - Modal เพิ่มบทบาทใหม่ (`isAddRoleModalOpen`):
      - หัว Modal และไอคอน UserPlus สี Rose
      - Pill คัดเลือกหน้าจอและสิทธิ์พิเศษที่เลือกเปลี่ยนเป็น Rose Pills สวยงาม
      - ปุ่มสร้างบทบาทใหม่สี Rose Gradient
    - หน้าข้อมูลร้านค้า & แบรนด์ (Shop Branding):
      - ปุ่มอัปโหลดโลโก้สี Rose
      - ตัวเลือกธีมสีหลักแสดง "Rose (ชมพูกุหลาบ - ธีมหลัก Flower2U)" เป็นตัวเลือกเด่นแรกสุด
    - หมวดตัวเลือกระบบ (ListManager & SortableListManager):
      - ไอคอนและปุ่มเพิ่มเป็นโทน Rose ทั้งหมด
    - หน้าฐานข้อมูลและคลาวด์ซิงค์:
      - ปรับการ์ด Supabase Cloud เป็น Rose Card และ Role-Based Guard เป็น Neutral Slate ไม่ใช้สีม่วง AI อีกต่อไป
  - **การทดสอบจริง (Verification)**:
    - ทดสอบรัน `npm run build` ผ่านสมบูรณ์ (8.14s) ไร้ข้อผิดพลาด
    - ใช้ MCP `chrome-devtools` จำลองหน้าจอจริง ถ่ายภาพแคปเจอร์ทั้ง 4 หน้าจอและโมดอลยืนยันสี Rose Floral เรียบร้อย 100%

### [2026-11-06 - กะดึก (Analytics View Layout Optimization - Move Category Chart to 2x2 Grid)]
- **แก้ปัญหาความสูงเกินไปของการ์ด "สัดส่วนหมวดหมู่งาน" บน PC ([`src/AnalyticsView.jsx`](file:///D:/WebappDreame/Flower2U/src/AnalyticsView.jsx))**:
  - **สาเหตุเดิม**: การ์ด "สัดส่วนค่าใช้จ่ายสูงสุด" และ "สัดส่วนหมวดหมู่งาน" ถูกวางไว้ข้างกันใน `grid grid-cols-2` ทำให้เมื่อร้านมีหมวดหมู่ค่าใช้จ่ายจริงจำนวนมาก (เช่น 15-30 รายการ) การ์ดค่าใช้จ่ายฝั่งซ้ายจะสูงขึ้น และดึงให้การ์ดหมวดหมู่งานฝั่งขวายืดตัวสูงตามจนเกิดพื้นที่ว่างขนาดใหญ่
  - **การปรับปรุง Layout แบบเป็นระเบียบ**:
    - **คงการ์ด "สัดส่วนค่าใช้จ่ายสูงสุด" ไว้ตามเดิม 100%**: ไม่ตัดทอนหรือบีบอัดรายการค่าใช้จ่าย ให้แสดงผลในแถวของตัวเองอย่างอิสระ ไม่ดึงความสูงของการ์ดอื่น
    - **ย้ายการ์ด "สัดส่วนหมวดหมู่งาน" ไปยังตำแหน่งที่ 4 ในหมวด Top Performers**: เดิมหมวด Top Performers มี 3 การ์ด (อันดับศิลปิน, อันดับลูกค้าทำเงิน, อันดับลูกค้าจ้างงาน) ซึ่งทำให้ช่องล่างขวาเป็นพื้นที่ว่างเปล่า การย้ายหมวดหมู่งานมาต่อท้ายทำให้ได้กริด 2x2 ที่สมดุล สวยงาม และเต็มพื้นที่ทุกช่อง
    - **ปรับ DonutChart ให้เป็น Responsive Side-by-Side**: บน PC วางวงแหวน Donut ไว้ฝั่งซ้าย และรายชื่อหมวดหมู่พร้อม Badge จำนวนงานไว้ฝั่งขวา รองรับ Scrollbar เมื่อมีหมวดหมู่จำนวนมาก และจำกัดความสูงให้พอดีกับ `max-h-[400px]` เหมือนกับการ์ดอื่นๆ ในกริด
  - **การทดสอบยืนยันผล**:
    - ทดสอบรัน `npm run build` ผ่านสมบูรณ์ (10.40s)
    - ใช้ MCP `chrome-devtools` ทดสอบทั้งโหมดปกติและโหมดเลือกดู "ทั้งหมด" (มีค่าใช้จ่าย 30+ รายการ) พบว่าการ์ดค่าใช้จ่ายขยายได้อย่างอิสระ ขณะที่กริด 2x2 ด้านล่างสูงเท่ากันทุกช่อง และ DonutChart แสดงผลสวยงามทั้งบน PC และ Mobile

### [2026-11-06 - กะค่ำ (Quotation Alignment, Comma Formatting, Theme Engine 120 FPS & Cross-Tab/All-Page Realtime Sync)]
- **แก้ปัญหาช่องรายการไม่ตรงกันในแถวพัสดุและดอกไม้เสริม ([`src/QuotationsView.jsx`](file:///D:/WebappDreame/Flower2U/src/QuotationsView.jsx)) ตรงตาม Screenshot 192126**:
  - เปลี่ยนคอนเทนเนอร์แถวจาก `items-center` เป็น `items-start`
  - กำหนดความสูงมาตรฐาน `h-[38px]` ให้กับทุกคอลัมน์ (Col 1 Input, Col 2 หน่วย, Col 3 จำนวน, Col 4 ราคาต่อหน่วย, Col 5 รวมเงิน, Col 6 ปุ่มลบ)
  - ทำให้กล่อง Input ทุกช่องและตัวเลขรวมเงินอยู่บนระนาบแนวนอนเดียวกันเป๊ะ แม้ช่องชื่อรายการจะมีข้อความย่อย "รายการกำหนดเอง (นอกคลังพัสดุ)" หรือแท็กเปรียบเทียบกำไร-ขาดทุนอยู่ด้านล่าง
- **ใส่เครื่องหมายจุลภาค (,) ในช่องราคาเสนอสุทธิ และจัดระเบียบ Typography ([`src/QuotationsView.jsx`](file:///D:/WebappDreame/Flower2U/src/QuotationsView.jsx)) ตรงตาม Screenshot 192221**:
  - เปลี่ยนจาก `<input type="number">` เป็น `<input type="text" inputMode="numeric">` ที่รองรับการแปลงตัวเลขแบบมี `,` คั่นหลักพันอัตโนมัติ (`Number(finalPrice).toLocaleString('en-US')`) ช่วยให้อ่านยอดเงินหลักแสน/หลักล้านได้ง่ายดาย (เช่น `5,855,616`)
  - คลีนข้อความด้านซ้าย: ปรับเป็น `ราคาเสนอสุทธิ (Final Price)` พร้อมคำบรรยายสั้นกระชับบรรทัดเดียว `ยอดรวมสุทธิในใบเสนอราคา` ตัดคำฟุ่มเฟือยและเครื่องหมายดอกจันที่ตกบรรทัดออก
- **เครื่องยนต์ธีมสีแบบ GPU-Accelerated และการซิงค์ข้ามหน้าจอ/ข้ามแท็บ Realtime ([`src/utils/themeManager.js`](file:///D:/WebappDreame/Flower2U/src/utils/themeManager.js), [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx), [`src/InventoryView.jsx`](file:///D:/WebappDreame/Flower2U/src/InventoryView.jsx), [`src/SettingsView.jsx`](file:///D:/WebappDreame/Flower2U/src/SettingsView.jsx)) ตรงตาม Screenshot 191946 & 192344**:
  - สร้างโมดูล `themeManager.js` ควบคุม CSS Variables บน `:root` (`--theme-main`, `--theme-hover`, `--theme-light`, `--theme-shadow`, `--theme-logo-bg`, `--theme-gradient-image`) ฉีดสไตล์ชีตครั้งเดียว รันลื่นระดับ 120+ FPS (เวลาประมวลผล 0.12ms ต่อเหตุการณ์ ตัดปัญหาการกระตุก 268ms ได้ 100%)
  - แก้ไขปุ่ม Action หลักในหน้าอื่นๆ ที่เคย Fix สีตายตัว (`bg-amber-600` คลังพัสดุ, `bg-sky-600` สถานที่, `bg-pink-600` ลูกค้า, `bg-emerald-600` การเงิน) ให้เปลี่ยนตามธีมสีของระบบอัตโนมัติ
  - แก้ไขปัญหาข้อความตกหล่นใน BroadcastChannel โดยเปลี่ยนมาใช้ Singleton `broadcastShopInfoSync` ป้องกันการสั่ง `.close()` เร็วกว่าที่กระบวนการ IPC จะส่งข้อความ
  - เชื่อมโยง Supabase Realtime และ BroadcastChannel ใน `App.jsx` ให้เรียก `applyThemeVariables` ทันทีที่ข้อมูลธีมเปลี่ยน ทำให้แท็บอื่นหรือจออื่นเปลี่ยนสีตามทันทีแบบ Real-time
- **การทดสอบยืนยันผล (Verification)**:
  - บิลด์ผ่าน `npm run build` ใน 7.63s สะอาด 100%
  - ทดสอบจริงบน Chrome DevTools: ตรวจสอบความตรงของช่องในแถวรายการเสริม, พิมพ์ทดสอบยอดเงิน `5855616` แสดงผลเป็น `5,855,616`, และสลับหน้าไปยัง `/inventory` กับ `/venues` พบว่าปุ่มและองค์ประกอบทั้งหมดเปลี่ยนสีตามธีมทันที

### [2026-11-06 - กะเย็น (Quotation Floral & Inventory Direct Integration & Cost Auto-Calculation)]
- **ยกเครื่องระบบเลือกพัสดุและคำนวณต้นทุนในหน้าใบเสนอราคา ([`src/QuotationsView.jsx`](file:///D:/WebappDreame/Flower2U/src/QuotationsView.jsx)) ตรงตาม Screenshot 162139**:
  - **ตัดส่วนเกิน (Zero Bloat)**:
    - นำแถบ **"แม่แบบด่วน"** (`handleAddFloralPreset`) ออก 100% ตามคำสั่ง
    - นำปุ่ม **"📦 เลือกจากคลังพัสดุ"** ที่ส่วนหัว และ Modal ย่อยขนาดใหญ่ (`isInventoryPickerOpen`) ออก เนื่องจากระบบเชื่อมต่อตรงในแถวแล้ว
  - **ระบบ Searchable Combobox & Dropdown ในแถวรายการเสริม**:
    - ช่อง "ชื่อรายการ" เปลี่ยนเป็น Combobox ที่สามารถพิมพ์ค้นหาพัสดุในคลัง หรือพิมพ์ชื่อรายการกำหนดเองได้อิสระ
    - หากไม่มีในคลัง สามารถกดตัวเลือก "➕ ใช้ชื่อนี้: ... (รายการกำหนดเอง / นอกคลัง)" หรือพิมพ์แล้วเลื่อนผ่านได้ทันที
  - **แสดงสถานะและสต็อกคงเหลือเรียลไทม์ (Stock Level & Low-Stock Alerts)**:
    - ดึงข้อมูลจาก Local Dexie (`db.inventory_items`) และ Props `inventoryItems` แบบ Local-First
    - แจ้งเตือนสถานะสต็อกทั้งใน Dropdown และใต้ช่องชื่อรายการ:
      - `❌ หมดสต็อก (0 {unit})` (Badge แดง) หากไม่มีของในคลัง
      - `⚠️ ใกล้หมด! เหลือ X {unit}` (Badge ส้ม) หากจำนวนคงเหลือ $\le$ จุดแจ้งเตือน
      - `✓ คงเหลือ: X {unit}` (Badge เขียว/Slate)
      - แจ้งเตือนใต้ช่องจำนวนหากกรอกจำนวนมากกว่าที่มีในสต็อก (`⚠️ เกินสต็อก (มี X)`)
  - **ดึงราคาต้นทุนอัตโนมัติและระบบเปรียบเทียบกำไร (Cost Pulling & Margin Comparison)**:
    - เมื่อเลือกพัสดุจากคลัง ระบบจะดึง `average_cost` (ราคาต้นทุนที่ซื้อมา) มาเป็นราคาเริ่มต้นทันที เพื่อให้ไม่ต้องนั่งจำราคาของแต่ละอย่าง
    - แสดงป้าย `🏷️ ทุนคลัง: ฿...` ใต้รายการ
    - แสดงป้ายคำนวณส่วนต่างกำไร/ขาดทุนแบบเรียลไทม์เมื่อปรับราคาเสนอขายลูกค้า:
      - `+฿... กำไร (...%)` (Badge เขียว)
      - `⚠️ ต่ำกว่าทุน -฿...` (Badge แดง)
      - ปุ่มคลิกเดียว `ดึงราคาทุน` เพื่อคืนค่าราคาเสนอขายให้เท่ากับต้นทุนคลัง
  - **การทดสอบยืนยันผล**: ตรวจสอบ UI จริงผ่าน `chrome-devtools` (MCP) ทั้งการเปิด Dropdown ค้นหา ดึงต้นทุน และการแจ้งเตือนสต็อก พร้อมทดสอบบิลด์ผ่าน `npm run build` ใน 11.38s สะอาดปราศจาก Error

### [2026-11-06 - จัดทำ Master Roadmap & Agent Onboarding Blueprint พร้อมไดอะแกรมสถาปัตยกรรมครบวงจร]
- **จัดทำพิมพ์เขียวและโรดแมปกลางระบบ [`ROADMAP.md`](file:///D:/WebappDreame/Flower2U/ROADMAP.md) สำหรับส่งต่องานระหว่าง AI Agents และทีมพัฒนา**:
  - **สร้างไดอะแกรมสถาปัตยกรรมระบบ (Mermaid Flowchart)**: อธิบายความสัมพันธ์ของ Client Layer (React 19), Local Data Engine (Dexie IndexedDB v1-v5), Sync Engine (syncService.js), Cloud Backend (Supabase PostgreSQL) และ External Integrations
  - **สร้างผังลำดับกระบวนการเงิน 4 ขั้นตอน (Standard 4-Step Financial Sequence)**: ตอกย้ำลำดับ 1. เงินศิลปิน (Support Money) ➔ 2. รายได้ (Revenue) ➔ 3. ค่าใช้จ่าย (Expenses) ➔ 4. กำไรสุทธิ (Net Margin) พร้อม Sequence Diagram การบันทึกและซิงก์ข้อมูลธุรกรรม
  - **สร้างผังความสัมพันธ์ฐานข้อมูล (Mermaid ERD)**: รวบรวม 13 ตารางหลักของระบบ ครอบคลุมโปรเจกต์ การเงิน ใบเสนอราคา พัสดุ สถานที่จัดส่ง และสิทธิ์บทบาทพนักงาน
  - **สารบัญและหน้าที่ของ 11 วิวหลักในระบบ**: ระบุเส้นทางไฟล์และจุดประสงค์ของทุกหน้าจอ เพื่อให้ Agent ตัวต่อไปค้นหาและต่อยอดโค้ดได้ทันที
  - **สรุปกฎเหล็ก 7 ข้อสำหรับ Agent (Non-Negotiable Directives)**: ตอกย้ำกฎห้าม Git add/commit/push, กฎ Directive 11 ห้าม Native UI, กฎการป้องกันบั๊กเส้นสีดำบนตาราง, กฎ Local-First Zero-Egress, และโครงสร้าง Modal แบบ Silky-Smooth
  - **แผนที่ก้าวต่อไป (Phase 4 Milestones)**: วางผังงานรอพัฒนา เช่น ท่อส่งข้อมูล Expense-to-Inventory, วงจร Reusable Flower Salvage, Vendor Intelligence และ Realtime Subscriptions
  - **คู่มือ Agent Onboarding Quickstart**: ผัง 5 ขั้นตอนสำหรับ Agent ใหม่เริ่มงานได้ทันที
- **ปรับปรุง [`README.md`](file:///D:/WebappDreame/Flower2U/README.md)**: ยกระดับจาก Default Vite Template เป็นคู่มือแนะนำโปรเจกต์ฉบับสมบูรณ์ พร้อมเชื่อมโยงเอกสารสำคัญทั้งหมด
- **ตรวจสอบความสมบูรณ์**: รัน `npm run build` สำเร็จ 100% ปราศจากข้อผิดพลาด

### [2026-11-05 - กะบ่าย/เย็น (Table Black Line Glitch Elimination & Financial Ledger Overhaul)]
- **แก้ไขปัญหาเส้นสีดำกวนใจบนตารางทุกหน้าจอแบบเบ็ดเสร็จ (Eliminate Table Black Line Glitch 100%)**:
  - **สาเหตุที่แท้จริง**:
    1. Tailwind CSS v4 รีเซ็ต `table`, `th`, `td` โดยไม่มีการประกาศ `border-color` เริ่มต้น ทำให้เบราว์เซอร์ Chromium ดึงค่า `currentColor` ของข้อความ (`text-slate-900` / `#1e293b` หรือ `oklch(0.279 ...)`) มาใช้เป็นสีขอบเริ่มต้น
    2. แถว `<tr>` ทุกตารางในระบบมีคลาส `transition-colors` ซึ่ง Tailwind สั่ง transition คุณสมบัติ `border-color` ไปด้วย (150ms) ทุกครั้งที่มีแถวใหม่ถูก Render เข้ามาใน DOM (เช่น ตอนกดเพิ่ม/ลบรายการ หรือตอนเลื่อนจอเกิด Infinity Loading)
    3. ระหว่างที่แถวใหม่กำลังโหลด สีของเส้นขอบจะค่อยๆ เปลี่ยนจากสีดำ (`currentColor`) เป็นสีเทาอ่อน ทำให้สายตามองเห็นเป็นเส้นสีดำเข้มกะพริบหรือค้างอยู่บนจอ
    4. เมื่อตารางเกิดการขยายขนาด (Overflow) บนระบบปฏิบัติการ Windows Chromium จะวาดแถบ Scrollbar สีดำทึบของระบบลงบนขอบล่าง/ขอบข้างของตาราง
  - **วิธีแก้ไขใน [`src/index.css`](file:///D:/WebappDreame/Flower2U/src/index.css)**:
    - บังคับ `border-color: #f1f5f9` (Slate-100) ลงบน `table`, `thead`, `tbody`, `tfoot`, `tr`, `th`, `td` ทุกตัวในระดับ Global เพื่อไม่ให้ตกไปเป็น `currentColor` สีดำอีกต่อไป
    - จำกัด `transition-property` ของ `table tr` ให้ Transition เฉพาะ `background-color`, `opacity`, `transform` เท่านั้น โดยตัด `border-color` ออกจาก Animation 100%
    - ปรับแต่ง Scrollbar ทั่วทั้งระบบ (`::-webkit-scrollbar` & `scrollbar-color`) ให้เป็นสี Slate-300 มนกลม โปร่งใส ป้องกันไม่ให้เบราว์เซอร์ดึง Scrollbar สีดำของ Windows มาแสดง
  - **การทดสอบยืนยันผล**: ตรวจสอบด้วย DevTools และวิเคราะห์ Pixel ค่าสีในภาพถ่าย พบว่าเส้นสีดำ RGB(43, 55, 74) หายไป 100% ทุกตาราง (`InventoryView`, `PlansView`, `FinanceView`, `StaffView` ฯลฯ) ไม่ว่าจะเกิดการเลื่อนจอหรือ Infinity Loading

- **ยกเครื่องตารางบัญชีรายรับ-รายจ่ายหน้าการเงิน (`FinanceView.jsx`) ตรงตามแบบ Screenshot 161214 & 161324**:
  - ปรับหัวตาราง Desktop View เป็น 8 คอลัมน์มาตรฐาน:
    1. `วันที่/เวลา`: วันที่ (พ.ศ.) บรรทัดบน (ตัวหนา) / เวลา (น.) บรรทัดล่าง (ตัวจาง) สวยงามชัดเจน
    2. `เลขที่บิล`: รหัสโปรเจกต์/เลขที่รายการ Font-mono สีฟ้า/น้ำเงินชัดเจน
    3. `รายละเอียด`: แสดงชื่อโปรเจกต์และรายการสินค้า/ค่าใช้จ่ายเป็นบรรทัดข้อความปกติ อ่านง่าย ไม่เป็นกล่องย่อยตัวเล็ก (ตามคำขอ "เอาแค่ข้อความไปใส่ช่องและก็จัดระเบียบเป็นทีละบรรทัด")
    4. `ประเภท/หมวดหมู่`: Badge แสดงประเภท (`[เงินศิลปิน]`, `[รายรับ]`, `[รายจ่าย]`) พร้อมแท็กหมวดหมู่งาน
    5. `ลูกค้า / ศิลปิน`: **วางศิลปินไว้ด้านบน** ด้วยไอคอน `Sparkles` สี Indigo ชัดเจน และชื่อลูกค้าอยู่บรรทัดล่างตามคำสั่งโดยเคร่งครัด
    6. `จำนวนเงิน`: แสดง `+฿...` สีเขียวสดใส (Emerald) สำหรับเงินสนับสนุน/รายรับ และ `-฿...` สีแดง (Rose) สำหรับรายจ่ายจริง
    7. `สถานะ`: Badge มนกลม แสดงสถานะการชำระเงิน (`✓ ชำระแล้ว`, `รอชำระ`, `มัดจำ`)
    8. `ดำเนินการ`: ปุ่มดูสลิปโอนเงิน (Receipt), ปุ่มดูรายละเอียดโปรเจกต์ (Eye), และปุ่มเพิ่มรายการด่วน (Plus)
  - Mobile View: แสดงเป็นการ์ดสัมผัสพร้อมเรียงศิลปินไว้ด้านบนลูกค้า และจัดระเบียบตัวเลขตามลำดับการเงินสากล

- **ยกเครื่องหน้าต่างบันทึกรายการใหม่ (Manual Transaction Modal) ตาม Screenshot 161654, 161721, 161806**:
  - **Header**: หัวข้อ "เพิ่มรายการใหม่" พร้อม Subtitle "MANUAL TRANSACTION" และไอคอนสถานะเปลี่ยนตามประเภท
  - **ปุ่มเลือกรายรับ-รายจ่ายแบบการ์ดปุ่มกด (No Dropdown)**: การ์ดใหญ่ 2 ช่อง `[ ↗ รายรับ ]` (กรอบเขียวเมื่อเลือก) และ `[ ↘ รายจ่าย ]` (กรอบแดงเมื่อเลือก) สลับสถานะได้ทันที
  - **ช่องวันและเวลาทำรายการอยู่บนสุด**: วางคู่กับเลขที่รายการ (`INC-รอการบันทึก` / `EXP-รอการบันทึก`) โดยใช้วันและเวลาผ่าน `<ModernDateTimePicker hasTime={true} />` (ตรงตาม Directive 11)
  - **ตารางรายการสินค้าและบริการ (Dynamic Multi-Row Line Items)**:
    - ปุ่ม `+ เพิ่มรายการ` เพิ่มแถวใหม่ได้เรื่อยๆ
    - แต่ละแถวประกอบด้วย: `รายละเอียด` (ช่องพิมพ์ชื่อสินค้า), `จำนวน`, `ราคา/หน่วย`, `รวม (บาท)` คำนวณอัตโนมัติ และปุ่มถังขยะลบแถว
  - **กล่องสรุปคำนวณเงิน + ส่วนลด + ภาษี**:
    - แสดงยอด `รวมเป็นเงิน` (Subtotal)
    - ช่องกรอก `ส่วนลด` พร้อมปุ่มสลับหน่วย `[ บาท | % ]`
    - ตัวเลือก `การคิดภาษี`: วิทยุ 3 ทางเลือก `รวม VAT` (7% ในตัว), `แยก VAT` (+7%), และ `ไม่มี VAT` (0% เริ่มต้น)
    - การ์ด `ยอดสุทธิ` (Net Total Hero Card): การ์ดสีฟ้าไล่เฉด Blue Gradient พร้อมไอคอน Pulse/Heartbeat และยอดเงินสุทธิตัวหนาใหญ่
  - ระบบบันทึกรองรับการเพิ่มรายการเข้าโปรเจกต์เดิม หรือสร้างโปรเจกต์ใหม่อัตโนมัติหากยังไม่มีรหัสในระบบ พร้อมคำนวณและซิงก์ตรงสู่ Supabase ทันที

### [2026-11-05 - กะเช้า/บ่าย]
- **ขยาย Schema บน Supabase รองรับข้อมูลพนักงาน & ระบบบทบาท/สิทธิ์กำหนดได้อิสระ (Custom Roles & Page Permissions)**:
  - **SQL Migration Script**: สร้างไฟล์ [`database_scripts/add_staff_columns_and_custom_roles.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_staff_columns_and_custom_roles.sql) ประกอบด้วย:
    - เพิ่มคอลัมน์ในตาราง `public.staff_users`: `citizen_id` (เลขบัตร ปชช.), `birth_date` (วันเกิด พ.ศ.), `address` (ที่อยู่), `emergency_contact` (ผู้ติดต่อฉุกเฉิน), `hire_date`, `bank_account_no`, `bank_name`, `note`, `email`, `phone`
    - สร้าง/อัปเกรดตาราง `public.roles`: รองรับ `name` (unique key), `code` (รหัส 2 หลัก เช่น 11, 21, 31, 41, 51...), `label` (ชื่อภาษาไทย), `description`, `allowed_pages TEXT[]` (รายชื่อหน้าที่มองเห็นได้ในเมนู), action flags (`can_edit_pricing`, `can_delete_project`, `can_borrow_tools`, `can_manage_users`), และ `is_system_role` (ป้องกันลบบทบาทหลัก)
    - ลงทะเบียน Default Roles (Admin, Technician, Driver, Accountant) ครบ 11 โมดูลระบบ และสร้าง RLS Policies (SELECT/INSERT/UPDATE/DELETE)
  - **ระบบสิทธิ์และบทบาทอิสระในหน้าตั้งค่า (`SettingsView.jsx`)**:
    - ดึงบทบาทจาก Supabase `roles` table เมื่อเปิดหน้า
    - เพิ่มปุ่ม `+ เพิ่มบทบาทใหม่` พร้อม Modal กรอกชื่อตำแหน่ง, Key ระบบ, รหัส 2 หลัก (Auto-suggest 51, 61, 71...), คำอธิบาย, และ Checkbox เลือกหน้าที่มองเห็นได้ + สิทธิ์พิเศษ
    - หัวตาราง Roles & Permissions Matrix แสดงบทบาททั้งหมดแบบไดนามิก พร้อมปุ่มลบบทบาทที่ไม่ใช่ System Role (มี ConfirmDialog เตือนก่อนลบ)
    - ปุ่ม "บันทึกสิทธิ์" ทำการ Upsert ข้อมูลบทบาทลง Supabase `roles` table และเซฟลง `localStorage.getItem('f2u_role_permissions')` พร้อมส่ง CustomEvent `'f2u_permissions_updated'` ให้ทั้งแอพอัปเดตเมนูทันที
  - **เชื่อมต่อหน้าข้อมูลพนักงาน (`StaffView.jsx`) แบบ Dynamic**:
    - รองรับบทบาทที่สร้างใหม่: ตัวกรองด้านบน (Role Pills) และ Dropdown ใน Modal เพิ่ม/แก้ไขพนักงาน ดึงจาก `activeRoleDefinitions` ที่ผสานบทบาทใหม่แบบเรียลไทม์
    - เพิ่มช่องกรอก "วันเดือนปีเกิด (พ.ศ.)" ด้วย `<ModernDateTimePicker hasTime={false} />` (ตาม Directive 11 ห้ามใช้ native date picker)
    - หน้าต่างประวัติพนักงาน (Staff Dossier Modal) แสดงวันเดือนปีเกิดด้วย `formatDate()`
  - **หน้าต่างโปรไฟล์ของฉัน (`UserProfileModal.jsx` & `SettingsView.jsx`)**:
    - เพิ่มฟิลด์ "วันเดือนปีเกิด (พ.ศ.)" ด้วย `<ModernDateTimePicker hasTime={false} />`
    - ป๊อปอัปโปรไฟล์มุมซ้ายล่างมีเพียง 2 เมนู: "โปรไฟล์ของฉัน" และ "ออกจากระบบ" (ตัดเมนูตั้งค่าและสิทธิ์ออกเพื่อความคลีน)
  - **ซิงก์ข้อมูลสองทิศทาง (`syncService.js`)**: อัปเดต `STAFF_COLUMNS` และ `ROLE_COLUMNS` ให้ครอบคลุมฟิลด์ใหม่ทั้งหมด

### [2026-11-05 - กะดึก]
- **ยกเครื่อง UX/UI ของ Modal ทุกตัวในระบบให้ลื่นไหล (Silky-Smooth Modal Architecture)**:
  - **โครงสร้าง Modal มาตรฐานใหม่**:
    - **Sticky Header**: ส่วนหัวติดหนึบด้านบน มี Icon เด่น, Title, Subtitle และปุ่มปิด `X` (มี active scale)
    - **Scrollable Body**: ตัวฟอร์มและเนื้อหาอยู่ภายใน `<div className="overflow-y-auto flex-1 overscroll-contain">` เลื่อนดูได้ลื่นไหล ไม่ดึงส่วนหัวหรือท้าย
    - **Sticky Footer**: แถบปุ่ม Action ด้านล่าง (บันทึก / ยกเลิก / โคลน / ลบ) อยู่ด้านนอก Scroll Container ติดหนึบด้านล่างเสมอ (`bg-slate-50/90 backdrop-blur-sm border-t p-4`) กดเซฟได้ทันทีไม่ต้องเลื่อนลงไปล่างสุด
    - **Responsive Bottom-Sheet**: บนจอมือถือ/แท็บเล็ตแสดงผลเป็นแผ่น Bottom-Sheet เลื่อนขึ้นจากด้านล่าง (`rounded-t-3xl sm:rounded-3xl max-h-[92dvh]`), ระยะกด $\ge 44$px
    - **Escape Key & Backdrop Click**: รองรับการกดปุ่ม `Escape` บนคีย์บอร์ดเพื่อปิด Modal ทุกตัวอย่างรวดเร็ว พร้อมคลิกพื้นหลังโปร่งแสง Blur เพื่อปิด
  - **นำไปใช้งานครบถ้วนทุกวิว**:
    - `StaffView.jsx`: Modal เพิ่ม/แก้ไขพนักงาน (`isModalOpen`) และ Modal ประวัติพนักงาน (`isDetailModalOpen`)
    - `ArtistsView.jsx`: Modal สร้าง/แก้ไขศิลปิน (`isModalOpen`) และ Modal ข้อมูลผลงานศิลปิน (`isDetailModalOpen`)
    - `CustomersView.jsx`: Modal เพิ่ม/แก้ไขลูกค้า (`isModalOpen`)
    - `QuotationsView.jsx`: Modal คำนวณต้นทุนเสนอราคา (`isModalOpen`) และ Modal ตั้งค่าราคากลางวัสดุ (`isRatesModalOpen`)
    - `InventoryView.jsx`: Modal เพิ่ม/แก้ไขพัสดุ (`isItemModalOpen`) และ Modal ยืมอุปกรณ์ (`isLoanModalOpen`)
    - `VenuesView.jsx`: Modal เพิ่ม/แก้ไขสถานที่จัดส่ง (`isCreateModalOpen`)
    - `VenueDetailModal.jsx`: Modal ลายแทงพิกัดจุดโหลดของจริง
    - `VenueDirectoryModal.jsx`: Modal คลังลายแทงสถานที่
    - `FinanceView.jsx`: Modal แก้ไขรายการ (`isEditTxModalOpen`) และ Modal เพิ่มรายการด่วน (`isAddTxModalOpen`)
    - `App.jsx`: เพิ่มคีย์ลัด `Escape` สากล ปิดโปรเจกต์ Modal, Delete Confirm, และ Share Modal
    - `SharePreviewModal.jsx`: เพิ่มคีย์ลัด `Escape`

- **ปรับปรุงระบบ Filter หน้าพนักงานใหม่ทั้งหมด (`StaffView.jsx`)**:
  - **Interactive KPI Cards**: เปลี่ยนการ์ดสรุปสถิติด้านบนทั้ง 5 ใบ (พนักงานทั้งหมด, ผู้ดูแลระบบ, ช่างจัดดอกไม้, พนักงานขับรถ, ฝ่ายบัญชี) ให้สามารถกดคลิกเพื่อกรองข้อมูลได้ทันที มี Ring ขอบสีและจุดบอกสถานะการเลือก
  - **Segmented Role Toolbar**: เพิ่มแถบแท็บตำแหน่งงานพร้อม Badge ตัวเลขจำนวนคน (ทั้งหมด, ผู้ดูแลระบบ, ช่างจัดดอกไม้, จัดส่ง/คนขับ, ฝ่ายบัญชี)
  - **Segmented Status Switch**: แยกแถบกรองสถานะการทำงานชัดเจน (สถานะทั้งหมด, พร้อมงาน, พักงาน)
  - **Search & Clear**: กล่องค้นหาแบบพิมพ์หาเรียลไทม์ (ชื่อ, ชื่อเล่น, รหัส, Username, เบอร์โทร) พร้อมปุ่ม `X` เคลียร์คำค้นทันที
  - **Reset Button**: ปุ่มรีเซ็ตตัวกรอง 1 คลิก (`RotateCcw`) คืนค่าการกรองทั้งหมดกลับสู่ค่าเริ่มต้น

- **นโยบายห้ามใช้ Native UI เด็ดขาด (Strict Custom UI & Banned Native Dialogs Directive)**:
  - เพิ่มกฎข้อบังคับข้อที่ 11 ลงใน [`GEMINI.md`](file:///D:/WebappDreame/Flower2U/GEMINI.md): ห้ามใช้ `window.alert()`, `window.confirm()`, `window.prompt()` และห้ามใช้ `<input type="date">` หรือ `<input type="datetime-local">` ของเบราว์เซอร์
  - **สร้าง Custom Confirmation Dialog สากล**: พัฒนา [`src/components/common/ConfirmDialog.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/ConfirmDialog.jsx) แบบ Portal-based พร้อม Glassmorphism Backdrop Blur, ปุ่มสีแยกตามประเภท (danger, warning, info, success) เพื่อใช้แทน `confirm()` ทั้งหมด
  - **ยกระดับ `ModernDateTimePicker.jsx`**: เพิ่มความสามารถในการแสดงผลเมื่อ `hasTime={false}` ให้ฟอร์แมตวัน/เดือน/ปี พ.ศ. (`DD/MM/YYYY`) อัตโนมัติ และคืนค่า `YYYY-MM-DD` มาตรฐาน
  - **กำจัด Native Dialogs และ Native Date Pickers ครบ 100% ทุกไฟล์**:
    - `App.jsx`: แทนที่ `<input type="date">` ในแถวรายการซัพพอร์ต, รายได้, และรายจ่ายใน Modal โปรเจกต์ด้วย `<ModernDateTimePicker hasTime={false} compact={true} />`
    - `ArtistsView.jsx`: แทนที่ `alert()` และ `confirm()` ด้วย `<Toast>` และ `<ConfirmDialog>`, เปลี่ยน `<input type="date">` เป็น `<ModernDateTimePicker>`, เปลี่ยนชื่อการ์ดสรุปเป็น "จำนวนงาน"
    - `CustomersView.jsx`: แทนที่ `alert()` ด้วย `<Toast>`
    - `QuotationsView.jsx`: แทนที่ `alert()` และ `confirm()` ในการลบใบเสนอราคาและบันทึกราคากลางด้วย `<Toast>` และ `<ConfirmDialog>`
    - `StaffView.jsx`: แทนที่ `alert()` และ `confirm()` ในการบันทึก ลบ และปรับสถานะพนักงานด้วย `<Toast>` และ `<ConfirmDialog>`
    - `InventoryView.jsx`: แทนที่ `alert()` และ `confirm()` ในการบันทึกพัสดุ ยืม-คืน ด้วย `<Toast>` และ `<ConfirmDialog>`, แทนที่ `<input type="date">` เป็น `<ModernDateTimePicker>`
    - `VenuesView.jsx`: แทนที่ `alert()` ในการบันทึกลายแทงสถานที่ด้วย `<Toast>`
    - `FinanceView.jsx`: แทนที่ `window.confirm()` ในการ Void รายการและลบรายการด้วย `<ConfirmDialog>`, แทนที่ `alert()` ด้วย `<Toast>`, แทนที่ `<input type="date">` ใน Modal เพิ่มรายการด้วย `<ModernDateTimePicker>`
    - `VenueDetailModal.jsx` & `SharePreviewModal.jsx`: แทนที่ `alert()` ด้วย `<Toast>`

- **เปลี่ยนชื่อเมนูและหัวข้อ "ทำเนียบศิลปิน" เป็น "ข้อมูลศิลปิน"**:
  - อัปเดต Nav Item ใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) (Icon `Sparkles`, Label `ข้อมูลศิลปิน`, ShortLabel `ศิลปิน`)
  - อัปเดตการ์ดสรุปผลงานจาก "จำนวนงานจัดดอกไม้สะสม" เป็น "จำนวนงาน" ใน [`src/ArtistsView.jsx`](file:///D:/WebappDreame/Flower2U/src/ArtistsView.jsx)

- **เพิ่มระบบและหน้าจอข้อมูลพนักงาน & ทีมงาน (`StaffView.jsx`)**:
  - สร้างคอมโพเนนต์ [`src/StaffView.jsx`](file:///D:/WebappDreame/Flower2U/src/StaffView.jsx) สำหรับบริหารจัดการทีมงาน ดอกไม้ จัดส่ง และบัญชีอย่างเป็นระบบ
  - **การ์ดสรุป KPI ด้านบน**: สรุปยอดพนักงานทั้งหมด, ผู้ดูแลระบบ (Admin รหัส 11), ช่างจัดดอกไม้ (Technician รหัส 21), จัดส่ง/คนขับรถ (Driver รหัส 31), ฝ่ายบัญชี (Accountant รหัส 41) และสถานะพร้อมทำงาน
  - **ตารางข้อมูล Responsive**:
    - Desktop: Table Grid แสดงรหัสพนักงาน (Staff Code 7 หลัก เช่น `2611001`), ชื่อ-นามสกุล, ชื่อเล่น, Username, ป้ายตำแหน่ง & สิทธิ์, เบอร์โทร (คลิกโทร `tel:`), อีเมล, สถานะเปิดใช้งาน/พักงาน, และปุ่ม Actions
    - Mobile: Touch Cards พร้อมปุ่มโทรออกด่วน
  - **ระบบสร้าง/แก้ไขพนักงาน (Staff Modal)**:
    - ออกรหัสพนักงานมาตรฐานอัตโนมัติ: `YY` + `PP` (Role Code 11/21/31/41) + `NNN` ลำดับประจำปี เช่น `2621005`
    - กำหนดสิทธิ์ ตำแหน่ง บัญชีผู้ใช้ รหัสผ่าน ข้อมูลติดต่อ และรูปโปรไฟล์
  - **หน้าต่างประวัติพนักงาน (Staff Dossier Modal)**: แสดงข้อมูลสิทธิ์หน้าที่ และช่องทางติดต่อ
  - **เชื่อมโยงระบบ Local-First (IndexedDB Store: `staff`)**: แคชลงเครื่อง 0ms และซิงก์กับ Supabase `staff_users` / `roles`
  - เพิ่มเมนู "ข้อมูลพนักงาน" ในแถบ Sidebar, Mobile Drawer (7 คอลัมน์) และปุ่ม `+ เพิ่มพนักงานใหม่` ใน Header

- **ปรับแต่งหน้าใบเสนอราคา (`QuotationsView.jsx`)**:
  - เรียงลำดับเลขใบเสนอราคาจากมากไปน้อย (ล่าสุดอยู่บนสุด เช่น `QT-2026-040` -> `QT-2026-039` -> ... -> `QT-2026-001`)
  - วันที่และเวลาของใบเสนอราคา: ดึงและแสดงผลตาม "วันและเวลาเปิดโปรเจกต์" (`rawDateTime` / `date`) ของโปรเจกต์ที่ผูกโดยตรง
  - ฟังก์ชันสร้างและโคลนใบเสนอราคาจะคำนวณและออกเลขลำดับถัดไป (`QT-YYYY-NNN`) ต่อจากเลขสูงสุดที่มีอยู่ในระบบเสมอ

- **นำการ์ดคลังลายแทงสถานที่จัดส่งออกจากหน้าตั้งค่า (`SettingsView.jsx`)**:
  - ลบการ์ด Venue Intelligence Directory Card ออกจาก `SettingsView.jsx` เพื่อลดความซ้ำซ้อน เนื่องจากระบบได้แยกหน้า "สถานที่จัดส่ง" (`VenuesView.jsx`) ออกมาเป็นเมนูหลักพร้อมแผนที่ Thailand Logistics Map เรียบร้อยแล้ว
  - ปรับ Props ใน `SettingsView.jsx` และ `App.jsx` ให้กระชับ ไม่เหลือโค้ดค้าง (Zero Bloat)

- **ระบบทำเนียบศิลปิน & ประวัติศิลปินแยกอิสระ (`ArtistsView.jsx`)**:
  - เพิ่มการจัดเก็บข้อมูลศิลปินอิสระ: สังกัด/ค่าย (Agency), ชื่อกลุ่มแฟนคลับ (Fandom Name), สีประจำตัว/สีแฟนด้อม (Fandom Color Picker), วันเกิดและอายุ, วันเดบิวต์, ประวัติ/เรื่องราว (Bio), ช่องทาง Social Media (X, IG, TikTok, Weibo), ดอกไม้/โทนสีที่ชื่นชอบ, และรูปภาพโปรไฟล์ (Avatar URL)
  - รองรับการกด "+ เพิ่มศิลปินใหม่" จาก Header ของแอป เพื่อสร้างโปรไฟล์ศิลปินล่วงหน้าได้โดยไม่ต้องรอให้มีงานจัดดอกไม้
  - หน้าต่างดูประวัติฉบับเต็ม (Artist Dossier Modal): แสดงยอดเงินซัพพอร์ตสะสม, จำนวนงานจัดดอกไม้, ไทม์ไลน์งานจัดดอกไม้ล่าสุด, และลิงก์ไปยังกิจกรรมทั้งหมดของศิลปิน
  - แสดงผลแบบ Responsive: Desktop Table Grid และ Mobile Touch Cards

- **แก้ไขแผนที่สถานที่จัดส่ง (Thailand Logistics Map) & เส้นทางขนส่ง (`VenuesView.jsx`)**:
  - แก้ไขปัญหา Tile ลายน้ำของ CARTO basemaps ("API KEY REQUIRED carto.com/basemaps/apikey") โดยเปลี่ยนมาใช้ Google Maps roadmap tiles ทางการ (`https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}`) ร่วมกับ Google Hybrid Satellite และ OpenStreetMap พร้อม Layer Switcher
  - เพิ่มจุดเริ่มต้นหลักของร้าน **Flower2U Workshop & Hub** (หมุดไอคอน 🌸)
  - เชื่อมโยงเส้นทางขนส่งจำลอง (Polyline สี Indigo) จากร้านไปยังสถานที่จัดส่งปลายทาง พร้อมคำนวณระยะทาง (กม.) และเวลาเดินทางเฉลี่ย (นาที)
  - เพิ่มปุ่มคลิกเดียว "เปิดนำทางใน Google Maps" (Turn-by-Turn Navigation) ตรงไปยังพิกัดจุดโหลดของจริง (Loading Dock)
  - ใส่ Null & Function Guard ครอบ `invalidateSize()` ป้องกันปัญหา Leaflet unmount / tab switch error 100%

- **ยกเครื่องหน้าเสนอราคาเต็มรูปแบบตามคู่มือ (`หน้าเสนอราคา.md`) ใน `QuotationsView.jsx`**:
  - **Core 1: คำนวณ Backdrop ตามตารางเมตร**: สูตร กว้าง (ม.) x สูง (ม.) x จำนวน = ตร.ม. พร้อมคูณราคาต่อ ตร.ม.
  - **Core 2: Master Price & Price Override Logic**:
    - ดึงราคาตั้งต้นจากตารางราคากลางวัสดุ (`material_rates`)
    - หากพิมพ์ราคาหน้างานทับ กรอบจะเปลี่ยนเป็นสีส้ม Amber พร้อม Badge "แก้หน้างาน (กลาง XXX฿)" และปุ่ม "คืนค่า" กลับเป็นราคากลาง
    - หน้าต่าง Master Rates Modal สำหรับจัดการและเพิ่มราคากลางวัสดุมาตรฐานของร้าน
  - **Core 3: ตารางดอกไม้/พัสดุ & Quick Presets**:
    - ปุ่มลัดเพิ่มรายการด่วน 1 คลิก (`+ ดอกไม้สด`, `+ ดอกไม้กระดาษ`, `+ โครง Truss`, `+ ไฟส่องป้าย`, `+ ค่าขนส่ง/ติดตั้ง`)
  - **Core 4: Searchable Project Combobox**:
    - ช่องค้นหาโปรเจกต์แบบ Searchable Dropdown ดึงตัวเลือก `.slice(0, 30)` ตอบสนองทันที 0ms ไม่หน่วง
    - รองรับการสร้างใบเสนอราคาล่วงหน้า (Draft) โดยยังไม่ต้องผูกโปรเจกต์
  - **Core 5: ตารางประวัติใบเสนอราคา & ฟังก์ชัน Clone**:
    - แสดงรายการใบเสนอราคาแบบ Responsive (Desktop Table + Mobile Cards) พร้อมฟิลเตอร์ ทั้งหมด, ยังไม่ผูกโปรเจกต์, ผูกแล้ว
    - ปุ่ม `📋 ใช้เป็นต้นแบบ (Clone)`: โคลนสเปกทั้งหมดของงานเดิม ออกเลข `QT-` รหัสใหม่ และปลดล็อกช่องผูกโปรเจกต์
    - สรุปต้นทุน (Cost) + Markup % + ราคาเสนอขายลูกค้า (Quote / Final Price) + Margin กำไรสุทธิ
  - สคริปต์ DDL ฐานข้อมูล Supabase: [`database_scripts/create_quotations_and_material_rates.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/create_quotations_and_material_rates.sql) รองรับระบบ Offline-First ใน IndexedDB (Dexie) พร้อมใช้งานทันที

### [2026-11-04]
- **ระบบสถานที่จัดส่ง Master Table (`delivery_locations`) & Venue Intelligence**:
  - สร้าง DDL: [`database_scripts/create_delivery_locations.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/create_delivery_locations.sql)
    - ตาราง `delivery_locations`: รองรับ Dual-Pin (จุดส่งลูกค้า vs จุดโหลดของจริง Loading Dock), ประตูเทียบรถ, ความสูงรถ, เบอร์โทร รปภ., และกฎการแลกบัตร
    - เชื่อมโยง `projects.location_id` กับ `delivery_locations.id`
    - เพิ่ม Unique Index `idx_customers_name` บน `customers.name`
  - ย้ายข้อมูลสะอาด 100% จาก Google Sheets เข้า Supabase ผ่าน [`scripts/migrate_sheets_to_supabase.cjs`](file:///D:/WebappDreame/Flower2U/scripts/migrate_sheets_to_supabase.cjs):
    - นำเข้า 302 Projects, 516 Quotation Items, 394 Support Money Items, 827 Expenses, 111 Artists, 8 Customers, 42 Delivery Locations มาตรฐาน
  - เพิ่ม Dexie store `delivery_locations` ใน [`src/services/db.js`](file:///D:/WebappDreame/Flower2U/src/services/db.js) และฟังก์ชัน Local-First `loadLocationsLocalFirst` / `saveLocationSync` ใน [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js)
  - สร้างคอมโพเนนต์ Venue Intelligence:
    - [`src/components/modals/VenueDetailModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/VenueDetailModal.jsx): แผ่นลายแทงนำทาง 2 พิกัด, ข้อมูลประตู, จำกัดความสูง, เบอร์โทร รปภ., และแก้ไขอัปเดตแบบเรียลไทม์
    - [`src/components/modals/VenueDirectoryModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/VenueDirectoryModal.jsx): แคตตาล็อกสถานที่จัดส่ง 42+ แห่ง พร้อมระบบค้นหาและกรองตามโซน
    - [`src/components/common/BatchDeliveryBanner.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/BatchDeliveryBanner.jsx): เรดาร์ตรวจจับงานส่งวันเดียวกันในสถานที่เดียวกัน แนะนำคนขับรถจัดคิวส่งพ่วงเที่ยวเดียว ประหยัดค่าน้ำมัน
  - เชื่อมต่อใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx):
    - ระบบ Autocomplete Dropdown แนะนำสถานที่ 1 วินาที พร้อมชิปแสดงคำแนะนำหน้างานและปุ่มดูลายแทง
    - เรดาร์เตือนงานส่งพ่วงใน `PlansView`
    - แบนเนอร์เปิดคลังลายแทงสถานที่ใน `SettingsView`
- **ระบบวิเคราะห์ประสิทธิภาพการเงินและทำเล (Analytics Roadmap Execution)**:
  - ปรับปรุง [`src/AnalyticsView.jsx`](file:///D:/WebappDreame/Flower2U/src/AnalyticsView.jsx) และ `src/App.jsx`:
    - เพิ่มชิป Average Order Value (AOV) ฿/งาน และ Net Margin % บนการ์ดสรุปการเงิน
    - เพิ่ม **Banknote Float Calculator (เครื่องคำนวณแจกแจงธนบัตรเงินซัพพอร์ต)**: แจกแจงฉบับธนบัตร ฿1,000, ฿500, ฿100, ฿50, ฿20 พร้อมปุ่มคัดลอกยอดเบิกธนาคารในคลิกเดียว
    - เพิ่ม **Top Delivery Venues (ทำเล & สถานที่จัดส่งยอดนิยม)**: จัดอันดับสถานที่จัดส่งบ่อยสุด พร้อมปุ่มเปิดลายแทง Loading Dock
    - เพิ่ม **Low Margin Anomaly Radar**: ตรวจจับงานที่มี Margin < 40% หรือต้นทุนพุ่งสูงผิดปกติ เพื่อช่วยบริหารความเสี่ยง
  - ตรวจสอบความถูกต้อง: บิลด์ผ่านฉลุย `npm run build` ใน 7.19s ตรวจสอบ UI ผ่าน `chrome-devtools` และคอนโซลสะอาดปราศจาก Error
    - ดึง 302 งานสดจาก Google Sheets แปลงสถานที่ยอดฮิตเข้าตาราง `delivery_locations` พร้อมคำนวณ `location_id`
    - เพิ่ม IndexedDB store `delivery_locations` ใน [`src/services/db.js`](file:///D:/WebappDreame/Flower2U/src/services/db.js) (v2) และฟังก์ชัน `loadLocationsLocalFirst`, `saveLocationSync` ใน [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js)

- **ระบบรหัสพนักงานมาตรฐาน 7-8 หลัก (Staff Code: YY + PP + NNN) & เชื่อม Role Code**:
  - โครงสร้างรหัส: `YY` (ปี 2 หลัก) + `PP` (รหัสตำแหน่ง 2 หลัก) + `NNN` (ลำดับพนักงานของปีนั้น 3 หลักขึ้นไป รีเซ็ตทุกขึ้นปีใหม่)
  - ขยายเป็น 8 หลักอัตโนมัติหากมีพนักงานเกิน 1,000 คนในปีนั้น (`26111000`)
  - รหัสตำแหน่งเก็บในตาราง `roles` ฟิลด์ `role_code VARCHAR(2)`:
    - `11` = ผู้ดูแลระบบ / เจ้าของร้าน (`admin`)
    - `21` = ช่างจัดดอกไม้ / หน้างาน (`technician`)
    - `31` = พนักงานจัดส่ง / ขนส่ง (`driver`)
    - `41` = ฝ่ายบัญชีและการเงิน (`accountant`)
  - สคริปต์ DDL & Trigger อัตโนมัติ: [`database_scripts/add_staff_code_and_role_code.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/add_staff_code_and_role_code.sql)
  - อัปเดตพนักงาน 4 คนแรก: `2611001` (1), `2611002` (AOM), `2611003` (DREAM), `2611004` (Chuti)
  - หน้า Login รองรับล็อกอินได้ทั้งด้วย `username` หรือ `staff_code`

- **ยกเครื่องหน้าจอหลัก 5 เมนูใหม่ (Redesign Views, BOM Estimator, Leaflet Thailand Map, Single Header Action & Responsive Table-Cards)**:
  - **Single Unified Header Button & Zero Header Duplication**:
    - ลบกล่องแบนเนอร์ส่วนหัวการ์ดขนาดใหญ่ที่ซ้ำซ้อนออกจากทุกหน้าจอ (`CustomersView`, `InventoryView`, `VenuesView`, `QuotationsView`, `ArtistsView`)
    - รวบปุ่มเพิ่มข้อมูลให้เหลือเพียงปุ่มเดียวในแถบ `<header>` ด้านบนสุดของ `App.jsx` ที่เปลี่ยนชื่อและสีตามแท็บที่กำลังเปิดอยู่โดยอัตโนมัติ (เช่น "+ เพิ่มลูกค้าใหม่", "+ เพิ่มพัสดุเข้าคลัง", "+ เพิ่มสถานที่", "+ คำนวณเสนอราคา")
  - **แผนที่พิกัดสถานที่จัดส่งประเทศไทย & กรุงเทพฯ ด้วย Leaflet (`VenuesView.jsx`)**:
    - ติดตั้งและเชื่อมต่อ `leaflet` แบบโต้ตอบได้ 100% ฟรี ไม่มีค่าบริการ API และโควต้ากวนใจ
    - ปักหมุดสถานที่จัดส่งและฮอลล์สำคัญทั่วไทย 42+ แห่ง พร้อมระบบ Dual-Pin: 🚚 หมุดสีส้มสำหรับจุดโหลดของจริง (Loading Dock) และ 📍 หมุดสีฟ้าสำหรับประตูหน้าห้าง
    - ระบบ FlyTo ซูมเข้าหาพิกัดแบบ 3D ลื่นไหลเมื่อคลิกจากตาราง พร้อม Popup แสดงข้อมูลประตู, ความสูงรถ, เบอร์โทร รปภ., และปุ่มเปิด Google Maps นำทาง
  - **ระบบถอดแบบต้นทุนวัสดุ & คำนวณใบเสนอราคาอัจฉริยะ (Smart BOM Estimator Modal in `QuotationsView.jsx`)**:
    - เครื่องคำนวณถอดแบบวัสดุและต้นทุนตามคำสั่งผู้ใช้:
      - **งานแบ็กดรอป & ฟิวเจอร์บอร์ด**: คำนวณความกว้าง (ม.) x สูง (ม.) = ตร.ม. อัตโนมัติ พร้อมคิดต้นทุนต่อ ตร.ม. (฿500/ตร.ม.) และค่าโครงสร้าง
      - **ดอกไม้ & ธีมสี**: เลือกรายการจากคลังพัสดุ ระบุธีมสี (ชมพูพาสเทล, ขาวครีม ฯลฯ) จำนวน x ต้นทุนเฉลี่ย
      - **อุปกรณ์ & พัสดุยืมใช้**: ขาตั้งเหล็ก, ป้ายไฟ, ฐานรอง
      - **ค่าแรง & ค่าจัดส่ง**: ค่าแรงช่างจัดดอกไม้หน้างาน และค่าขนส่ง
      - **ระบบตั้งกำไร (Markup Engine)**: รวมต้นทุนจริง (COGS) ทั้งหมด คำนวณราคาขายแนะนำตาม % Markup หรือกำไรบาท พร้อมปรับราคาเสนอขายและแสดง Gross Margin สุทธิ
      - ผูกรหัสโปรเจกต์ (`P-XXXX`) และบันทึกลงระบบทันที
  - **การแสดงผล Responsive แบบ Responsive Table (Desktop) & Cards (Mobile)**:
    - หน้าจอคอมพิวเตอร์ Desktop: แสดงเป็นตารางรายการ (Table Grid) ข้อมูลกระชับ จัดการง่าย
    - หน้าจอมือถือ Mobile: สลับเป็นรูปแบบการ์ดสัมผัส (Touch Cards) ที่ดูง่าย ไม่ล้นจอ
    - ปรับปรุงชื่อเรียกและ UX Copy เป็นภาษาไทยที่เข้าใจง่าย 100%
  - ตรวจสอบความถูกต้อง: บิลด์ผ่านฉลุย `npm run build` ใน 7.24s และทดสอบความถูกต้องผ่าน `chrome-devtools` บน Desktop (1440px) และ Mobile (390px) คอนโซลสะอาด ปราศจากข้อผิดพลาด

- **ตัดขาดจาก Google Sheets 100% และเปลี่ยนมาใช้ Supabase เป็น Single Source of Truth สมบูรณ์แบบ (Google Sheets Fully Decoupled)**:
  - ยกเลิกการอ่าน/เขียนข้อมูลทั้งหมดไปยัง Google Sheets ตามคำสั่งของผู้ใช้ (`action: 'read'`, `action: 'save'`, `action: 'delete'`, `action: 'getSettings'` ถูกลบออกจากโค้ดถาวร)
  - Google Apps Script ถูกจำกัดหน้าที่เหลือเฉพาะการเป็น File Proxy สำหรับอัปโหลดรูปภาพและสลิปลง Google Drive (`action: 'uploadAsset'`, `action: 'deleteFile'`) เท่านั้น
  - `fetchSettings`: โหลดตรงจาก `shop_settings` และ `staff_users` ใน Supabase
  - `saveSystemSettings`: บันทึกตรงลง Supabase `shop_settings` และซิงก์โปรไฟล์พนักงาน `staff_users`
  - `handleLogin`: ตรวจสอบรหัสผ่านตรงกับข้อมูลพนักงานใน Supabase
  - `handleSaveProject`: คำนวณรหัส ID งานใหม่จากข้อมูล In-Memory และ Supabase โดยไม่ต้องยิงไปอ่าน Google Sheets อีกต่อไป
  - ตรวจสอบความถูกต้องผ่าน `npm run build` ผ่านฉลุย 100% ใน 5.89s
  - ทดสอบระบบจริงผ่าน Chrome DevTools:
    - เบราว์เซอร์เชื่อมต่อ Supabase Realtime WebSocket สำเร็จ (`status: SUBSCRIBED`)
    - ยิงอัปเดตข้อมูลบน Supabase แล้วหน้าเว็บเบราว์เซอร์เด้งรับ Event `UPDATE P-0001` และรีเฟรช UI ให้ทันทีในเวลา <100ms
    - บันทึกลง IndexedDB (Dexie) แบบ Offline/Local-First เรียบร้อย

- **เชื่อมต่อหน้าบ้านสู่ Supabase & IndexedDB เรียบร้อยสมบูรณ์ (Frontend Local-First Live Integration)**:
  - ติดตั้งและตั้งค่า `@supabase/supabase-js` และ `dexie` สำหรับจัดการ IndexedDB บนเบราว์เซอร์
  - สร้างโมดูลบริการหลัก:
    - [`src/services/db.js`](file:///D:/WebappDreame/Flower2U/src/services/db.js): สถาปัตยกรรม IndexedDB แคชถาวรบนเครื่อง พร้อมคำสั่ง `navigator.storage.persist()`
    - [`src/services/supabaseClient.js`](file:///D:/WebappDreame/Flower2U/src/services/supabaseClient.js): ตัวเชื่อมต่อ Supabase Client มาตรฐานสากล
    - [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js): ตัวจัดการแปลงข้อมูล Normalized ข้ามสตรีม และระบบ Live Sync
  - ปรับแต่ง [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx):
    - `fetchProjects`: สลับมาดึงผ่าน `loadProjectsLocalFirst` ดึงจาก IndexedDB 0ms และซิงก์ส่วนต่างจาก Supabase
    - `handleSaveProject`: บันทึกผ่าน `saveProjectSync` อัปเดตลง IndexedDB ทันทีและส่งขึ้น Supabase
    - `executeDelete`: ลบผ่าน `deleteProjectSync` ลบจาก IndexedDB ทันทีและส่งคำสั่งลบไปยัง Supabase
    - `subscribeToRealtimeProjects`: เปิดรับ WebSocket Realtime เมื่อมีคนอื่นแก้ไข ข้อมูลบนจอจะเด้งเปลี่ยนสดทันทีโดยไม่ต้องรีเฟรช
  - ทดสอบรันหน้าเว็บจริงผ่าน Chrome DevTools: ตรวจสอบ Console ข้อความ 0 Errors, WebSocket ผ่านฉลุย 100%

- **สร้างไฟล์ `.env.local` และสคริปต์ทดสอบ API Health Check**:
  - สร้างไฟล์ [`.env.local`](file:///D:/WebappDreame/Flower2U/.env.local) เก็บค่า `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` และ URL เก่าของ Google Apps Script
  - สร้างแม่แบบ [`.env.example`](file:///D:/WebappDreame/Flower2U/.env.example) และป้องกันไม่ให้ Git commit ข้อมูลลับผ่าน `.gitignore`
  - สร้างสคริปต์ตรวจสุขภาพการเชื่อมต่อ [`scripts/test_api_connection.cjs`](file:///D:/WebappDreame/Flower2U/scripts/test_api_connection.cjs) ทดสอบการอ่านข้อมูลจาก Supabase และฟังก์ชัน RPC ผ่าน 100%

- **ย้ายข้อมูลสำเร็จ 100% จาก Google Sheets สู่ Supabase (Data Migration Complete)**:
  - ดึงข้อมูล 302 โปรเจกต์งานจาก Apps Script Web App แปลงเป็นโครงสร้าง Relational 100% ปราศจาก JSON:
    - **Projects**: ย้ายสำเร็จครบ 302/302 แถว
    - **Quotation Items**: แตกเป็นตารางลูกสำเร็จ 516 รายการ
    - **Customer Support (ธนบัตร)**: แตกเป็นตารางลูกสำเร็จ 394 รายการ
    - **Expenses (ค่าใช้จ่ายจริง)**: แตกเป็นตารางลูกสำเร็จ 827 รายการ
    - **Artists**: สกัดรายชื่อศิลปินไม่ซ้ำสำเร็จ 111 คน พร้อมแมป `artist_id`
    - **Customers**: สกัดรายชื่อลูกค้าไม่ซ้ำสำเร็จ 8 คน พร้อมแมป `customer_id`
    - **Shop Settings**: โฟลเดอร์ Drive และ Chatbot tokens ย้ายขึ้น Supabase เรียบร้อย
  - ทดสอบรัน RPC `get_financial_analytics` บน Server คำนวณข้าม 302 แถวใน 0.05 วินาที ได้ตัวเลขตรงเป๊ะ (ยอดเงินสนับสนุน 4,527,760 บาท, รายได้ 1,771,719.43 บาท, รายจ่าย 620,601.22 บาท, กำไรสุทธิ 1,151,118.21 บาท)
  - จัดเตรียมสคริปต์ RLS Policy ใน [`database_scripts/enable_rls_and_policies.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/enable_rls_and_policies.sql) เพื่อเปิดสิทธิ์ให้หน้าบ้านดึงข้อมูลผ่าน `anon` key ได้ครบ 100%

- **ระบบ Supabase Realtime Live Synchronization (อัปเดตสดข้ามหน้าจอแบบ Realtime ครบ 100% ทั้ง 17 ตาราง)**:
  - เพิ่มการตั้งค่า `REPLICA IDENTITY FULL` และผูกครบทั้ง 17 ตารางในระบบเข้ากับ `supabase_realtime` publication (`roles`, `staff_users`, `artists`, `customers`, `projects`, `deleted_records`, `project_quotation_items`, `project_customer_support`, `project_expenses`, `vendors`, `inventory_categories`, `inventory_items`, `inventory_procurements`, `asset_loans`, `inventory_disposals`, `financial_transactions`, `shop_settings`)
  - อัปเดตลงใน [`database_scripts/supabase_master_schema.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/supabase_master_schema.sql) และ [`F2U_DATABASE_SCHEMA_AND_EXPANSION_PLAN.md`](file:///D:/WebappDreame/Flower2U/F2U_DATABASE_SCHEMA_AND_EXPANSION_PLAN.md) เรียบร้อยแล้ว

- **จัดเตรียมโฟลเดอร์ `database_scripts` และไฟล์ `supabase_master_schema.sql`**:
  - ย้ายไฟล์ SQL ไปไว้ในโฟลเดอร์ [`database_scripts/supabase_master_schema.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/supabase_master_schema.sql) เพื่อความเป็นระเบียบเรียบร้อยของโครงสร้างโปรเจกต์
  - ไฟล์เป็น Pure SQL 100% ไม่มี Markdown tags `#` พร้อมสำหรับคัดลอกไปรันบน Supabase SQL Editor ทันที

- **ระบบตัดจ่ายพัสดุอุปกรณ์ชำรุด-หมดคม-สูญหาย (Asset Disposal & Decommissioning: "อันนี้ไม่มีแล้วนะ") & มาตรฐานรหัส Code ID**:
  - **กลไกบอกสถานะ "อันนี้ไม่มีแล้ว"**: เพิ่มฟิลด์ `status` ('in_service', 'maintenance', 'low_stock', 'out_of_stock', 'written_off', 'lost'), `decommission_reason`, `decommissioned_at`, `decommissioned_by_user_id` และ `is_active` บน `inventory_items`
  - **ตารางประวัติการตัดจ่าย `inventory_disposals`**: บันทึกรหัสใบตัดจำหน่าย `DSP-YYMMDD-xxxx`, สาเหตุ (`damaged` พังหัก, `worn_out_dull` หมดคม/เสื่อมสภาพ, `lost` ทำหาย, `broken_on_site` เสียหายหน้างาน), แนบรูปหลักฐานบน Google Drive, ผูกกับงานอีเวนต์ที่เกิดเหตุ (`project_id`), พร้อม Trigger หักสต็อกและคำนวณมูลค่าความเสียหายทางบัญชีอัตโนมัติ
  - **ระบบ Code ID แบบสั้น กระชับ จำง่าย (Simple Code ID)**:
    - ปรับตามความต้องการของผู้ใช้ให้กระชับ จำง่าย พิมพ์ค้นหาเร็ว ไม่ต้องจำตัวย่อภาษาอังกฤษยาวๆ:
      - **แบบที่ 1 (Universal)**: `item0001`, `item0002`, `item0003`... รันตัวเลขต่อเนื่องทุกชิ้น
      - **แบบที่ 2 (Short Category)**: `eq0001` (อุปกรณ์), `mat0001` (วัสดุสิ้นเปลือง เช่น เทป กาว), `flw0001` (ดอกไม้พลาสติก)

- **เพิ่มระบบรันเลขบิล YYMMDD + มาตรฐานบัญชีสากล (Audit Integrity) & สถาปัตยกรรมเรียกชื่อข้ามหน้า (Cross-Page Linking)**:
  - **รูปแบบเลขที่บิลการเงิน (`transaction_code`)**: รันอัตโนมัติเป็น `2611040001` (ปีเดือนวัน + 4 หลัก) ผ่าน Trigger `trigger_set_transaction_code`
  - **มาตรฐานบัญชีสากลเรื่องบิลที่ถูกลบ**: ห้ามนำเลขเดิมมาใช้ซ้ำ (ต้องรันเป็น `0101` เสมอ) และห้าม Hard Delete แต่ใช้วิธี **"ยกเลิกเอกสาร (VOID)"** โดยเก็บ `void_reason`, `voided_at`, `voided_by_user_id` ทำให้เวลาผู้สอบบัญชี/สรรพากรตรวจจะเห็นลำดับตัวเลขเรียงต่อเนื่องครบ 100% ไม่ถูกตั้งข้อสงสัยว่าซ่อนรายได้
  - **การเรียกชื่อและคลิกข้ามหน้า (Cross-Page Deep Linking)**: เชื่อมโยง Foreign Key ระหว่าง Projects, Finance, Inventory, Artists, Customers ทำงานแบบ In-Memory ผ่าน Local-First IndexedDB (Dexie) ด้วยความเร็ว 0ms และ 0 Egress
  - **เกราะป้องกัน Egress สำหรับคลังพัสดุ (Zero-Egress Inventory Engine)**: เพิ่มฟังก์ชัน RPC `get_inventory_analytics()` คำนวณยอดสรุปคลังพัสดุบนเซิร์ฟเวอร์ส่งกลับมาเป็นก้อนตัวเลขขนาดเพียง ~80 Bytes พร้อมพิสูจน์ว่าโครงสร้างแบบแยกตารางประหยัด Egress ยิ่งกว่า JSON แบบเดิมหลายเท่าตัว
  - บันทึกลงใน [`F2U_DATABASE_SCHEMA_AND_EXPANSION_PLAN.md`](file:///D:/WebappDreame/Flower2U/F2U_DATABASE_SCHEMA_AND_EXPANSION_PLAN.md) (หัวข้อ 4.6 - 4.8 และสคริปต์ SQL หัวข้อ 6) เรียบร้อยแล้ว

- **ยกเครื่องสถาปัตยกรรมสู่โครงสร้างแบบแยกคอลัมน์อิสระ 100% (Zero-JSON Pure-Relational Normalization)**:
  - ตรวจสอบฟอร์มและฟิลด์ทั้งหมดในระบบ (`App.jsx`, Modals, Finance, Settings, Inventory) เพื่อตัดฟิลด์ประเภท JSON ออกทั้งหมด:
    1. **ข้อมูลลูกค้าใน Projects**: แยกเป็นคอลัมน์ `customer_social`, `customer_line`, `customer_phone`, `customer_email`, `customer_tax_id`, `customer_address` ชัดเจน
    2. **สร้างตารางลูกแบบ Normalized**:
       - `project_quotation_items`: รายการเสนอราคา (category, detail, quantity, unit_price, price, item_date, sort_order)
       - `project_customer_support`: รายการเงินสนับสนุนศิลปิน/ธนบัตร (denomination, quantity, price, item_date, sort_order)
       - `project_expenses`: รายการค่าใช้จ่ายเฉพาะงาน (category, detail, quantity, unit_price, price, item_date, sort_order)
    3. **สเปกพัสดุในคลัง (Inventory)**: แยกเป็นคอลัมน์ `color`, `size`, `texture_type`, `material_grade`
    4. **การตั้งค่าร้านค้า (Shop Settings)**: แยกเป็นตาราง `shop_settings` เก็บข้อมูลเบอร์โทร, โซเชียล, และโฟลเดอร์ Drive เป็นคอลัมน์เดี่ยว
  - อัปเดตสคริปต์มาสเตอร์ในหัวข้อที่ 6 ของ [`F2U_DATABASE_SCHEMA_AND_EXPANSION_PLAN.md`](file:///D:/WebappDreame/Flower2U/F2U_DATABASE_SCHEMA_AND_EXPANSION_PLAN.md) ให้หน้าบ้านสามารถคิวรีและบันทึกได้ตรงๆ โดยไม่ต้องเขียน `JSON.parse()` ช่วยลดภาระหน่วยความจำและตัดโอกาสข้อมูลตกหล่น 100%

- **เพิ่มระบบพนักงานและกำหนดสิทธิ์เข้าถึงตามบทบาท (Staff Management & Dynamic RBAC) + รวม Master SQL DDL**:
  - เสริมตาราง `roles` (กำหนด `allowed_pages` เช่น ช่างเห็นเฉพาะหน้างาน/คลัง, แอดมินเห็นทุกหน้า) และตาราง `staff_users` ใน [`F2U_DATABASE_SCHEMA_AND_EXPANSION_PLAN.md`](file:///D:/WebappDreame/Flower2U/F2U_DATABASE_SCHEMA_AND_EXPANSION_PLAN.md)
  - รวมสคริปต์ SQL ทั้งหมด (Projects, Deleted Records, Roles, Staff, Artists, Customers, Inventory, Asset Loans, Transactions, RPC Functions) รวมไว้เป็น **All-in-One Master Production DDL ในหัวข้อที่ 6** ทำให้ผู้ใช้สามารถคัดลอกไปกด **Run บน Supabase SQL Editor ได้ทันทีแบบ One-Click** โดยไม่มีการขาดตารางหรือฟังก์ชันใดๆ

- **ตรวจสอบและยกระดับเกราะป้องกันความเสี่ยงและบั๊กใน SUPABASE_MIGRATION_PLAN.md**:
  - ทบทวนหัวข้อ "การจัดการ Bug และความเสี่ยงในอนาคต" ที่ผู้ใช้เพิ่มเข้ามา พร้อมอัปเกรด 5 กลไกเชิงลึก:
    1. **แก้บั๊ก Delta Chunk Pagination**: ปรับ `get_project_deltas` ให้ใช้ `MAX(updated_at)` ของแถวสุดท้ายใน Chunk เป็น Watermark แทน `now()` พร้อมส่ง `has_more` เพื่อวนลูปดึงจนครบ ป้องกันข้อมูลหล่นหายเมื่อมีอัปเดตเกิน 200 แถว
    2. **เกราะป้องกัน Zombie Records จาก Tombstone Pruning**: เพิ่มการตรวจจับ `p_last_synced_at < NOW() - 30 days` สั่งทำ `requires_full_resync` อัตโนมัติ ป้องกันเครื่องที่ออฟไลน์นานเก็บประวัติเรคคอร์ดที่ลบไปแล้ว
    3. **Optimistic Locking แบบ Native PostgREST**: เสริมแนวทางการใช้ `.eq('version', clientVersion)` ผ่าน Supabase SDK โดยตรง และเพิ่มแนวคิด UI Side-by-side Conflict Resolution
    4. **Browser Persistent Storage Guard**: เพิ่มคำสั่ง `navigator.storage.persist()` ป้องกัน Safari iOS / Android ล้าง IndexedDB ทิ้ง
    5. **Apps Script Quota & Rate Limit Shield**: เพิ่มระบบ Exponential Backoff with Jitter ในการอัปโหลดไฟล์

- **ออกแบบสถาปัตยกรรมฐานข้อมูล Supabase ครบวงจรและแผนขยาย 4 ระบบในอนาคต (Enterprise Unified Schema)**:
  - จัดทำพิมพ์เขียวสถาปัตยกรรมระดับองค์กรไว้ที่ [`F2U_DATABASE_SCHEMA_AND_EXPANSION_PLAN.md`](file:///D:/WebappDreame/Flower2U/F2U_DATABASE_SCHEMA_AND_EXPANSION_PLAN.md)
  - วิเคราะห์และออกแบบตารางรองรับข้อมูล 302 แถวเดิมจาก Google Sheets พร้อม 4 ระบบหลักในอนาคต:
    1. **ระบบการเงินอิสระ & Auto-Inventory Link**: บันทึกรายจ่ายซื้อของแล้วดันเข้าสต็อกคลังสินค้าทันทีผ่าน DB Trigger
    2. **ระบบคลังพัสดุ & ยืมคืนอุปกรณ์ (Assets vs Consumables vs Reusable Materials)**: ติดตามช่างที่ยืมเครื่องมือนอกสถานที่, สต็อกวัสดุสิ้นเปลือง (กระดาษหลากสี/ขนาด, เทป, โฟม) พร้อมเกณฑ์เตือนภัยสต็อกต่ำ, และวงจรนำดอกไม้พลาสติกกลับมาใช้ซ้ำ (Return & Salvage)
    3. **ระบบประวัติการจัดซื้อและแจ้งเตือนคู่ค้า (Vendor Intelligence & Defect Shield)**: จำประวัติราคาเปรียบเทียบซัพพลายเออร์ที่คุ้มค่าที่สุด และขึ้น Badge แจ้งเตือนสีแดงหากร้านค้ามีประวัติส่งของมีตำหนิ
    4. **ระบบศิลปินและลูกค้าสัมพันธ์ (Artist & Customer CRM Directory)**: รองรับเรดาร์วันเกิดศิลปิน (Birthday Radar) และวิเคราะห์กำลังซื้อแฟนด้อมตาม [`แผนพัฒนาระบบวิเคราะห์ข้อมูล.md`](file:///D:/WebappDreame/Flower2U/แผนพัฒนาระบบวิเคราะห์ข้อมูล.md)
  - แนบคำสั่ง SQL DDL Production Scripts ครบชุดพร้อมดัชนี Index และ Triggers

- **จัดทำพิมพ์เขียวสถาปัตยกรรมย้ายฐานข้อมูล Google Sheets สู่ Supabase (Zero-Egress & Local-First Strategy)**:
  - จัดทำเอกสารพิมพ์เขียวทางวิศวกรรมฉบับสมบูรณ์ไว้ที่ [`SUPABASE_MIGRATION_PLAN.md`](file:///D:/WebappDreame/Flower2U/SUPABASE_MIGRATION_PLAN.md)
  - ครอบคลุมการแปลข้อกำหนดสู่ศัพท์วิศวกรรมมาตรฐาน, 20 เทคนิคขั้นสูงเพื่อประหยัด Egress ให้อยู่ในโควต้าฟรี 5GB/เดือน (ใช้งานจริงต่ำกว่า 100MB/เดือน), สคีมา PostgreSQL พร้อมฟังก์ชัน RPC สำหรับ Compute-at-Rest (`get_financial_analytics`) และ Incremental Delta Sync (`get_project_deltas`), และโครงสร้าง Local-First IndexedDB Engine (Dexie.js)

- **ยกเครื่อง UX/UI และแก้บั๊ก Drag & Drop ในส่วนรูปภาพอ้างอิงและสลิปโอนเงิน (Linear/Apple Quality UI Overhaul)**:
  - **แก้บั๊ก Drag & Drop หลุด/ไม่ไฮไลต์**: ปลดชนวนปัญหาที่ `handleModalDragLeave` ใน Modal กล่องแม่ไปสั่งปิดสถานะ `isDraggingRef(false)` และ `isDraggingSlip(false)` ของกล่องลูกขณะเคอร์เซอร์เคลื่อนผ่าน DOM ภายใน ปรับให้คอนเทนเนอร์ Modal ทำหน้าที่เพียงป้องกัน default drop และให้กล่องลูกจัดการเคาน์เตอร์สถานะลากแยกอิสระ 100% พร้อม `handleGlobalDrop` ที่หน้าต่าง Window เพื่อความปลอดภัย
  - **ลบกล่องทึบสีม่วง/ส้มที่บดบังรูป (Overlay Blackout Fix)**: ยกเลิก Overlay ทึบขนาดใหญ่ที่ปิดทับรูปเดิมทั้งหมดเมื่อมีรูปอยู่ในรายการแล้ว เปลี่ยนมาใช้การไฮไลต์กรอบคอนเทนเนอร์รอบนอกอย่างนุ่มนวล (`border-indigo-500 bg-indigo-50/40 ring-4 ring-indigo-500/15`) พร้อมแถบข้อความขนาดกะทัดรัดด้านบน ("ปล่อยเมาส์เพื่อเพิ่มรูปภาพต่อท้าย (X รูปเดิมจะคงอยู่)") ทำให้ผู้ใช้มองเห็นรูปเดิมครบถ้วน 100%
  - **การ์ดเป้าหมายการวางรูป ("+ เพิ่มอีก" Drop Target)**: เมื่อลากไฟล์เข้ามา ช่อง "+ เพิ่มอีก" จะแปลงร่างเป็นการ์ดเป้าหมาย drop target ("วางไฟล์ที่นี่ เพิ่มต่อท้าย") มีสีสันไฮไลต์ชัดเจน
  - **ปรับแต่งการ์ดรูปภาพ (Thumbnail Polish)**: การ์ดอัตราส่วน 3:4 ขอบมนสวยงาม มี Dark Gradient Scrim ด้านล่าง ป้ายเลขรูป "รูปที่ 1" / "สลิปที่ 1", ไอคอนดูภาพขยายเมื่อ Hover, และปุ่มถังขยะลบรูปที่เข้าถึงง่าย
  - **ปรับดีไซน์ Empty State**: กล่องอัปโหลดตอนยังไม่มีรูปได้รับการออกแบบใหม่ด้วยการ์ดโค้งมนสไตล์โมเดิร์น พร้อมปุ่ม "+ เพิ่มรูปภาพ" / "+ เพิ่มสลิป" ที่หัวข้อ ชัดเจน สะอาดตา ไร้อาการ Layout Shift
  - **ทดสอบและยืนยันผลจริงผ่าน `chrome-devtools`**: ทดสอบทั้ง Desktop (1440px) และ Mobile (390px) ตรวจสอบ Drag Active State และบิลด์ผ่าน `npm run build` ไร้ข้อผิดพลาด 100%
  - ตรวจสอบผ่าน `chrome-devtools` จำลองการลากไฟล์เข้า-ออกทั้งช่องรูปภาพอ้างอิงและสลิปโอนเงิน ยืนยันความสูงคงที่ 130px ไม่ขยับแม้แต่ 1 พิกเซล และบิลด์ผ่าน `npm run build` สำเร็จ 100%

- **ปรับแต่ง Desktop Filter แถวเดียว + ลบ Drag Banner ใน Modal + ลบก้อนคอนโทรลล่างของ ImageViewer**:
  - **ตัวกรองบนหน้าจอคอมพิวเตอร์ (Desktop Filter Single-Row with Toggle Button)**:
    - ปรับปรุงทั้ง [`App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx) (หน้ารายการแผนงาน/วิเคราะห์) และ [`FinanceView.jsx`](file:///D:/WebappDreame/Flower2U/src/FinanceView.jsx) (หน้าการเงิน):
    - จากเดิมแสดง 2 แถวตลอดเวลา เปลี่ยนเป็นแสดงเพียง **แถวเดียว** (ช่องค้นหา + ช่วงวันที่ + ปุ่ม "ตัวกรอง" + ปุ่มรีเซ็ต) ช่วยประหยัดพื้นที่แนวตั้งบนจอคอมพิวเตอร์อย่างมาก
    - เพิ่มปุ่ม "ตัวกรอง" (พร้อม Badge แสดงจำนวนตัวกรองที่เลือกอยู่) ให้ผู้ใช้สามารถกดเปิด/ปิดแถวที่สองได้ตามต้องการ เหมือนประสบการณ์บนมือถือ
  - **นำแถบแจ้งเตือนลากไฟล์ออกจาก Modal (Removed Top Drag Banner)**:
    - ลบแถบ `กำลังลากไฟล์: นำเมาส์ไปวางในช่อง 'รูปภาพอ้างอิง' หรือ 'สลิปโอนเงิน' แล้วปล่อยได้เลย` ออกจาก Modal จัดการข้อมูลใน `App.jsx` เพื่อไม่ให้บดบังหรือดันเนื้อหา Modal ลงมา
    - ยังคงเอฟเฟกต์ Active Dropzone เรืองแสงและคำแนะนำตรงช่องรูปภาพอ้างอิงและสลิปตามปกติ
  - **ลบก้อนคอนโทรลด้านล่างของ ImageViewer ออก (Removed Bottom Cluster)**:
    - นำแถบคอนโทรลด้านล่าง (Pill `1/4`, Interactive Dots และข้อความแนะนำ) ใน [`ImageViewer.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/ImageViewer.jsx) ออกทั้งหมดตามภาพสกรีนช็อตที่ผู้ใช้แนบ
    - คงป้ายตัวนับขนาดเล็ก (`1/6` ถึง `6/6`) ไว้ที่แถบด้านบนคู่กับชื่อประเภทรูปภาพ เพื่อให้ผู้ใช้ทราบตำแหน่งรูปภาพอย่างสะอาดตา ไม่บดบังรูปสลิปหรือรายละเอียดงาน
  - ตรวจสอบผ่าน `chrome-devtools` (Desktop 1440px และ Mobile) และคอมไพล์ผ่าน `npm run build` สำเร็จ 100%

- **ระบบเลื่อนดูรูปภาพอ้างอิงและสลิปโอนเงินแบบ Gallery (Gallery Slider, Touch Swipe & Image Counter)**:
  - ปรับปรุง [`ImageViewer.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/ImageViewer.jsx):
    - รองรับการรับข้อมูลรูปภาพทั้งแบบรูปเดี่ยว (`src`), อาร์เรย์รูปภาพ (`images`), และอ็อบเจ็กต์ชุดข้อมูลรูปภาพ (`{ images, initialIndex, title }`)
    - ซิงค์และแปลง URL ทุกรูปแบบอัตโนมัติด้วย `processImageUrl`
    - เพิ่มปุ่มเลื่อนซ้าย-ขวาขนาดใหญ่ (ChevronLeft, ChevronRight) พร้อมเอฟเฟกต์ Frosted Glass มัวโปร่งแสง กดง่ายทั้งบนมือถือและจอคอมพิวเตอร์
    - รองรับการสไลด์/ปัดนิ้วซ้าย-ขวาบนหน้าจอมือถือ (Touch Swipe Gesture) และการลากเมาส์บน Desktop โดยคำนวณตามระยะปัดจริง มีแอนิเมชันลื่นไหล
    - รองรับการกดปุ่มลูกศรบนคีย์บอร์ด (`ArrowLeft`, `ArrowRight`, `Escape`)
    - ระบบ Preload รูปภาพถัดไปและก่อนหน้าล่วงหน้าเพื่อความเร็วแบบเปิดติดทันที ไร้ดีเลย์
    - เพิ่มตัวบอกลำดับรูปภาพขนาดเล็กตามความต้องการ:
      - ป้ายตัวเลขเล็กที่แถบด้านบน (เช่น `1/6`, `2/6` ... `6/6`) พร้อมไอคอนแยกตามประเภท (ไอคอนรูปภาพอ้างอิงสีน้ำเงิน หรือไอคอนสลิปการเงินสีเหลืองทอง)
      - ป้ายบอกตำแหน่งด้านล่าง (Floating Counter Pill: `1 / 6 • สไลด์หรือกดลูกศรเพื่อเลื่อน`) พร้อมปุ่ม Interactive Dots ลัดไปยังรูปที่ต้องการได้ทันที
    - คงฟังก์ชัน Pinch-to-zoom (ขยาย 1x-5x), ดับเบิ้ลคลิก/แตะสองครั้งเพื่อซูม, และ Pan เลื่อนดูรายละเอียดเมื่อซูม
  - ปรับปรุง [`App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx):
    - เมื่อคลิกพรีวิวจากกริด "รูปภาพอ้างอิง" จะส่งรายการรูปภาพอ้างอิงทั้งหมดพร้อมตำแหน่ง `idx` เริ่มต้น ทำให้เลื่อนดูเฉพาะในกลุ่มรูปภาพอ้างอิง
    - เมื่อคลิกพรีวิวจากกริด "สลิปโอนเงิน" จะส่งรายการสลิปทั้งหมดพร้อมตำแหน่ง `idx` เริ่มต้น ทำให้เลื่อนดูเฉพาะในกลุ่มสลิปโอนเงิน
  - ปรับปรุง [`FinanceView.jsx`](file:///D:/WebappDreame/Flower2U/src/FinanceView.jsx):
    - นำ `ImageViewer` มาใช้แทน Lightbox แบบเดิมในหน้ารายการตารางสลิปโอนเงิน ทำให้สามารถเลื่อนดูสลิปทุกใบของรายการนั้นๆ พร้อมระบบนับจำนวนและซูม
  - ปรับปรุง [`SharePreviewModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/SharePreviewModal.jsx), [`CustomerQuotationView.jsx`](file:///D:/WebappDreame/Flower2U/src/components/customer/CustomerQuotationView.jsx) และ [`CustomerTrackingView.jsx`](file:///D:/WebappDreame/Flower2U/src/components/customer/CustomerTrackingView.jsx):
    - รองรับการคลิกดูรูปขยายและเลื่อนดูรูปภาพอ้างอิงทั้งหมดในชุดข้อมูล
  - ตรวจสอบความถูกต้องผ่าน `chrome-devtools` (Mobile 390px, Tablet 820px, Desktop 1440px) และบิลด์ผ่าน `npm run build` สำเร็จ 100%

- **ระบบรูปภาพอ้างอิงหลายรูปและเอฟเฟกต์แสดงสถานะขณะลากรูปภาพมาวาง (Multi-reference Images & Visual Drag Overlay)**:
  - ปรับปรุง `App.jsx`:
    - เปลี่ยนส่วน "รูปภาพอ้างอิง" (Reference Images) ให้สามารถอัปโหลดได้หลายรูปพร้อมกันเหมือนระบบสลิปโอนเงิน (รองรับการเลือกหลายไฟล์พร้อมกันและ Drag & Drop)
    - เพิ่มระบบ Visual Drag Feedback: เมื่อลากไฟล์เข้ามาใน Modal จะแสดงแถบแจ้งเตือนด้านบน "กำลังลากไฟล์: นำเมาส์ไปวางในช่อง 'รูปภาพอ้างอิง' หรือ 'สลิปโอนเงิน' แล้วปล่อยได้เลย" พร้อมมีป้าย Highlight กระพริบชี้ตำแหน่งทั้งสองช่อง
    - เมื่อเลื่อนเมาส์ไปเหนือช่องดรอปโซน ช่องจะเปลี่ยนสถานะเป็น Active Dropzone (กรอบทึบสีน้ำเงิน/ส้มเรืองแสง, ขยายขึ้นเล็กน้อย, ไอคอน Upload เด้งแบบแอนิเมชัน, และข้อความชัดเจน "ปล่อยเมาส์เพื่อวางรูปภาพอ้างอิงทันที!")
    - กรณีมีรูปเดิมอยู่แล้ว เมื่อลากไฟล์มาวางเหนือกริดรูปภาพ จะมี Overlay มัวโปร่งใสสีธีมพร้อมไอคอนแจ้งว่า "ปล่อยเพื่อวางรูปภาพอ้างอิงทันที! จะเพิ่มรูปภาพต่อท้ายรูปเดิม"
    - ป้องกันปัญหา Browser บังคับเปิดไฟล์รูปภาพเมื่อปล่อยเมาส์นอกเป้าหมาย (Prevent Window Drop Navigation)
    - แสดงกริดพรีวิวรูปภาพอัตราส่วนเดียวกับสลิป พร้อมป้ายนับจำนวน (เช่น `2 รูป`), ป้ายลำดับ (`รูปที่ 1`, `รูปที่ 2`), ปุ่มดูรูปขยาย (ImageViewer) และปุ่มลบแยกรายรูป
    - รองรับการกดปุ่ม "เพิ่มรูปภาพ" ด้านบน และปุ่ม "เพิ่มอีก" ในกริด
    - อัปเกรดการบันทึก: เก็บใน `images` (array) และซิงค์ `image` ตัวแรกเพื่อ Backward Compatibility กับระบบแชร์ ใบเสนอราคา และการพิมพ์
    - รองรับการอัปโหลดอัตโนมัติขึ้น Google Drive ไปยังโฟลเดอร์รูปภาพอ้างอิง (`reference`) หากมีการเชื่อมต่อ Apps Script
  - ปรับปรุง `SharePreviewModal.jsx`:
    - รองรับการแสดงผลพรีวิวรูปภาพอ้างอิงทั้งแบบรูปเดียวและหลายรูป
  - ตรวจสอบผ่าน `chrome-devtools` (Mobile 390px, Tablet 820px, Desktop 1440px) และคอมไพล์ผ่าน `npm run build` ผ่าน 100%

### [2026-10-22]
- **มาตรฐานลำดับการเงิน 4 ส่วนทั่วทั้งระบบ (Standardized Financial Sequence)**:
  - ปรับปรุง `AnalyticsView.jsx`: สลับการ์ดบน 4 ใบ ให้ "เงินศิลปิน (ยอดสนับสนุน)" ขึ้นอันดับ 1 และ "รายได้ (ค่าจ้าง)" เป็นอันดับ 2
  - ปรับปรุง `FinanceView.jsx`: สลับลำดับคอลัมน์ CSV Export ให้ยอดเงินสนับสนุนศิลปินมาก่อนยอดใบเสนอราคา
  - ปรับปรุง `App.jsx`:
    - ปรับแถบสรุป 4 ช่องใน Modal จัดการโปรเจกต์ (Project Modal Summary Strip) ให้แสดง: 1. เงินศิลปิน 2. รายได้ 3. ค่าใช้จ่าย 4. กำไรสุทธิ พร้อม Badge ยอดเรียกเก็บสุทธิด้านบน
    - ปรับ Mobile Card View และ Desktop Table Cell ให้แสดงเงินศิลปิน (สนับสนุน) ก่อนรายได้ (ค่าจ้าง)
  - ปรับปรุง `SharePreviewModal.jsx`: จัดลำดับรายการพิมพ์เอกสารให้เงินสนับสนุนมาก่อนรายการเสนอราคา
  - ตรวจสอบผ่าน `chrome-devtools` และคอมไพล์ผ่าน `npm run build` สมบูรณ์

### [2026-10-21]
- **ระบบพิมพ์สลิปโอนเงิน**:
  - ปรับสลิปให้แสดงรูปเต็มตามอัตราส่วนจริง (ไม่กำหนดความกว้างตายตัว เพื่อไม่ให้มีขอบเทาว่าง)
  - เพิ่มตัวเลือกระหว่างพิมพ์: เลือกแสดงสลิปแถวละ 3 รูป (ชัดเจน อ่านง่าย) หรือ 4 รูป (กะทัดรัด)
  - เพิ่มตัวกรอง "ทั้งหมด" หรือ "เฉพาะที่มีสลิป"
  - แก้ไขปุ่มรูปแบบการพิมพ์ไม่ให้กระโดดไปมาเมื่อสลับโหมด
- **การ์ดสรุปยอดหน้าการเงิน**:
  - ปรับระบบตัวเลขอัตโนมัติ (Adaptive Typography) สั้น/ยาว สเกลฟอนต์อัตโนมัติ ไม่เหลือที่ว่างโล่งและไม่ล้นการ์ด
  - แก้ไข Badge "Margin สุทธิ" ให้สมส่วน
  - รองรับ Responsive สมบูรณ์: Mobile (2 คอลัมน์), Tablet (4 คอลัมน์ใน 1 แถว), Desktop (4 คอลัมน์)
  - สลับตำแหน่งให้ "เงินสนับสนุน" อยู่ซ้ายสุด และ "รายรับรวม" เป็นอันดับ 2
  - ปรับลำดับในบัตรงานย่อยให้ "1. ส่งต่อศิลปิน" อยู่ซ้ายสุด ตามด้วย "2. รายรับ"

### [2026-11-04 - การขยายระบบเต็มรูปแบบ & Zero-Egress Architecture Execution]
- **ตัดคำสั่ง `SELECT *` ออกจากระบบ 100% (Strictly NO `SELECT *`)**:
  - กำหนด Explicit Projection Constants ใน [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js): `PROJECT_LIST_COLUMNS`, `PROJECT_DETAIL_COLUMNS`, `CUSTOMER_COLUMNS`, `INVENTORY_COLUMNS`, `ASSET_LOAN_COLUMNS`, `QUOTATION_COLUMNS`, `SUPPORT_COLUMNS`, `EXPENSE_COLUMNS`, `LOCATION_COLUMNS`, `SHOP_SETTINGS_COLUMNS`
  - ตัด Array รูปภาพ (`images`) และ สลิป (`slips`) ออกจาก List query ลด Egress >98% พร้อมระบบ JIT On-Demand Fetch (`fetchProjectDetailOnDemand`)
- **Server-Side Pushdown Analytics (คำนวณสถิติการเงินบน Supabase Server)**:
  - เขียน RPC [`database_scripts/create_complete_analytics_rpc.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/create_complete_analytics_rpc.sql) รวมผลบน Server ส่งเฉพาะผลลัพธ์ JSON ~1.5 KB
- **True Lazy Loading บน IndexedDB และ Supabase**:
  - ปรับปรุงการเลื่อนหน้าจอโหลดทีละ 20 แถวด้วย `loadProjectsPaginated` ผ่าน `.range()`
- **สร้าง 5 หน้าเมนูหลักใหม่เต็มรูปแบบ (Dedicated Full Views)**:
  1. 📍 **`VenuesView.jsx`**: หน้ารวมสถานที่จัดส่งเต็มรูปแบบ Dual-Pin นำทาง (จุดส่งลูกค้า vs Loading Dock), ข้อมูลประตู, จำกัดความสูง, เบอร์ รปภ., ฟอร์มเพิ่มสถานที่
  2. 🌟 **`ArtistsView.jsx`**: หน้าทำเนียบศิลปิน (111+ ศิลปิน) จัดอันดับศิลปินยอดนิยม ยอดเงินสนับสนุนธนบัตรสะสม จำนวนงาน และปุ่มกรองโปรเจกต์
  3. 👥 **`CustomersView.jsx`**: หน้าระบบจัดการลูกค้า & บ้านเบสแฟนคลับ (Customer Directory) ยอดซื้อสะสม, จำนวนออเดอร์, VIP Fandom, โทรออก (`tel:`), LINE, Social และฟอร์มสร้าง/แก้ไข
  4. 📦 **`InventoryView.jsx`**: หน้าระบบบริหารคลังพัสดุและยืม-คืนอุปกรณ์ (Inventory & Asset Management) สต๊อกพัสดุ (โฟม, ฐาน, ปรับสต๊อก +1/-1) และ ทะเบียนยืม-คืนอุปกรณ์งาน (`asset_loans`)
  5. 📄 **`QuotationsView.jsx`**: หน้ากระดานใบเสนอราคา (Quotations Board) ติดตามสถานะ, ดูตัวอย่างใบเสนอราคาเต็มหน้า, พิมพ์เอกสาร, และแชร์ลิงก์ออนไลน์
- **รีโนเวทหน้าการเงิน (`FinanceView.jsx`)**:
  - หน้าหลักเป็น **แถวรายการรายรับ-รายจ่าย (Interactive Transaction Feed)** แสดง 1,737+ รายการธุรกรรมแยกสี (🟢 รายรับ / 🔴 รายจ่าย / 🟣 ซัพพอร์ต)
  - รองรับการแก้ไขยอดและรายละเอียดสด (Edit Modal)
  - รองรับการยกเลิกรายการ (Void) ขีดฆ่าไม่คิดยอดในกำไรขาดทุนทันที
  - รองรับการลบรายการ และปุ่มเพิ่มรายการด่วน (+ Add Transaction)
  - ย้ายตารางสมุดบัญชีแบบเดิมไปไว้ที่แท็บ **"ตารางบัญชี (พิมพ์)"** สำหรับดูและพิมพ์รายงาน A4
- **เชื่อมต่อระบบนำทางสมบูรณ์แบบใน [`src/App.jsx`](file:///D:/WebappDreame/Flower2U/src/App.jsx)**:
  - รองรับ 10 แท็บ: Calendar, Plans, Finance, Quotations, Inventory, Venues, Artists, Customers, Analytics, Settings
  - รองรับ URL Routing: `/calendar`, `/plans`, `/finance`, `/quotations`, `/inventory`, `/venues`, `/artists`, `/customers`, `/analytics`, `/settings`
  - แถบเมนูด้านข้าง (Desktop Sidebar) แสดงครบ 10 เมนู
  - แถบนำทางมือถือ (Mobile Bottom Sheet) ออกแบบ 2 แถว แถวที่ 2 มี 6 เมนูย่อย
- **การทดสอบและผลการตรวจรับ**:
  - `npm run build` ผ่าน 100% ใน 7.40s
  - ทดสอบจริงทุกหน้าบน Browser ผ่าน `chrome-devtools` คอนโซลสะอาด ปราศจาก Error

### [2026-11-05 - ยกระดับ UX/UI Modal ทุกหน้าให้เป็นดีไซน์เดียวกับหน้าแผนงาน (Unified Modal Design System)]
- **ถอดรหัส Design DNA จากหน้าแผนงาน (Plans Modal: `isAddModalOpen` ใน `App.jsx`)**:
  1. **Clean White Signature Header**: ส่วนหัวพื้นหลังสีขาวสะอาดตา (`bg-white border-b border-slate-100 sticky top-0 z-20`) พร้อมกล่องไอคอนสี่เหลี่ยมโค้งมนมน มี Badge ป้ายกำกับ และปุ่มกากบาทปิดแบบ Hover
  2. **Card Container & Physics**: กล่องโมดอลขนาดใหญ่พรีเมียม `sm:rounded-[2.5rem] rounded-2xl shadow-2xl overflow-hidden border border-slate-100 flex flex-col max-h-[90vh]` พร้อมแอนิเมชันเปิดแบบ Spring-Scale 0.35s (`modal-animate-in`) และฉากหลังมัว Blur (`backdrop-animate-in`)
  3. **Scrollable Form Body**: ช่องฟอร์มขนาดสมส่วน พื้นหลังสีอ่อน `bg-slate-50/70 focus:bg-white` ขอบมน `rounded-xl sm:rounded-2xl` พร้อมสกรอลล์บาร์แบบซ่อนสวยงาม
  4. **Signature Sticky Footer**: แถบปุ่มด้านล่างแบบ Sticky Blur (`bg-white/95 backdrop-blur-xl border-t border-slate-100`) ปุ่มยกเลิกโค้งมนมน และปุ่มหลักไล่เฉดสี Gradient เงาสวยงามกดแล้วมียุบตัวแบบสัมผัสจริง
- **อัปเกรด Modal ทั่วทั้งระบบครบ 100%**:
  - 👥 **`StaffView.jsx`**: โมดอลสร้าง/แก้ไขพนักงาน (`isModalOpen`) และโมดอลดูประวัติละเอียด Dossier (`isDetailModalOpen`)
  - 🌟 **`ArtistsView.jsx`**: โมดอลเพิ่ม/แก้ไขข้อมูลศิลปิน (`isModalOpen`) และโมดอลประวัติศิลปิน Dossier พร้อมข้อมูลแฟนคลับและสีประจำตัว (`isDetailModalOpen`)
  - 🤝 **`CustomersView.jsx`**: โมดอลเพิ่ม/แก้ไขข้อมูลลูกค้า & แฟนด้อม (`isModalOpen`)
  - 📄 **`QuotationsView.jsx`**: โมดอลคำนวณและออกใบเสนอราคาต้นทุน ตร.ม. (`isModalOpen`) และโมดอลตั้งค่าราคากลางวัสดุมาตรฐาน (`isRatesModalOpen`)
  - 📦 **`InventoryView.jsx`**: โมดอลเพิ่ม/แก้ไขพัสดุเข้าคลัง (`isItemModalOpen`) และโมดอลบันทึกการยืม-คืนอุปกรณ์ (`isLoanModalOpen`)
  - 📍 **`VenuesView.jsx` & Modals**: โมดอลสร้าง/แก้ไขสถานที่จัดส่ง (`isCreateModalOpen`), โมดอลลายแทงจุดส่ง (`VenueDetailModal.jsx`), และโมดอลคลังค้นหาสถานที่จัดส่ง (`VenueDirectoryModal.jsx`)
  - 💰 **`FinanceView.jsx`**: โมดอลเพิ่มรายการรายรับ-รายจ่ายด่วน (`isAddTxModalOpen`) และโมดอลแก้ไข/Void รายการธุรกรรม (`isEditTxModalOpen`)
- **การทดสอบและผลการตรวจรับ**:
  - `npm run build` ผ่าน 100% สำเร็จเรียบร้อย (Built in 12.10s) ไม่มี Syntax Error ใดๆ
  - ปฏิบัติตามกฎเหล็ก Directive 11: ไม่มีการใช้ Native Browser Dialog หรือ Native Date Picker

### [2026-11-05 - อัปเกรดระบบสิทธิ์ Roles & Permissions, แยกหมวดหมู่หน้า Settings, ปรับแต่งรหัสผ่าน และ Profile Popup สไตล์ Facebook]
1. **ปรับปรุงช่องรหัสผ่านและยืนยันรหัสผ่านในหน้าพนักงาน (`StaffView.jsx` - Screenshot 1)**:
   - ย้ายไอคอนรูปตา (เปิด/ซ่อนรหัสผ่าน) เข้าไปอยู่ **ภายในกรอบ Input** ทางด้านขวาอย่างสวยงาม
   - เพิ่มช่อง **ยืนยันรหัสผ่าน (Confirm Password) \*** พร้อมไอคอนรูปตาในกรอบ Input
   - เพิ่มระบบตรวจสอบแบบเรียลไทม์: แสดง Badge "รหัสตรงกัน" (สีเขียว) หรือ "รหัสไม่ตรงกัน" (สีแดง)
   - ป้องกันการบันทึกหากรหัสผ่านทั้ง 2 ช่องไม่ตรงกัน
   - เพิ่มการกรอกข้อมูล **เลขประจำตัวประชาชน (Citizen ID 13 หลัก)**, **ที่อยู่**, และ **ผู้ติดต่อฉุกเฉิน** ในข้อมูลพนักงาน
2. **ระบบกำหนดสิทธิ์และบทบาท (Roles & Permissions Matrix - Screenshot 2)**:
   - เพิ่มหมวด **"สิทธิ์และบทบาท"** ในหน้าตั้งค่าระบบ (`SettingsView.jsx`)
   - ถอดแบบหน้าจอตรงตาม Screenshot 2:
     - คอลัมน์บทบาท: แอดมิน (Admin - 11), ช่างจัดดอกไม้ (Technician - 21), พนักงานจัดส่ง (Driver - 31), ฝ่ายบัญชี/การเงิน (Accountant - 41)
     - แถวส่วนของระบบ: ทั้งหมด 11 โมดูล (Calendar, Plans, Finance, Quotations, Inventory, Venues, Artists, Customers, Staff, Analytics, Settings)
     - แถวสิทธิ์การทำรายการพิเศษ: `can_edit_pricing` (แก้ไขราคา/กำไร), `can_delete_project` (ลบงาน), `can_borrow_tools` (ยืมของในคลัง), `can_manage_users` (จัดการพนักงานและสิทธิ์)
   - เชื่อมโยงระบบเข้ากับการซิงค์ Supabase ตาราง `roles` และ LocalStorage `f2u_role_permissions`
   - เชื่อมต่อการกรองเมนูนำทาง (`allowedNavItems`) ใน `App.jsx` ให้ผู้ใช้งานแต่ละตำแหน่งมองเห็นเฉพาะหน้าที่ได้รับอนุญาต
3. **จัดหมวดหมู่หน้าตั้งค่าระบบ & เพิ่มหน้าโปรไฟล์ (Settings Categorization & Profile - Screenshot 3)**:
   - จัดหมวดหมู่ใน `SettingsView.jsx` เป็น 6 หมวดชัดเจน (Responsive: ด้านซ้ายแบบเมนูแนวตั้งบน Desktop, ด้านบนแบบแถบเลื่อนบน Mobile):
     1. 👤 **โปรไฟล์ของฉัน (My Profile)**: ข้อมูลส่วนตัว, เลขบัตร ปชช., เบอร์โทร, อีเมล, ที่อยู่, ผู้ติดต่อฉุกเฉิน, เปลี่ยนรหัสผ่าน
     2. 🛡️ **สิทธิ์และบทบาท (Roles & Permissions)**: ตารางเมทริกซ์สิทธิ์ตาม Screenshot 2
     3. 🏪 **ข้อมูลร้าน & แบรนด์ (Shop & Branding)**: โลโก้, ชื่อร้าน, เบอร์โทร, อีเมล, ที่อยู่, Social Accounts, ธีมสี
     4. 🤖 **การเชื่อมต่อ & บอท (Integrations & Bots)**: Google Drive Folder IDs, LINE Bot, Telegram Bot
     5. 🏷️ **ตัวเลือกระบบ (System Options)**: หมวดหมู่งาน, หมวดหมู่ค่าใช้จ่าย, สถานะดีล, สถานะขนส่ง
     6. 💾 **ฐานข้อมูล & ซิงค์ (Database & Sync)**: ซิงค์ Supabase, จัดการแคช และรีเซ็ตข้อมูล
4. **ป๊อปอัพโปรไฟล์สไตล์ Facebook (Profile Dropdown Popup - Screenshot 3)**:
   - เพิ่มปุ่มรูปโปรไฟล์มุมขวาบนใน Header พร้อมแสดงผลทั้งบน Desktop และ Mobile
   - เมื่อกดเปิดป๊อปอัพ (Screenshot 3):
     - การ์ดโปรไฟล์ส่วนบน: รูปภาพ, ชื่อจริง, รหัสพนักงาน (เช่น `2611001`), `@username`, Badge ตำแหน่งงาน
     - เมนู **"โปรไฟล์ของฉัน (My Profile)"**: เปิด Modal โปรไฟล์
     - เมนู **"สิทธิ์และบทบาท (Permissions)"**: ลิงก์ตรงไปหน้าตั้งค่าสิทธิ์
     - เมนู **"ตั้งค่าระบบ (Settings)"**: ลิงก์ไปหน้าตั้งค่า
     - เมนู **"ออกจากระบบ (Logout)"**
   - พัฒนาโมดอลสากล [`src/components/modals/UserProfileModal.jsx`](file:///D:/WebappDreame/Flower2U/src/components/modals/UserProfileModal.jsx) ดูและแก้ไขโปรไฟล์ของตนเองได้จากทุกหน้าจอ
5. **อัปเดตสคริปต์ฐานข้อมูล [`database_scripts/migrate_staff_id_to_staff_code.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/migrate_staff_id_to_staff_code.sql)**:
   - เพิ่มคอลัมน์ `citizen_id TEXT`, `address TEXT`, `emergency_contact TEXT` ในตาราง `public.staff_users`
6. **การตรวจสอบคุณภาพ (Verification)**:
   - `npm run build` ผ่าน 100% ภายใน 6.99s
   - ตรวจสอบหน้าจอจริงผ่าน `chrome-devtools` (MCP) ทั้งขนาด Desktop (1440px) และ Mobile (390px) ไม่มี Error ใดๆ ใน Console
1. **ผูกเลขโปรเจกต์ (Searchable) เรียงจากมากไปน้อย (DESC)**:
   - เพิ่มระบบเรียงลำดับ `sortedProjects` ตามรหัสตัวเลขโปรเจกต์จริงแบบมากไปน้อย (P-0400 -> P-0001) ป้องกันปัญหาเรียงตัวอักษรผิดเพี้ยน
   - เพิ่มฟังก์ชัน `fetchLatest30ProjectsFromSupabase()` ใน `syncService.js` ดึงตรงจาก Supabase เฉพาะ 30 รายการล่าสุด (`limit(30)`) และเลือกเฉพาะ 5 คอลัมน์เล็ก (`id, name, customer, artist, delivery_date`) ประหยัด Egress สูงสุด (~1.2 KB) พร้อมทำงานร่วมกับ IndexedDB Local-First แบบ 0ms
2. **Supabase Staff ID to Staff Code Migration**:
   - สร้างไฟล์ SQL Migration: [`database_scripts/migrate_staff_id_to_staff_code.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/migrate_staff_id_to_staff_code.sql) สำหรับรันบน Supabase เพื่อเปลี่ยน `staff_users.id` จาก UUID เป็น TEXT บรรจุ `staff_code` โดยตรง และ Drop คอลัมน์ `staff_code` ออก พร้อมปรับปรุง Trigger และ Foreign Keys ใน 4 ตารางที่เกี่ยวข้อง
   - อัปเดต `syncService.js` และ `StaffView.jsx` ให้ใช้ `id` เป็นรหัสพนักงาน (เช่น `2611001`) โดยตรง
3. **ตัดส่วนจัดการผู้ใช้งาน (User Management) ออกจากหน้า Settings**:
   - นำบล็อก User Management ออกจาก [`src/SettingsView.jsx`](file:///D:/WebappDreame/Flower2U/src/SettingsView.jsx) เนื่องจากระบบมีหน้าพนักงาน (`StaffView.jsx`) ที่สมบูรณ์และใช้งานแทนที่แล้ว ลดความซ้ำซ้อน
4. **แก้ไขและปรับปรุง SQL Migration Script ให้ทนทาน 100% (Error 42703 & 42804 Resolution)**:
   - ตรวจพบสาเหตุ `ERROR: 42703: column "staff_code" does not exist` เพราะใน Supabase ดั้งเดิม `staff_users` ยังไม่มีคอลัมน์ `staff_code` จึงไม่สามารถ `USING COALESCE(staff_code, id::TEXT)` ได้โดยตรง
   - ตรวจพบสาเหตุ `ERROR: 42804: foreign key constraint cannot be implemented` เพราะตาราง `inventory_disposals` มีคอลัมน์ UUID อ้างอิง `staff_users.id`
   - ปรับปรุงสคริปต์ [`database_scripts/migrate_staff_id_to_staff_code.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/migrate_staff_id_to_staff_code.sql):
     1. ใช้ Dynamic Loop ปลด Foreign Key ทุกตัวที่ชี้มายัง `staff_users(id)` อัตโนมัติ พร้อมแปลงคอลัมน์ต้นทางทั้งหมดเป็น TEXT
     2. แปลง `staff_users.id` ด้วย `USING id::TEXT` ล้วนๆ (ไม่เรียกหา `staff_code` โดยตรง)
     3. ห่อหุ้มการตรวจสอบ `staff_code` ภายใน `IF EXISTS (SELECT 1 FROM information_schema.columns ...)`
     4. ปรับปรุงฟังก์ชัน Trigger `generate_staff_user_id()` ให้ค้นหาบทบาทจาก `name` ของ `roles` แทนคอลัมน์ `role_code` ที่ไม่มีอยู่จริง
     5. เพิ่ม `email TEXT` และผ่อนปรน `role_id DROP NOT NULL` บน Supabase เพื่อความยืดหยุ่นในการบันทึก
     6. ใช้ Safe Loop ในการเคลียร์ค่าตกค้างและผูก Foreign Key กลับคืนเฉพาะตารางและคอลัมน์ที่มีอยู่จริง
   - อัปเดต `src/services/syncService.js` และ `src/StaffView.jsx` ให้แสดงผลและจับคู่ `staff.id` (Fallback ด้วย `staff_code`) อย่างแม่นยำ
5. **Build Verification**:
   - คอมไพล์ผ่าน `npm run build` สำเร็จ 100% (Built in 7.77s) ปราศจาก Error ใดๆ
6. **แก้ไขปัญหาเส้นสีดำกั้นแถวตารางขณะเลื่อนจอ (Black Scroll Line Artifact Resolution)**:
   - ตรวจพบสาเหตุใน `src/App.jsx`: การใส่คลาสแอนิเมชัน `.space-row-animation` ที่มี `transform: translateY(20px)` และ `will-change: transform` บนแท็ก `<tr>` ของ `<table>` ซึ่งตาม CSS Standard ถือเป็น Undefined Behavior และในเอนจิน Chromium (Blink) จะทำให้เกิดการคำนวณ Layer และ Paint Glitch ล้นออกมาเป็นเส้นสีดำสี `currentColor` (`text-slate-800` RGB 29, 41, 61) คั่นระหว่างแถวที่ 20 กับแถวใหม่ขณะเลื่อนจอแบบ Infinite Scroll
   - ปลดคลาส `.space-row-animation` ออกจาก `<tr>` ใน `App.jsx`, ปรับใช้ `table-auto border-collapse` และกำหนดเส้นขอบแถวแบบ `border-b border-slate-100/70` ที่ชัดเจนและสะอาดตา พร้อมปรับขอบตัวโหลดท้ายตารางเป็น `border-0 bg-transparent`
   - ผลลัพธ์: การเลื่อนจอไม่มีเส้นสีดำกวนใจอีกต่อไป และลดอาการหน่วง/ค้างของหน้าเว็บลงอย่างเห็นได้ชัด
7. **ย้ายปุ่ม Action ในกล่อง Filter ไปไว้บน Page Header ทั้งหมด**:
   - `src/StaffView.jsx`: นำปุ่ม `+ เพิ่มพนักงานใหม่` ออกจากช่องค้นหา/Filter Toolbar ให้เหลือเฉพาะกล่อง Search และตัวกรองตำแหน่ง
   - `src/QuotationsView.jsx`: นำปุ่ม `ตั้งค่าราคากลางวัสดุ` และ `+ สร้างใบเสนอราคาใหม่` ออกจากกล่อง Filter Toolbar
   - `src/App.jsx`: เพิ่มปุ่ม `⚙️ ราคากลางวัสดุ` ควบคู่กับปุ่ม `+ คำนวณเสนอราคา` บน Header ของหน้าใบเสนอราคา พร้อมเชื่อมต่อ Custom Event ให้เปิด Modal ตั้งค่าราคากลางได้โดยตรงจาก Header
   - ตรวจสอบ `ArtistsView`, `CustomersView`, `InventoryView`, `VenuesView` ทุกหน้ามีปุ่ม Primary Action อยู่บน Header ของตนเองเรียบร้อย สะอาด สวยงาม เป็นมาตรฐานเดียวกันทั้งระบบ
8. **ย้ายตำแหน่งโปรไฟล์ไปมุมซ้ายล่าง (Bottom-Left) และให้มุมขวาบนมีเฉพาะปุ่ม Action**:
   - ปลดโปรไฟล์อวตารออกจาก Top Header ด้านขวาบนทั้งหมด ทำให้ขวาบนมีเฉพาะปุ่มแอ็กชันหลักของหน้าจอ (`+ เพิ่มแผนงาน`, `+ เพิ่มพนักงาน`, `+ คำนวณเสนอราคา`, `⚙️ ราคากลางวัสดุ` ฯลฯ) สะอาดตา ไม่เบียดแย่งพื้นที่
   - นำกล่องโปรไฟล์และ Popup เมนูสไตล์ Facebook ไปไว้ที่มุมซ้ายล่างของ Sidebar ด้านข้าง (`aside`) เมื่อคลิกที่รูป/การ์ดโปรไฟล์ที่มุมซ้ายล่าง จะมี Popup เด้งขึ้นมาด้านบน (Origin bottom-left)
   - ปรับตามความต้องการล่าสุด: นำเมนู "ตั้งค่าระบบ (Settings)" และ "สิทธิ์และบทบาท (Permissions)" ออกจาก Popup โปรไฟล์ คงเหลือเฉพาะ:
     1. การ์ดสรุปข้อมูลโปรไฟล์ผู้ใช้ (รูป, ชื่อ, รหัสพนักงาน, Username, ตำแหน่ง)
     2. เมนู **"โปรไฟล์ของฉัน (My Profile)"** (สำหรับดูและแก้ไขข้อมูลส่วนตัว, เบอร์โทร, เลขบัตร ปชช., รหัสผ่าน)
     3. ปุ่ม **"ออกจากระบบ (Logout)"** สีแดงด้านล่างสุด

9. **ยกเครื่องหน้าการเงิน (FinanceView) สู่ "รายรับ-รายจ่าย" Financial Column Table**:
   - เปลี่ยนชื่อปุ่มโหมดใน Segmented Control จาก "แถวรายการรับ-จ่าย" เป็น **"รายรับ-รายจ่าย"**
   - แปลงจากรูปแบบ Feed การ์ดธุรกรรมเดิม ให้เป็น **ตารางคอลัมน์การเงินระดับพรีเมียม (Financial Column Table)** เหมือนหน้าแผนงาน โฟกัสเฉพาะตัวเลขการเงิน 4 ลำดับมาตรฐาน:
     1. รหัสงาน / วันที่ (Project ID badge, วันที่จัดส่ง, วันที่จ่ายเงิน)
     2. โปรเจกต์ & หมวดหมู่ (ชื่อโปรเจกต์ + แท็กหมวดหมู่)
     3. ลูกค้า / ศิลปิน (Customer & Artist)
     4. สถานะการชำระเงิน (Pills: ชำระครบแล้ว, ชำระมัดจำ, รอชำระเงิน, ยกเลิก)
     5. เงินศิลปิน (บาท) (สีคราม Indigo, text-right, tabular-nums)
     6. รายรับ (บาท) (สีมรกต Emerald, text-right, tabular-nums)
     7. รายจ่ายจริง (บาท) (สีกุหลาบ Rose, text-right, tabular-nums)
     8. กำไรสุทธิ (บาท) (สีเขียวเข้ม `#0d652d` พร้อม Margin % badge)
     9. สลิป (ปุ่มพรีวิวสลิปและจำนวนสลิป กดเปิดดูรูปหลักฐานได้ทันที)
     10. ดำเนินการ (ปุ่มเปิดดูรายละเอียดโปรเจกต์ และปุ่มเพิ่มรายการธุรกรรมด่วน)
   - มีแถวสรุปยอดรวม (Sticky Grand Total Footer) รวมทั้ง 4 ค่าการเงินพร้อม Margin เฉลี่ย
   - แสดงผลบนมือถือ (Mobile Touch Cards) แบบ 4 ลำดับการเงินกระชับ ไม่ล้นจอ
   - ระบบโหลดต่อเนื่อง Progressive Load ครั้งละ 35 รายการเพื่อรักษา 60fps ลื่นไหลสูงสุด
10. **แก้ปัญหาอาการค้าง/กระตุกเวลาสลับหน้า (Page / Tab Switching Lag & Freeze Resolution)**:
   - ปัญหาเดิม: การกดสลับแท็บเรียก `setActiveTab` แบบซิงโครนัส, `useLayoutEffect` ทำ Layout Thrashing เรียก `setIsScrolled` สองรอบซ้อนก่อน Paint, และคอมโพเนนต์ทั้ง 11 หน้าถูก Render ทิ้งไว้พร้อมกันโดยไม่มี `React.memo`
   - วิธีแก้ไขแบบถอนรากถอนโคน:
     1. ใช้ `startTransition(() => setActiveTab(tabName))` ใน `handleSelectTab` ทุกการกดสลับหน้า (ทั้ง Sidebar, Mobile Bottom Drawer และ Filter Quick Switch)
     2. ปรับปรุง `useLayoutEffect` ใน `App.jsx`: ตรวจสอบสถานะก่อนเรียก `setIsScrolled(prev => prev !== shouldBeScrolled ? shouldBeScrolled : prev)` ตัด Render Cycle ที่ซ้ำซ้อนออก
     3. นำระบบ **Lazy Mount + Persistent Warm Layout** มาใช้ผ่าน `visitedTabs`: หน้าที่ยังไม่เคยเปิดจะไม่ถูกสร้าง DOM ให้เปลือง RAM/CPU แต่เมื่อเปิดแล้วจะคงสถานะไว้และสลับได้ใน 0ms
     4. ครอบ `React.memo` ให้กับทุก View: `FinanceView`, `AnalyticsView`, `PlansView`, `StaffView`, `SettingsView`, `QuotationsView`, `InventoryView`, `VenuesView`, `ArtistsView`, `CustomersView`, `CalendarView`
11. **ระบบซิงก์ผู้ใช้พนักงานเข้าสู่ Supabase Auth (`auth.users`) อัตโนมัติ (Supabase Auth Integration)**:
   - พัฒนาฟังก์ชัน `syncStaffToSupabaseAuth(staffData)` และ `syncAllStaffToSupabaseAuth(staffList)` ใน [`src/services/syncService.js`](file:///D:/WebappDreame/Flower2U/src/services/syncService.js):
     - ซิงก์ผู้ใช้เข้าสู่ Supabase Auth ผ่าน `supabase.auth.signUp()`
     - หากไม่มีอีเมล จะสร้างอีเมลภายในร้านอัตโนมัติ: `${username.toLowerCase()}@flower2u.internal`
     - จัดเก็บ User Metadata ครบถ้วน (ชื่อ, ชื่อเล่น, รหัสพนักงาน, ตำแหน่ง, เบอร์โทร, เลขบัตรประชาชน, วันเกิด)
     - จัดการผู้ใช้เดิม (Already Registered) โดยไม่โยน Error
   - ซิงก์อัตโนมัติเมื่อกดสร้างหรือแก้ไขพนักงานใน `saveStaffSync`
   - เพิ่มปุ่ม **"☁️ ซิงก์ Supabase Auth"** บนหัวตารางหน้าพนักงาน (`StaffView.jsx`) ให้กดแบทช์ซิงก์พนักงานเดิมและใหม่ทั้งหมดเข้าสู่ Supabase Auth ได้ในคลิกเดียว พร้อมแจ้งเตือนผลสรุปผ่าน Toast
   - ทำการทดสอบซิงก์จริงบนเครื่อง: พนักงาน 4 คนแรกถูกเพิ่มเข้า Supabase Auth สำเร็จ 100%
12. **ลบปุ่ม Action ที่ซ้ำซ้อนในกล่อง Filter ของหน้าการเงินออกตาม Directive 9**:
   - นำปุ่ม + เพิ่มรายรับ/จ่าย ออกจากกล่อง Filter Toolbar ใน [src/FinanceView.jsx](file:///D:/WebappDreame/Flower2U/src/FinanceView.jsx) เพื่อไม่ให้มีปุ่มขวางในแถวตัวกรองสถานะชำระเงิน
   - ย้ายปุ่ม + เพิ่มรายรับ/จ่าย (สีมรกต Emerald) ไปไว้บน Top Header ของ [src/App.jsx](file:///D:/WebappDreame/Flower2U/src/App.jsx) ที่มุมขวาบนโดยเฉพาะ พร้อมเชื่อมต่อ Event `trigger-create-finance-tx` เปิด Modal ได้ทันที สะอาด สวยงาม และเป็นมาตรฐานเดียวกันทุกหน้าจอ
13. **ระบบดึงข้อมูลเฉพาะเดือนแบบ Zero-Egress และแก้ปัญหาข้อมูลวันที่มีมาไม่ครบ (Month-Based Zero-Egress & Accurate Date Filter)**:
   - ปัญหาเดิม: หน้าการเงินตั้งค่าเริ่มต้นเป็นดึงทั้งหมดหรือติด limit 20 รายการแรก และฟังก์ชันแปลงวันที่ไม่รองรับปี พ.ศ. (2569) ทำให้ข้อมูลในเดือนหลุดหาย
   - วิธีแก้ไข:
     - ตั้งค่าเริ่มต้น `dateFilterMode` เป็น `'month'` และ `filterDate` เป็นเดือนปัจจุบัน (`YYYY-MM`) ทั้งใน `App.jsx` และ `FinanceView.jsx`
     - เพิ่ม `loadProjectsByMonth(yearMonth, onSyncUpdate)` ใน `src/services/syncService.js` ดึงเฉพาะโปรเจกต์ของเดือนนั้น (~20-40 รายการ) จาก Supabase พร้อมแบทช์ดึงรายการลูก (Quotation, Support, Expenses) แล้วแคชลง IndexedDB ตัดปริมาณ Egress จาก Supabase ลงกว่า 90%
     - เพิ่มคอลัมน์ `project_datetime` และ `payment_date` เข้าใน `PROJECT_LIST_COLUMNS`
     - พัฒนาระบบถอดรหัสวันที่แบบแม่นยำ `getEffectiveItemDateStr`: ดึงจาก `rawDeliveryStart`, `rawDateTime`, `date`, `paymentDate`, `deliveryDate` พร้อมแปลงปี พ.ศ. (ถ้า > 2500 ให้ลบ 543 เป็น ค.ศ.) ข้อมูลโปรเจกต์ทุกวันที่จึงแสดงผลถูกต้องครบถ้วน 100%
14. **ลบกล่อง Filter ซ้ำซ้อนอันล่างออก (Duplicate Filter Bar Removal - Screenshot 095049)**:
   - ลบแถบ Filter ซ้ำซ้อนที่อยู่เหนือตารางใน `viewMode === 'feed'` ออกทั้งหมด เหลือเฉพาะ Master Filter Bar ด้านบนสุดเพียงอันเดียว
15. **ลบแถบสรุปยอดรวมใต้ตารางออก (Grand Total Table Footer Removal - Screenshot 095113)**:
   - นำแท็ก `<tfoot>...</tfoot>` ออกจากตารางรายรับ-รายจ่าย เพื่อไม่ให้แสดงยอดรวมซ้ำซ้อนกับการ์ดสรุปยอดด้านบน 4 ใบที่คำนวณตาม Filter แบบ Realtime อยู่แล้ว
16. **ตารางการเงินแยกแถวรายการย่อย (Financial Line Item Breakdown) & แสดงวันที่/เวลาแม่นยำ (Screenshot 095149)**:
   - ตารางโหมด "รายรับ-รายจ่าย" ใน `FinanceView.jsx`: แตกรายการย่อยของแต่ละโปรเจกต์ (เงินศิลปิน, รายรับใบเสนอราคา, รายจ่ายจริง) ออกเป็นแถวย่อยที่อยู่ติดกันใต้โปรเจกต์นั้นๆ (`getProjectFinancialItems`) ทำให้มองเห็นว่าแต่ละโปรเจกต์มียอดอะไรบ้าง ยอดตรงตามคอลัมน์ และไม่ปนกัน
   - เพิ่มปุ่มขยาย/ยุบรายการย่อยของแต่ละโปรเจกต์ (Expand/Collapse) โดยตั้งค่าเริ่มต้นให้ขยายเปิดดูได้ทันที
   - แก้ไขปัญหา วันที่และเวลาหายไป หรือแสดงเป็น `🕒 -`: พัฒนา `formatItemDateTime(item)` ดึงทั้งวันที่และเวลาจาก `rawDeliveryStart`, `rawDateTime`, `deliveryDate` แสดงผลครบถ้วน เช่น `30/10/2026 20:31 น.`
17. **กำหนดจุดเริ่มต้นขนส่ง (Flower2U Workshop & Hub) ในหน้าสถานที่จัดส่ง (`VenuesView.jsx`)**:
   - เพิ่มระบบตั้งค่าจุดศูนย์รวมกระจายสินค้า / โรงงาน workshop: มีแบนเนอร์จุดเริ่มต้นขนส่งด้านบนแผนที่ Leaflet แสดงพิกัดและชื่อสถานที่ชัดเจน
   - รองรับการป้อนข้อมูลได้ทั้ง:
     1. ลิงก์ Google Maps (แปลงพิกัด `@lat,lng` หรือ `?q=lat,lng` อัตโนมัติ)
     2. พิกัดละติจูด/ลองจิจูดโดยตรง (`lat, lng`)
     3. ปุ่ม "ใช้ GPS ปัจจุบัน" ดึงพิกัดจากเครื่องอุปกรณ์ทันที
   - จุดพิกัดและเส้นทางการคำนวณระยะทาง (กม.) และลิงก์ขอเส้นทาง Google Maps จะอ้างอิงจากจุดเริ่มต้นที่ตั้งค่าไว้ และบันทึกถาวรลง `localStorage` (`flower2u_hub_settings`)
18. **แก้ปัญหาจำนวนงานแสดงผลแค่ 20 งาน และ Infinite Scroll ไม่โหลดต่อ**:
   - ตรวจพบสาเหตุ: `loadProjectsLocalFirst` ใน `syncService.js` มีการจำกัด `.range(0, 19)` ไว้ ทำให้ดึงโปรเจกต์มาแค่ 20 งานแรกและบันทึกทับ IndexedDB ส่งผลให้การ์ดนับจำนวนงานทั้งหมดบนหน้าแผนงานแสดงผลเพียง 20 งานแทนที่จะเป็น 302 งาน
   - ลบการจำกัด `.range(0, 19)` ออก ทำให้โหลดข้อมูลทั้ง 302 งาน (ขนาดข้อมูล Gzip รวมเพียง ~43 KB ใช้เวลา ~269ms) พร้อมมีระบบตรวจสอบอัปเกรดแคชเก่าอัตโนมัติ
   - แก้ไข Infinite Scroll ใน `App.jsx`: บน Desktop คอนเทนเนอร์การเลื่อนคือ `<main>` ที่มี `overflow-y-auto` ไม่ใช่ `window` ปรับ `handleScroll` ให้ตรวจจับระยะขอบล่าง 250px และเพิ่ม `visibleCount` ทีละ 20 รายการทันทีโดยไม่ติดหน่วงเวลา 1 วินาที และเพิ่มปุ่ม "แสดงข้อมูลเพิ่มเติม" ที่ท้ายตารางกรณีเลื่อนไม่ถึงขอบ
19. **ปรับปรุง Smart Batch Delivery Alert ให้เตือนเฉพาะงานที่ยังไม่เสร็จ (Unfinished Deliveries Only)**:
   - ตรวจพบสาเหตุ: เดิมระบบตรวจสอบเฉพาะ `item.transportStatus === 'delivered'` เท่านั้น แต่ข้อมูลโปรเจกต์จริงบนระบบใช้ Custom ID เช่น `custom-1771415278809` (ส่งสำเร็จ 247 งาน) และ `custom-1771415025673` (เสร็จสิ้น 250 งาน) และ `SHOP_SETTINGS_COLUMNS` ใน `syncService.js` ไม่ได้ดึง `deal_statuses` กับ `transport_statuses` ส่งผลให้งานที่ส่งสำเร็จแล้วในอดีต (เช่น อิมแพค 6 งานเมื่อ พ.ค. 2569) ถูกนำมาเตือนซ้ำ
   - เพิ่มคอลัมน์ `project_categories`, `expense_categories`, `deal_statuses`, `transport_statuses` เข้าใน `SHOP_SETTINGS_COLUMNS` และ Seed ข้อมูลสถานะจริงขึ้น Supabase ทำให้ระบบแปลง ID สถานะเป็นชื่อไทย ("ส่งสำเร็จ", "เสร็จสิ้น", "รอการจัดส่ง") ถูกต้อง 100%
   - ปรับปรุง [`BatchDeliveryBanner.jsx`](file:///D:/WebappDreame/Flower2U/src/components/common/BatchDeliveryBanner.jsx): เพิ่มฟังก์ชัน `isProjectFinishedOrCancelled` กรองงานที่เสร็จแล้ว (ทั้ง `delivered`, `completed`, `finished`, `done`, `type: 'completed'`, `custom-1771415278809`, `custom-1771415025673`, รวมถึงงานที่ยกเลิก/ปฏิเสธ) ออกทั้งหมด
   - แสดง Badge สถานะขนส่งที่ค้างอยู่จริง ("รอการจัดส่ง" / "กำลังจัดส่ง") ในแต่ละคิวงาน พร้อมปุ่มสลับกลุ่มจัดส่ง (กลุ่มที่ 1, 2...) กรณีมีหลายสถานที่ค้างส่ง
20. **ปรับตารางหน้าการเงินเป็นรูปแบบสเตตเมนต์ธนาคาร 7 คอลัมน์ (Bank Statement-Style Financial Ledger)**:
   - **7 คอลัมน์มาตรฐานตามที่ผู้ใช้กำหนดอย่างเคร่งครัด**:
     1. `รหัส / วันที่`
     2. `โปรเจกต์ / หมวดหมู่` (พร้อมรายการย่อยใต้แต่ละประเภท)
     3. `ลูกค้า / ศิลปิน`
     4. `สถานะชำระเงิน`
     5. `รายรับ (บาท)`
     6. `รายจ่าย (บาท)`
     7. `ดำเนินการ`
     *(นำคอลัมน์ เงินศิลปิน, กำไรสุทธิ, สลิป ออกตามคำขอ และย้ายปุ่มเปิดดูสลิปไปอยู่ในคอลัมน์ดำเนินการอย่างกะทัดรัด)*
   - **จัดระเบียบข้อมูลตามหลักการสเตตเมนต์ธนาคาร (ยื่นกู้ธนาคารได้)**:
     - **เงินศิลปิน (Artist Support Inflow)**: เงินโอนเข้าบัญชีร้านเพื่อส่งต่อศิลปิน จัดเป็น **"รายรับ"** พร้อมแจกแจงรายการแบงค์และจำนวนใบ (เช่น แบงค์ 100 x 369 ใบ) อยู่ในช่อง `รายรับ`
     - **ค่าจ้าง/ใบเสนอราคา (Quotation/Wage)**: รายได้จากการให้บริการ จัดเป็น **"รายรับ"** (เช่น ค่าอุปกรณ์, กล่องเงิน, แบ็กดรอป) อยู่ในช่อง `รายรับ`
     - **ค่าใช้จ่ายจริง (Actual Expenses)**: ต้นทุนค่าใช้จ่ายจริง จัดเป็น **"รายจ่าย"** อยู่ในช่อง `รายจ่าย` ตัวอักษรสีแดงเข้ม (`text-rose-600 font-black`)
     - แถวของโปรเจกต์เดียวกันจะอยู่ติดกันต่อเนื่อง โดยแถวแรกแสดงรหัสโปรเจกต์หลัก และแถวถัดไปมีสัญลักษณ์ลูกศร `↳` เชื่อมโยงชัดเจน
   - ปรับปรุงการ์ด Mobile View ให้แจกแจงรายการย่อยตามหมวดหมู่สเตตเมนต์ธนาคารในลักษณะเดียวกัน
21. **ปรับปรุง UI ฟิลเตอร์, โปรไฟล์โมดอล, หมวดหมู่การตั้งค่า และทดสอบ MCP ระบบเต็ม 100%**:
   - **ปุ่มตัวกรอง (Filter Button)**: นำข้อความ "ตัวกรอง" ออก เหลือเฉพาะปุ่มไอคอน `<SlidersHorizontal />` พร้อม Badge และลูกศรย่อ/ขยาย ขนาดสมส่วน ไม่เกะกะสายตา ทั้งใน `App.jsx` และ `FinanceView.jsx`
   - **โมดอลโปรไฟล์ของฉัน (`UserProfileModal.jsx`)**: นำช่องกรอก "ลิงก์รูปถ่ายโปรไฟล์ (URL หรือ Google Drive Link)" ออก เนื่องจากตอนอัปโหลดไฟล์รูปภาพ ระบบแปลงเป็นรูปและอัปเดตให้อัตโนมัติ พร้อมเพิ่มปุ่ม "เปลี่ยนรูปถ่ายโปรไฟล์" สะอาด สวยงาม และใช้งานง่าย
   - **ตั้งค่าระบบ (`SettingsView.jsx`)**: นำหมวดหมู่ "โปรไฟล์ของฉัน" ออกจากแท็บตั้งค่า (เนื่องจากมีในปุ่มโปรไฟล์มุมซ้ายล่างอยู่แล้ว) ตั้งค่าเริ่มต้นเป็น "สิทธิ์และบทบาท (Roles & Permissions Matrix)" ทันที
   - **ทดสอบสดผ่าน MCP `chrome-devtools` 100%**:
     - ทดสอบครบทั้ง 10 ระบบ: Plans, Finance, Quotations, Inventory, Venues, Artists, Customers, Staff, Analytics, Calendar
     - ทดสอบการ Create / Delete / Realtime Sync กับ Supabase ผ่าน `syncService.js` (Artists, Customers, Inventory, Venues, Quotations, Projects) สำเร็จ 100%
     - เพิ่มฟังก์ชัน `isValidUuid` ป้องกันข้อผิดพลาด `invalid input syntax for type uuid` เมื่อไม่มี UUID จากเครื่องลูกข่าย
22. **แก้ไขปัญหาเส้นสีดำกั้นตารางขณะเคลื่อนไหว เพิ่ม/ลบ หรือ Infinity Loading ในทุกตาราง (Black Border Artifact Global Fix - Screenshot 163217)**:
   - ตรวจพบสาเหตุลึก: Tailwind v4 CSS reset ไม่มี default `border-color` ให้กับแท็กตาราง (`table, thead, tbody, tfoot, tr, th, td`) ประกอบกับการใส่ `transition-colors duration-150` บนแท็ก `<tr>` ทำให้เวลาเกิดการเปลี่ยนแปลง DOM ใน Chromium เอนจิน Blink จะแอนิเมตสี `border-color` จาก `currentColor` (`oklch(0.279 ...)` / สีดำ) ไปยังสีอ่อน ทำให้เห็นเส้นแถบสีดำวาบขึ้นมาระหว่างการเลื่อนจอหรือเพิ่ม/ลบแถว
   - แก้ไขระดับสากลใน [`src/index.css`](file:///D:/WebappDreame/Flower2U/src/index.css):
     1. กำหนด `border-color: #f1f5f9 !important;` แบบตายตัวให้กับ `table, thead, tbody, tfoot, tr, th, td` ทั้งหมด
     2. บังคับ `table tr` ให้ Transition เฉพาะ `background-color, opacity, transform !important;` ตัดการแทรกแซง `border-color` ออก 100%
     3. ปรับแต่ง Scrollbar สากล ป้องกันขอบสีดำของ Scrollbar พื้นเมืองของระบบปฏิบัติการ
   - ทดสอบผ่าน `chrome-devtools` และเครื่องมือ Pixel Analyzer: เส้นสีดำ `RGB(43, 55, 74)` หายไปโดยสิ้นเชิงในทุกตาราง (`PlansView`, `FinanceView`, `InventoryView`)
23. **ยกเครื่อง UX/UI โมดอลคำนวณและสร้างใบเสนอราคา (Quotation & BOM Cost Estimator Modal Redesign - Screenshot 164845)**:
   - ปัญหาเดิม: โมดอล `max-w-4xl` ค่อนข้างแออัด ชนิดวัสดุป้ายแสดงชื่อไม่ครบถูกตัดคำ (`พลาสวูด 5 มม. แข็งพิเศษ + '...`), ช่องขนาด `[2.4] x [2.4] x [1]` อัดแน่นในแถวเดียวไม่มีป้ายกำกับแยก, รายการดอกไม้ทำเป็นการ์ดสีชมพูที่เขียนป้ายกำกับเดิมซ้ำๆ ทุกแถว, และไม่มีปุ่ม `+ เพิ่มรายการเสริม` แบบกำหนดเอง
   - ปรับปรุงใหม่ใน [`src/QuotationsView.jsx`](file:///D:/WebappDreame/Flower2U/src/QuotationsView.jsx):
     - ขยายขนาดโมดอลเป็น `max-w-5xl` ให้พื้นที่โปร่งโล่งสบายตาระดับพรีเมียม
     - **ส่วนที่ 1 (ข้อมูลงาน & ผูกโปรเจกต์)**: จัดระเบียบช่องชื่องานและชื่อลูกค้าเป็นกริด 7:5 กว้างขวาง ช่องค้นหาโปรเจกต์มีไอคอนแว่นขยาย Dropdown สูง 240px เลือกง่าย และปุ่ม "ปลดการผูก" สีแดงชัดเจน
     - **ส่วนที่ 2 (คำนวณ Backdrop & ป้าย ตร.ม.)**: ดีไซน์เป็นการ์ด 2 ชั้น (2-Tier Card) แยกแถวบนเป็นชื่อวัสดุเต็มบรรทัด (ไม่โดนตัดคำ) + จุดติดตั้ง และแถวล่างเป็นขนาด กว้าง, สูง, จำนวน ที่มีป้ายกำกับชัดเจนทุกช่อง พร้อม Badge พื้นที่รวม ตร.ม. สีม่วงสดใส, ราคา/ตร.ม. พร้อมปุ่ม "คืนค่า" เมื่อแก้หน้างาน, และยอดรวมเงินตัวหนา
     - **ส่วนที่ 3 (รายการดอกไม้ กระดาษ พร็อพ และบริการเสริม)**: แถบแม่แบบด่วน (🌸 ดอกไม้สด, ✂️ ดอกไม้กระดาษ, 🏗️ โครง Truss, 💡 ไฟส่องป้าย, 🚚 ค่าขนส่ง), เพิ่มปุ่มเด่น `+ เพิ่มรายการเสริม` สำหรับเพิ่มแถวเปล่า 1 คลิก, และเปลี่ยนรายการให้เป็นตารางเดี่ยวเรียบหรู ไม่มีป้ายกำกับซ้ำซ้อนให้รกสายตา
     - **ส่วนที่ 4 (หมายเหตุ & สรุปโครงสร้างต้นทุน BOM)**: หมายเหตุมีคีย์เวิร์ดด่วนคลิกใส่ได้ทันที, การ์ดสรุปต้นทุนแยกสัดส่วนป้ายและดอกไม้, ยอดต้นทุนรวม (COGS) สีเหลืองอำพัน, ปุ่มลัดกำไร `% Markup` (20%, 30%, 40%, 50%), ช่องราคาเสนอสุทธิขนาดใหญ่พิเศษ 20px, และ Badge อัตรากำไรสุทธิสีมรกต
24. **ระบบบริหารคลังวัสดุอุปกรณ์ เชื่อมโยงใบเสนอราคาและเช็กลิสต์จัดของตามข้อกำหนด (`_Markdown_.md_.md`)**:
   - **รองรับประเภทพัสดุครบทั้ง 5 ประเภทตามสเปก**:
     1. `ASSET` (อุปกรณ์ยืม-คืน): ติดตามรหัสรายชิ้น Serialized (`item0001`, `item0002`...), ต้นทุนโปรเจกต์ 0 บาท, สถานะ `AVAILABLE`, `BORROWED`, `LOST`, `BROKEN`
     2. `REUSABLE` (วัสดุหมุนเวียน): คืนสต็อกของดี (`good_qty`), คำนวณของเสียหายเป็นต้นทุนโปรเจกต์ (`damaged_qty` x `unit_cost`)
     3. `CONSUMABLE` (พัสดุสิ้นเปลือง): ตัดสต็อกทันที ต้นทุนคำนวณตามจำนวนที่เบิกใช้
     4. `BANKNOTE` (ธนบัตร): สต็อกธนบัตรแยกใบละ 20, 50, 100, 500, 1000 บาท คำนวณมูลค่าเงินสดตามหน้าธนบัตร
     5. `TASK` (งานบริการ/ขั้นตอนงาน): สต็อก 0 ชิ้น แสดงในเช็กลิสต์เพื่อติ๊กจบงานหน้างาน
   - **เชื่อมโยงใบเสนอราคาสู่คลังพัสดุ & เช็กลิสต์เตรียมของอัตโนมัติ**:
     - เพิ่มปุ่ม `📦 เลือกจากคลังพัสดุ` ในโมดอลใบเสนอราคา ดึงต้นทุนและหน่วยจากคลังมาคำนวณราคาอัตโนมัติ
     - เมื่อบันทึกใบเสนอราคาที่ผูกกับโปรเจกต์ ระบบจะแปลงรายการวัสดุและบริการลงสู่เช็กลิสต์เตรียมของหน้างาน (`project_checklist_items`) ทันที
   - **หน้าเช็กลิสต์เตรียมของ & กระทบยอดของเสียหาย (Inventory & Reconciliation Flow)**:
     - ดรอปดาวน์เลือกเฉพาะโปรเจกต์ที่ยังดำเนินการอยู่ (`QUOTING` หรือ `ACTIVE` โดยตัดงานที่เสร็จ/ยกเลิกออก)
     - เช็กลิสต์อินเทอร์แอคทีฟ มีสไตล์ขีดฆ่า `.done-item` (line-through) ชัดเจนเมื่อเตรียมของเสร็จ
     - ปุ่มพิมพ์ใบจัดของ A4 (`window.print()`) ซ่อนคอนโทรลด้วยคลาส `.no-print` ตามสเปก
     - โมดอลกระทบยอด (Reconciliation Modal): รับของดีคืนสต็อก คำนวณยอดชำรุดเสียหายและค่าปรับ/ต้นทุนทันที
     - โมดอลยืมอุปกรณ์ระบุรหัสชิ้น (`unit_code`) และผู้เบิก
   - **สถาปัตยกรรม Supabase & Local-First Resilience**:
     - สร้าง SQL Script [`database_scripts/create_inventory_checklist_and_units.sql`](file:///D:/WebappDreame/Flower2U/database_scripts/create_inventory_checklist_and_units.sql)
     - อัปเกรด Dexie Schema เป็น `db.version(5)` รองรับ `asset_units`, `project_checklist_items` ใช้งานได้ออฟไลน์และซิงก์สองทางกับ Supabase


25. **แก้บั๊กและยกระดับ UX/UI หน้าเสนอราคา (Quotation Table & Final Price Redesign - Screenshot 184106)**:
    - **แก้ปัญหาเส้นสีดำกั้นแถว**: เปลี่ยนจาก divide-y divide-slate-100 เป็นการจัดสไตล์รายแถว order-b border-slate-100 last:border-b-0 พร้อมทั้งล็อก CSS .border-slate-100 ให้เป็น #f1f5f9 !important; ป้องกันเอนจินเบราว์เซอร์วาบสีดำ/currentColor
    - **แก้ปัญหา Dropdown เปิดอัตโนมัติ**: ลบการสั่ง setActiveFloralDropdownIndex(newIdx) ออกจาก handleAddFloralRow เมื่อกดเพิ่มแถว แถวใหม่จะถูกเพิ่มแบบเรียบเนียนโดยไม่เปิดดรอปดาวน์ค้าง
    - **แก้ปัญหา Dropdown โดนขอบล่างของ Modal บัง**: เพิ่มการคำนวณตำแหน่งอัจฉริยะ openUpwards = floralItems.length > 2 && index >= floralItems.length - 2 สลับไปใช้ ottom-full mb-1.5 สำหรับแถวที่อยู่ด้านล่าง เพื่อเปิดลอยขึ้นด้านบน ไม่ล้นหรือโดนขอบโมดอลตัด
    - **แก้ปัญหาตัวเลขชนและทับกันระหว่างราคา/หน่วยกับยอดรวมเงิน**: ปรับสัดส่วน 12 คอลัมน์ใหม่หมดจด: 
      - ชื่อรายการ 5 คอลัมน์ (col-span-5)
      - หน่วยนับ 1 คอลัมน์ (col-span-1)
      - จำนวน 1 คอลัมน์ (col-span-1)
      - ราคาเสนอ/หน่วย 2 คอลัมน์ (col-span-2)
      - ยอดรวมเงิน 2 คอลัมน์ (col-span-2)
      - ปุ่มลบถังขยะ 1 คอลัมน์แยกต่างหาก (col-span-1)
      - ช่องไฟ 12px สะอาดตา ตัวเลขหลักหมื่น/หลักแสนไม่ชนหรือทับกัน พร้อมรองรับการแสดงผลบน Mobile ด้วย sm:contents ซับกริด 3 คอลัมน์กะทัดรัด
    - **แก้ปัญหาสีข้อความ "+ เพิ่มรายการเสริม" ไม่เปลี่ยนตามธีม**: ปรับคลาสจาก pink เป็นคลาส iolet ของระบบ (	ext-violet-600 hover:bg-violet-50 และ 	ext-violet-700 bg-violet-50) และเพิ่ม .text-violet-800 ใน Dynamic Theme Engine ของ App.jsx เชื่อมสี Realtime เข้ากับระบบธีมทุกสี
    - **ยกเครื่อง UX/UI และ Typography กรอบราคาเสนอสุทธิ (Final Price)**:
      - ตัดไอคอน Sparkles และข้อความเวิ่นเว้อออก เปลี่ยนเป็นหัวข้อคมชัด ราคาเสนอสุทธิ (Final Price) * พร้อมคำอธิบายกระชับ ยอดรวมสุทธิที่แสดงในเอกสารใบเสนอราคา
      - ปรับฟอนต์จาก ont-black ที่หนาเทอะทะให้เป็น ont-bold และ ont-semibold สะอาดตา มีมิติระดับสากล ตัดอิโมจิไม่จำเป็นออกทั้งหมด


26. **แก้ปัญหาเลือกสีธีมกระตุกอย่างรุนแรง เพิ่มความลื่นไหลเป็น 120 FPS (Theme Color Picker Performance Optimization - Screenshot 191946)**:
    - **ตรวจพบสาเหตุลึก**:
      1. ใน React อีเวนต์ onChange บน <input type="color"> จะถูกแมปเข้ากับอีเวนต์ input ของเบราว์เซอร์ ซึ่งทำงานทุกๆ มิลลิวินาทีในขณะที่ผู้ใช้ลากเมาส์หมุนวงกลมเลือกสี (60-120 ครั้ง/วินาที)
      2. เมื่อ onChange ยิง setShopInfo ใน App.jsx จะทำให้คอมโพเนนต์แม่ App.jsx (6,500 บรรทัด) สั่ง Re-render ทั้งแอปแบบ Synchronous ทุกๆ 16ms
      3. การใช้ Controlled Input alue={...} ทำให้ React บังคับเขียนค่ากลับไปยัง <input type="color"> ขณะที่หน้าต่าง Color Picker พื้นเมืองของ Windows กำลังเปิดอยู่ เกิด IPC Ping-pong ใน Chromium ทำให้ Cursor ค้างและดรอปเหลือ 4 FPS (250ms ต่อ Event)
      4. มีการทำ style.textContent = css ทำลายและสร้าง Ruleset ในแท็ก <style> ใหม่ทุกเฟรม บังคับให้เบราว์เซอร์คำนวณ CSSOM ใหม่ทั้งหน้า
    - **สถาปัตยกรรมใหม่ (Sub-millisecond CSS Variables & Decoupled State Engine)**:
      1. สร้าง [src/utils/themeManager.js](file:///D:/WebappDreame/Flower2U/src/utils/themeManager.js) สำหรับฉีดแท็ก <style id="nexus-theme-styles"> เพียงครั้งเดียว และเชื่อมโยงทุกคลาสของ Tailwind เข้ากับ CSS Variables (--theme-main, --theme-hover, --theme-light, --theme-shadow, --theme-logo-bg)
      2. เปลี่ยนการอัปเดตสีเป็นการเรียก pplyThemeVariables() ซึ่งตั้งค่า document.documentElement.style.setProperty(...) โดยตรง ใช้เวลาเพียง 0.02ms โดยไม่ต้องรื้อสไตล์ชีตหรือ Re-render React
      3. ใน [src/SettingsView.jsx](file:///D:/WebappDreame/Flower2U/src/SettingsView.jsx): เปลี่ยน <input type="color"> เป็น defaultValue + ดักอีเวนต์ onInput ผ่าน equestAnimationFrame สำหรับอัปเดตสีวงกลมและตัวแปร CSS สดๆ ที่ 120 FPS โดยไม่มี React Re-render ขัดจังหวะ และใช้ Native change Event ร่วมกับ Debounce 180ms เพื่อบันทึกลง React State / LocalStorage / Supabase เมื่อปล่อยเมาส์
    - **ผลการทดสอบเชิงประจักษ์ (Benchmark Results)**:
      - เวลาในการประมวลผลต่ออีเวนต์ลดลงจาก **268.3 มิลลิวินาที** เหลือเพียง **0.12 มิลลิวินาที** (ความเร็วเพิ่มขึ้นกว่า **2,000 เท่า**)
      - รองรับการลากเมาส์เลือกสีแบบ Real-time ที่ความลื่นไหลระดับ 120 FPS+ โดยไม่มีอาการกระตุกหรือ Cursor หน่วงอีกต่อไป

27. **ยกระดับแผนที่สถานที่จัดส่ง (Thailand Logistics Map) & เชื่อมพิกัด GPS ร้านจาก Shop Branding**:
    - **ขยายความสูงของแผนที่ (Full-Height Logistics View)**: ปรับความสูงของคอนเทนเนอร์ Leaflet จาก `h-[380px] sm:h-[450px]` เป็น `h-[520px] sm:h-[640px] lg:h-[740px]` เปิดกว้าง เต็มตา เห็นทุกโซนในกรุงเทพฯ และปริมณฑลพร้อมกันได้อย่างสะดวกสบาย
    - **แก้ไขปุ่มย่อ/ขยายตามพฤติกรรมจริง**: เมื่อแผนที่กางอยู่ ปุ่มแสดงคำว่า "ย่อ" พร้อมไอคอน `Minimize2` (ลูกศรหุบเข้า); เมื่อแผนที่หุบซ่อนอยู่ ปุ่มแสดงคำว่า "ขยาย" พร้อมไอคอน `Maximize2` (ลูกศรกางออก)
    - **เพิ่มฟังก์ชันโต้ตอบเสมือน Google Maps เต็มรูปแบบ**:
      - คลิกจุดใดก็ได้บนแผนที่เพื่อปักหมุด `user-click-pin` สีแดงสดใส พร้อมเปิด Popup อัตโนมัติ แสดงพิกัดตัวเลข (Lat, Lng) ที่กดคัดลอกได้, ระยะทางจริงจากร้าน/จุดเริ่มต้นขนส่ง (กม.), เวลาขับรถเฉลี่ย (นาที), ปุ่มเปิดนำทางใน Google Maps ทันที และปุ่มเปิดดูบน Google Maps
      - เพิ่มปุ่ม "ตำแหน่งฉัน" (Locate Me) ดึงพิกัด GPS ปัจจุบันของผู้ใช้จากเบราว์เซอร์พร้อมซูมเข้าและปักหมุดเป้าหมาย
      - เพิ่มปุ่ม "Google Maps" เปิดมุมมองและพิกัดแผนที่ปัจจุบันไปยัง Google Maps เต็มหน้าต่าง
    - **เพิ่มช่องใส่ GPS & พิกัดร้านใน Shop Branding (`SettingsView.jsx`)**:
      - เพิ่มการ์ด "พิกัด GPS หน้าร้าน / คลังกระจายสินค้า (Logistics Hub)" ในแท็บข้อมูลร้าน & แบรนด์
      - มีช่องใส่พิกัด Lat, Lng หรือวางลิงก์ Google Maps พร้อมปุ่ม "📍 ดึงพิกัดจาก GPS ปัจจุบัน"
      - มีช่องใส่ลิงก์ Google Maps ของร้าน พร้อมปุ่มทดสอบเปิดแผนที่
      - ซิงค์พิกัดเข้า `flower2u_hub_settings` ใน localStorage ทันที และส่งต่อ `shopInfo` ไปยัง `<VenuesView shopInfo={shopInfo} />` ทำให้แถบจุดเริ่มต้นขนส่ง (Logistics Origin) อัปเดตแสดงชื่อร้าน ที่อยู่จริง และพิกัดร้านใหม่โดยอัตโนมัติ

28. **ระบบ Universal Sticky Filter & มาตรฐานระยะห่าง 24px (Consistent Header-Filter Spacing)**:
    - พัฒนา Hook กลาง `src/hooks/useStickyFilter.js` ตรวจจับการเลื่อนจอด้วย Global Capture Event (`{ passive: true, capture: true }`)
    - ติดตั้งเชื่อมต่อครบทั้ง 8 หน้าหลัก (`App.jsx`, `Finance.jsx`, `Quotations.jsx`, `Inventory.jsx`, `Locations.jsx`, `Artists.jsx`, `Customers.jsx`, `Staff.jsx`)
    - รักษาระยะห่างมาตรฐาน 24px (`gap-6` / `top-20` / `top-24`) ระหว่างส่วนหัวกับตัวกรองในสถานะปกติ และเปลี่ยนผ่านสู่โหมด Sticky ติดขอบบนแบบ Full-width ไร้รอยต่อเมื่อเลื่อนจอ

29. **สถาปัตยกรรม Zod Validation & React Hook Form (Phase 1 & Phase 2 Complete)**:
    - **Phase 1: Database & Data Pipeline Validation with Zod (`src/schemas/`)**:
      - สร้าง Zod Schema ครอบคลุมเอนทิตีหลัก: `staffSchema.js`, `locationSchema.js`, `customerSchema.js`, `artistSchema.js`, `inventorySchema.js`, `quotationSchema.js`, `projectSchema.js` และ `index.js` helper `validatePayload`
      - ติดตั้ง Validation Guards ดักจับและ Sanitize ข้อมูลก่อนเขียนลง Supabase และ IndexedDB ใน `src/services/syncService.js` (`saveProjectSync`, `saveStaffSync`, `saveLocationSync`, `saveCustomerSync`, `saveArtistSync`, `saveInventoryItemSync`, `saveQuotationSync`)
      - ป้องกันปัญหา Type Coercion, ข้อมูลว่าง, สต็อกหรือเงินเดือนติดลบ, และ Payload แปลกปลอม
    - **Phase 2: Form UX & Performance with React Hook Form + Zod (`@hookform/resolvers/zod`)**:
      - ปรับปรุงฟอร์ม Modal ในหน้า `Staff.jsx`, `Locations.jsx`, `Customers.jsx`, `Artists.jsx` ให้ใช้งาน `useForm({ resolver: zodResolver(...) })`
      - ขจัดปัญหา Whole-Modal Re-render ทุกครั้งที่พิมพ์ตัวอักษร เพิ่มความลื่นไหลระดับสูง (Uncontrolled Form Performance)
      - แสดงข้อความเตือน Inline Error สื่อสารภาษาไทยชัดเจนใต้ช่องกรอก เช่น ชื่อผู้ใช้สั้นเกินไป, รูปแบบอีเมลไม่ถูกต้อง, รหัสผ่านไม่ตรงกัน
      - รองรับ Custom Component `<ModernDateTimePicker />` ผ่าน React Hook Form `<Controller />` ได้อย่างสมบูรณ์แบบ
      - ตรวจสอบผ่าน `npm run build` ผ่าน 100% และทดสอบ DOM/Validation จริงบนเบราว์เซอร์ผ่าน Chrome DevTools MCP ไร้ Error

30. **หน้าเสนอราคา (`Quotations.jsx`) - ค่าว่างเมื่อเพิ่มรายการใหม่ ยกเว้นจำนวนเริ่มต้นที่ 1**:
    - ปรับปรุงทั้งตอนเปิดสร้างใบเสนอราคาใหม่ (`handleOpenCreateModal`), ตอนกดปุ่ม "+ เพิ่มรายการป้าย/ฉาก" (`handleAddBackdropRow`), และตอนกดปุ่ม "+ เพิ่มรายการเสริม" (`handleAddFloralRow`):
      - **รายการป้าย/ฉาก**: วัสดุโครงสร้าง (ยังไม่เลือก), จุดติดตั้ง (`''`), กว้าง (`''`), สูง (`''`), ราคาต่อ ตร.ม. (`''`), ยกเว้น **จำนวนเริ่มต้นที่ 1**
      - **รายการดอกไม้และพัสดุเสริม**: ชื่อรายการ (`''`), หน่วยนับ (`''` แสดง placeholder "หน่วย"), ราคา/หน่วย (`''` แสดง placeholder "0"), ยกเว้น **จำนวนเริ่มต้นที่ 1**
    - ปรับปรุง Input JSX และ `calculatedBackdrops` / `calculatedFloral` ให้รองรับค่าว่าง `''` ได้อย่างราบรื่น ไม่บังคับเขียนทับเป็น `0` หรือ `'ชิ้น'` เมื่อผู้ใช้กดลบตัวเลขหรือเว้นว่างไว้
    - รันอัปเดต Graphify Knowledge Graph (`python -m graphify update .`) Rebuilt 555 nodes, 1275 edges, 28 communities สำเร็จ
    - ทดสอบจริงบนเบราว์เซอร์ด้วย Chrome DevTools MCP ทั้งการกดเพิ่มแถว การพิมพ์คำนวณเงิน ตรวจสอบความถูกต้องครบถ้วน 100%

31. **ปรับชื่อระบบและหน้าจอให้กระชับสั้นลงเป็น "คำนวณราคา" (Pricing & Cost Estimation)**:
    - ปรับชื่อโมดูลและเมนูให้กระชับ ได้ใจความ สอดคล้องกับเมนูอื่นๆ ในระบบ:
      - **Sidebar & Top Header (`src/App.jsx`)**: เปลี่ยนชื่อแท็บและหัวหน้าเป็น `"คำนวณราคา"` (ShortLabel: `"คำนวณราคา"`), ใช้ไอคอน `<Calculator />`
      - **Header Action Button**: เปลี่ยนเป็น `"+ คำนวณราคา"`
      - **Mobile Navigation Sheet**: แสดงไอคอน `<Calculator />` พร้อมชื่อ `"คำนวณราคา"`
      - **KPI Cards & Table Header (`src/Quotations.jsx`)**: `"รายการคำนวณราคาทั้งหมด"`, `"มูลค่ายอดคำนวณราคารวม"`, คอลัมน์ `"เลขที่คำนวณราคา"`, `"ราคาเสนอขาย (Quote)"`
      - **Modal Form & Actions**: `"คำนวณราคาใหม่"`, `"แก้ไขการคำนวณราคา"`, ปุ่มบันทึก `"บันทึกราคาโปรเจกต์"`, และ Dialog ยืนยันลบ `"ยืนยันการลบรายการคำนวณราคา"`
      - **System Settings (`src/Settings.jsx`)**: `"คำนวณราคา (Pricing)"`
    - รันอัปเดต Graphify Knowledge Graph (`python -m graphify update .`) และทดสอบผ่าน `npm run build` 100%
    - ทดสอบจริงบนเบราว์เซอร์ผ่าน Chrome DevTools MCP ทั้งมุมมอง Desktop (1440px) และ Mobile (390px) ตรวจสอบความสวยงาม กระชับ ไม่ล้นจอ

32. **ยกเครื่องฟอนต์และขนาดตัวอักษรหน้าคำนวณราคา (Typography & Legibility Overhaul)**:
    - **ปัญหาเดิม**: มีการใช้ตัวอักษรขนาดจิ๋ว `text-[10px]` และ `text-[11px]` ร่วมกับสีจาง `text-slate-400` ทำให้สระภาษาไทย (สระอิ, สระอี, ไม้เอก, ไม้โท) หดลีบจนกลายเป็นจุดเล็กๆ อ่านไม่ออกแม้สายตาปกติ
    - **การแก้ไขใน `src/Quotations.jsx`**:
      - กวาดล้างและกำจัด `text-[10px]`, `text-[11px]` และ arbitrary pixel fonts ทั้งหมดในไฟล์ให้เป็น 0
      - ยกระดับขนาดฟอนต์มาตรฐานเป็น `text-xs` (12px) หรือ `text-sm` (14px) พร้อมน้ำหนัก `font-semibold` หรือ `font-bold`
      - ปรับเพิ่มคอนทราสต์จาก `text-slate-400` จางๆ เป็น `text-slate-700` / `text-slate-800` ที่คมชัดสูง อ่านสบายตาทั้งบนจอคอมพิวเตอร์และมือถือ
      - **การ์ดสรุป KPI & ตาราง Desktop & Mobile Cards**: ขยายหัวตาราง, ป้ายสถานะ, เลขที่คำนวณราคา, รายละเอียดสเปก และตัวเลขทางการเงินให้อ่านง่าย
      - **Modal Form ทั้ง 4 ส่วนหลัก**:
        - ส่วนที่ 1 (ข้อมูลลูกค้าและชื่องาน): ป้ายกำกับ (Label) คมชัด `text-sm font-bold text-slate-800`
        - ส่วนที่ 2 (ป้ายโครงสร้างและฉาก Backdrop): หัวคอลัมน์ กว้าง, สูง, จำนวน, ตร.ม., ฿/ตร.ม., รวมเงิน คมชัดชัดเจน
        - ส่วนที่ 3 (ดอกไม้และพัสดุเสริม): เมนู Dropdown คลังพัสดุ, ป้ายสต็อก, ป้ายราคาทุน, ปุ่มดึงราคาทุน และตารางมือถืออ่านออก 100%
        - ส่วนที่ 4 (สรุปต้นทุน กำไร และราคาเสนอสุทธิ): คีย์เวิร์ดด่วน, สรุปโครงสร้างต้นทุน, ปุ่มลัด % Markup, ช่องกรอกราคาเสนอสุทธิ และกล่องกำไรประเมินสุทธิ
        - ส่วนที่ 5 (Modal ราคากลางวัสดุ): ข้อความเตือนและตารางราคากลางต่อ ตร.ม. ชัดเจน
    - ตรวจสอบผ่าน `npm run build` ผ่าน 100% ไร้ Syntax/Build Error
    - ตรวจสอบจริงบน Chrome DevTools MCP ทั้ง Desktop (1440x900) และ Mobile (390x844) ฟอนต์ภาษาไทยคมชัด ไม่ตกบรรทัด ไม่กลายเป็นจุดเล็กอีกต่อไป

33. **ปรับปรุงการ์ดตัวกรองทุกหน้า (Filter Cards Compact Dropdown Overhaul)**:
    - **ปัญหาเดิม**: มีการใช้แถบปุ่มกดหลายแถว (Pill Buttons) เช่น สถานะทั้งหมด / ยังไม่ผูกโปรเจกต์ / ผูกโปรเจกต์ หรือหมวดหมู่พัสดุ 6 หมวดหมู่ ทำให้การ์ดตัวกรองหนาเกินไป (Thick/Bulky) และบางหน้ามีปุ่ม Action/สร้างรายการซ้ำซ้อนในแถบตัวกรอง
    - **การแก้ไขและยกระดับ UX/UI**:
      - **แปลงปุ่มกดสถานะ/หมวดหมู่เป็น Dropdown (`<select>`)**:
        - `Quotations.jsx`: ยุบปุ่มสถานะ 3 ปุ่มเป็น Dropdown "สถานะ: ทั้งหมด / ยังไม่ผูกโปรเจกต์ / ผูกโปรเจกต์แล้ว" รวมเข้าแถวเดียวกับช่องค้นหา
        - `Inventory.jsx`: ยุบปุ่มหมวดหมู่ 6 ปุ่มในแท็บสต็อกเป็น Dropdown "ทุกหมวดหมู่พัสดุ" และยุบปุ่มสถานะ 4 ปุ่มในแท็บรหัสรายชิ้นเป็น Dropdown "ทุกสถานะ"
        - `Staff.jsx`: ยุบปุ่มสถานะ 3 ปุ่มเป็น Dropdown "สถานะทั้งหมด / พร้อมงาน / พักงาน"
        - `Locations.jsx`, `Customers.jsx`: จัดโครงสร้างแถวค้นหา + Dropdown สมดุล
      - **นำปุ่ม Action ออกจากการ์ด Filter**:
        - ตัดปุ่มสร้างรายการออกจากแถบตัวกรองใน `Inventory.jsx` (ปุ่มหลักของระบบมีอยู่ที่ Top Header อยู่แล้ว และปุ่มเฉพาะส่วนนำไปวางใน Content Area ของแต่ละแท็บ)
        - หน้าวิเคราะห์ (`Analytics.jsx`) ไม่มีปุ่ม Action ในการ์ด Filter ตามที่ผู้ใช้ระบุ
      - **ติดตั้งปุ่มรีเซ็ตตัวกรอง (`<RotateCcw />`) ครบทุกหน้า**:
        - กดปุ่มเดียวสามารถล้างคำค้นหาและรีเซ็ตค่า Dropdown กลับเป็นค่าเริ่มต้นทันที พร้อม Title สื่อสารชัดเจน
      - การ์ด Filter ทุกหน้าลดความสูงลงเหลือแถวเดียวแบนราบ บางเบา (Slim & Compact) ไม่บังเนื้อหา
    - ทดสอบผ่าน `npm run build` ผ่าน 100%
    - ตรวจสอบหน้าจอจริงผ่าน Chrome DevTools MCP ทั้ง Desktop (1440px) และ Mobile (390px) ทุกหน้า

34. **แก้ไขปัญหาตัวเลขบนตารางไม่ขึ้น / ขึ้นเป็น 0 / รายจ่ายหาย (Missing Financial Numbers Fix)**:
    - **สาเหตุที่แท้จริง (Root Cause)**:
      - ในโปรเจกต์ 345 รายการ มี 309 รายการที่มีตัวเลขสรุป `totalExpenses` (เช่น 795฿, 575฿, 2,293฿) และ `customerSupportTotal` (เงินศิลปิน) อยู่ในแถวข้อมูลของ IndexedDB / Supabase แต่ฟิลด์อาร์เรย์รายการย่อย `expenses: []` และ `customerSupport: []` เป็นอาร์เรย์ว่าง
      - ใน JavaScript อาร์เรย์ว่าง `[]` มีค่าเป็น Truthy ทำให้โค้ดเดิม `item.expenses ? item.expenses.reduce(...) : 0` ทำงานและคืนค่าเป็น `0` เสมอ โดยไม่ยอมไปดึงค่าจาก `item.totalExpenses` หรือ `item.total_expenses`
      - ส่งผลให้:
        1. **รายจ่าย (Expenses)** บนตารางแผนงาน (`App.jsx`) แสดงผลเป็น `-0` ตลอดเวลา
        2. **เงินศิลปิน (Customer Support)** ไม่ขึ้นบนตาราง และยอดเรียกเก็บสุทธิ (`itemReceivable`) ขาดเงินส่วนนี้ไป
        3. **กำไรสุทธิ (Net Profit)** คำนวณเป็น `wage - 0` ทำให้ตัวเลขกำไรสูงเกินจริงโดยไม่หักค่าใช้จ่าย
        4. ในหน้าการเงิน (`Finance.jsx`) โหมดบัญชีและโหมดละเอียด แสดงข้อความ `"ไม่มีรายการ"` ทั้งที่ยอดรวมระบุจำนวนเงินไว้
        5. ในหน้าวิเคราะห์ (`Analytics.jsx`) ชาร์ตสัดส่วนค่าใช้จ่ายแสดงเป็นว่างเปล่าเพราะไม่ได้ดึงค่า `totalExpenses` สำรอง
    - **การแก้ไขอย่างแม่นยำ (Surgical Fix)**:
      - **`src/App.jsx`**:
        - คำนวณ `itemExpenses`, `itemSupport`, `itemRevenue`, `itemProfit`, `itemReceivable` ด้วยระบบ Fallback 2 ชั้น (ถ้าอาร์เรย์ย่อยไม่มีหรือคำนวณได้ 0 จะสลับไปใช้ `totalExpenses` / `customerSupportTotal` ทันที) ทั้งใน Desktop Table, Mobile Cards และ Analytics useMemo
        - ปรับปรุงการเปิด Modal แก้ไขโปรเจกต์ (`openModal`) ให้ดึง `totalExpenses` และ `customerSupportTotal` มาสร้างเป็นรายการตั้งต้น ป้องกันการเซฟทับกลายเป็น 0
        - ปรับปรุงการเรียงลำดับ (`filterAndSortActivities`) ให้รองรับการ Sort ตัวเลขคอลัมน์การเงิน (`wage`, `totalExpenses`) แบบตัวเลขแท้จริง ไม่แปลงเลข 0 เป็นสตริงว่าง
      - **`src/Finance.jsx`**:
        - อัปเดต Precalculation hook, `getProjectStatementRows`, และ CSV Export ให้มี Fallback ดึง `totalExpenses`, `customerSupportTotal`, และ `wage/totalRevenue`
        - แก้ไขในมุมมองการ์ดและตารางชีต (ทั้งแบบย่อและแบบละเอียด) หากไม่มีอาร์เรย์ย่อยแต่มี `eTotal > 0` หรือ `sTotal > 0` ให้แสดง `- ยอดค่าใช้จ่ายจริงรวม ฿...` และ `- ยอดเงินส่งต่อศิลปินรวม ฿...` ชัดเจน ไม่ขึ้น `"ไม่มีรายการ"` อีกต่อไป
      - **`src/services/syncService.js`**:
        - อัปเดต `transformUiToSupabase` ให้คงค่า `totalExpenses` และ `customerSupportTotal` ไว้ แม้ `expenses` หรือ `customerSupport` จะเป็นอาร์เรย์ว่าง
      - **`src/Artists.jsx` & `src/Customers.jsx`**:
        - อัปเดตการรวมยอดเงินสนับสนุนศิลปิน (`totalSupport`) ให้รองรับ Fallback `customerSupportTotal`
    - **การตรวจสอบผลลัพธ์ (Verification)**:
      - `npm run build` ผ่าน 100% (built in 8.54s)
      - ตรวจสอบตารางสดบน Chrome DevTools MCP ทั้งบน `/plans` และ `/finance` พบว่า:
        - `P-0004`: รายจ่ายขึ้น `-795`, เงินศิลปิน `+3,250`, ค่าจ้าง `4,250`, ยอดเรียกเก็บ `฿7,500`, กำไรสุทธิ `+3,455` ครบถ้วนถูกต้อง 100%
        - `P-0005`: รายจ่ายขึ้น `-575`, เงินศิลปิน `+7,700`, ยอดเรียกเก็บ `฿11,200`, กำไรสุทธิ `+2,925`
        - `P-0010`: รายจ่ายขึ้น `-2,293`, เงินศิลปิน `+4,000`, ยอดเรียกเก็บ `฿8,000`, กำไรสุทธิ `+1,707`
        - `P-0350`: รายจ่ายขึ้น `-300`, เงินศิลปิน `+4,000`, กำไรสุทธิ `+4,000` ถูกต้องแม่นยำทุกคอลัมน์

35. **ปรับปุ่ม Filter ให้เหลือเฉพาะไอคอน (Icon Only Filter Button)**:
    - นำข้อความ `"ตัวกรอง"` ออกจากปุ่มเปิด/ซ่อนตัวกรองเพิ่มเติมในแถบตัวกรองของหน้าแผนงาน (`src/App.jsx`) และหน้าการเงิน (`src/Finance.jsx`)
    - ปรับเป็นปุ่มไอคอน `<SlidersHorizontal />` กะทัดรัด พร้อม Badge แจ้งเตือนจำนวนฟิลเตอร์ที่เปิดใช้งานอยู่ และลูกศร Indicator
    - ตรวจสอบผ่าน `npm run build` และตรวจสอบหน้าจอจริงผ่าน Chrome DevTools (1440px) ไม่พบคำว่า "ตัวกรอง" บนปุ่มอีกต่อไป แถบตัวกรองดูมินิมอลและสะอาดตามากยิ่งขึ้น

---

## 4. ข้อตกลงและกฎเหล็กประจำตัว (Non-Negotiable Directives)
1. **Strictly DO NOT run `git add`, `git commit`, `git push`** (ผู้ใช้เป็นคนจัดการ Git เองทั้งหมด)
2. **ตรวจหน้าจอจริงผ่าน `chrome-devtools` (MCP)**: ทุกครั้งที่แก้ UI ต้องตรวจสอบทั้ง Mobile (390px), Tablet (820px) และ Desktop (1440px)
3. **ต้องบิลด์ผ่าน `npm run build` เสมอ** ก่อนรายงานผู้ใช้
4. **Ponytail & Karpathy**: แก้น้อยที่สุด ไม่เขียนโค้ดเผื่อ ไม่ Over-engineer

### 2026-11-12 — Compact inventory delivery
- Codex takeover completed; canonical installer: database_scripts/inventory_compact.sql, exactly eight inventory tables with preserving migration and restricted cash reads.
- Full suite 175/175, final history installer/runtime 7/7, affected UI/service rerun 28/28; build and targeted lint pass. See docs/inventory-compact-verification.md for limits.
- User requests quota discipline: Medium by default, Light for known edits, High for diagnosis/cross-cutting risks, Extra High/Max only when needed. No session tool can change root reasoning effort; do not claim automatic switching.
- No git add/commit/push, live SQL, deployment or Gemini implementation. Browser host/native pipe unavailable; final all-device visual/hardware checks not certified.

### 2026-11-13 — Inventory photos, barcode labels and infinite catalog
- User requested QR/Code128 choice, working print path, Google Drive product photos, simpler catalog forms, and infinite scrolling instead of pagination. Fixed literal `?` range separator; pagination then replaced by bounded scroll loading.
- New image service reuses App Apps Script endpoint and Settings drive_folders type `inventory` (fallback Assets). Compresses raster photos to 1024 px JPEG; only validated Drive image_url is stored. Existing eight-table installer adds one column, capability flag, metadata persistence and bounded read projections. Updated installer must be run by user, not agent.
- Product thumbnails appear in desktop/mobile stock, create/edit form and issue cart. Uploaded URL survives DB-save retry without uploading twice. Optional thresholds/cost collapsed; new asset initial stock cannot incorrectly submit a quantity before serial registration.
- Native Codex labels agent completed QR/Code128, scanner multi-format support, 50×15 mm preset, geometry checks, print iframe lifecycle and no fabricated serial preview. Root wired real item/unit creation back to print.
- Infinite catalog loads 50 rows per page, deduplicates concurrent requests, retains cart, resets filtered results and stops observers while inactive. Stable query callback avoids discarding accumulated rows on page return; deterministic SQL name/id ordering.
- Verification: 79 affected UI/image/QR tests passed, final image/compression/scroll/empty-print workflows 5/5 passed. Compact installer/migration/production/runtime and service suites passed earlier this turn; updated read projections runtime passed. Inventory scoped lint clean; App/Settings retain existing broad lint errors, changed integration sections clean. Production build passed. See docs/inventory-images-and-scroll.md.
- MCP still reports unavailable browser host/native pipe. No actual Drive upload, phone-camera scan, physical printer or all-viewport screenshots certified. No Git writes/deployment/live SQL.


### 2026-11-15 — Game-Style Inventory Backpack, 1-Modal Hub, Shopping-Cart Staged Bags & Seamless Finance ↔ Inventory Sync
- **Game-Style Inventory Backpack (`src/components/inventory/GameBackpackGrid.jsx`, `src/Inventory.jsx`)**:
  - Redesigned the default Inventory experience (`defaultExperience="game"` in `App.jsx`, while preserving `โหมดตารางเดิม` & `สมุดประวัติคลัง`) into RPG item slots with clear product photos, remaining stack counters (`x120`), 1-click `+ เติมของ` / `+ เติมแบงค์`, Low-Stock Alert Banner + `กรองเฉพาะของใกล้หมด`, and 2-Level Category Hierarchy (Level 1: `ทั้งหมดในกระเป๋า`, `ของใช้แล้วหมดไป`, `ของวนใช้ซ้ำ`, `อุปกรณ์`, plus RBAC-gated `ธนบัตรจริง` 20/50/100/500/1000฿; Level 2: sub-category pills + `+ เพิ่ม/แก้หมวดย่อย`).
  - Fixed `useWarehouseData.js` RBAC role normalization so `System Administrator` / `Administrator` / `ผู้ดูแลระบบ` / `ฝ่ายบัญชี` (in addition to `admin` / `accountant`) properly unlock `isPrivilegedCashUser` while keeping `cashSummary` 100% memory-only.
- **1-Modal Seamless Action Hub (`src/components/inventory/GameActionModal.jsx`, `src/utils/inventoryCombos.js`, `src/utils/stagedBagsService.js`)**:
  - Unified Project Loadout, Banknote Equal-Split distribution across helpers (`100 ใบ / 5 คน = คนละ 20 ใบ`) + per-helper status/return tracking, Reusable Salvage (`ใช้ต่อได้ 80 / พัง 20` with zero employee debt), Continuous Camera QR/Barcode Scan-to-Pick & Scan-to-Return, Smart Combo Hints (`ปืนกาว -> แท่งกาว`, `คัตเตอร์ -> ใบมีด`, `แท่นตัดเทป -> เทปกาว`), and Shopping-Cart Staged Bags (`พักกระเป๋าเตรียมไว้ก่อน` — if Team B checks out `SC-001` first, `SC-001` in Bag 1 turns greyed-out `สีเทา` without auto-deleting and offers 1-click unit swap `SC-002`).
- **1-Click QR vs Narrow Barcode Labels (`src/components/inventory/QrLabelPrint.jsx`)**:
  - Added prominent 1-click mode selector cards for `QR Code (ติดของชิ้นใหญ่ 30×40 มม.)` vs `Barcode แนวยาว (ติดของชิ้นเล็ก/ด้ามกรรไกร 50×15 มม.)`.
- **Seamless Two-Way Finance ↔ Inventory Bridge & Project Card Shortcut (`src/utils/financeInventoryBridge.js`, `src/Finance.jsx`, `src/App.jsx`)**:
  - Expense items in `Finance.jsx` and `App.jsx` auto-sync `+qty` into Inventory (`adjustStock` / `createItem`) with deterministic UUID + `db.sync_meta` idempotency so re-saving never double-counts; Customer Support banknotes optionally deposit + reserve into Cash Vault without touching P&L expenses; Backpack Quick Restock optionally creates an expense bill in Finance; added `จัดของ` shortcut button on project cards & table rows. Kept the 4-Step Financial Sequence strictly intact.
- **Verification**:
  - All 206/206 automated tests pass (`tests/inventoryUi.test.cjs` expanded to 17 assertions, `tests/inventoryFullPreview.test.cjs`, `tests/inventoryWorkflow.test.cjs`, and PGlite SQL suites).
  - Clean `npm run build` (`vite build`) passed with lazy-split `QrScanner` and `QrLabelPrint` chunks.
  - Live Chrome DevTools MCP verified Desktop (`1440×900`), Tablet (`768×1024`), and Mobile (`375×812`) viewports + zero JS runtime errors. No `git add`/`commit`/`push` executed.


### 2026-11-15 (Evening) — Global AppBar Vertical Padding & Height Upgrade Across All 11 Pages + Inventory AppBar & QR Studio Redesign
- **Global `<header>` Height & Vertical Breathing Room (`src/App.jsx`, `src/components/inventory/QrLabelPrint.jsx`)**:
  - Replaced the cramped fixed `height: calc(56px + env(safe-area-inset-top, 0px))` header (which left only `8px` above/below `40px` buttons) with generous vertical padding across **all 11 tabs** (`Calendar`, `Plans`, `Finance`, `Quotations`, `Inventory`, `Locations`, `Artists`, `Customers`, `Staff`, `Analytics`, `Settings`) plus the full-screen `QrLabelPrint` studio `<header>`:
    - **Mobile (`< 640px`)**: `16px` top/bottom padding (`pt-[calc(16px+env(safe-area-inset-top,0px))] pb-4`, `h-10` buttons -> `73px` total height).
    - **Small (`640–767px`)**: `16px` top/bottom padding with `sm:h-11` (`44px`) buttons (`77px` total height).
    - **Tablet & Desktop (`md+ >= 768px`)**: `20px` top/bottom padding (`md:py-5`, `md:min-h-[85px]`) matching the Sidebar brand logo container (`px-6 py-5 h-[85px]`) to the exact pixel (`centerY = 42.5px`), eliminating layout shift even when switching to button-less pages (`Analytics`, `Settings`).
- **Mobile Sticky Sub-Header Synchronization**:
  - Updated mobile sticky filter bar offsets (`56px` -> `72px`) across `src/App.jsx`, `src/hooks/useStickyFilter.js`, `src/Finance.jsx`, `src/Quotations.jsx`, `src/Locations.jsx`, `src/Artists.jsx`, `src/Customers.jsx`, `src/Staff.jsx`, and `src/Calendar.jsx` so sticky filter bars lock flush beneath the `73px` mobile `<header>` without overlapping.
- **Inventory AppBar Consolidation, `16pt` (`16px`) Spacing & QR Sticker Studio Overhaul (`src/Inventory.jsx`, `src/components/inventory/GameBackpackGrid.jsx`, `src/components/inventory/QrLabelPrint.jsx`)**:
  - Moved all 5 Inventory primary actions (`สแกนหยิบ / คืน`, `พิมพ์ฉลาก`, `ประวัติ`/`กลับคลัง`, `รีเฟรช`, `+ เพิ่มพัสดุใหม่`) into the global `<header>` AppBar via clean custom events; enforced `16pt` (`p-4` / `gap-4` / `space-y-4`) padding; rebuilt `QrLabelPrint.jsx` into a 2-step Visual Sticker Studio (`อุปกรณ์รายชิ้น` + inline 1-tap serial creator + `ป้ายติดกล่องวัสดุ` + QR vs Narrow Barcode cards + live SVG preview).
- **Verification**:
  - Verified live via `chrome-devtools` MCP across Desktop (`1440×900`), Tablet (`768×1024`), and Mobile (`375×812`) across all 11 tabs + `QrLabelPrint` studio (`headerHeight: 85px` desktop/tablet, `73px` mobile, sticky filter bar `top: 72px`, `overflowX: false`, zero console errors/warnings).
  - Clean `npm run build` and full Node test suite passed. No `git add`/`commit`/`push` executed.


### 2026-11-15 (Late Night) — Unified 3-Zone AppBar / Headline Redesign (Apple / IG / Facebook Style + Strict `≤ 3` Actions Overflow Menu + `16pt` Base Padding)
- **Unified 3-Zone AppBar Architecture (`src/App.jsx`, `src/components/common/HeaderFilterPortal.jsx`, `src/components/inventory/QrLabelPrint.jsx`)**:
  - Standardized all AppBars / Headlines to uniform **`16pt` (`16px` = `px-4 pt-[calc(16px+env(safe-area-inset-top,0px))] pb-4`, `73px` total height aligned 1:1 with the Desktop Sidebar header)**.
  - **Zone 1 (Left Navigation)**:
    - Mobile (`< md`): Minimal borderless `☰` (`เมนูนำทางด่วน`) opening a frosted Quick-Jump Navigation Sheet to switch across any allowed page in 1 tap.
    - Tablet / Wide PC (`md+`): Minimal `PanelLeft` (`สลับแถบเมนูซ้าย`) toggling `isSidebarCollapsed` (removing the legacy floating `-right-3` sidebar chevron) + Page Title aligned beside it on `lg+`.
    - Sub-views (`Inventory` History view & `QrLabelPrint` full-screen studio): Automatically switches to minimal `←` (`ArrowLeft`) Back button.
  - **Zone 2 (Center)**:
    - Mobile / Portrait Tablet (`< lg`): Dead-center `<h1>` Page Title (`titleCenterX = 187.5px` on `375px`).
    - Wide PC (`lg+`): Centered Spotlight pill search bar (`#app-header-center-search-slot`) paired directly beside a minimal **icon-only** `[ 🎚️ ]` Filter circle button (zero `"ตัวกรอง"` text label), keeping Search + Filter together as one clean unit while leaving the Right Zone exclusively for pure page actions.
  - **Zone 3 (Right Primary Actions — Strict `≤ 3` Visible Controls + `[ ⋯ ]` Overflow Menu)**:
    - Mobile (`< lg`): Minimal borderless stroke icons (`Search`, `SlidersHorizontal`, `SquarePlus`, `QrCode`, `MoreHorizontal`), strictly `≤ 3` visible buttons on every page.
    - Wide PC (`lg+`): Emphasizes 1 solid primary CTA pill (`bg-violet-600 rounded-full`) + clean subtle secondary pills + `[ ⋯ ]` Frosted Overflow Popover whenever actions exceed 3 (`Inventory` on all viewports, `Quotations` on `< lg`).
    - Prevented `header-filter-state-sync` re-render loops by storing `resetHandlerRef` in a ref and shallow-comparing primitive filter metadata in `App.jsx`; layered `<header>` (`z-30`) above `#app-header-filter-drawer` (`z-20`) so popovers float cleanly above open filter drawers.
- **Verification**:
  - `impeccable detect --json` passed with `0` anti-patterns; `207` tests (`npm test` + new test #17 in `tests/inventoryUi.test.cjs` + `tests/qrLabelPrint.test.cjs`) passed 100%; `npm run build` exited 0 (`12.69s`); verified live via `chrome-devtools` across `375×812`, `768×1024`, and `1440×900` with zero JS runtime errors. Updated Graphify (`1371 nodes, 2828 edges`). No `git add`/`commit`/`push` executed.


### 2026-12-06 — Studio 3D Hub UX/UI Overhaul, Searchable Newest-First Project Filter, Optical `Studio3DIcon` & 5 Procedural 3D Tables with PBR Textures
- **Studio 3D Hub UX/UI (`src/App.jsx`, `src/Studio3DHub.jsx`, `src/components/modals/Studio3DDetailModal.jsx`)**:
  - Upgraded all thumbnails, previews, and loading skeletons to true 16:9 (`aspect-video`, `bg-[#131015]` dark backdrop on renders) matching Full HD `1920×1080` captures.
  - Set Gallery (`การ์ดแกลเลอรี`) as the default view mode and placed `การ์ดแกลเลอรี` first (left) before `ตารางงาน` (right).
  - Portaled view toggle, refresh, and `+ สร้างงาน 3D ใหม่` actions cleanly into `#studio3d-header-action-slot` inside the global `<header>` Zone 3 (responsive `< lg` ≤ 3 icons, `lg`–`xl` icon-only segmented toggle, `2xl+` labeled toggle).
- **Newest-First Searchable Project Filter (`src/components/common/DbCombobox.jsx`, `src/components/common/StatusDropdown.jsx`, `src/Studio3DHub.jsx`)**:
  - Exported `compareProjectsNewestFirst` (descending numeric `P-XXXX` ID with timestamp fallback) and applied newest-first ordering across Dexie cache, merged options, and live Supabase `.order('id', { ascending: false })` lookups (automatically sorting `CreateStudio3DModal` & `Studio3DDetailModal` as well).
  - Replaced `Studio3DHub` project filter `<StatusDropdown>` with `<DbCombobox dbTable="projects" />` (pinned `ทุกโปรเจกต์` & `ยังไม่เชื่อมโปรเจกต์`, always loads full local `db.projects`, plus live DB typing search), added `selectedValue` + `isFiltering` so reopening shows the full list, and ignored inner-dropdown scroll events in `DbCombobox` & `StatusDropdown`.
- **Custom Optical `Studio3DIcon` (`src/components/common/Studio3DIcon.jsx`, `src/App.jsx`, `src/Settings.jsx`, `src/Studio3DHub.jsx`, modals)**:
  - Created a Lucide-matched 24×24 3D cube outline SVG icon with centered geometric `3D` glyph (expanded to `x=2.2..21.8`, `y=1.3..22.7`, default `size=24`) to match sibling nav icon optical size and distinguish clearly from Inventory's `Package` icon.
- **5 Procedural 3D Table Polygon Models & PBR Surface Finish Engine (`studio3d/src/engine/surfaceFinishTextures.js`, `studio3d/src/components/scene/TablePrimitiveMesh.jsx`, `studio3d/src/constants/studioCatalog.js`, `studio3d/src/utils/catalogItems.js`, `studio3d/src/engine/snapEngine.js`, `studio3d/src/utils/bomPricingCalculator.js`, `studio3d/src/utils/checklistSmartDiff.js`, `PrimitiveMesh.jsx`, `CatalogPolygonPreview.jsx`, `LeftCatalogPanel.jsx`, `RightInspectorPanel.jsx`)**:
  - Added 5 procedural 3D table silhouettes (`table_tulip`, `table_hourglass`, `table_twisted_tray`, `table_nordic_shelf`, `table_curved_vase`) with planar top-down cap UVs (`applyPlanarCapUVs`), tabletop stack snapping, BOM/checklist (`ตัว`), and isometric catalog SVG previews.
  - Added 4 PBR surface finishes (`glossy`, `matte`, `wood`, `marble`) with 512×512 seamless procedural CanvasTexture + bumpMap + arbitrary custom color tinting (64-entry LRU cache) and quick-pick presets in `RightInspectorPanel`.
- **Verification**:
  - `node --experimental-vm-modules --test tests/studio3dIntegration.test.cjs tests/financePrintAndFont.test.cjs`: **31/31 PASS**.
  - `npm --prefix studio3d test`: **83/83 PASS** (including new `tests/tablesAndSurfaceFinish.test.mjs`).
  - Unified `npm run build` passed (exit code 0); live Chrome DevTools MCP verified all 5 3D tables with glossy/wood/marble textures, planar wood/marble tabletop UVs, inspector controls, and 0 console errors. No `git add`/`commit`/`push` executed.


### 2026-12-07 — Studio 3D Independent 3-Part Table Customization (Top / Leg / Base Dimensions & Per-Part Materials)
- **Part Dimension Resolver, Snap & BOM (`studio3d/src/constants/studioCatalog.js`, `studio3d/src/engine/snapEngine.js`, `studio3d/src/utils/bomPricingCalculator.js`)**:
  - Added `TABLE_PART_DEFAULTS` and pure `resolveTablePartDimensions(shape, props)` supporting independent `diameterCm`, `topThicknessCm`, `legHeightCm`, `stemThicknessCm`, `baseDiameterCm`, and `baseHeightCm` across all 5 table silhouettes (`table_tulip`, `table_hourglass`, `table_twisted_tray`, `table_nordic_shelf`, `table_curved_vase`) with clean `heightCm` synchronization (`baseHeightCm + legHeightCm + topThicknessCm` for pedestal tables; `legHeightCm + topThicknessCm` with independent shelf/waist `baseHeightCm` for 3-leg floor tables).
  - Updated `snapEngine.js` to use `Math.max(diameterCm, baseDiameterCm)` for footprint AABB and synced `heightCm` for exact tabletop stacking; updated `bomPricingCalculator.js` to report custom total height and `'แยกพื้นผิว 3 ส่วน'` when per-part materials are enabled.
- **Modular 3-Part 3D Table Geometries & Per-Part Materials (`studio3d/src/components/scene/TablePrimitiveMesh.jsx`, `studio3d/src/components/scene/PrimitiveMesh.jsx`)**:
  - Upgraded `buildTableGeometries(shape, radiusM, heightM, partOptions)` so all 5 silhouettes emit explicit `'top'`, `'leg'`, and `'base'` part roles (splitting `table_tulip` and `table_hourglass` seamlessly at physical joints, scaling helical twist turns proportionally on `table_twisted_tray` without piercing recessed tray floors, and applying planar top-down UVs on `nordic_mid_shelf` too).
  - Wired per-part PBR materials (`separatePartMaterials`, `topFinish/topColor`, `legFinish/legColor`, `baseFinish/baseColor`) and `selectionRadius = Math.max(radiusM, baseRadiusM) + 0.04`.
- **3-Tab Table Inspector (`studio3d/src/components/ui/RightInspectorPanel.jsx`)**:
  - Added `หน้าบานโต๊ะ | ขา/เสาโต๊ะ | ฐานโต๊ะ` 3-tab controls, 1-click `รีเซ็ตสัดส่วน`, proportional Quick Scale (`-10%`/`+10%`), and `แยกสี / พื้นผิวแต่ละส่วน` toggle with zero-jump seeding.
- **Verification**:
  - `npm --prefix studio3d test`: **90/90 PASS** (22 suites, 0 failures); `tests/studio3dIntegration.test.cjs`: **28/28 PASS**; unified `npm run build` exited 0.
  - Verified live production build via Chrome DevTools MCP across `table_twisted_tray`, `table_tulip`, and `table_nordic_shelf` with custom asymmetric part dimensions and per-part Marble/Glossy/Wood/Matte materials (0 console errors/warnings). No `git add`/`commit`/`push` executed.
