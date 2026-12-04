import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth/session'
import { expenseCategorySchema } from '@/lib/validation'
import { DEFAULT_EXPENSE_CATEGORIES } from '@/lib/expenses'

// ─── GET /api/expenses/categories — the dropdown list ────────────────────────
export async function GET() {
  const { session, response } = await requireAuth()
  if (!session) return response!

  // First use: fill in the starter list so the dropdown is never empty.
  if (await prisma.expenseCategory.count() === 0) {
    await prisma.expenseCategory.createMany({
      data: DEFAULT_EXPENSE_CATEGORIES.map(name => ({ name })),
      skipDuplicates: true,
    })
  }

  const categories = await prisma.expenseCategory.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true },
  })
  return NextResponse.json({ categories })
}

// ─── POST /api/expenses/categories — add a category not in the list ──────────
export async function POST(req: NextRequest) {
  const { session, response } = await requireAuth()
  if (!session) return response!

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'Invalid body.' }, { status: 400 })
  }

  const parsed = expenseCategorySchema.safeParse(body)
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? 'Invalid category name.'
    return NextResponse.json({ error: msg }, { status: 422 })
  }
  const { name } = parsed.data

  // "food & catering" and "Food & Catering" are the same category: reuse it.
  const existing = await prisma.expenseCategory.findFirst({
    where: { name: { equals: name, mode: 'insensitive' } },
    select: { id: true, name: true },
  })
  if (existing) return NextResponse.json({ category: existing, existed: true })

  try {
    const category = await prisma.expenseCategory.create({
      data: { name },
      select: { id: true, name: true },
    })
    return NextResponse.json({ category, existed: false }, { status: 201 })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const category = await prisma.expenseCategory.findUnique({ where: { name }, select: { id: true, name: true } })
      return NextResponse.json({ category, existed: true })
    }
    throw e
  }
}
