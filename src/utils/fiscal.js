import { addDays, addMonths, daysBetween } from './dates'

// A period runs from one payday to the day before the next.
//
// A payday from the 15th onwards mostly funds the following month, so a period
// starting May 25 is labelled "June". A payday before the 15th funds its own
// month, so a period starting June 5 is also labelled "June".

const pad = n => String(n).padStart(2, '0')

function nominalStart(year, month, startDay) {
  const day = Math.max(1, startDay)
  const inMonth = `${year}-${pad(month + 1)}-${pad(day)}`
  return day >= 15 ? addMonths(inMonth, -1) : inMonth
}

export function shiftMonth({ year, month }, n) {
  const d = new Date(year, month + n, 1)
  return { year: d.getFullYear(), month: d.getMonth() }
}

// The period starts when salary actually landed, or on the usual payday if none
// is recorded. The search windows of neighbouring periods never overlap, so one
// salary can't start two periods.
export function periodStart({ year, month }, transactions, startDay) {
  const nominal = nominalStart(year, month, startDay)
  const from = addDays(nominal, -10)
  const to   = addDays(nominal, 16)

  let best = null
  for (const tx of transactions) {
    if (tx.type !== 'income' || tx.category !== 'Salary') continue
    if (tx.date < from || tx.date > to) continue
    const distance = Math.abs(daysBetween(nominal, tx.date))
    if (!best || distance < best.distance || (distance === best.distance && tx.date < best.date)) {
      best = { date: tx.date, distance }
    }
  }
  return best?.date ?? nominal
}

// The end comes from the next period's start, so there are no gaps or overlaps.
export function periodRange(ym, transactions, startDay) {
  return {
    start: periodStart(ym, transactions, startDay),
    end: addDays(periodStart(shiftMonth(ym, 1), transactions, startDay), -1),
  }
}

export function periodContaining(dateStr, transactions, startDay) {
  const [y, m] = dateStr.split('-').map(Number)
  let ym = shiftMonth({ year: y, month: m - 1 }, 2)
  while (periodStart(ym, transactions, startDay) > dateStr) ym = shiftMonth(ym, -1)
  return ym
}

export function compareMonths(a, b) {
  return a.year - b.year || a.month - b.month
}

export const yearRange = year => ({ start: `${year}-01-01`, end: `${year}-12-31` })
