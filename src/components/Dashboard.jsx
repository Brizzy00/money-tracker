import SpendingChart from './SpendingChart'
import { Card } from './ui'
import { Amount, TypeIcon } from './TransactionList'
import { compareMonths, periodRange } from '../utils/fiscal'
import { byDateDesc, fmt, fmtDay } from '../utils/format'
import { accountBalance, safeToSpend, spendByCategory, sum, totals } from '../lib/money'
import { upcoming } from '../lib/recurring'

export default function Dashboard({ transactions, budgets, rules, accounts, today, selectedMonth, currentMonth, fiscalStartDay }) {
  const { start, end } = periodRange(selectedMonth, transactions, fiscalStartDay)
  const isCurrent = compareMonths(selectedMonth, currentMonth) === 0

  const inPeriod = transactions.filter(t => t.date >= start && t.date <= end)
  const { income, expense } = totals(inPeriod)
  const spent = spendByCategory(inPeriod)
  const topCategories = Object.entries(spent).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const recent = transactions.filter(t => t.date <= today).sort(byDateDesc).slice(0, 5)
  const balance = sum(accounts, a => accountBalance(a, transactions, today))

  const alerts = Object.entries(budgets)
    .map(([cat, limit]) => ({ cat, limit, spent: spent[cat] ?? 0 }))
    .filter(b => b.spent >= b.limit * 0.75)
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)

  const safe = isCurrent ? safeToSpend({ accounts, transactions, rules, today, periodEnd: end }) : null
  const due = isCurrent
    ? [
        ...upcoming(rules, today, end).map(({ rule, date }) => ({ ...rule, id: `${rule.id}:${date}`, date })),
        ...transactions.filter(t => t.date > today && t.date <= end),
      ].sort((a, b) => a.date.localeCompare(b.date))
    : []

  if (transactions.length === 0 && balance === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '5rem 0' }}>
        <p style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text-2)', marginBottom: 6 }}>No transactions yet</p>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-3)' }}>Add your first one, or import a bank statement from the Transactions tab.</p>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {alerts.length > 0 && (
        <Card title="Budget alerts" style={{ padding: '1rem 1.2rem' }}>
          <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {alerts.map(({ cat, limit, spent }) => (
              <li key={cat} style={{ fontSize: '0.84rem', color: spent >= limit ? 'var(--rose)' : 'var(--amber)' }}>
                {cat}: {fmt(spent)} of {fmt(limit)}{' '}
                {spent > limit ? `(over by ${fmt(sum([spent, -limit], n => n))})` : spent === limit ? '(limit reached)' : `(${Math.floor((spent / limit) * 100)}%)`}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <div className="split">
          <div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-3)' }}>Balance today</p>
            <p className="serif" style={{ fontSize: 'clamp(2rem, 6vw, 3rem)', lineHeight: 1.15, color: balance < 0 ? 'var(--rose)' : 'var(--text)' }}>
              {fmt(balance)}
            </p>
          </div>
          {safe && (
            <div data-testid="safe-to-spend">
              <p style={{ fontSize: '0.8rem', color: 'var(--text-3)' }}>
                {safe.amount < 0 ? 'Short before payday' : 'Safe to spend before payday'}
              </p>
              <p className="serif" style={{ fontSize: 'clamp(2rem, 6vw, 3rem)', lineHeight: 1.15, color: safe.amount < 0 ? 'var(--rose)' : 'var(--green)' }}>
                {fmt(Math.abs(safe.amount))}
              </p>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-2)', marginTop: 4 }}>
                {safe.amount >= 0 && `${fmt(safe.perDay)} a day until ${fmtDay(safe.payday)}. `}
                {safe.committed > 0 && `${fmt(safe.committed)} set aside for what’s due.`}
              </p>
            </div>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '1.4rem' }}>
          {[['Income', income, 'gold'], ['Expenses', expense, 'rose']].map(([label, value, name]) => (
            <div key={label} style={{ background: `var(--${name}-dim)`, border: `1px solid var(--${name}-border)`, borderRadius: 12, padding: '0.8rem 1rem', minWidth: 0 }}>
              <p style={{ fontSize: '0.78rem', color: `var(--${name})` }}>{label}</p>
              <p style={{ fontSize: 'clamp(0.88rem, 4vw, 1.1rem)', fontWeight: 600, color: `var(--${name})`, overflowWrap: 'anywhere' }}>{fmt(value)}</p>
            </div>
          ))}
        </div>
        <p style={{ fontSize: '0.78rem', color: 'var(--text-3)', marginTop: 10 }}>
          Income and expenses for {fmtDay(start)} – {fmtDay(end, true)}
        </p>
      </Card>

      {due.length > 0 && (
        <Card title="Due before payday">
          <EntryList items={due} />
        </Card>
      )}

      <SpendingChart transactions={transactions} fiscalStartDay={fiscalStartDay} currentMonth={currentMonth} />

      <div className="split">
        {topCategories.length > 0 && (
          <Card title="Top spending">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {topCategories.map(([cat, amount]) => {
                const budget = budgets[cat]
                const pct = Math.min((amount / (budget ?? expense)) * 100, 100)
                const color = !budget ? 'var(--rose)' : amount >= budget ? 'var(--red)' : amount >= budget * 0.75 ? 'var(--amber)' : 'var(--green)'
                return (
                  <div key={cat}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 6, fontSize: '0.85rem' }}>
                      <span style={{ color: 'var(--text-2)' }}>{cat}</span>
                      <span style={{ fontWeight: 600, textAlign: 'right' }}>{fmt(amount)}{budget ? ` / ${fmt(budget)}` : ''}</span>
                    </div>
                    <div style={{ height: 4, background: 'var(--surface-3)', borderRadius: 99 }}>
                      <div style={{ height: 4, borderRadius: 99, background: color, width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        )}
        {recent.length > 0 && (
          <Card title="Recent transactions">
            <EntryList items={recent} />
          </Card>
        )}
      </div>
    </div>
  )
}

function EntryList({ items }) {
  return (
    <ul style={{ listStyle: 'none' }}>
      {items.map((tx, i) => (
        <li key={tx.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0.55rem 0', borderTop: i ? '1px solid var(--border)' : 'none' }}>
          <TypeIcon type={tx.type} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontSize: '0.85rem', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tx.description || tx.category}</p>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-3)' }}>{fmtDay(tx.date)} · {tx.category}</p>
          </div>
          <Amount tx={tx} />
        </li>
      ))}
    </ul>
  )
}
