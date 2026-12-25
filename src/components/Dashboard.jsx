import PeriodStrip from './PeriodStrip'
import SpendingChart from './SpendingChart'
import { Section } from './ui'
import { Amount } from './TransactionList'
import { compareMonths, periodRange } from '../utils/fiscal'
import { byDateDesc, fmt, fmtDay } from '../utils/format'
import { accountBalance, safeToSpend, spendByCategory, sum, totals } from '../lib/money'
import { upcoming } from '../lib/recurring'

export default function Dashboard({ transactions, budgets, rules, accounts, today, selectedMonth, currentMonth, fiscalStartDay }) {
  const { start, end } = periodRange(selectedMonth, transactions, fiscalStartDay)
  const isCurrent = compareMonths(selectedMonth, currentMonth) === 0

  const inPeriod = transactions.filter(t => t.date >= start && t.date <= end)
  const { income, expense, net } = totals(inPeriod)
  const spent = spendByCategory(inPeriod)
  const recent = transactions.filter(t => t.date <= today).sort(byDateDesc).slice(0, 5)
  const balance = sum(accounts, a => accountBalance(a, transactions, today))

  // The biggest categories, plus any budget that's nearly used up.
  const sorted = Object.entries(spent).sort((a, b) => b[1] - a[1])
  const categories = sorted.filter(([cat, amount], i) => i < 6 || (budgets[cat] && amount >= budgets[cat] * 0.75))

  const safe = isCurrent ? safeToSpend({ accounts, transactions, rules, today, periodEnd: end }) : null
  const due = isCurrent
    ? [
        ...upcoming(rules, today, end).map(({ rule, date }) => ({ ...rule, id: `${rule.id}:${date}`, date })),
        ...transactions.filter(t => t.date > today && t.date <= end),
      ].sort((a, b) => a.date.localeCompare(b.date))
    : []

  if (transactions.length === 0 && balance === 0) {
    return (
      <div style={{ maxWidth: '32rem', paddingBlock: '2rem' }}>
        <h2 style={{ fontSize: '1.8rem' }}>No transactions yet</h2>
        <p className="quiet" style={{ marginTop: 8 }}>
          Add your last salary first, so your month starts on the right day. Or import a bank statement from Transactions.
        </p>
      </div>
    )
  }

  return (
    <div className="stack">
      <div>
        {safe ? (
          <div data-testid="safe-to-spend">
            <p className={safe.amount < 0 ? 'figure is-bad' : 'figure'}>{fmt(Math.abs(safe.amount))}</p>
            <p style={{ fontSize: '1.15rem', fontWeight: 600, marginTop: 10 }}>
              {safe.amount < 0 ? 'short before payday' : 'safe to spend before payday'}
            </p>
            <p style={{ color: 'var(--text-2)', maxWidth: '36rem' }}>
              {safe.amount >= 0 && `${fmt(safe.perDay)} a day until ${fmtDay(safe.payday)}. `}
              {safe.committed > 0 && `${fmt(safe.committed)} is set aside for what’s due.`}
            </p>
          </div>
        ) : (
          <>
            <p className={net < 0 ? 'figure is-bad' : 'figure'}>{fmt(Math.abs(net))}</p>
            <p style={{ fontSize: '1.15rem', fontWeight: 600, marginTop: 10 }}>{net < 0 ? 'more spent than came in' : 'left over'}</p>
          </>
        )}
      </div>

      <PeriodStrip
        key={start} start={start} end={end} today={today}
        spending={inPeriod.filter(t => t.type === 'expense' && (t.date <= today || !isCurrent))}
        due={due.filter(t => t.type === 'expense')}
      />

      <dl className="facts">
        <div><dt>Money in</dt><dd className="is-in">{fmt(income)}</dd></div>
        <div><dt>Money out</dt><dd>{fmt(expense)}</dd></div>
        <div><dt>Balance today, all accounts</dt><dd className={balance < 0 ? 'is-bad' : undefined}>{fmt(balance)}</dd></div>
      </dl>

      <div className="columns">
        {categories.length > 0 && (
          <Section title="Where it went">
            <ul className="rows">
              {categories.map(([cat, amount]) => <CategoryRow key={cat} name={cat} amount={amount} budget={budgets[cat]} />)}
            </ul>
          </Section>
        )}
        <div className="stack">
          {due.length > 0 && <Section title="Due before payday"><EntryList items={due} /></Section>}
          {recent.length > 0 && <Section title="Latest"><EntryList items={recent} /></Section>}
        </div>
      </div>

      <SpendingChart transactions={transactions} fiscalStartDay={fiscalStartDay} currentMonth={currentMonth} />
    </div>
  )
}

function CategoryRow({ name, amount, budget }) {
  const left = budget ? sum([budget, -amount], n => n) : 0
  const state = !budget ? '' : left < 0 ? 'over' : left === 0 ? 'full' : amount >= budget * 0.75 ? 'near' : ''
  const note = { over: `Over by ${fmt(-left)}`, full: 'Limit reached' }[state] ?? `${fmt(left)} left of ${fmt(budget ?? 0)}`
  return (
    <li className="row">
      <div className="row-main">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <span className="row-name">{name}</span>
          <span className="amount">{fmt(amount)}</span>
        </div>
        {budget && (
          <>
            <div className="meter" aria-hidden="true">
              <span className={state === 'near' ? 'near' : state ? 'over' : undefined} style={{ width: `${Math.min(100, (amount / budget) * 100)}%` }} />
            </div>
            <p className={state === 'near' ? 'quiet is-warn' : state ? 'quiet is-bad' : 'quiet'} style={{ marginTop: 4 }}>{note}</p>
          </>
        )}
      </div>
    </li>
  )
}

function EntryList({ items }) {
  return (
    <ul className="rows">
      {items.map(tx => (
        <li key={tx.id} className="row">
          <span className="quiet" style={{ width: '3.6rem', flexShrink: 0 }}>{fmtDay(tx.date)}</span>
          <span className="row-main row-name">{tx.description || tx.category}</span>
          <Amount tx={tx} />
        </li>
      ))}
    </ul>
  )
}
