import { periodRange, shiftMonth } from '../utils/fiscal'
import { fmt, fmtShort } from '../utils/format'
import { totals } from '../lib/money'

export default function SpendingChart({ transactions, fiscalStartDay, currentMonth }) {
  const data = [-5, -4, -3, -2, -1, 0].map(n => {
    const ym = shiftMonth(currentMonth, n)
    const { start, end } = periodRange(ym, transactions, fiscalStartDay)
    const { income, expense } = totals(transactions.filter(tx => tx.date >= start && tx.date <= end))
    const label = new Date(ym.year, ym.month, 1).toLocaleDateString('en-US', { month: 'short' })
    return { label, income, expense }
  })

  const max     = Math.max(...data.flatMap(d => [d.income, d.expense]), 1)
  const hasData = data.some(d => d.income > 0 || d.expense > 0)

  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 16,
      padding: '1.4rem',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <span style={{ fontSize: '0.68rem', fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-3)' }}>
          Last 6 Months
        </span>
        <div style={{ display: 'flex', gap: 16 }}>
          {[['var(--gold)', 'Income'], ['var(--rose)', 'Expenses']].map(([color, label]) => (
            <span key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: 'var(--text-2)' }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: color, display: 'inline-block' }} />
              {label}
            </span>
          ))}
        </div>
      </div>

      {!hasData ? (
        <div style={{ textAlign: 'center', padding: '2.5rem 0', color: 'var(--text-3)', fontSize: '0.85rem' }}>
          No data yet
        </div>
      ) : (
        <>
          {/* Bar chart */}
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 140 }}>
            {data.map(({ label, income, expense }) => (
              <div key={label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%' }}>
                {/* Bars container */}
                <div style={{ flex: 1, width: '100%', display: 'flex', alignItems: 'flex-end', gap: 2 }}>
                  {/* Income bar */}
                  <div
                    style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}
                    title={`Income: ${fmt(income)}`}
                  >
                    {income > 0 && (
                      <div style={{
                        background: 'var(--gold)',
                        borderRadius: '3px 3px 0 0',
                        height: `${(income / max) * 100}%`,
                        opacity: 0.85,
                        minHeight: 3,
                        transition: 'height 0.4s ease',
                      }} />
                    )}
                  </div>
                  {/* Expense bar */}
                  <div
                    style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}
                    title={`Expenses: ${fmt(expense)}`}
                  >
                    {expense > 0 && (
                      <div style={{
                        background: 'var(--rose)',
                        borderRadius: '3px 3px 0 0',
                        height: `${(expense / max) * 100}%`,
                        opacity: 0.8,
                        minHeight: 3,
                        transition: 'height 0.4s ease',
                      }} />
                    )}
                  </div>
                </div>
                {/* Label */}
                <span style={{ fontSize: '0.72rem', color: 'var(--text-3)', flexShrink: 0 }}>{label}</span>
              </div>
            ))}
          </div>

          {/* Summary table */}
          <div style={{
            marginTop: '1rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--border)',
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
          }}>
            {data.slice(-3).map(({ label, income, expense }) => (
              <div key={label} style={{ textAlign: 'center' }}>
                <p style={{ fontSize: '0.72rem', color: 'var(--text-3)', marginBottom: 4 }}>{label}</p>
                <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--gold)' }}>{fmtShort(income)}</p>
                <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--rose)' }}>{fmtShort(expense)}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
