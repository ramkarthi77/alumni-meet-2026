import { describe, it, expect } from 'vitest'
import { createExpenseSchema, expenseCategorySchema } from '@/lib/validation'
import { validateBill, MAX_BILL_BYTES } from '@/lib/expenses'

describe('createExpenseSchema', () => {
  const valid = {
    categoryId: 'cat_1',
    amount: '1500',
    date: '2026-12-03',
    purpose: 'Hall advance',
    location: 'School auditorium',
  }

  it('accepts a valid expense and parses the amount', () => {
    const r = createExpenseSchema.safeParse(valid)
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.amount).toBe(1500)
  })

  it('accepts paise up to two decimals', () => {
    const r = createExpenseSchema.safeParse({ ...valid, amount: '1500.50' })
    expect(r.success && r.data.amount).toBe(1500.5)
  })

  it.each(['0', '-10', 'abc', '10.123', ''])('rejects amount %j', amount => {
    expect(createExpenseSchema.safeParse({ ...valid, amount }).success).toBe(false)
  })

  it('rejects a missing category', () => {
    expect(createExpenseSchema.safeParse({ ...valid, categoryId: '' }).success).toBe(false)
  })

  it('rejects a blank purpose', () => {
    expect(createExpenseSchema.safeParse({ ...valid, purpose: '   ' }).success).toBe(false)
  })

  it('rejects a malformed date', () => {
    expect(createExpenseSchema.safeParse({ ...valid, date: '03/12/2026' }).success).toBe(false)
    expect(createExpenseSchema.safeParse({ ...valid, date: '2026-13-45' }).success).toBe(false)
  })

  it('turns an empty location into null', () => {
    const r = createExpenseSchema.safeParse({ ...valid, location: '  ' })
    expect(r.success && r.data.location).toBe(null)
    const r2 = createExpenseSchema.safeParse({ ...valid, location: undefined })
    expect(r2.success && r2.data.location).toBe(null)
  })
})

describe('expenseCategorySchema', () => {
  it('trims and collapses spaces', () => {
    const r = expenseCategorySchema.safeParse({ name: '  Food   &  Catering ' })
    expect(r.success && r.data.name).toBe('Food & Catering')
  })

  it('rejects an empty name', () => {
    expect(expenseCategorySchema.safeParse({ name: '   ' }).success).toBe(false)
  })

  it('rejects a name over 60 characters', () => {
    expect(expenseCategorySchema.safeParse({ name: 'x'.repeat(61) }).success).toBe(false)
  })
})

describe('validateBill', () => {
  it('accepts images and PDFs within the size limit', () => {
    expect(validateBill({ type: 'image/jpeg', size: 1000 })).toBeNull()
    expect(validateBill({ type: 'application/pdf', size: MAX_BILL_BYTES })).toBeNull()
  })

  it('rejects other file types', () => {
    expect(validateBill({ type: 'text/html', size: 1000 })).toMatch(/JPG, PNG/)
    expect(validateBill({ type: 'image/svg+xml', size: 1000 })).toMatch(/JPG, PNG/)
  })

  it('rejects empty and oversized files', () => {
    expect(validateBill({ type: 'image/png', size: 0 })).toMatch(/empty/)
    expect(validateBill({ type: 'image/png', size: MAX_BILL_BYTES + 1 })).toMatch(/4 MB/)
  })
})
