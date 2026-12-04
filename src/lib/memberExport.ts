import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth/session'
import { memberQuerySchema } from '@/lib/validation'
import { buildMemberWhere, buildMemberOrderBy } from '@/lib/memberQuery'

/** Escape a CSV cell — prevent formula injection */
export function csvCell(value: string | number | Date | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value)
  // Escape cells that start with formula-trigger characters
  const sanitized = s.replace(/^[=+\-@\t\r]/, "'$&")
  // Wrap in quotes if contains comma, quote, or newline
  if (/[",\n\r]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`
  }
  return sanitized
}

function buildRow(cols: (string | number | Date | null | undefined)[]): string {
  return cols.map(csvCell).join(',')
}

/** GET handler shared by /api/export and /api/dashboard/export. Honors the same filters and sort as the list. */
export async function exportMembersCsv(req: NextRequest) {
  const { session, response } = await requireAuth()
  if (!session) return response!

  const { searchParams } = new URL(req.url)
  const qParsed = memberQuerySchema
    .omit({ page: true, limit: true })
    .safeParse(Object.fromEntries(searchParams))

  if (!qParsed.success) {
    return NextResponse.json({ error: 'Invalid query parameters' }, { status: 400 })
  }

  const members = await prisma.member.findMany({
    where:   buildMemberWhere(qParsed.data),
    orderBy: buildMemberOrderBy(qParsed.data),
  })

  const header = buildRow([
    'Name', 'Phone Number', 'Class / Batch', 'Group', 'Location',
    'Number of Adults', 'Number of Kids', 'Contribution Amount (INR)',
    'Payment Status', 'Registration Date',
  ])

  const rows = members.map(m =>
    buildRow([
      m.name,
      m.phoneNumber,
      m.classBatch,
      m.group,
      m.location,
      m.numberOfAdults,
      m.numberOfKids,
      m.contributionAmount.toNumber(),
      m.paymentStatus,
      m.createdAt.toISOString(),
    ])
  )

  const csv = [header, ...rows].join('\r\n')

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type':        'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="alumni-meet-2026-${Date.now()}.csv"`,
      'Cache-Control':       'no-store',
    },
  })
}
