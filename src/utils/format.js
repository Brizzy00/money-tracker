export { parseLocalDate } from './dates'
import { parseLocalDate } from './dates'

// Exact amount. Kobo are shown only when there are any.
export function fmt(n) {
  const digits = Number.isInteger(n) ? 0 : 2
  return new Intl.NumberFormat('en-NG', {
    style: 'currency', currency: 'NGN',
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(n).replace('-', '−')
}

// Whole naira, for places where kobo only add clutter.
export const fmtWhole = n => fmt(Math.round(n) || 0)

// "Transfer to GRACE ADA OBI, for fuel" becomes "Grace Ada Obi".
export function shortName(description) {
  const name = (description ?? '').replace(/^transfer (to|from) /i, '').split(/[,|]/)[0].trim()
  if (/[a-z]/.test(name)) return name
  return name.toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (_, before, letter) => before + letter.toUpperCase())
}

export function fmtDay(dateStr, withYear = false) {
  return parseLocalDate(dateStr).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}),
  })
}

export function byDateDesc(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1
  return (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
}
