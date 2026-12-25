import PeriodStrip from './PeriodStrip'
import SpendingChart from './SpendingChart'
import { Section } from './ui'
import { Amount } from './TransactionList'
import { compareMonths, periodRange, yearRange } from '../utils/fiscal'
import { byDateDesc, fmt, fmtDay } from '../utils/format'
import { accountBalance, moved, safeToSpend, spendByCategory, sum, totalBalance, totals, touches } from '../lib/money'
import { upcoming } from '../lib/recurring'

export default function Dashboard({ allTransactions, transactions, bank, budgets, rules, accounts, today, selectedMonth, currentMonth, fiscalStartDay, year }) {
  const { start, end } = year ? yearRange(year) : periodRange(selectedMonth, allTransactions, fiscalStartDay)
  const isCurrent = !year && compareMonths(selectedMonth, currentMonth) === 0
  const includesToday = start <= today && today <= end
  // Budgets are for a month and for every bank together.
  const budgetFor = cat => bank || year ? undefined : budgets[cat]

  const inPeriod = transactions.filter(t => t.date >= start && t.date <= end)
  const { income, expense } = totals(inPeriod)
  const spent = spendByCategory(inPeriod)
  const recent = (year ? inPeriod : transactions).filter(t => t.date <= today).sort(byDateDesc).slice(0, 5)
  const balance = totalBalance(accounts, allTransactions, today)
  const { movedIn, movedOut } = bank ? moved(inPeriod, bank.id) : { movedIn: 0, movedOut: 0 }
  // Money moved to savings and other banks isn't spending the app can see, but
  // it has left the accounts here, so it's shown beside what was spent.
  const untracked = !isCurrent && !bank
    ? sum(accounts.filter(a => a.untracked), a => { const m = moved(inPeriod, a.id); return m.movedIn - m.movedOut })
    : 0
  const bankBalance = bank ? accountBalance(bank, transactions, includesToday ? today : end) : 0

  // The biggest categories, plus any budget that's nearly used up.
  const sorted = Object.entries(spent).sort((a, b) => b[1] - a[1])
  const categories = sorted.filter(([cat, amount], i) => year || i < 6 || (budgetFor(cat) && amount >= budgetFor(cat) * 0.75))

  const safe = isCurrent && !bank ? safeToSpend({ accounts, transactions, rules, today, periodEnd: end }) : null
  const due = isCurrent
    ? [
        ...upcoming(bank ? rules.filter(r => touches(r, bank.id)) : rules, today, end).map(({ rule, date }) => ({ ...rule, id: `${rule.id}:${date}`, date })),
        ...transactions.filter(t => t.date > today && t.date <= end),
      ].sort((a, b) => a.date.localeCompare(b.date))
    : []

  if (allTransactions.length === 0 && balance === 0) {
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
        {bank ? (
          <>
            <p className={bankBalance < 0 ? 'figure is-bad' : 'figure'}>{fmt(bankBalance)}</p>
            <p style={{ fontSize: '1.15rem', fontWeight: 600, marginTop: 10 }}>
              in {bank.name} {includesToday ? 'today' : `on ${fmtDay(end, true)}`}
            </p>
          </>
        ) : safe ? (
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
            <p className="figure">{fmt(expense)}</p>
            <p style={{ fontSize: '1.15rem', fontWeight: 600, marginTop: 10 }}>spent{year && ` in ${year}`}</p>
            {untracked > 0 && (
              <p style={{ color: 'var(--text-2)', maxWidth: '36rem' }}>
                Another {fmt(untracked)} was moved to accounts not tracked here, such as savings. If you’ve spent it, the app can’t see on what.
              </p>
            )}
          </>
        )}
      </div>

      {year ? <SpendingChart year={year} transactions={transactions} /> : <PeriodStrip
        key={start} start={start} end={end} today={today}
        spending={inPeriod.filter(t => t.type === 'expense' && (t.date <= today || !isCurrent))}
        due={due.filter(t => t.type === 'expense')}
      />}

      <dl className="facts">
        <div><dt>Money in</dt><dd className="is-in">{fmt(income)}</dd></div>
        <div><dt>Money out</dt><dd>{fmt(expense)}</dd></div>
        {bank ? (
          <>
            <div><dt>Moved in from your accounts</dt><dd>{fmt(movedIn)}</dd></div>
            <div><dt>Moved out to your accounts</dt><dd>{fmt(movedOut)}</dd></div>
          </>
        ) : (
          <>
            {untracked < 0 && <div><dt>Moved in from accounts not tracked here</dt><dd>{fmt(-untracked)}</dd></div>}
            <div><dt>Balance today, all accounts</dt><dd className={balance < 0 ? 'is-bad' : undefined}>{fmt(balance)}</dd></div>
          </>
        )}
      </dl>

      <div className="columns">
        {categories.length > 0 && (
          <Section title="Where it went">
            <ul className="rows">
              {categories.map(([cat, amount]) => <CategoryRow key={cat} name={cat} amount={amount} budget={budgetFor(cat)} />)}
            </ul>
          </Section>
        )}
        <div className="stack">
          {due.length > 0 && <Section title="Due before payday"><EntryList items={due} bank={bank} /></Section>}
          {recent.length > 0 && <Section title="Latest"><EntryList items={recent} bank={bank} /></Section>}
        </div>
      </div>

      {!year && <SpendingChart allTransactions={allTransactions} transactions={transactions} fiscalStartDay={fiscalStartDay} currentMonth={currentMonth} />}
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

function EntryList({ items, bank }) {
  return (
    <ul className="rows">
      {items.map(tx => (
        <li key={tx.id} className="row">
          <span className="quiet" style={{ width: '3.6rem', flexShrink: 0 }}>{fmtDay(tx.date)}</span>
          <span className="row-main row-name">{tx.description || tx.category}</span>
          <Amount tx={tx} bank={bank} />
        </li>
      ))}
    </ul>
  )
}
