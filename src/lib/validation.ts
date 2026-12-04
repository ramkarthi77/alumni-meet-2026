import { z } from 'zod'

export const CLASS_BATCH_OPTIONS = [
  '6th Standard',
  '7th Standard',
  '8th Standard',
  '9th Standard',
  '10th Standard',
  '11th Science',
  '11th Commerce',
  '11th Arts',
  '12th Science',
  '12th Commerce',
  '12th Arts',
  'Other',
] as const

export const GROUP_OPTIONS = [
  'A', 'A1', 'A2',
  'B', 'B1', 'B2',
  'C', 'C1', 'C2',
  'D', 'D1', 'D2',
] as const

// Helper: optional string field that accepts null, undefined, '' — or a missing key.
// (Zod 4 treats a key as required unless the schema is .optional(), even if it accepts undefined.)
const optStr = (max = 200) =>
  z.union([z.string().max(max), z.null()]).optional().transform(v => v || null)

// Optional email: validate format only when non-empty
const optEmail = z.union([
  z.string().email('Invalid email address').max(255),
  z.literal(''),
  z.null(),
]).optional().transform(v => v || null)

export const registerSchema = z.object({
  name:               z.string().trim().min(1, 'Name is required').max(75),
  // Optional leading + then digits only, e.g. +919876543210 (form) or 9876543210 (Excel import).
  phoneNumber:        z.string().trim().regex(/^\+?\d{5,19}$/, 'Enter a valid phone number'),
  classBatch:         z.string().min(1, 'Class / Batch is required').max(100).transform(s => s.trim()),
  group:              optStr(10),
  numberOfAdults:     z.number().int().min(1, 'At least 1 adult required').max(20),
  numberOfKids:       z.number().int().min(0).max(20).default(0),
  contributionAmount: z.number().min(0, 'Cannot be negative').max(1_000_000),
  email:              optEmail,
  spouseName:         optStr(200),
  dateOfBirth:        optStr(30),
  marriageAnniversary: optStr(30),
  profession:         optStr(200),
  location:           optStr(200),
})

export type RegisterInput = z.infer<typeof registerSchema>

export const updateMemberSchema = z.object({
  name:               z.string().min(1).max(200).transform(s => s.trim()).optional(),
  classBatch:         z.string().min(1).max(100).transform(s => s.trim()).optional(),
  group:              optStr(10).optional(),
  numberOfAdults:     z.number().int().min(1).max(20).optional(),
  numberOfKids:       z.number().int().min(0).max(20).optional(),
  contributionAmount: z.number().min(0).max(1_000_000).optional(),
  paymentStatus:      z.enum(['PENDING', 'COMPLETED']).optional(),
  email:              optEmail.optional(),
  spouseName:         optStr(200).optional(),
  dateOfBirth:        optStr(30).optional(),
  marriageAnniversary: optStr(30).optional(),
  profession:         optStr(200).optional(),
  location:           optStr(200).optional(),
})

export type UpdateMemberInput = z.infer<typeof updateMemberSchema>

export const MEMBER_SORT_FIELDS = [
  'name', 'classBatch', 'group', 'location', 'contributionAmount', 'numberOfAdults', 'createdAt',
] as const

export type MemberSortField = (typeof MEMBER_SORT_FIELDS)[number]

export const memberQuerySchema = z.object({
  page:    z.coerce.number().int().min(1).default(1),
  limit:   z.coerce.number().int().refine(v => [20, 50, 100].includes(v)).default(20),
  search:  z.string().max(200).optional(),
  classBatch: z.string().max(100).optional(),
  group:   z.string().max(10).optional(),
  location: z.string().max(200).optional(),
  hasContribution: z.enum(['yes', 'no', 'all']).default('all'),
  minAmount: z.coerce.number().min(0).optional(),
  maxAmount: z.coerce.number().min(0).optional(),
  sortBy:  z.enum(MEMBER_SORT_FIELDS).default('createdAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  paymentStatus: z.enum(['PENDING', 'COMPLETED']).optional(),
})

export type MemberQuery = z.infer<typeof memberQuerySchema>

export const loginSchema = z.object({
  email:    z.string().email('Invalid email'),
  password: z.string().min(1, 'Password is required'),
})

// ─── Expenses ─────────────────────────────────────────────────────────────────

export const expenseCategorySchema = z.object({
  name: z.string().transform(s => s.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(1, 'Category name is required').max(60, 'Keep it under 60 characters')),
})

// Fields arrive as multipart form strings, so amounts and dates are parsed from text.
export const createExpenseSchema = z.object({
  categoryId: z.string().min(1, 'Select a category'),
  amount: z.string().trim()
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount like 1500 or 1500.50')
    .transform(Number)
    .pipe(z.number().positive('Amount must be more than ₹0').max(10_000_000, 'Amount is too large')),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date')
    .refine(s => !isNaN(new Date(`${s}T00:00:00Z`).getTime()), 'Pick a valid date'),
  purpose: z.string().transform(s => s.trim())
    .pipe(z.string().min(1, 'Purpose is required').max(500)),
  location: z.union([z.string(), z.null(), z.undefined()])
    .transform(v => (v ?? '').trim() || null)
    .pipe(z.string().max(200).nullable()),
})

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>
