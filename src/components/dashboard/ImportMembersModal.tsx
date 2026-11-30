'use client'
import { useState } from 'react'

interface ImportResult {
  totalRows: number
  created: number
  createdRows: { rowNumber: number; phoneNumber: string; name: string }[]
  skipped: { rowNumber: number; phoneNumber: string; reason: string }[]
  failed: { rowNumber: number; message: string }[]
}

interface Props {
  onClose: () => void
  onImported: () => void
}

export default function ImportMembersModal({ onClose, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  async function upload() {
    if (!file) return
    setUploading(true)
    setError(null)
    setResult(null)
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await fetch('/api/dashboard/import', { method: 'POST', body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? 'Import failed. Please try again.')
        return
      }
      setResult(data as ImportResult)
      if (data.created > 0) onImported()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-gray-100 p-5">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Import members from Excel</h2>
            <p className="mt-1 text-sm text-gray-500">
              Upload an .xlsx file with one member per row. The first row must be the column headers.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close">✕</button>
        </div>

        <div className="space-y-5 p-5">
          <div className="rounded-xl bg-[#e8f5ee] p-4 text-sm text-gray-700">
            <p className="font-medium text-gray-900">Columns</p>
            <p className="mt-1">
              Name, Phone Number, Class / Batch (required) · Group, Number of Adults, Number of Kids,
              Contribution Amount, Email, Spouse Name, Date of Birth, Marriage Anniversary, Profession (optional).
            </p>
            <ul className="mt-2 list-disc space-y-0.5 pl-5">
              <li>Phone Number: 10 digits, numbers only (no spaces, letters or +91)</li>
              <li>Date of Birth and Marriage Anniversary: dd/mm/yyyy, e.g. 01/05/1980</li>
            </ul>
            <a href="/api/dashboard/import" download
              className="mt-3 inline-block font-medium text-[#155e36] underline">
              ⬇️ Download template
            </a>
          </div>

          <div className="space-y-3">
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={e => { setFile(e.target.files?.[0] ?? null); setResult(null); setError(null) }}
              className="block w-full text-sm text-gray-700 file:mr-3 file:rounded-lg file:border-0 file:bg-[#155e36] file:px-4 file:py-2 file:text-white hover:file:bg-[#0f4a2a]"
            />
            <button
              onClick={upload}
              disabled={!file || uploading}
              className="rounded-xl bg-[#155e36] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0f4a2a] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? 'Importing…' : 'Import'}
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
          )}

          {result && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-gray-100 p-3">
                  <p className="text-xs text-gray-500">Rows in file</p>
                  <p className="text-lg font-bold text-gray-900">{result.totalRows}</p>
                </div>
                <div className="rounded-xl border border-green-100 bg-green-50 p-3">
                  <p className="text-xs text-green-700">Added</p>
                  <p className="text-lg font-bold text-green-800">{result.created}</p>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50 p-3">
                  <p className="text-xs text-amber-700">Skipped / failed</p>
                  <p className="text-lg font-bold text-amber-800">{result.skipped.length + result.failed.length}</p>
                </div>
              </div>

              {result.skipped.length > 0 && (
                <div>
                  <p className="mb-1 font-medium text-gray-900">Skipped</p>
                  <ul className="max-h-40 space-y-1 overflow-y-auto text-gray-600">
                    {result.skipped.map(s => (
                      <li key={`s-${s.rowNumber}`}>Row {s.rowNumber} ({s.phoneNumber}): {s.reason}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.failed.length > 0 && (
                <div>
                  <p className="mb-1 font-medium text-red-700">Errors</p>
                  <ul className="max-h-40 space-y-1 overflow-y-auto text-red-700">
                    {result.failed.map(f => (
                      <li key={`f-${f.rowNumber}`}>Row {f.rowNumber}: {f.message}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-gray-100 p-5">
          <button onClick={onClose}
            className="rounded-xl border border-gray-200 bg-white px-5 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
