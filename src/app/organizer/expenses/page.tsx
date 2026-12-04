'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { formatINR } from '@/lib/format'
import type { ExpenseRow, ExpenseSummary } from '@/types/expense'

const BILL_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'

function formatDay(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
  })
}

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<ExpenseRow[]>([])
  const [summary, setSummary]   = useState<ExpenseSummary | null>(null)
  const [loading, setLoading]   = useState(true)
  const [error, setError]       = useState<string | null>(null)
  const [query, setQuery]       = useState('')
  const [category, setCategory] = useState('')
  const [toDelete, setToDelete] = useState<ExpenseRow | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const fileInput  = useRef<HTMLInputElement>(null)
  const uploadFor  = useRef<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/expenses')
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Could not load expenses.')
      setExpenses(data.expenses)
      setSummary(data.summary)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load expenses.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const categories = useMemo(
    () => Array.from(new Set(expenses.map(e => e.categoryName))).sort(),
    [expenses]
  )

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return expenses.filter(e =>
      (!category || e.categoryName === category) &&
      (!q || e.purpose.toLowerCase().includes(q) || (e.location ?? '').toLowerCase().includes(q))
    )
  }, [expenses, query, category])

  const visibleTotal = visible.reduce((s, e) => s + e.amount, 0)
  const spentPct = summary && summary.paidAmount > 0
    ? Math.min(100, Math.round((summary.totalExpenses / summary.paidAmount) * 100))
    : 0

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/expenses/${toDelete.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error ?? 'Could not delete the expense.')
      }
      setToDelete(null)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the expense.')
      setToDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  function pickBill(id: string) {
    uploadFor.current = id
    fileInput.current?.click()
  }

  async function uploadBill(file: File) {
    const id = uploadFor.current
    if (!id) return
    setUploadingId(id)
    setError(null)
    try {
      const body = new FormData()
      body.append('bill', file)
      const res = await fetch(`/api/expenses/${id}/bill`, { method: 'PUT', body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Could not upload the bill.')
      setExpenses(prev => prev.map(e => e.id === id ? { ...e, billFileName: data.fileName } : e))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not upload the bill.')
    } finally {
      setUploadingId(null)
      uploadFor.current = null
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Expenses</h1>
          <p className="text-sm text-gray-600 mt-1">
            Every expense is deducted from the paid amount collected from members.
          </p>
        </div>
        <Link
          href="/organizer/expenses/new"
          className="inline-flex items-center gap-2 rounded-xl bg-[#155e36] hover:bg-[#0d3321] text-white text-sm font-semibold px-5 min-h-[44px] transition-colors"
        >
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add Expense
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Balance summary */}
      <section aria-label="Balance summary" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-2">
          <p className="text-sm font-medium text-gray-600">Total Paid Amount</p>
          <p className="text-2xl font-bold text-gray-900">{summary ? formatINR(summary.paidAmount) : '—'}</p>
          <p className="text-xs text-gray-500">From {summary?.paidCount ?? 0} members · payment completed</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-2">
          <p className="text-sm font-medium text-gray-600">Total Expenses</p>
          <p className="text-2xl font-bold text-amber-700">{summary ? formatINR(summary.totalExpenses) : '—'}</p>
          <p className="text-xs text-gray-500">{summary?.expenseCount ?? 0} expenses recorded</p>
        </div>
        <div className="bg-[#0d3321] rounded-2xl p-5 space-y-2 text-white">
          <p className="text-sm font-medium text-green-100">Available Balance</p>
          <p className={`text-2xl font-bold ${summary && summary.balance < 0 ? 'text-red-300' : ''}`}>
            {summary ? formatINR(summary.balance) : '—'}
          </p>
          <div className="h-2 rounded-full bg-[#155e36] overflow-hidden">
            <div className="h-full bg-[#e8c97a]" style={{ width: `${spentPct}%` }} />
          </div>
          <p className="text-xs text-green-100">{spentPct}% of paid amount spent</p>
        </div>
      </section>

      {/* Expense list */}
      <section aria-label="Expense list" className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-900">All expenses</h2>
          <div className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="exp-search">Search expenses</label>
            <input
              id="exp-search"
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search purpose or location"
              className="w-56 rounded-xl border border-gray-300 px-3 min-h-[44px] text-sm focus:outline-none focus:ring-2 focus:ring-[#c9a84c]"
            />
            <label className="sr-only" htmlFor="exp-cat">Filter by category</label>
            <select
              id="exp-cat"
              value={category}
              onChange={e => setCategory(e.target.value)}
              className="rounded-xl border border-gray-300 bg-white px-3 min-h-[44px] text-sm focus:outline-none focus:ring-2 focus:ring-[#c9a84c]"
            >
              <option value="">All categories</option>
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                <th scope="col" className="px-5 py-3">Date</th>
                <th scope="col" className="px-3 py-3">Category</th>
                <th scope="col" className="px-3 py-3">Purpose</th>
                <th scope="col" className="px-3 py-3">Location</th>
                <th scope="col" className="px-3 py-3">Bill</th>
                <th scope="col" className="px-3 py-3 text-right">Amount</th>
                <th scope="col" className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {loading && expenses.length === 0 && (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-gray-500">Loading expenses…</td></tr>
              )}
              {!loading && visible.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-gray-500">
                    {expenses.length === 0
                      ? <>No expenses yet. <Link href="/organizer/expenses/new" className="text-[#155e36] font-medium underline">Add the first one</Link>.</>
                      : 'No expenses match your search.'}
                  </td>
                </tr>
              )}
              {visible.map(e => (
                <tr key={e.id} className="border-t border-gray-100 align-top">
                  <td className="px-5 py-3.5 whitespace-nowrap text-gray-700">{formatDay(e.date)}</td>
                  <td className="px-3 py-3.5">
                    <span className="inline-block whitespace-nowrap rounded-full bg-[#e8f5ee] px-2.5 py-1 text-xs font-semibold text-[#155e36]">
                      {e.categoryName}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 text-gray-900">
                    {e.purpose}
                    <p className="text-xs text-gray-500 mt-0.5">Added by {e.createdBy}</p>
                  </td>
                  <td className="px-3 py-3.5 text-gray-600">{e.location || '—'}</td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    {e.billFileName ? (
                      <a
                        href={`/api/expenses/${e.id}/bill`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#155e36] hover:underline"
                        title={e.billFileName}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" />
                        </svg>
                        View
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => pickBill(e.id)}
                        disabled={uploadingId === e.id}
                        className="text-[13px] font-medium text-amber-700 hover:underline disabled:opacity-50"
                      >
                        {uploadingId === e.id ? 'Uploading…' : 'Upload bill'}
                      </button>
                    )}
                  </td>
                  <td className="px-3 py-3.5 text-right font-semibold whitespace-nowrap text-amber-700">
                    − {formatINR(e.amount)}
                  </td>
                  <td className="px-5 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => setToDelete(e)}
                      aria-label={`Delete expense: ${e.purpose}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
                      </svg>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {expenses.length > 0 && (
          <div className="flex flex-wrap justify-between gap-3 border-t border-gray-100 bg-gray-50 px-5 py-3.5 text-sm">
            <span className="text-gray-600">Showing {visible.length} of {expenses.length} expenses</span>
            <span className="font-semibold">
              Total{visible.length !== expenses.length ? ' shown' : ' spent'}:{' '}
              <span className="text-amber-700">{formatINR(visibleTotal)}</span>
            </span>
          </div>
        )}
      </section>

      <input
        ref={fileInput}
        type="file"
        accept={BILL_ACCEPT}
        className="hidden"
        onChange={e => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) uploadBill(f)
        }}
      />

      <ConfirmDialog
        open={!!toDelete}
        title="Delete expense?"
        message={toDelete
          ? `${toDelete.purpose} (${formatINR(toDelete.amount)}) will be removed and the amount added back to the balance. This cannot be undone.`
          : ''}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
