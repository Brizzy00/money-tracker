import SpendingChart from './SpendingChart'
import { salaryAnchoredRange } from '../utils/fiscal'
import { fmt, fmtShort, byDateDesc } from '../utils/format'

const s = {
  card: {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 16,
  },
  sectionLabel: {
    fontSize: '0.68rem',
    fontWeight: 600,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    color: 'var(--text-3)',
    marginBottom: '1rem',
  },
}

export default function Dashboard({ transactions, budgets, selectedMonth, fiscalStartDay }) {
  const { year, month } = selectedMonth
  const { start, end } = salaryAnchoredRange(year, month, transactions, fiscalStartDay)

  const thisMonth = transactions.filter(tx => tx.date >= start && tx.date <= end)

  const monthIncome   = thisMonth.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const monthExpenses = thisMonth.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const totalBalance  = transactions.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0)
    - transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0)

  const categoryTotals = thisMonth
    .filter(t => t.type === 'expense')
    .reduce((acc, t) => ({ ...acc, [t.category]: (acc[t.category] ?? 0) + t.amount }), {})
  const topCategories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]).slice(0, 5)

  const recent = transactions.filter(tx => !tx.recurring).sort(byDateDesc).slice(0, 5)

  const overBudget  = Object.entries(budgets).filter(([cat, limit]) => (categoryTotals[cat] ?? 0) > limit)
  const nearBudget  = Object.entries(budgets).filter(([cat, limit]) => {
    const pct = (categoryTotals[cat] ?? 0) / limit
    return pct >= 0.75 && pct < 1
  })

  const monthLabel = new Date(year, month, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const isPositive = totalBalance >= 0

  if (transactions.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '5rem 0', color: 'var(--text-3)' }}>
        <div style={{
          width: 64, height: 64, borderRadius: 20,
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 1.25rem',
          fontSize: '1.75rem',
        }}>₦</div>
        <p style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text-2)', marginBottom: 6 }}>No transactions yet</p>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-3)' }}>Add your first one to get started</p>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

      {/* ── Budget alerts ── */}
      {overBudget.length > 0 && (
        <div style={{
          background: 'var(--rose-dim)',
          border: '1px solid var(--rose-border)',
          borderRadius: 12,
          padding: '0.9rem 1.1rem',
        }}>
          <p style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--rose)', marginBottom: overBudget.length > 1 ? 6 : 0 }}>
            Over budget this month
          </p>
          {overBudget.map(([cat, limit]) => (
            <p key={cat} style={{ fontSize: '0.82rem', color: 'var(--rose)', opacity: 0.8, marginTop: 3 }}>
              {cat}: {fmtShort(categoryTotals[cat])} spent of {fmtShort(limit)} limit
            </p>
          ))}
        </div>
      )}

      {nearBudget.length > 0 && overBudget.length === 0 && (
        <div style={{
          background: 'rgba(251,191,36,0.08)',
          border: '1px solid rgba(251,191,36,0.22)',
          borderRadius: 12,
          padding: '0.9rem 1.1rem',
        }}>
          <p style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--amber)', marginBottom: nearBudget.length > 1 ? 6 : 0 }}>
            Approaching budget limit
          </p>
          {nearBudget.map(([cat, limit]) => (
            <p key={cat} style={{ fontSize: '0.82rem', color: 'var(--amber)', opacity: 0.8, marginTop: 3 }}>
              {cat}: {fmtShort(categoryTotals[cat])} of {fmtShort(limit)} ({Math.round((categoryTotals[cat] / limit) * 100)}%)
            </p>
          ))}
        </div>
      )}

      {/* ── Hero balance card ── */}
      <div style={{
        ...s.card,
        padding: '2rem 2rem 1.75rem',
        background: 'var(--surface)',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* Ambient glow */}
        <div style={{
          position: 'absolute', top: -60, right: -60,
          width: 220, height: 220,
          borderRadius: '50%',
          background: isPositive
            ? 'radial-gradient(circle, rgba(232,184,75,0.06) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(240,112,112,0.06) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-3)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Net Balance
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-3)' }}>{monthLabel}</span>
        </div>

        <div className="serif" style={{
          fontSize: 'clamp(2.2rem, 6vw, 3.5rem)',
          fontWeight: 400,
          color: isPositive ? 'var(--text)' : 'var(--rose)',
          lineHeight: 1.1,
          letterSpacing: '-0.02em',
          marginBottom: '1.5rem',
        }}>
          {fmt(totalBalance)}
        </div>

        {/* Income / Expense sub-cards */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <div style={{
            background: 'var(--gold-dim)',
            border: '1px solid var(--gold-border)',
            borderRadius: 12,
            padding: '0.9rem 1rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
              <div style={{
                width: 24, height: 24, borderRadius: 7,
                background: 'var(--gold-dim)',
                border: '1px solid var(--gold-border)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                  <path d="M5 8V2M2 5l3-3 3 3" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <span style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--gold)', opacity: 0.8, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                Income
              </span>
            </div>
            <p style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--gold)' }}>
              {fmtShort(monthIncome)}
            </p>
          </div>

          <div style={{
            background: 'var(--rose-dim)',
            border: '1px solid var(--rose-border)',
            borderRadius: 12,
            padding: '0.9rem 1rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
              <div style={{
                width: 24, height: 24, borderRadius: 7,
                background: 'var(--rose-dim)',
                border: '1px solid var(--rose-border)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                  <path d="M5 2v6M2 5l3 3 3-3" stroke="var(--rose)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <span style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--rose)', opacity: 0.8, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                Expenses
              </span>
            </div>
            <p style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--rose)' }}>
              {fmtShort(monthExpenses)}
            </p>
          </div>
        </div>
      </div>

      {/* ── Chart ── */}
      <SpendingChart transactions={transactions} fiscalStartDay={fiscalStartDay} />

      {/* ── Bottom row ── */}
      <div style={{ display: 'grid', gridTemplateColumns: topCategories.length > 0 && recent.length > 0 ? '1fr 1fr' : '1fr', gap: '1.25rem' }}>

        {topCategories.length > 0 && (
          <div style={{ ...s.card, padding: '1.4rem' }}>
            <p style={s.sectionLabel}>Top Spending</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {topCategories.map(([cat, amt]) => {
                const budget = budgets[cat]
                const pct = budget
                  ? Math.min((amt / budget) * 100, 100)
                  : monthExpenses > 0 ? (amt / monthExpenses) * 100 : 0
                const barColor = budget
                  ? amt > budget ? 'var(--red)' : amt / budget >= 0.75 ? 'var(--amber)' : 'var(--green)'
                  : 'var(--rose)'
                return (
                  <div key={cat}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-2)' }}>{cat}</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)' }}>
                        {fmtShort(amt)}{budget ? ` / ${fmtShort(budget)}` : ''}
                      </span>
                    </div>
                    <div style={{ height: 4, background: 'var(--surface-3)', borderRadius: 99 }}>
                      <div style={{
                        height: 4, borderRadius: 99,
                        background: barColor,
                        width: `${pct}%`,
                        transition: 'width 0.4s ease',
                      }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {recent.length > 0 && (
          <div style={{ ...s.card, padding: '1.4rem' }}>
            <p style={s.sectionLabel}>Recent Transactions</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem' }}>
              {recent.map(tx => (
                <div key={tx.id} style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '0.6rem 0',
                  borderBottom: '1px solid var(--border)',
                }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 9, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: tx.type === 'income' ? 'var(--gold-dim)' : 'var(--rose-dim)',
                    border: `1px solid ${tx.type === 'income' ? 'var(--gold-border)' : 'var(--rose-border)'}`,
                  }}>
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                      {tx.type === 'income'
                        ? <path d="M5 8V2M2 5l3-3 3 3" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        : <path d="M5 2v6M2 5l3 3 3-3" stroke="var(--rose)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      }
                    </svg>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {tx.description || tx.category}
                    </p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-3)' }}>{tx.category}</p>
                  </div>
                  <span style={{
                    fontSize: '0.85rem', fontWeight: 600, flexShrink: 0,
                    color: tx.type === 'income' ? 'var(--gold)' : 'var(--rose)',
                  }}>
                    {tx.type === 'income' ? '+' : '−'}{fmtShort(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

    </div>
  )
}
