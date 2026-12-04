export interface ExpenseCategory {
  id: string
  name: string
}

export interface ExpenseSummary {
  paidAmount: number
  paidCount: number
  totalExpenses: number
  expenseCount: number
  balance: number
}

export interface ExpenseRow {
  id: string
  categoryId: string
  categoryName: string
  amount: number
  date: string // YYYY-MM-DD
  purpose: string
  location: string | null
  billFileName: string | null
  createdBy: string
  createdAt: string
}
