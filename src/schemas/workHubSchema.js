import { z } from 'zod';

const DATE_YYYY_MM_DD = /^\d{4}-\d{2}-\d{2}$/;
const DISCORD_WEBHOOK_REGEX = /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/.+/i;
const NO_DATA_OR_BLOB_URL = (val) => !val || !/^(data|blob):/i.test(String(val).trim());

const nullableTrimmedString = z.preprocess(
  (v) => {
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    return s.length > 0 ? s : null;
  },
  z.string().nullable()
);

const safeRemoteUrlSchema = z
  .string()
  .trim()
  .min(1, 'กรุณาระบุลิงก์รูปภาพ')
  .refine(NO_DATA_OR_BLOB_URL, 'ไม่รองรับลิงก์ไฟล์ชั่วคราว');

/**
 * 1. Tutorial Step Schema
 */
export const tutorialStepSchema = z.object({
  order: z.coerce.number().int().min(1, 'ลำดับขั้นตอนต้องเริ่มจาก 1').default(1),
  title: z.string().trim().max(200, 'หัวข้อขั้นตอนยาวเกินไป').optional().default(''),
  detail: z.string().trim().max(4000, 'รายละเอียดขั้นตอนยาวเกินไป').optional().default(''),
  image_url: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine(NO_DATA_OR_BLOB_URL, 'ไม่รองรับรูปภาพแบบชั่วคราว')
});

/**
 * 2. Tutorial Media Item Schema
 */
export const tutorialMediaItemSchema = z.object({
  id: z.string().trim().optional().default(''),
  type: z.enum(['image', 'youtube', 'drive_video']),
  url: z
    .string()
    .trim()
    .min(1, 'กรุณาระบุลิงก์สื่อประกอบ')
    .refine(NO_DATA_OR_BLOB_URL, 'ไม่รองรับลิงก์ไฟล์ชั่วคราว'),
  drive_file_id: z.preprocess(
    (v) => (v === undefined || v === null ? '' : String(v).trim()),
    z.string().optional().default('')
  ),
  title: z.string().trim().max(200).optional().default(''),
  thumbnail_url: z.preprocess(
    (v) => (v === undefined || v === null ? '' : String(v).trim()),
    z
      .string()
      .optional()
      .default('')
      .refine(NO_DATA_OR_BLOB_URL, 'ไม่รองรับลิงก์รูปปกชั่วคราว')
  )
});

/**
 * 3. Tutorial Form Schema
 */
export const tutorialFormSchema = z.object({
  code: z.string().trim().max(60, 'รหัสคู่มือยาวเกิน 60 ตัวอักษร').optional().default(''),
  title: z.string().trim().min(1, 'กรุณาระบุชื่อคู่มือ / วิธีทำงาน').max(200, 'ชื่อคู่มือยาวเกิน 200 ตัวอักษร'),
  category: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() ? v.trim() : 'ทั่วไป'),
    z.string().min(1).max(80)
  ),
  item_type: z
    .preprocess(
      (v) => (v === undefined || v === null || v === '' ? 'work' : String(v).trim()),
      z.enum(['work', 'material', 'banknote'])
    )
    .optional()
    .default('work'),
  expense_category: z
    .preprocess(
      (v) => (typeof v === 'string' && v.trim() ? v.trim() : 'ค่าอุปกรณ์'),
      z.string().trim().max(80, 'หมวดค่าใช้จ่ายยาวเกิน 80 ตัวอักษร')
    )
    .optional()
    .default('ค่าอุปกรณ์'),
  description: z.string().trim().max(4000, 'คำอธิบายยาวเกินไป').optional().default(''),
  banknote_per_unit: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce
      .number({ error: 'จำนวนธนบัตรต้องเป็นตัวเลข' })
      .int('จำนวนธนบัตรต่อหน่วยต้องเป็นจำนวนเต็ม')
      .min(0, 'จำนวนธนบัตรต่อหน่วยต้องไม่ติดลบ')
      .nullable()
      .optional()
  ),
  material_note: z.string().trim().max(1000, 'หมายเหตุวัสดุยาวเกินไป').optional().default(''),
  default_unit_rate: z.coerce
    .number({ error: 'ค่าตอบแทนมาตรฐานต้องเป็นตัวเลข' })
    .min(0, 'ค่าตอบแทนมาตรฐานต้องไม่ติดลบ')
    .default(0),
  unit_label: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() ? v.trim() : 'ชิ้น'),
    z.string().min(1).max(40)
  ),
  steps: z.array(tutorialStepSchema).optional().default([]),
  media_items: z.array(tutorialMediaItemSchema).optional().default([]),
  is_active: z.boolean().optional().default(true)
});

/**
 * 4. Work Assignment Form Schema
 * Note: unit_rate >= 0 (0 = รอแจ้งค่าตอบแทน)
 */
export const workAssignmentFormSchema = z.object({
  project_id: z.string().trim().min(1, 'กรุณาเลือกโปรเจกต์ / งานหลัก'),
  tutorial_id: nullableTrimmedString.optional().default(null),
  title: z.string().trim().min(1, 'กรุณาระบุชื่องานที่มอบหมาย').max(200, 'ชื่องานยาวเกิน 200 ตัวอักษร'),
  description: z.string().trim().max(4000, 'รายละเอียดงานยาวเกินไป').optional().default(''),
  assignee_staff_id: nullableTrimmedString.optional().default(null),
  assigned_date: z.string().trim().regex(DATE_YYYY_MM_DD, 'รูปแบบวันที่มอบหมายต้องเป็น YYYY-MM-DD'),
  deadline_at: nullableTrimmedString.optional().default(null),
  quantity: z.coerce
    .number({ error: 'จำนวนชิ้นงานต้องเป็นตัวเลข' })
    .positive('จำนวนชิ้นงานต้องมากกว่า 0'),
  unit_label: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() ? v.trim() : 'ชิ้น'),
    z.string().min(1).max(40)
  ),
  unit_rate: z.coerce
    .number({ error: 'ค่าตอบแทนต่อหน่วยต้องเป็นตัวเลข' })
    .min(0, 'ค่าตอบแทนต่อหน่วยต้องไม่ติดลบ'),
  compensation_type: z.enum(['piece_rate', 'daily_wage']).optional().default('piece_rate'),
  attendance_id: nullableTrimmedString.optional().default(null),
  attendance_date: nullableTrimmedString.optional().default(null)
});

/**
 * 5. Worker Submission Schema
 */
export const workSubmissionSchema = z.object({
  note: z.string().trim().max(2000, 'หมายเหตุส่งงานยาวเกินไป').optional().default(''),
  images: z.array(safeRemoteUrlSchema).optional().default([])
});

/**
 * 6. Manager Revision Request Schema
 */
export const workRevisionSchema = z.object({
  note: z.string().trim().min(1, 'กรุณาระบุสิ่งที่ต้องแก้ไข').max(2000, 'รายละเอียดแก้ไขยาวเกินไป'),
  images: z.array(safeRemoteUrlSchema).optional().default([])
});

/**
 * 7. LINE Bot Configuration Schema (Admin Only)
 */
export const lineBotFormSchema = z.object({
  name: z.string().trim().min(1, 'กรุณาระบุชื่อ LINE Bot').max(120),
  line_official_id: z.string().trim().max(120).optional().default(''),
  qr_image_url: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine(NO_DATA_OR_BLOB_URL, 'ไม่รองรับลิงก์รูปภาพ QR ชั่วคราว'),
  qr_drive_file_id: z.string().trim().max(120).optional().default(''),
  channel_access_token: z.string().trim().min(1, 'กรุณาระบุ Channel Access Token'),
  channel_secret: z.string().trim().min(1, 'กรุณาระบุ Channel Secret'),
  routing_mode: z.enum(['assigned_staff', 'shared_pool']).default('assigned_staff'),
  linked_staff_id: nullableTrimmedString.optional().default(null),
  monthly_push_limit: z.coerce
    .number({ error: 'โควต้าส่งข้อความต่อเดือนต้องเป็นตัวเลข' })
    .int('โควต้าส่งข้อความต่อเดือนต้องเป็นจำนวนเต็ม')
    .min(1, 'โควต้าส่งข้อความต้องอย่างน้อย 1')
    .max(100000, 'โควต้าส่งข้อความต้องไม่เกิน 100,000')
    .default(300),
  push_events: z.record(z.string(), z.boolean()).optional(),
  is_active: z.boolean().optional().default(true)
});

/**
 * 8. Discord Webhook Configuration Schema (Admin Only)
 */
export const discordWebhookFormSchema = z.object({
  name: z.string().trim().min(1, 'กรุณาระบุชื่อ Discord Webhook').max(120),
  webhook_url: z
    .string()
    .trim()
    .url('รูปแบบลิงก์ Discord Webhook ไม่ถูกต้อง')
    .refine(
      (url) => DISCORD_WEBHOOK_REGEX.test(url),
      'ลิงก์ต้องขึ้นต้นด้วย https://discord.com/api/webhooks/ หรือ https://discordapp.com/api/webhooks/'
    ),
  events: z.record(z.string(), z.boolean()).optional(),
  is_active: z.boolean().optional().default(true)
});

/**
 * 9. Product Sub-Item Schema (Component inside a Product Package)
 */
export const productSubItemSchema = z.object({
  id: z.string().trim().optional().default(''),
  tutorial_id: nullableTrimmedString.optional().default(null),
  name: z
    .string()
    .trim()
    .min(1, 'กรุณาระบุชื่อรายการย่อย')
    .max(200, 'ชื่อรายการย่อยยาวเกิน 200 ตัวอักษร'),
  item_type: z
    .preprocess(
      (v) => (v === undefined || v === null || v === '' ? 'work' : String(v).trim()),
      z.enum(['work', 'material', 'banknote'])
    )
    .optional()
    .default('work'),
  quantity: z.coerce
    .number({ error: 'จำนวนต้องเป็นตัวเลข' })
    .positive('จำนวนต้องมากกว่า 0')
    .default(1),
  unit_label: z
    .preprocess(
      (v) => (typeof v === 'string' && v.trim() ? v.trim() : 'ชิ้น'),
      z.string().min(1).max(40)
    )
    .optional()
    .default('ชิ้น'),
  unit_cost: z.coerce
    .number({ error: 'ต้นทุนต่อหน่วยต้องเป็นตัวเลข' })
    .min(0, 'ต้นทุนต่อหน่วยต้องไม่ติดลบ')
    .default(0),
  expense_category: z
    .preprocess(
      (v) => (typeof v === 'string' && v.trim() ? v.trim() : 'ค่าอุปกรณ์'),
      z.string().trim().max(80, 'หมวดค่าใช้จ่ายยาวเกิน 80 ตัวอักษร')
    )
    .optional()
    .default('ค่าอุปกรณ์'),
  banknote_per_unit: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce
      .number({ error: 'จำนวนธนบัตรต้องเป็นตัวเลข' })
      .int('จำนวนธนบัตรต่อหน่วยต้องเป็นจำนวนเต็ม')
      .min(0, 'จำนวนธนบัตรต่อหน่วยต้องไม่ติดลบ')
      .nullable()
      .optional()
  ),
  note: z.string().trim().max(500, 'หมายเหตุรายการย่อยยาวเกิน 500 ตัวอักษร').optional().default('')
});

/**
 * 10. Product Catalog Form Schema
 */
export const productFormSchema = z.object({
  code: z.string().trim().max(60, 'รหัสสินค้ายาวเกิน 60 ตัวอักษร').optional().default(''),
  name: z
    .string()
    .trim()
    .min(1, 'กรุณาระบุชื่อสินค้า / แพ็กเกจ')
    .max(200, 'ชื่อสินค้ายาวเกิน 200 ตัวอักษร'),
  category: z
    .preprocess(
      (v) => (typeof v === 'string' && v.trim() ? v.trim() : 'Backdrop'),
      z.string().min(1).max(80)
    )
    .optional()
    .default('Backdrop'),
  description: z.string().trim().max(4000, 'คำอธิบายสินค้ายาวเกินไป').optional().default(''),
  cover_image_url: z.preprocess(
    (v) => (v === undefined || v === null ? '' : String(v).trim()),
    z
      .string()
      .optional()
      .default('')
      .refine(NO_DATA_OR_BLOB_URL, 'ไม่รองรับลิงก์รูปภาพแบบชั่วคราว')
  ),
  cover_drive_file_id: z.preprocess(
    (v) => (v === undefined || v === null ? '' : String(v).trim()),
    z.string().max(200).optional().default('')
  ),
  default_sell_price: z.coerce
    .number({ error: 'ราคาขายมาตรฐานต้องเป็นตัวเลข' })
    .min(0, 'ราคาขายมาตรฐานต้องไม่ติดลบ')
    .default(0),
  unit_label: z
    .preprocess(
      (v) => (typeof v === 'string' && v.trim() ? v.trim() : 'ชุด'),
      z.string().min(1).max(40)
    )
    .optional()
    .default('ชุด'),
  sub_items: z.array(productSubItemSchema).optional().default([]),
  is_active: z.boolean().optional().default(true)
});
