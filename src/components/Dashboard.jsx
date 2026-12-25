import { useState } from 'react'
import MonthBars from './MonthBars'
import PeriodStrip from './PeriodStrip'
import { compareMonths, periodRange, yearRange } from '../utils/fiscal'
import { byDateDesc, fmt, fmtDay, fmtWhole, shortName } from '../utils/format'
import { accountBalance, moved, safeToSpend, spendByCategory, sum, totalBalance, totals, touches } from '../lib/money'
import { upcoming } from '../lib/recurring'

const TOP = 5

// Amounts here are in whole naira. The exact ones are in Transactions.
export default function Dashboard({ allTransactions, transactions, bank, budgets, rules, accounts, today, selectedMonth, currentMonth, fiscalStartDay, year, showsBalance, onSeeAll }) {
  const { start, end } = year ? yearRange(year) : periodRange(selectedMonth, allTransactions, fiscalStartDay)
  const isCurrent = !year && compareMonths(selectedMonth, currentMonth) === 0
  const includesToday = start <= today && today <= end
  // Budgets are for a month and for every bank together.
  const budgetFor = cat => bank || year ? undefined : budgets[cat]

  const inPeriod = transactions.filter(t => t.date >= start && t.date <= end)
  const { income, expense } = totals(inPeriod)
  const balance = totalBalance(accounts, allTransactions, today)
  const recent = (isCurrent ? transactions : inPeriod).filter(t => t.date <= today).sort(byDateDesc)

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

  let headline, label, note
  if (bank) {
    const { movedIn, movedOut } = moved(inPeriod, bank.id)
    headline = accountBalance(bank, transactions, includesToday ? today : end)
    label = `in ${bank.name} ${includesToday ? 'today' : `on ${fmtDay(end, true)}`}`
    const moves = [movedIn > 0 && `${fmtWhole(movedIn)} came from`, movedOut > 0 && `${fmtWhole(movedOut)} went to`].filter(Boolean)
    if (moves.length) note = `${moves.join(' and ')} your other accounts.`
  } else if (safe) {
    headline = safe.amount
    label = safe.amount < 0 ? 'short before payday' : 'safe to spend before payday'
    note = [
      safe.amount >= 0 && `${fmtWhole(safe.perDay)} a day until ${fmtDay(safe.payday)}.`,
      safe.committed > 0 && `${fmtWhole(safe.committed)} is set aside for what’s due.`,
      !showsBalance && safe.amount !== balance && `You have ${fmtWhole(balance)} in all.`,
    ].filter(Boolean).join(' ')
  } else {
    // Money moved to savings and other banks isn't spending the app can see,
    // but it has left the accounts here.
    const untracked = sum(accounts.filter(a => a.untracked), a => { const m = moved(inPeriod, a.id); return m.movedIn - m.movedOut })
    headline = expense
    label = `spent${year ? ` in ${year}` : ''}`
    if (untracked > 0) note = `Another ${fmtWhole(untracked)} went to accounts not tracked here, such as savings.`
    if (untracked < 0) note = `${fmtWhole(-untracked)} came in from accounts not tracked here.`
  }

  return (
    <div className="dash">
      <section className="panel hero" data-testid={safe ? 'safe-to-spend' : undefined}>
        <div>
          <p className="figure" title={fmt(headline)}>{fmtWhole(safe ? Math.abs(headline) : headline)}</p>
          <p className="hero-label">{label}</p>
          {note && <p className="hero-note">{note}</p>}
        </div>
        <InOut income={income} expense={expense} />
      </section>

      <Categories key={`${start}${bank?.id}`} spent={spendByCategory(inPeriod)} total={expense} budgetFor={budgetFor} />

      <section className="panel">
        {year ? <MonthBars key={year} year={year} transactions={transactions} /> : (
          <PeriodStrip
            key={start} start={start} end={end} today={today}
            spending={inPeriod.filter(t => t.type === 'expense' && (t.date <= today || !isCurrent))}
            due={due.filter(t => t.type === 'expense')}
          />
        )}
      </section>

      <section className="panel">
        {due.length > 0 && (
          <div style={{ marginBottom: '1.25rem' }}>
            <h2>Due before payday</h2>
            <EntryList items={due} bank={bank} />
          </div>
        )}
        <div className="panel-head">
          <h2>Latest</h2>
          <button type="button" className="link" onClick={onSeeAll}>See all</button>
        </div>
        {recent.length > 0
          ? <EntryList items={recent.slice(0, due.length > 0 ? 3 : 5)} bank={bank} />
          : <p className="quiet">Nothing recorded here yet.</p>}
      </section>
    </div>
  )
}

// Two bars on one scale, so it's clear at a glance which is bigger.
function InOut({ income, expense }) {
  const max = Math.max(income, expense, 1)
  return (
    <dl className="in-out">
      {[['Money in', income, 'bar-money-in'], ['Money out', expense, '']].map(([name, amount, look]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd title={fmt(amount)}>{fmtWhole(amount)}</dd>
          <span className="in-out-track" aria-hidden="true"><span className={look} style={{ width: `${(amount / max) * 100}%` }} /></span>
        </div>
      ))}
    </dl>
  )
}

function Categories({ spent, total, budgetFor }) {
  const [all, setAll] = useState(false)
  const sorted = Object.entries(spent).sort((a, b) => b[1] - a[1])
  // The biggest, plus any budget that's nearly used up.
  const shown = all ? sorted : sorted.filter(([cat, amount], i) => i < TOP || (budgetFor(cat) && amount >= budgetFor(cat) * 0.75))
  const rest = sorted.length - shown.length
  const max = sorted[0]?.[1] ?? 1

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Where it went</h2>
        {(rest > 0 || all) && (
          <button type="button" className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${rest} more`}</button>
        )}
      </div>
      {sorted.length === 0 && <p className="quiet">Nothing spent here yet.</p>}
      <ul className="cats">
        {shown.map(([cat, amount]) => <CategoryRow key={cat} name={cat} amount={amount} share={amount / total} width={amount / max} budget={budgetFor(cat)} />)}
      </ul>
    </section>
  )
}

// A budget is mentioned only once it needs attention.
function CategoryRow({ name, amount, share, width, budget }) {
  const left = budget ? sum([budget, -amount], n => n) : 0
  const state = !budget ? '' : left < 0 ? 'over' : left === 0 ? 'full' : amount >= budget * 0.75 ? 'near' : ''
  const note = { over: `Over budget by ${fmtWhole(-left)}`, full: 'Limit reached', near: `${fmtWhole(left)} left in budget` }[state]
  const percent = Math.round(share * 100)
  return (
    <li>
      <div className="cat-text">
        <span className="cat-name">{name}</span>
        <span className="quiet">{percent < 1 ? '<1' : percent}%</span>
        <span className="amount" title={fmt(amount)}>{fmtWhole(amount)}</span>
      </div>
      <div className="cat-track" aria-hidden="true">
        <span className={state === 'over' || state === 'full' ? 'over' : undefined} style={{ width: `${width * 100}%` }} />
      </div>
      {note && <p className={state === 'near' ? 'quiet is-warn' : 'quiet is-bad'}>{note}</p>}
    </li>
  )
}

function EntryList({ items, bank }) {
  return (
    <ul className="rows">
      {items.map(tx => {
        // Seen from one bank, a transfer either came in or went out.
        const arrived = tx.type === 'income' || (tx.type === 'transfer' && tx.toAccountId === bank?.id)
        const sign = arrived ? '+' : tx.type === 'expense' || bank ? '−' : ''
        return (
          <li key={tx.id} className="row">
            <div className="row-main">
              <p className="entry-name" title={tx.description}>{shortName(tx.description) || tx.category}</p>
              <p className="quiet">{fmtDay(tx.date)}, {tx.category}</p>
            </div>
            <span className={tx.type === 'income' ? 'amount is-in' : 'amount'} title={fmt(tx.amount)}>{sign}{fmtWhole(tx.amount)}</span>
          </li>
        )
      })}
    </ul>
  )
}
