import { useState } from 'react'
import { totals } from '../lib/money'
import { fmtWhole } from '../utils/format'

const name = (year, month, style) => new Date(year, month, 1).toLocaleDateString('en-US', { month: style })

// Money in and out for each calendar month of a year.
export default function MonthBars({ year, transactions }) {
  const [active, setActive] = useState(null)
  const months = Array.from({ length: 12 }, (_, month) => {
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`
    return { month, ...totals(transactions.filter(t => t.date.startsWith(prefix))) }
  })
  const max = Math.max(1, ...months.flatMap(m => [m.income, m.expense]))
  const picked = active === null ? null : months[active]

  return (
    <div onPointerLeave={() => setActive(null)}>
      <h2>Month by month</h2>
      <div className="strip-head">
        <span>{picked
          ? <><b>{name(year, picked.month, 'long')}</b>: {fmtWhole(picked.income)} in, {fmtWhole(picked.expense)} out</>
          : 'Point at or tap a month for its amounts'}</span>
        <span>
          <span className="key"><span className="swatch bar-in" />In</span>
          <span className="key"><span className="swatch" />Out</span>
        </span>
      </div>
      <div className="strip" aria-hidden="true">
        {months.map(m => (
          <div key={m.month} className={m.month === active ? 'month month-active' : 'month'}
            onPointerEnter={() => setActive(m.month)} onPointerDown={() => setActive(m.month)}>
            {m.income > 0 && <span className="bar-in" style={{ height: `${(m.income / max) * 96}%` }} />}
            {m.expense > 0 && <span className="bar-out" style={{ height: `${(m.expense / max) * 96}%` }} />}
          </div>
        ))}
      </div>
      <div className="month-names" aria-hidden="true">
        {months.map(m => <span key={m.month}>{name(year, m.month, 'short')}</span>)}
      </div>
      <table className="visually-hidden">
        <thead><tr><th scope="col">Month</th><th scope="col">Money in</th><th scope="col">Money out</th></tr></thead>
        <tbody>
          {months.map(m => (
            <tr key={m.month}><th scope="row">{name(year, m.month, 'long')}</th><td>{fmtWhole(m.income)}</td><td>{fmtWhole(m.expense)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
