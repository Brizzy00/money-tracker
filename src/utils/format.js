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

// Rounded amount, for tight spaces such as the chart.
export function fmtShort(n) {
  const sign = n < 0 ? '−' : ''
  const abs = Math.abs(n)
  const trim = v => v.toFixed(1).replace(/\.0$/, '')
  if (abs >= 999_950) return `${sign}₦${trim(abs / 1_000_000)}M`
  if (abs >= 1_000)   return `${sign}₦${trim(abs / 1_000)}K`
  return `${sign}₦${trim(abs)}`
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
