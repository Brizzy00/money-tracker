import { IconButton } from './ui'
import { compareMonths, shiftMonth } from '../utils/fiscal'
import { fmtDay } from '../utils/format'

const Chevron = ({ d }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path d={d} stroke="currentColor" strokeWidth="2" />
  </svg>
)

export default function MonthPicker({ value, max, range, onChange }) {
  const label = new Date(value.year, value.month, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  return (
    <div className="period-bar">
      <IconButton label="Previous period" onClick={() => onChange(shiftMonth(value, -1))}><Chevron d="M9 2L4 7l5 5" /></IconButton>
      <strong data-testid="period">{label}</strong>
      <IconButton label="Next period" disabled={compareMonths(value, max) >= 0} onClick={() => onChange(shiftMonth(value, 1))}><Chevron d="M5 2l5 5-5 5" /></IconButton>
      <span className="quiet">{fmtDay(range.start)} to {fmtDay(range.end)}</span>
    </div>
  )
}
