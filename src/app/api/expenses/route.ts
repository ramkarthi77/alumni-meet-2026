import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth/session'
import { createExpenseSchema } from '@/lib/validation'
import { getExpenseSummary, validateBill } from '@/lib/expenses'

// ─── GET /api/expenses — all expenses plus the paid / spent / balance summary ─
export async function GET() {
  const { session, response } = await requireAuth()
  if (!session) return response!

  const [expenses, summary] = await Promise.all([
    prisma.expense.findMany({
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: {
        category:  { select: { id: true, name: true } },
        createdBy: { select: { name: true } },
        bill:      { select: { fileName: true } },
      },
    }),
    getExpenseSummary(prisma),
  ])

  return NextResponse.json({
    summary,
    expenses: expenses.map(e => ({
      id:           e.id,
      categoryId:   e.category.id,
      categoryName: e.category.name,
      amount:       Number(e.amount),
      date:         e.date.toISOString().slice(0, 10),
      purpose:      e.purpose,
      location:     e.location,
      billFileName: e.bill?.fileName ?? null,
      createdBy:    e.createdBy.name,
      createdAt:    e.createdAt,
    })),
  })
}

// ─── POST /api/expenses — multipart form: fields + optional "bill" file ──────
export async function POST(req: NextRequest) {
  const { session, response } = await requireAuth()
  if (!session) return response!

  let form: FormData
  try { form = await req.formData() } catch {
    return NextResponse.json({ error: 'Invalid form data.' }, { status: 400 })
  }

  const str = (k: string) => {
    const v = form.get(k)
    return typeof v === 'string' ? v : undefined
  }

  const parsed = createExpenseSchema.safeParse({
    categoryId: str('categoryId') ?? '',
    amount:     str('amount') ?? '',
    date:       str('date') ?? '',
    purpose:    str('purpose') ?? '',
    location:   str('location'),
  })
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please fix the highlighted fields.', issues: parsed.error.flatten().fieldErrors },
      { status: 422 }
    )
  }

  const billEntry = form.get('bill')
  const bill = billEntry instanceof File && billEntry.size > 0 ? billEntry : null
  if (bill) {
    const err = validateBill(bill)
    if (err) return NextResponse.json({ error: err, issues: { bill: [err] } }, { status: 422 })
  }
  const billBytes = bill ? Buffer.from(await bill.arrayBuffer()) : null

  const d = parsed.data

  try {
    // Serializable so two organizers saving at once cannot both spend the same balance.
    const expense = await prisma.$transaction(async tx => {
      const category = await tx.expenseCategory.findUnique({ where: { id: d.categoryId } })
      if (!category) throw new ExpenseError('Selected category no longer exists.', 'categoryId')

      const { balance } = await getExpenseSummary(tx)
      if (d.amount > balance) {
        throw new ExpenseError(
          `Amount is more than the available balance of ₹${balance.toLocaleString('en-IN', {
            minimumFractionDigits: Number.isInteger(balance) ? 0 : 2,
            maximumFractionDigits: 2,
          })}.`,
          'amount'
        )
      }

      return tx.expense.create({
        data: {
          categoryId:  d.categoryId,
          amount:      new Prisma.Decimal(d.amount),
          date:        new Date(`${d.date}T00:00:00Z`),
          purpose:     d.purpose,
          location:    d.location,
          createdById: session.user.id,
          ...(bill && billBytes
            ? { bill: { create: { fileName: bill.name.slice(0, 200), contentType: bill.type, size: bill.size, data: billBytes } } }
            : {}),
        },
      })
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    return NextResponse.json({ id: expense.id }, { status: 201 })
  } catch (e) {
    if (e instanceof ExpenseError) {
      return NextResponse.json({ error: e.message, issues: { [e.field]: [e.message] } }, { status: 422 })
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2034') {
      return NextResponse.json({ error: 'Another expense was saved at the same time. Please try again.' }, { status: 409 })
    }
    throw e
  }
}

class ExpenseError extends Error {
  constructor(message: string, public field: string) { super(message) }
}
