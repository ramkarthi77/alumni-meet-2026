import ExcelJS from 'exceljs'
import { registerSchema, type RegisterInput } from '@/lib/validation'

/** Columns in the import template, in order. Header text is matched loosely (case, spaces and punctuation ignored). */
export const IMPORT_COLUMNS = [
  { field: 'name',                header: 'Name' },
  { field: 'phoneNumber',         header: 'Phone Number (10 digits)' },
  { field: 'classBatch',          header: 'Class / Batch' },
  { field: 'group',               header: 'Group' },
  { field: 'location',            header: 'Location' },
  { field: 'numberOfAdults',      header: 'Number of Adults' },
  { field: 'numberOfKids',        header: 'Number of Kids' },
  { field: 'contributionAmount',  header: 'Contribution Amount' },
  { field: 'email',               header: 'Email' },
  { field: 'spouseName',          header: 'Spouse Name' },
  { field: 'dateOfBirth',         header: 'Date of Birth (dd/mm/yyyy)' },
  { field: 'marriageAnniversary', header: 'Marriage Anniversary (dd/mm/yyyy)' },
  { field: 'profession',          header: 'Profession' },
] as const

type Field = (typeof IMPORT_COLUMNS)[number]['field']

// Columns that must be present in the file. Others may be left out entirely.
const REQUIRED_FIELDS: Field[] = ['name', 'phoneNumber', 'classBatch']

export const MAX_IMPORT_ROWS = 1000

export interface ImportRow {
  rowNumber: number
  data: RegisterInput
}

export interface ImportRowError {
  rowNumber: number
  message: string
}

export interface ParsedWorkbook {
  rows: ImportRow[]
  errors: ImportRowError[]
  missingColumns: string[]
  dataRowCount: number
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Remove spaces and invisible characters that often come along when copying from Excel or email. */
const clean = (s: string) => s.replace(/[ ​-‍﻿]/g, ' ').trim()

/** Turn any ExcelJS cell value into plain text (or a Date). */
function cellValue(v: ExcelJS.CellValue): string | Date {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return v
  if (typeof v === 'object') {
    // Formula cells keep their value in `result`; hyperlinks keep it in `text`, which may itself be rich text.
    if ('result' in v) return cellValue(v.result as ExcelJS.CellValue)
    if ('richText' in v) return clean(v.richText.map(t => t.text).join(''))
    if ('text' in v) return cellValue(v.text as ExcelJS.CellValue)
    return ''
  }
  return clean(String(v))
}

function asText(v: string | Date): string {
  return v instanceof Date ? '' : v
}

/** Numeric cell: blank → fallback; otherwise NaN is kept so schema validation reports it. */
function asNumber(v: string | Date, fallback: number): number {
  if (v instanceof Date) return NaN
  if (v === '') return fallback
  return Number(v.replace(/,/g, ''))
}

/** Phone cell: numbers only, exactly 10 digits (Indian mobile). No spaces, dashes, letters or +91. */
export function cleanPhone(raw: string): string {
  const value = raw.trim()
  if (value === '') return ''
  if (!/^\d+$/.test(value)) {
    throw new Error('Phone number must contain numbers only (no spaces, letters or +91)')
  }
  if (value.length !== 10) {
    throw new Error(`Phone number must be 10 digits (got ${value.length})`)
  }
  return value
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/**
 * Date cell in dd/mm/yyyy. Excel date cells are accepted too.
 * Returns YYYY-MM-DD, or '' when blank. Throws for anything else.
 */
export function asDate(v: string | Date): string {
  if (v instanceof Date) {
    return `${v.getUTCFullYear()}-${pad2(v.getUTCMonth() + 1)}-${pad2(v.getUTCDate())}`
  }
  if (v === '') return ''
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v)
  if (!m) throw new Error(`Date must be in dd/mm/yyyy format (got "${v}")`)
  const day = Number(m[1]), month = Number(m[2]), year = Number(m[3])
  const check = new Date(Date.UTC(year, month - 1, day))
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error(`"${v}" is not a real date`)
  }
  return `${m[3]}-${m[2]}-${m[1]}`
}

export async function parseMembersWorkbook(buffer: Buffer): Promise<ParsedWorkbook> {
  const workbook = new ExcelJS.Workbook()
  // ExcelJS typings expect Node's Buffer; cast keeps the call simple.
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer)
  const sheet = workbook.worksheets[0]
  if (!sheet) throw new Error('The workbook has no sheets.')

  // Map each import field to its column index using the header row.
  const headerRow = sheet.getRow(1)
  const columnOf = new Map<Field, number>()
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    // Ignore hints in brackets, e.g. "Phone Number (10 digits)" matches "Phone Number".
    const h = norm(String(cellValue(cell.value)).replace(/\(.*?\)/g, ''))
    for (const col of IMPORT_COLUMNS) {
      if (h === norm(col.field) || h === norm(col.header)) columnOf.set(col.field, colNumber)
    }
  })
  const missingColumns = REQUIRED_FIELDS.filter(f => !columnOf.has(f)).map(
    f => IMPORT_COLUMNS.find(c => c.field === f)!.header
  )

  const rows: ImportRow[] = []
  const errors: ImportRowError[] = []
  let dataRowCount = 0

  if (missingColumns.length > 0) {
    return { rows, errors, missingColumns, dataRowCount }
  }

  const get = (row: ExcelJS.Row, field: Field): string | Date => {
    const col = columnOf.get(field)
    return col ? cellValue(row.getCell(col).value) : ''
  }

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return
    // Skip completely blank rows.
    const anyValue = IMPORT_COLUMNS.some(c => asText(get(row, c.field)) !== '' || get(row, c.field) instanceof Date)
    if (!anyValue) return
    dataRowCount++

    try {
      const candidate = {
        name:                asText(get(row, 'name')),
        phoneNumber:         cleanPhone(asText(get(row, 'phoneNumber'))),
        classBatch:          asText(get(row, 'classBatch')),
        group:               asText(get(row, 'group')) || undefined,
        location:            asText(get(row, 'location')),
        numberOfAdults:      asNumber(get(row, 'numberOfAdults'), 1),
        numberOfKids:        asNumber(get(row, 'numberOfKids'), 0),
        contributionAmount:  asNumber(get(row, 'contributionAmount'), 0),
        email:               asText(get(row, 'email')),
        spouseName:          asText(get(row, 'spouseName')),
        dateOfBirth:         asDate(get(row, 'dateOfBirth')),
        marriageAnniversary: asDate(get(row, 'marriageAnniversary')),
        profession:          asText(get(row, 'profession')),
      }

      const parsed = registerSchema.safeParse(candidate)
      if (!parsed.success) {
        const issue = parsed.error.issues[0]
        const field = issue.path.join('.')
        // Show the value that was read, so hidden characters or wrong columns are visible.
        const shown = field === 'email' && candidate.email ? ` (read as "${candidate.email}")` : ''
        errors.push({ rowNumber, message: field ? `${field}: ${issue.message}${shown}` : issue.message })
        return
      }
      rows.push({ rowNumber, data: parsed.data })
    } catch (e) {
      errors.push({ rowNumber, message: e instanceof Error ? e.message : 'Invalid row' })
    }
  })

  return { rows, errors, missingColumns, dataRowCount }
}

/** Blank template with the header row only. */
export async function buildImportTemplate(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Members')
  sheet.columns = IMPORT_COLUMNS.map(c => ({
    header: c.header,
    key: c.field,
    width: Math.max(14, c.header.length + 4),
  }))
  sheet.getRow(1).font = { bold: true }

  // Keep phone numbers as text so leading zeros survive, and show dates as dd/mm/yyyy.
  const phoneCol = IMPORT_COLUMNS.findIndex(c => c.field === 'phoneNumber') + 1
  sheet.getColumn(phoneCol).numFmt = '@'
  for (const field of ['dateOfBirth', 'marriageAnniversary'] as const) {
    sheet.getColumn(IMPORT_COLUMNS.findIndex(c => c.field === field) + 1).numFmt = 'dd/mm/yyyy'
  }
  const out = await workbook.xlsx.writeBuffer()
  return Buffer.from(out as ArrayBuffer)
}
