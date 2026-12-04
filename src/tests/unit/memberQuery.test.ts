import { describe, it, expect } from 'vitest'
import { buildMemberWhere, buildMemberOrderBy, parseAmountSearch } from '@/lib/memberQuery'
import { memberQuerySchema, registerSchema } from '@/lib/validation'

const base = memberQuerySchema.omit({ page: true, limit: true }).parse({})

describe('parseAmountSearch', () => {
  it.each([
    ['5000', 5000], ['5,000', 5000], ['₹5000', 5000], ['₹ 5,000.50', 5000.5], ['Rs.2000', 2000],
  ])('reads %j as an amount', (text, n) => {
    expect(parseAmountSearch(text)).toBe(n)
  })

  it.each(['Chennai', 'A1', '12th', '98765abc', ''])('ignores %j', text => {
    expect(parseAmountSearch(text)).toBeNull()
  })
})

describe('buildMemberWhere', () => {
  it('returns no filter when nothing is set', () => {
    expect(buildMemberWhere(base)).toEqual({})
  })

  it('searches name, phone, class, group and location', () => {
    const where = buildMemberWhere({ ...base, search: 'Chennai' })
    const or = (where.AND as { OR: object[] }[])[0].OR
    expect(or).toEqual(expect.arrayContaining([
      { name:     { contains: 'Chennai', mode: 'insensitive' } },
      { location: { contains: 'Chennai', mode: 'insensitive' } },
      { group:    { equals:   'Chennai', mode: 'insensitive' } },
      { classBatch: { contains: 'Chennai', mode: 'insensitive' } },
    ]))
    expect(or).not.toEqual(expect.arrayContaining([expect.objectContaining({ contributionAmount: expect.anything() })]))
  })

  it('also matches the amount when the search is a number', () => {
    const where = buildMemberWhere({ ...base, search: '₹5,000' })
    const or = (where.AND as { OR: object[] }[])[0].OR
    expect(or).toContainEqual({ contributionAmount: { equals: 5000 } })
  })

  it('combines class, group, location, status and amount range', () => {
    const where = buildMemberWhere({
      ...base, classBatch: '10th Standard', group: 'A1', location: ' Chennai ',
      paymentStatus: 'COMPLETED', minAmount: 1000, maxAmount: 5000,
    })
    expect(where.AND).toEqual([
      { classBatch: { equals: '10th Standard', mode: 'insensitive' } },
      { group:      { equals: 'A1', mode: 'insensitive' } },
      { location:   { contains: 'Chennai', mode: 'insensitive' } },
      { paymentStatus: 'COMPLETED' },
      { contributionAmount: { gte: 1000 } },
      { contributionAmount: { lte: 5000 } },
    ])
  })

  it('keeps "with contribution" and a minimum amount together', () => {
    const where = buildMemberWhere({ ...base, hasContribution: 'yes', minAmount: 500 })
    expect(where.AND).toEqual([
      { contributionAmount: { gt: 0 } },
      { contributionAmount: { gte: 500 } },
    ])
  })
})

describe('buildMemberOrderBy', () => {
  it('sorts by amount with name and phone as tie-breakers', () => {
    expect(buildMemberOrderBy({ sortBy: 'contributionAmount', sortDir: 'desc' })).toEqual([
      { contributionAmount: 'desc' }, { name: 'asc' }, { phoneNumber: 'asc' },
    ])
  })

  it('puts members with no location or group last in both directions', () => {
    for (const sortDir of ['asc', 'desc'] as const) {
      expect(buildMemberOrderBy({ sortBy: 'location', sortDir })[0]).toEqual({ location: { sort: sortDir, nulls: 'last' } })
      expect(buildMemberOrderBy({ sortBy: 'group', sortDir })[0]).toEqual({ group: { sort: sortDir, nulls: 'last' } })
    }
  })

  it('does not repeat name when sorting by name', () => {
    expect(buildMemberOrderBy({ sortBy: 'name', sortDir: 'asc' })).toEqual([{ name: 'asc' }, { phoneNumber: 'asc' }])
  })
})

describe('memberQuerySchema', () => {
  it('accepts the new sort fields and filters', () => {
    const r = memberQuerySchema.safeParse({ sortBy: 'location', sortDir: 'asc', group: 'B', location: 'Chennai' })
    expect(r.success).toBe(true)
  })

  it('rejects an unknown sort field', () => {
    expect(memberQuerySchema.safeParse({ sortBy: 'email' }).success).toBe(false)
  })
})

describe('registerSchema location', () => {
  const valid = {
    name: 'Arun', phoneNumber: '9876543210', classBatch: '10th Standard',
    numberOfAdults: 1, numberOfKids: 0, contributionAmount: 0,
  }

  it('is optional and blank becomes null', () => {
    const r = registerSchema.safeParse({ ...valid, location: '' })
    expect(r.success && r.data.location).toBe(null)
  })

  it('keeps a given location', () => {
    const r = registerSchema.safeParse({ ...valid, location: 'Chennai' })
    expect(r.success && r.data.location).toBe('Chennai')
  })
})
