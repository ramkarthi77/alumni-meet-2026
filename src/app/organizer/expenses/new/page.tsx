'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { formatINR } from '@/lib/format'
import type { ExpenseCategory, ExpenseSummary } from '@/types/expense'

const NEW_CATEGORY = '__new'
const MAX_BILL_BYTES = 4 * 1024 * 1024
const BILL_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'

type Errors = Partial<Record<'categoryId' | 'amount' | 'date' | 'purpose' | 'location' | 'bill' | 'newCategory', string>>

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const field = (err?: string) =>
  `w-full rounded-xl border px-3 min-h-[46px] text-sm bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#c9a84c] focus:border-transparent ${
    err ? 'border-red-500 bg-red-50' : 'border-gray-300 hover:border-gray-400'
  }`

export default function NewExpensePage() {
  const router = useRouter()

  const [categories, setCategories] = useState<ExpenseCategory[]>([])
  const [summary, setSummary]       = useState<ExpenseSummary | null>(null)
  const [loadError, setLoadError]   = useState<string | null>(null)

  const [categoryId, setCategoryId] = useState('')
  const [showNew, setShowNew]       = useState(false)
  const [newName, setNewName]       = useState('')
  const [addingCat, setAddingCat]   = useState(false)
  const [addedMsg, setAddedMsg]     = useState<string | null>(null)

  const [amount, setAmount]     = useState('')
  const [date, setDate]         = useState(today)
  const [location, setLocation] = useState('')
  const [purpose, setPurpose]   = useState('')
  const [bill, setBill]         = useState<File | null>(null)

  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    Promise.all([
      fetch('/api/expenses/categories').then(r => r.json().then(d => ({ ok: r.ok, d }))),
      fetch('/api/expenses').then(r => r.json().then(d => ({ ok: r.ok, d }))),
    ]).then(([cats, exp]) => {
      if (!cats.ok || !exp.ok) throw new Error(cats.d.error ?? exp.d.error)
      setCategories(cats.d.categories)
      setSummary(exp.d.summary)
    }).catch(() => setLoadError('Could not load categories and balance. Please refresh.'))
  }, [])

  const amt       = Number(amount) || 0
  const available = summary?.balance ?? 0
  const after     = available - amt
  const over      = !!summary && amt > available
  const spentPct  = summary && summary.paidAmount > 0
    ? Math.min(100, Math.round(((summary.totalExpenses + amt) / summary.paidAmount) * 100))
    : 0

  function onCategoryChange(v: string) {
    setAddedMsg(null)
    setErrors(e => ({ ...e, categoryId: undefined }))
    if (v === NEW_CATEGORY) {
      setShowNew(true)
      setNewName('')
    } else {
      setShowNew(false)
      setCategoryId(v)
    }
  }

  async function addCategory() {
    const name = newName.trim()
    if (!name) { setErrors(e => ({ ...e, newCategory: 'Type a category name' })); return }
    setAddingCat(true)
    setErrors(e => ({ ...e, newCategory: undefined }))
    try {
      const res = await fetch('/api/expenses/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Could not add the category.')
      const cat: ExpenseCategory = data.category
      setCategories(prev => prev.some(c => c.id === cat.id)
        ? prev
        : [...prev, cat].sort((a, b) => a.name.localeCompare(b.name)))
      setCategoryId(cat.id)
      setShowNew(false)
      setNewName('')
      setAddedMsg(data.existed
        ? `“${cat.name}” was already in the list — selected it.`
        : `“${cat.name}” added to the list and selected.`)
    } catch (e) {
      setErrors(er => ({ ...er, newCategory: e instanceof Error ? e.message : 'Could not add the category.' }))
    } finally {
      setAddingCat(false)
    }
  }

  function onBillChange(file: File | undefined) {
    setErrors(e => ({ ...e, bill: undefined }))
    if (!file) return
    if (!BILL_ACCEPT.split(',').includes(file.type)) {
      setErrors(e => ({ ...e, bill: 'Bill must be a JPG, PNG, WebP or PDF file.' }))
      return
    }
    if (file.size > MAX_BILL_BYTES) {
      setErrors(e => ({ ...e, bill: 'Bill is larger than 4 MB. Try a smaller photo.' }))
      return
    }
    setBill(file)
  }

  function validate(): Errors {
    const e: Errors = {}
    if (!categoryId || showNew) e.categoryId = 'Select a category'
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || amt <= 0) e.amount = 'Enter an amount like 1500 or 1500.50'
    else if (over) e.amount = `This is more than the available balance of ${formatINR(available)}.`
    if (!date) e.date = 'Pick a date'
    if (!purpose.trim()) e.purpose = 'Purpose is required'
    return e
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    setFormError(null)
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return

    setSaving(true)
    try {
      const body = new FormData()
      body.append('categoryId', categoryId)
      body.append('amount', amount)
      body.append('date', date)
      body.append('purpose', purpose)
      body.append('location', location)
      if (bill) body.append('bill', bill)

      const res = await fetch('/api/expenses', { method: 'POST', body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const issues = (data.issues ?? {}) as Record<string, string[]>
        setErrors(Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, v[0]])))
        setFormError(data.error ?? 'Could not save the expense.')
        return
      }
      router.push('/organizer/expenses')
    } catch {
      setFormError('Network error. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/organizer/expenses" className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-[#155e36] hover:text-[#0d3321]">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          Back to expenses
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">Add Expense</h1>
        <p className="text-sm text-gray-600 mt-1">The amount is deducted from the available balance when you save.</p>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>
      )}

      <div className="flex flex-wrap items-start gap-6">
        <form
          onSubmit={submit}
          noValidate
          className="flex-[999_1_560px] min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sm:p-7 space-y-5"
        >
          {formError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
          )}

          {/* Category */}
          <div className="space-y-1.5">
            <label htmlFor="exp-category" className="block text-sm font-medium text-gray-700">
              Expense category <span className="text-red-600">*</span>
            </label>
            <select
              id="exp-category"
              value={showNew ? NEW_CATEGORY : categoryId}
              onChange={e => onCategoryChange(e.target.value)}
              aria-invalid={!!errors.categoryId}
              className={field(errors.categoryId)}
            >
              <option value="">Select a category</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value={NEW_CATEGORY}>+ Add new category…</option>
            </select>
            {errors.categoryId && !showNew && <p className="text-xs text-red-600">{errors.categoryId}</p>}

            {showNew && (
              <div className="mt-2 space-y-2 rounded-xl border border-dashed border-[#c9a84c] bg-[#fdfaf0] p-4">
                <label htmlFor="exp-newcat" className="block text-[13px] font-semibold text-gray-700">New category name</label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="exp-newcat"
                    type="text"
                    value={newName}
                    autoFocus
                    maxLength={60}
                    onChange={e => setNewName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCategory() } }}
                    placeholder="e.g. Transport"
                    className={`flex-[1_1_200px] ${field(errors.newCategory)}`}
                  />
                  <button type="button" onClick={addCategory} disabled={addingCat}
                    className="rounded-xl bg-[#155e36] hover:bg-[#0d3321] px-5 min-h-[44px] text-sm font-semibold text-white disabled:opacity-50">
                    {addingCat ? 'Adding…' : 'Add'}
                  </button>
                  <button type="button" onClick={() => { setShowNew(false); setNewName(''); setErrors(e => ({ ...e, newCategory: undefined })) }}
                    className="rounded-xl px-4 min-h-[44px] text-sm font-medium text-gray-700 hover:bg-gray-100">
                    Cancel
                  </button>
                </div>
                {errors.newCategory
                  ? <p className="text-xs text-red-600">{errors.newCategory}</p>
                  : <p className="text-xs text-gray-600">Saved to the list so other organizers can pick it next time.</p>}
              </div>
            )}
            {addedMsg && <p className="text-xs font-medium text-[#155e36]">{addedMsg}</p>}
          </div>

          {/* Amount */}
          <div className="space-y-1.5">
            <label htmlFor="exp-amount" className="block text-sm font-medium text-gray-700">
              Amount <span className="text-red-600">*</span>
            </label>
            <div className={`flex items-stretch overflow-hidden rounded-xl border bg-white focus-within:ring-2 focus-within:ring-[#c9a84c] ${
              errors.amount || over ? 'border-red-500' : 'border-gray-300'}`}>
              <span aria-hidden="true" className="flex items-center border-r border-gray-200 bg-gray-50 px-3 text-base font-semibold text-gray-600">₹</span>
              <input
                id="exp-amount"
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={e => {
                  setAmount(e.target.value.replace(/[^0-9.]/g, ''))
                  setErrors(er => ({ ...er, amount: undefined }))
                }}
                placeholder="0"
                aria-invalid={!!errors.amount || over}
                className="min-h-[52px] min-w-0 flex-1 border-0 bg-transparent px-3 text-xl font-semibold text-gray-900 focus:outline-none"
              />
            </div>
            {errors.amount
              ? <p className="text-xs font-medium text-red-600">{errors.amount}</p>
              : over
                ? <p className="text-xs font-medium text-red-600">This is more than the available balance of {formatINR(available)}.</p>
                : <p className="text-xs text-gray-600">Available balance: {summary ? formatINR(available) : '…'}</p>}
          </div>

          {/* Date + Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="exp-date" className="block text-sm font-medium text-gray-700">
                Date <span className="text-red-600">*</span>
              </label>
              <input id="exp-date" type="date" value={date} max={today()}
                onChange={e => { setDate(e.target.value); setErrors(er => ({ ...er, date: undefined })) }}
                className={field(errors.date)} />
              {errors.date && <p className="text-xs text-red-600">{errors.date}</p>}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="exp-location" className="block text-sm font-medium text-gray-700">Location</label>
              <input id="exp-location" type="text" value={location} maxLength={200}
                onChange={e => setLocation(e.target.value)}
                placeholder="Shop, vendor or place"
                className={field(errors.location)} />
              {errors.location && <p className="text-xs text-red-600">{errors.location}</p>}
            </div>
          </div>

          {/* Purpose */}
          <div className="space-y-1.5">
            <label htmlFor="exp-purpose" className="block text-sm font-medium text-gray-700">
              Purpose <span className="text-red-600">*</span>
            </label>
            <textarea id="exp-purpose" rows={3} value={purpose} maxLength={500}
              onChange={e => { setPurpose(e.target.value); setErrors(er => ({ ...er, purpose: undefined })) }}
              placeholder="What was this expense for?"
              className={`${field(errors.purpose)} py-3 resize-y`} />
            {errors.purpose && <p className="text-xs text-red-600">{errors.purpose}</p>}
          </div>

          {/* Bill */}
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-gray-700">Bill / receipt</span>
            {!bill ? (
              <label htmlFor="exp-bill"
                className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-7 text-center focus-within:ring-2 focus-within:ring-[#c9a84c] ${
                  errors.bill ? 'border-red-400 bg-red-50' : 'border-[#cfd8d2] bg-gray-50 hover:bg-[#f2faf5]'}`}>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e8f5ee] text-[#155e36]">
                  <svg className="w-[22px] h-[22px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5" /><path d="M12 3v12" />
                  </svg>
                </span>
                <span className="text-sm font-semibold text-[#155e36]">Upload bill or take a photo</span>
                <span className="text-xs text-gray-600">JPG, PNG, WebP or PDF · up to 4 MB</span>
                <input id="exp-bill" type="file" accept={BILL_ACCEPT} className="sr-only"
                  onChange={e => { onBillChange(e.target.files?.[0]); e.target.value = '' }} />
              </label>
            ) : (
              <div className="flex items-center gap-3 rounded-xl border border-[#cfe6d8] bg-[#f2faf5] px-3.5 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#155e36] text-white">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-gray-900">{bill.name}</p>
                  <p className="text-xs text-[#155e36]">{(bill.size / 1024).toFixed(0)} KB · ready to upload</p>
                </div>
                <button type="button" onClick={() => setBill(null)} aria-label="Remove bill"
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-600 hover:bg-white">
                  <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" /></svg>
                </button>
              </div>
            )}
            {errors.bill && <p className="text-xs text-red-600">{errors.bill}</p>}
          </div>

          <div className="flex flex-wrap justify-end gap-2.5 border-t border-gray-100 pt-5">
            <Link href="/organizer/expenses"
              className="inline-flex min-h-[46px] items-center rounded-xl border border-[#155e36] px-5 text-sm font-semibold text-[#155e36] hover:bg-gray-50">
              Cancel
            </Link>
            <button type="submit" disabled={saving || !summary}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#155e36] hover:bg-[#0d3321] px-6 text-sm font-semibold text-white disabled:opacity-50">
              <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6L9 17l-5-5" /></svg>
              {saving ? 'Saving…' : 'Save expense'}
            </button>
          </div>
        </form>

        {/* Balance preview */}
        <aside aria-label="Balance preview" className="flex-[1_1_300px] min-w-0 space-y-4">
          <div className="space-y-3.5 rounded-2xl bg-[#0d3321] p-5 text-white">
            <p className="text-[13px] font-semibold uppercase tracking-wider text-[#e8c97a]">Balance preview</p>
            <Row label="Total paid amount" value={summary ? formatINR(summary.paidAmount) : '…'} muted />
            <Row label="Spent so far" value={summary ? `− ${formatINR(summary.totalExpenses)}` : '…'} muted />
            <Row label="Available now" value={summary ? formatINR(available) : '…'} bold />
            <Row label="This expense" value={`− ${formatINR(amt)}`} gold />
            <div className="h-px bg-[#1f5a3a]" />
            <div>
              <p className="text-[13px] text-green-100">Balance after saving</p>
              <p className={`text-3xl font-bold ${over ? 'text-red-300' : 'text-white'}`}>
                {summary ? formatINR(after) : '…'}
              </p>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[#155e36]">
              <div className="h-full bg-[#e8c97a] transition-all" style={{ width: `${spentPct}%` }} />
            </div>
            <p className="text-xs text-green-100">{spentPct}% of paid amount spent after this</p>
          </div>
          <div className="space-y-2 rounded-2xl border border-gray-100 bg-white p-4 text-[13px] text-gray-600 shadow-sm">
            <p className="font-semibold text-gray-900">Tips</p>
            <p>Not in the list? Pick “+ Add new category…” at the bottom of the dropdown.</p>
            <p>You can save now and add the bill later from the expense list.</p>
          </div>
        </aside>
      </div>
    </div>
  )
}

function Row({ label, value, muted, bold, gold }: { label: string; value: string; muted?: boolean; bold?: boolean; gold?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 text-sm ${
      gold ? 'font-semibold text-[#e8c97a]' : bold ? 'font-semibold text-white' : muted ? 'text-green-100' : ''}`}>
      <span>{label}</span><span>{value}</span>
    </div>
  )
}
