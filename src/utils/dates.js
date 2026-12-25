// Dates are stored as 'YYYY-MM-DD' strings in the user's local calendar.
// Strings in this format sort and compare correctly with < and >.

const pad = n => String(n).padStart(2, '0')

export function toDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// new Date('YYYY-MM-DD') is parsed as UTC, which can shift the day.
export function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isDateStr(value) {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && toDateStr(parseLocalDate(value)) === value
}

export function addDays(dateStr, n) {
  const d = parseLocalDate(dateStr)
  d.setDate(d.getDate() + n)
  return toDateStr(d)
}

// Moves by whole months, using the month's last day when the day doesn't exist
// (Jan 31 + 1 month = Feb 28 or 29).
export function addMonths(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const lastDay = new Date(y, m + n, 0).getDate()
  return toDateStr(new Date(y, m - 1 + n, Math.min(d, lastDay)))
}

export function daysBetween(from, to) {
  const utc = s => {
    const [y, m, d] = s.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((utc(to) - utc(from)) / 86_400_000)
}
