import { periodRange, shiftMonth } from '../utils/fiscal'
import { fmt, fmtShort } from '../utils/format'
import { totals } from '../lib/money'
import { Section } from './ui'

// The last six pay periods, or the calendar months of `year`.
export default function SpendingChart({ allTransactions, transactions, showLeft, fiscalStartDay, currentMonth, year }) {
  const months = year
    ? Array.from({ length: 12 }, (_, month) => ({ year, month }))
    : [0, -1, -2, -3, -4, -5].map(n => shiftMonth(currentMonth, n))
  const data = months.map(ym => {
    const label = new Date(ym.year, ym.month, 1).toLocaleDateString('en-US', { month: 'short' })
    const prefix = `${ym.year}-${String(ym.month + 1).padStart(2, '0')}`
    const { start, end } = year ? { start: `${prefix}-01`, end: `${prefix}-31` } : periodRange(ym, allTransactions, fiscalStartDay)
    return { label, ...totals(transactions.filter(t => t.date >= start && t.date <= end)) }
  }).filter(d => d.income > 0 || d.expense > 0)
  if (data.length < (year ? 1 : 2)) return null

  const max = Math.max(...data.flatMap(d => [d.income, d.expense]))
  const width = value => ({ width: `${(value / max) * 100}%` })

  return (
    <Section title={year ? 'Month by month' : 'Recent months'} note={year ? 'Calendar months, from the 1st.' : undefined}>
      <table className="compare">
        <thead>
          <tr>
            <th scope="col"><span className="visually-hidden">Month</span></th>
            <th aria-hidden="true" />
            <th scope="col"><span className="key"><span className="swatch bar-in" />In</span></th>
            <th scope="col"><span className="key"><span className="swatch" />Out</span></th>
            {showLeft && <th scope="col">Left over</th>}
          </tr>
        </thead>
        <tbody>
          {data.map(({ label, income, expense, net }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td className="bars" aria-hidden="true">
                <span className="bar-in" style={width(income)} />
                <span className="bar-out" style={width(expense)} />
              </td>
              <td title={fmt(income)}>{fmtShort(income)}</td>
              <td title={fmt(expense)}>{fmtShort(expense)}</td>
              {showLeft && <td title={fmt(net)} className={net < 0 ? 'is-bad' : undefined} style={{ fontWeight: 600 }}>{fmtShort(net)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  )
}
