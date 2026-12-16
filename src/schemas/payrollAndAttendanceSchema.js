import { z } from 'zod';

const DATE_YYYY_MM_DD = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HH_MM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * 1. Daily Wage Form & DB Payload Schemas
 */
export const dailyWageFormSchema = z.object({
  staffId: z.string().trim().min(1, 'กรุณาเลือกพนักงาน / ผู้ช่วยงาน'),
  dates: z.array(z.string().regex(DATE_YYYY_MM_DD, 'รูปแบบวันที่ไม่ถูกต้อง')).min(1, 'กรุณาเลือกวันที่อย่างน้อย 1 วัน'),
  amountPerDay: z.coerce.number().positive('จำนวนเงินต่อวันต้องมากกว่า 0'),
  note: z.string().trim().max(300, 'หมายเหตุยาวเกิน 300 ตัวอักษร').optional().default(''),
  paidImmediately: z.boolean().optional().default(false)
});

export const dailyWagePayloadSchema = dailyWageFormSchema.extend({
  staffName: z.string().trim().optional().default('')
});

/**
 * 2. Advance / Installment Form & DB Payload Schemas
 */
export const advanceFormSchema = z.object({
  staffId: z.string().trim().min(1, 'กรุณาเลือกผู้เบิก'),
  dateStr: z.string().regex(DATE_YYYY_MM_DD, 'กรุณาเลือกวันที่เบิก'),
  amount: z.coerce.number().positive('จำนวนเงินเบิกล่วงหน้าต้องมากกว่า 0'),
  note: z.string().trim().max(300, 'หมายเหตุยาวเกิน 300 ตัวอักษร').optional().default(''),
  voucherNo: z.string().trim().max(60).optional().default(''),
  slipUrl: z.string().trim().optional().default('')
});

export const advancePayloadSchema = advanceFormSchema.extend({
  staffName: z.string().trim().optional().default('')
});

/**
 * 3. Payment Voucher / Settlement Form & DB Payload Schemas
 */
export const voucherSettlementFormSchema = z.object({
  voucherNo: z.string().trim().min(1, 'กรุณาระบุเลขที่ใบสำคัญจ่าย').max(60),
  settlementDate: z.string().regex(DATE_YYYY_MM_DD, 'กรุณาเลือกวันที่โอนจ่าย'),
  amountToSettle: z.coerce.number().positive('ยอดเงินโอนต้องมากกว่า 0'),
  note: z.string().trim().max(300, 'หมายเหตุยาวเกิน 300 ตัวอักษร').optional().default(''),
  slipUrl: z.string().trim().optional().default('')
});

export const voucherSettlementPayloadSchema = voucherSettlementFormSchema.extend({
  staffId: z.string().trim().min(1, 'กรุณาระบุพนักงานผู้รับเงิน'),
  staffName: z.string().trim().optional().default(''),
  settleableWorkItems: z.array(z.any()).optional().default([])
});

/**
 * 4. Staff Time Attendance Form & DB Payload Schemas
 */
export const attendanceStatusEnum = z.enum(['pending', 'present', 'late', 'half_day', 'leave', 'absent', 'rejected']);

export const attendanceFormSchema = z.object({
  staffId: z.string().trim().min(1, 'กรุณาเลือกพนักงาน'),
  workDate: z.string().regex(DATE_YYYY_MM_DD, 'กรุณาเลือกวันที่ทำงาน'),
  clockIn: z
    .string()
    .trim()
    .refine((v) => !v || TIME_HH_MM.test(v), 'เวลาเข้างานต้องอยู่ในรูปแบบ HH:MM (เช่น 09:00)')
    .optional()
    .default(''),
  clockOut: z
    .string()
    .trim()
    .refine((v) => !v || TIME_HH_MM.test(v), 'เวลาออกงานต้องอยู่ในรูปแบบ HH:MM (เช่น 18:00)')
    .optional()
    .default(''),
  status: attendanceStatusEnum.default('present'),
  note: z.string().trim().max(300, 'หมายเหตุยาวเกิน 300 ตัวอักษร').optional().default('')
});

export const attendancePayloadSchema = attendanceFormSchema.extend({
  id: z.string().nullable().optional(),
  staffName: z.string().trim().optional().default(''),
  payrollEntryId: z.string().nullable().optional()
});
