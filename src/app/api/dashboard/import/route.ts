import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth/session'
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library'
import { buildImportTemplate, parseMembersWorkbook, MAX_IMPORT_ROWS } from '@/lib/memberImport'

const MAX_FILE_BYTES = 5 * 1024 * 1024
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

// ─── GET /api/dashboard/import — download a blank template ───────────────────
export async function GET() {
  const { session, response } = await requireAuth()
  if (!session) return response!

  const buffer = await buildImportTemplate()
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': XLSX_TYPE,
      'Content-Disposition': 'attachment; filename="members-import-template.xlsx"',
    },
  })
}

// ─── POST /api/dashboard/import — organizer: bulk-add members from an .xlsx ──
// Rows bypass OTP verification: this is an organizer action, not public self-registration.
export async function POST(req: NextRequest) {
  const { session, response } = await requireAuth()
  if (!session) return response!

  let form: FormData
  try { form = await req.formData() } catch {
    return NextResponse.json({ error: 'Upload a file in the "file" field.' }, { status: 400 })
  }

  const file = form.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Choose an .xlsx file to upload.' }, { status: 400 })
  }
  if (!file.name.toLowerCase().endsWith('.xlsx')) {
    return NextResponse.json({ error: 'Only .xlsx files are supported.' }, { status: 415 })
  }
  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: 'File is larger than 5 MB.' }, { status: 413 })
  }

  let parsed
  try {
    parsed = await parseMembersWorkbook(Buffer.from(await file.arrayBuffer()))
  } catch {
    return NextResponse.json({ error: 'Could not read this file. Make sure it is a valid .xlsx.' }, { status: 400 })
  }

  if (parsed.missingColumns.length > 0) {
    return NextResponse.json(
      { error: `Missing required column(s): ${parsed.missingColumns.join(', ')}` },
      { status: 422 }
    )
  }
  if (parsed.dataRowCount > MAX_IMPORT_ROWS) {
    return NextResponse.json(
      { error: `Too many rows. Import at most ${MAX_IMPORT_ROWS} at a time.` },
      { status: 422 }
    )
  }

  const created: { rowNumber: number; phoneNumber: string; name: string }[] = []
  const skipped: { rowNumber: number; phoneNumber: string; reason: string }[] = []
  const failed = [...parsed.errors]
  const seenPhones = new Set<string>()

  for (const { rowNumber, data } of parsed.rows) {
    const phoneNumber = data.phoneNumber.trim()

    if (seenPhones.has(phoneNumber)) {
      skipped.push({ rowNumber, phoneNumber, reason: 'Phone number appears more than once in this file' })
      continue
    }
    seenPhones.add(phoneNumber)

    try {
      await prisma.$transaction([
        prisma.member.create({
          data: {
            phoneNumber,
            name:               data.name,
            classBatch:         data.classBatch,
            group:              data.group || null,
            numberOfAdults:     data.numberOfAdults,
            numberOfKids:       data.numberOfKids ?? 0,
            contributionAmount: data.contributionAmount,
            email:              data.email || null,
            spouseName:         data.spouseName || null,
            dateOfBirth:        data.dateOfBirth ? new Date(data.dateOfBirth) : null,
            marriageAnniversary: data.marriageAnniversary ? new Date(data.marriageAnniversary) : null,
            profession:         data.profession || null,
            location:           data.location || null,
          },
        }),
        prisma.auditLog.create({
          data: {
            organizerId: session.user.id,
            action:      'IMPORT',
            targetPhone: phoneNumber,
            changesAfter: {
              name:               data.name,
              classBatch:         data.classBatch,
              contributionAmount: String(data.contributionAmount),
              source:             'excel-import',
            } as Prisma.InputJsonValue,
            ipAddress: null,
          },
        }),
      ])
      created.push({ rowNumber, phoneNumber, name: data.name })
    } catch (e: unknown) {
      if (e instanceof PrismaClientKnownRequestError && e.code === 'P2002') {
        skipped.push({ rowNumber, phoneNumber, reason: 'Already registered' })
      } else {
        console.error('[POST /api/dashboard/import] row', rowNumber, e)
        failed.push({ rowNumber, message: 'Could not save this row. Please try again.' })
      }
    }
  }

  failed.sort((a, b) => a.rowNumber - b.rowNumber)

  return NextResponse.json({
    totalRows: parsed.dataRowCount,
    created: created.length,
    createdRows: created,
    skipped,
    failed,
  })
}
