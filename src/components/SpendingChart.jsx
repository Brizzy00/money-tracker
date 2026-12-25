import { periodRange, shiftMonth } from '../utils/fiscal'
import { fmt, fmtShort } from '../utils/format'
import { totals } from '../lib/money'
import { Section } from './ui'

export default function SpendingChart({ allTransactions, transactions, showLeft, fiscalStartDay, currentMonth }) {
  const data = [0, -1, -2, -3, -4, -5].map(n => {
    const ym = shiftMonth(currentMonth, n)
    const { start, end } = periodRange(ym, allTransactions, fiscalStartDay)
    const label = new Date(ym.year, ym.month, 1).toLocaleDateString('en-US', { month: 'short' })
    return { label, ...totals(transactions.filter(t => t.date >= start && t.date <= end)) }
  }).filter(d => d.income > 0 || d.expense > 0)
  if (data.length < 2) return null

  const max = Math.max(...data.flatMap(d => [d.income, d.expense]))
  const width = value => ({ width: `${(value / max) * 100}%` })

  return (
    <Section title="Recent months">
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
