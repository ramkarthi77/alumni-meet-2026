import type { Prisma, PrismaClient } from '@prisma/client'

type Db = PrismaClient | Prisma.TransactionClient

// Vercel rejects request bodies over 4.5 MB, so bills are capped just under that.
export const MAX_BILL_BYTES = 4 * 1024 * 1024

export const BILL_TYPES: Record<string, string> = {
  'image/jpeg':      'jpg',
  'image/png':       'png',
  'image/webp':      'webp',
  'application/pdf': 'pdf',
}

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Venue',
  'Food & Catering',
  'Decoration',
  'Printing',
  'Mementos',
  'Sound & Lights',
  'Photography',
  'Miscellaneous',
]

/** Returns an error message if the uploaded bill is not acceptable, else null. */
export function validateBill(file: { type: string; size: number }): string | null {
  if (!BILL_TYPES[file.type]) return 'Bill must be a JPG, PNG, WebP or PDF file.'
  if (file.size === 0) return 'The bill file is empty.'
  if (file.size > MAX_BILL_BYTES) return 'Bill is larger than 4 MB.'
  return null
}

/** Paid amount (members with COMPLETED payment) minus all expenses. */
export async function getExpenseSummary(db: Db) {
  const [paid, spent] = await Promise.all([
    db.member.aggregate({
      where: { paymentStatus: 'COMPLETED' },
      _sum: { contributionAmount: true },
      _count: { phoneNumber: true },
    }),
    db.expense.aggregate({
      _sum: { amount: true },
      _count: { id: true },
    }),
  ])

  const paidAmount    = Number(paid._sum.contributionAmount ?? 0)
  const totalExpenses = Number(spent._sum.amount ?? 0)

  return {
    paidAmount,
    paidCount:    paid._count.phoneNumber,
    totalExpenses,
    expenseCount: spent._count.id,
    balance:      Math.round((paidAmount - totalExpenses) * 100) / 100,
  }
}
