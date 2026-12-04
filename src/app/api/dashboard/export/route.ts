import type { NextRequest } from 'next/server'
import { exportMembersCsv } from '@/lib/memberExport'

// ─── GET — organizer: download members as CSV (same filters/sort as the list) ─
export async function GET(req: NextRequest) {
  return exportMembersCsv(req)
}
