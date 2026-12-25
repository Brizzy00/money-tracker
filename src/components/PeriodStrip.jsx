import { useState } from 'react'
import { addDays, daysBetween } from '../utils/dates'
import { fmt, fmtDay, parseLocalDate } from '../utils/format'
import { sum } from '../lib/money'

// One column per day from payday to payday. Solid bars are spending, yellow
// bars are what's still due.
export default function PeriodStrip({ start, end, today, spending, due }) {
  const [active, setActive] = useState(null)

  const amounts = list => {
    const byDate = {}
    for (const t of list) (byDate[t.date] ??= []).push(t)
    return date => sum(byDate[date] ?? [])
  }
  const spentOn = amounts(spending)
  const dueOn = amounts(due)
  const count = daysBetween(start, end) + 1
  const days = Array.from({ length: count }, (_, i) => {
    const date = addDays(start, i)
    return { date, spent: spentOn(date), due: dueOn(date) }
  })
  const max = Math.max(1, ...days.map(d => d.spent + d.due))
  const totalSpent = sum(spending)
  const totalDue = sum(due)
  const todayIndex = today >= start && today <= end ? daysBetween(start, today) : -1

  const picked = days.find(d => d.date === active)
  let readout = `${fmt(totalSpent)} spent${totalDue > 0 ? `, ${fmt(totalDue)} still due` : ''}`
  if (picked) {
    const day = parseLocalDate(picked.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    const parts = [picked.spent > 0 && `${fmt(picked.spent)} spent`, picked.due > 0 && `${fmt(picked.due)} due`].filter(Boolean)
    readout = `${day}: ${parts.join(', ') || (picked.date > today ? 'nothing due' : 'nothing spent')}`
  }

  return (
    <div>
      <div className="strip-head">
        <span style={{ fontWeight: 600 }}>{readout}</span>
        <span>
          <span className="key"><span className="swatch" />Spent</span>
          {totalDue > 0 && <span className="key"><span className="swatch swatch-due" />Due</span>}
        </span>
      </div>
      {todayIndex >= 0 && (
        <div className="strip-today" aria-hidden="true">
          <b style={{ left: `clamp(1.3rem, ${((todayIndex + 0.5) / count) * 100}%, 100% - 1.3rem)` }}>Today</b>
        </div>
      )}
      <div
        className="strip" role="img" onPointerLeave={() => setActive(null)}
        aria-label={`Spending by day, ${fmtDay(start)} to ${fmtDay(end)}: ${fmt(totalSpent)} spent, ${fmt(totalDue)} due`}
      >
        {days.map((d, i) => (
          <div
            key={d.date} className={i === todayIndex ? 'day day-today' : 'day'}
            onPointerEnter={() => setActive(d.date)} onPointerDown={() => setActive(d.date)}
          >
            {d.due > 0 && <span className="day-bar day-bar-due" style={{ height: `${(d.due / max) * 94}%` }} />}
            {d.spent > 0 && <span className="day-bar" style={{ height: `${(d.spent / max) * 94}%` }} />}
          </div>
        ))}
      </div>
      <div className="strip-axis">
        <span>Payday {fmtDay(start)}</span>
        <span>Payday {fmtDay(addDays(end, 1))}</span>
      </div>
    </div>
  )
}
