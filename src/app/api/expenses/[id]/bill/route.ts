import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth/session'
import { BILL_TYPES, validateBill } from '@/lib/expenses'

type Params = { params: Promise<{ id: string }> }

// ─── GET /api/expenses/[id]/bill — view the uploaded bill ────────────────────
export async function GET(_req: NextRequest, { params }: Params) {
  const { session, response } = await requireAuth()
  if (!session) return response!

  const { id } = await params
  const bill = await prisma.expenseBill.findUnique({ where: { expenseId: id } })
  if (!bill) return NextResponse.json({ error: 'No bill uploaded for this expense.' }, { status: 404 })

  // Only types accepted on upload are served, and never as anything active.
  const type = BILL_TYPES[bill.contentType] ? bill.contentType : 'application/octet-stream'
  const safeName = bill.fileName.replace(/[^\w.\- ]+/g, '_')

  return new NextResponse(new Uint8Array(bill.data), {
    headers: {
      'Content-Type':            type,
      'Content-Length':          String(bill.data.length),
      'Content-Disposition':     `inline; filename="${safeName}"`,
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      'Cache-Control':           'private, no-store',
    },
  })
}

// ─── PUT /api/expenses/[id]/bill — add or replace the bill later ─────────────
export async function PUT(req: NextRequest, { params }: Params) {
  const { session, response } = await requireAuth()
  if (!session) return response!

  const { id } = await params

  let form: FormData
  try { form = await req.formData() } catch {
    return NextResponse.json({ error: 'Upload the bill in the "bill" field.' }, { status: 400 })
  }
  const file = form.get('bill')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Choose a bill to upload.' }, { status: 400 })
  }
  const err = validateBill(file)
  if (err) return NextResponse.json({ error: err }, { status: 422 })

  const expense = await prisma.expense.findUnique({ where: { id }, select: { id: true } })
  if (!expense) return NextResponse.json({ error: 'Expense not found.' }, { status: 404 })

  const data = {
    fileName:    file.name.slice(0, 200),
    contentType: file.type,
    size:        file.size,
    data:        Buffer.from(await file.arrayBuffer()),
    uploadedAt:  new Date(),
  }
  await prisma.expenseBill.upsert({
    where:  { expenseId: id },
    create: { expenseId: id, ...data },
    update: data,
  })

  return NextResponse.json({ success: true, fileName: data.fileName })
}
