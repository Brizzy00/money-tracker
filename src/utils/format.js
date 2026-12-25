export function fmt(n) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n)
}

export function fmtShort(n) {
  const sign = n < 0 ? '−' : ''
  const abs = Math.abs(n)
  if (abs >= 1_000_000) { const v = (abs / 1_000_000).toFixed(1); return `${sign}₦${v.endsWith('.0') ? v.slice(0, -2) : v}M` }
  if (abs >= 1_000)     { const v = (abs / 1_000).toFixed(1);     return `${sign}₦${v.endsWith('.0') ? v.slice(0, -2) : v}K` }
  return `${sign}₦${abs}`
}

// Parse 'YYYY-MM-DD' in local time — new Date(str) treats it as UTC,
// which shifts the weekday label in negative-offset timezones.
export function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function byDateDesc(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1
  return (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
}
