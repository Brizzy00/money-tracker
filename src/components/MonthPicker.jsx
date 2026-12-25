import { IconButton } from './ui'
import { compareMonths, shiftMonth } from '../utils/fiscal'
import { fmtDay } from '../utils/format'

const Chevron = ({ d }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path d={d} stroke="currentColor" strokeWidth="2" />
  </svg>
)

// Steps through pay periods, or whole calendar years when `year` is set.
// Without onYear there's no choice between the two.
export default function MonthPicker({ value, max, range, onChange, year, maxYear, onYear, thisYear }) {
  const label = year ?? new Date(value.year, value.month, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  const unit = year ? 'year' : 'period'
  const step = n => year ? onYear(year + n) : onChange(shiftMonth(value, n))
  return (
    <div className="period-bar">
      <IconButton label={`Previous ${unit}`} onClick={() => step(-1)}><Chevron d="M9 2L4 7l5 5" /></IconButton>
      <strong data-testid="period">{label}</strong>
      <IconButton label={`Next ${unit}`} disabled={year ? year >= maxYear : compareMonths(value, max) >= 0} onClick={() => step(1)}><Chevron d="M5 2l5 5-5 5" /></IconButton>
      <span className="quiet">{fmtDay(range.start)} to {fmtDay(range.end)}</span>
      {onYear && (
        <div className="segments" role="group" aria-label="Length" style={{ marginLeft: 'auto', width: 160 }}>
          <button type="button" aria-pressed={!year} onClick={() => onYear(null)}>Month</button>
          <button type="button" aria-pressed={Boolean(year)} onClick={() => { if (!year) onYear(thisYear) }}>Year</button>
        </div>
      )}
    </div>
  )
}
