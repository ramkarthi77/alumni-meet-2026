import type { Prisma } from '@prisma/client'
import type { MemberQuery } from '@/lib/validation'

type Filters = Omit<MemberQuery, 'page' | 'limit'>

/**
 * Search text as an amount, e.g. "5000", "5,000" or "₹5000.50".
 * Returns null when the text is not purely an amount.
 */
export function parseAmountSearch(text: string): number | null {
  const s = text.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '')
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  return Number(s)
}

/** One filter for the member list and both CSV exports, so they always agree. */
export function buildMemberWhere(q: Filters): Prisma.MemberWhereInput {
  const and: Prisma.MemberWhereInput[] = []

  const search = q.search?.trim()
  if (search) {
    const or: Prisma.MemberWhereInput[] = [
      { name:        { contains: search, mode: 'insensitive' } },
      { phoneNumber: { contains: search } },
      { classBatch:  { contains: search, mode: 'insensitive' } },
      { group:       { equals:   search, mode: 'insensitive' } },
      { location:    { contains: search, mode: 'insensitive' } },
    ]
    const amount = parseAmountSearch(search)
    if (amount !== null) or.push({ contributionAmount: { equals: amount } })
    and.push({ OR: or })
  }

  if (q.classBatch) and.push({ classBatch: { equals: q.classBatch, mode: 'insensitive' } })
  if (q.group)      and.push({ group:      { equals: q.group,      mode: 'insensitive' } })
  if (q.location?.trim()) {
    and.push({ location: { contains: q.location.trim(), mode: 'insensitive' } })
  }
  if (q.paymentStatus) and.push({ paymentStatus: q.paymentStatus })

  if (q.hasContribution === 'yes') and.push({ contributionAmount: { gt: 0 } })
  if (q.hasContribution === 'no')  and.push({ contributionAmount: { equals: 0 } })
  if (q.minAmount !== undefined)   and.push({ contributionAmount: { gte: q.minAmount } })
  if (q.maxAmount !== undefined)   and.push({ contributionAmount: { lte: q.maxAmount } })

  return and.length ? { AND: and } : {}
}

/**
 * Sort by the chosen column, then by name and phone so rows with equal values
 * (same class, same amount, blank location…) keep a stable order across pages.
 * Members with no group or location always go last, whichever direction.
 */
export function buildMemberOrderBy(q: Pick<Filters, 'sortBy' | 'sortDir'>): Prisma.MemberOrderByWithRelationInput[] {
  const dir = q.sortDir
  const primary: Prisma.MemberOrderByWithRelationInput =
    q.sortBy === 'group' || q.sortBy === 'location'
      ? { [q.sortBy]: { sort: dir, nulls: 'last' } }
      : { [q.sortBy]: dir }

  const order = [primary]
  if (q.sortBy !== 'name') order.push({ name: 'asc' })
  order.push({ phoneNumber: 'asc' })
  return order
}
