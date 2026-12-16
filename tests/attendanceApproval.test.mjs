import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  attendanceStatusEnum,
  attendanceFormSchema,
  attendancePayloadSchema
} from '../src/schemas/payrollAndAttendanceSchema.js';

const ALL_VALID_STATUSES = ['pending', 'present', 'late', 'half_day', 'leave', 'absent', 'rejected'];
const INVALID_STATUSES = ['approved', 'unknown', 'cancelled', ''];

test('1. attendanceStatusEnum accepts pending, rejected, and all existing statuses, and rejects unknown values', () => {
  for (const status of ALL_VALID_STATUSES) {
    const result = attendanceStatusEnum.safeParse(status);
    assert.equal(result.success, true, `attendanceStatusEnum must accept '${status}'`);
  }

  for (const status of INVALID_STATUSES) {
    const result = attendanceStatusEnum.safeParse(status);
    assert.equal(result.success, false, `attendanceStatusEnum must reject '${status}'`);
  }
});

test('2. attendanceFormSchema & attendancePayloadSchema accept pending/rejected + existing statuses and reject invalid statuses', () => {
  for (const status of ALL_VALID_STATUSES) {
    const formResult = attendanceFormSchema.safeParse({
      staffId: '2659006',
      workDate: '2026-12-15',
      clockIn: '09:00',
      clockOut: '18:00',
      status,
      note: 'ทดสอบสถานะ'
    });
    assert.equal(formResult.success, true, `attendanceFormSchema must accept status '${status}'`);

    const payloadResult = attendancePayloadSchema.safeParse({
      id: 'att-001',
      staffId: '2659006',
      staffName: 'พนักงานทดสอบ',
      workDate: '2026-12-15',
      clockIn: '09:00',
      clockOut: '18:00',
      status,
      note: 'ทดสอบสถานะ',
      payrollEntryId: null
    });
    assert.equal(payloadResult.success, true, `attendancePayloadSchema must accept status '${status}'`);
  }

  for (const status of INVALID_STATUSES) {
    const formResult = attendanceFormSchema.safeParse({
      staffId: '2659006',
      workDate: '2026-12-15',
      clockIn: '09:00',
      status
    });
    assert.equal(formResult.success, false, `attendanceFormSchema must reject invalid status '${status}'`);

    const payloadResult = attendancePayloadSchema.safeParse({
      staffId: '2659006',
      workDate: '2026-12-15',
      clockIn: '09:00',
      status
    });
    assert.equal(payloadResult.success, false, `attendancePayloadSchema must reject invalid status '${status}'`);
  }
});

test('3. SQL migration defines chk_staff_attendance_status (with pending/rejected), guard trigger, and schema reload', () => {
  const sqlPath = path.join(process.cwd(), 'database_scripts/add_attendance_approval_statuses.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  assert(
    sql.includes('chk_staff_attendance_status'),
    'SQL must define chk_staff_attendance_status constraint'
  );
  assert(
    /ADD CONSTRAINT chk_staff_attendance_status[\s\S]*CHECK\s*\(\s*status\s+IN\s*\([\s\S]*'pending'[\s\S]*'rejected'[\s\S]*\)\s*\)/i.test(sql),
    "chk_staff_attendance_status must include 'pending' and 'rejected'"
  );
  assert(
    sql.includes('fn_guard_staff_attendance_approval'),
    'SQL must define fn_guard_staff_attendance_approval()'
  );
  assert(
    sql.includes('trg_guard_staff_attendance_approval'),
    'SQL must define trg_guard_staff_attendance_approval trigger'
  );
  assert(
    sql.includes("NOTIFY pgrst, 'reload schema';"),
    "SQL must end with NOTIFY pgrst, 'reload schema';"
  );
});
