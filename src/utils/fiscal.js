function prevDay(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d - 1)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

// Fixed-day fallback: period labelled "June" runs from startDay of May through (startDay-1) of June.
export function fiscalRange(year, month, startDay) {
  if (startDay <= 1) {
    const lastDay = new Date(year, month + 1, 0).getDate()
    return {
      start: `${year}-${String(month + 1).padStart(2, '0')}-01`,
      end:   `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    }
  }
  const prevYear  = month === 0 ? year - 1 : year
  const prevMonth = month === 0 ? 11 : month - 1
  return {
    start: `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`,
    end:   `${year}-${String(month + 1).padStart(2, '0')}-${String(startDay - 1).padStart(2, '0')}`,
  }
}

/**
 * Salary-anchored range: finds the actual Salary income transactions to
 * define period boundaries instead of a fixed calendar day.
 *
 * "June" period = date May salary landed → day before June salary lands.
 * Falls back to fiscalRange when no salary transaction is found.
 */
export function salaryAnchoredRange(year, month, transactions, fallbackStartDay) {
  const fallback = fiscalRange(year, month, fallbackStartDay)

  const isSalary = tx =>
    tx.type === 'income' && tx.category === 'Salary'

  // Opening salary: search in the last ~2 weeks of the previous calendar month
  // through the first ~10 days of this calendar month
  const prevYear  = month === 0 ? year - 1 : year
  const prevMonth = month === 0 ? 11 : month - 1
  const openFrom = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-15`
  const openTo   = `${year}-${String(month + 1).padStart(2, '0')}-10`

  const openSalary = transactions.find(tx =>
    isSalary(tx) && tx.date >= openFrom && tx.date <= openTo
  )

  const start = openSalary?.date ?? fallback.start

  // Closing salary: search in the last ~2 weeks of this calendar month
  // through the first ~10 days of next calendar month
  const nextYear  = month === 11 ? year + 1 : year
  const nextMonth = month === 11 ? 0 : month + 1
  const closeFrom = `${year}-${String(month + 1).padStart(2, '0')}-15`
  const closeTo   = `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-10`

  const closeSalary = transactions.find(tx =>
    isSalary(tx) && tx.date >= closeFrom && tx.date <= closeTo
  )

  // Period ends the day before the next salary arrives
  const end = closeSalary ? prevDay(closeSalary.date) : fallback.end

  return { start, end }
}

/**
 * Returns the current fiscal month as { year, month } using the fixed
 * startDay heuristic (used for the month picker default and isCurrent check).
 */
export function currentFiscalMonth(startDay) {
  const now = new Date()
  if (startDay > 1 && now.getDate() >= startDay) {
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1)
    return { year: next.getFullYear(), month: next.getMonth() }
  }
  return { year: now.getFullYear(), month: now.getMonth() }
}
