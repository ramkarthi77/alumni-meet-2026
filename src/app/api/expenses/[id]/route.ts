import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth/session'

type Params = { params: Promise<{ id: string }> }

// ─── DELETE /api/expenses/[id] — remove a wrong entry (its bill goes with it) ─
export async function DELETE(_req: NextRequest, { params }: Params) {
  const { session, response } = await requireAuth()
  if (!session) return response!

  const { id } = await params
  const { count } = await prisma.expense.deleteMany({ where: { id } })
  if (count === 0) return NextResponse.json({ error: 'Expense not found.' }, { status: 404 })

  return NextResponse.json({ success: true })
}
