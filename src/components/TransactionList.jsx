import { useState } from 'react'
import { Button, Field, IconButton } from './ui'
import { periodRange, yearRange } from '../utils/fiscal'
import { byDateDesc, fmt, fmtDay, parseLocalDate } from '../utils/format'
import { accountOf, moved, totals } from '../lib/money'
import { download, toCSV } from '../lib/csv'

// Seen from one bank, a transfer either came in or went out.
export function Amount({ tx, bank }) {
  const arrived = tx.type === 'income' || (tx.type === 'transfer' && bank && tx.toAccountId === bank.id)
  const sign = arrived ? '+' : tx.type === 'expense' || bank ? '−' : ''
  return <span className={tx.type === 'income' ? 'amount is-in' : 'amount'}>{sign}{fmt(tx.amount)}</span>
}

export default function TransactionList({ allTransactions, transactions, accounts, bank, today, onEdit, onDelete, onAdd, onImport, selectedMonth, fiscalStartDay, year }) {
  const [search, setSearch] = useState('')
  const [scope, setScope] = useState('period')
  const [type, setType] = useState('all')
  const [category, setCategory] = useState('all')

  const { start, end } = year ? yearRange(year) : periodRange(selectedMonth, allTransactions, fiscalStartDay)
  const inScope = scope === 'all' ? transactions : transactions.filter(t => t.date >= start && t.date <= end)

  // A chosen category stays listed even when this period has none of it.
  const categories = [...new Set([...inScope.map(t => t.category), ...(category === 'all' ? [] : [category])])].sort()
  const query = search.trim().toLowerCase()

  const filtered = inScope.filter(t =>
    (!query || `${t.description ?? ''}\n${t.category}`.toLowerCase().includes(query))
    && (type === 'all' || t.type === type)
    && (category === 'all' || t.category === category)
  ).sort(byDateDesc)

  const { income, expense, net } = totals(filtered)
  const { movedIn, movedOut } = bank ? moved(filtered, bank.id) : { movedIn: 0, movedOut: 0 }
  const days = new Map()
  for (const t of filtered) days.set(t.date, [...(days.get(t.date) ?? []), t])

  const nameOf = id => accounts.find(a => a.id === id)?.name
  const details = tx => tx.type === 'transfer'
    ? `${nameOf(accountOf(tx))} to ${nameOf(tx.toAccountId)}`
    : accounts.length > 1 ? `${tx.category}, ${nameOf(accountOf(tx))}` : tx.category

  return (
    <div>
      <div className="filters">
        <Field type="search" aria-label="Search transactions" placeholder="Search transactions…"
          value={search} onChange={e => setSearch(e.target.value)} />
        <Field as="select" aria-label="Dates" value={scope} onChange={e => setScope(e.target.value)}>
          <option value="period">{year ? `All of ${year}` : 'This period'}</option>
          <option value="all">All time</option>
        </Field>
        <Field as="select" aria-label="Type" value={type} onChange={e => setType(e.target.value)}>
          <option value="all">All types</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
          <option value="transfer">Transfer</option>
        </Field>
        <Field as="select" aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="all">All categories</option>
          {categories.map(c => <option key={c}>{c}</option>)}
        </Field>
        <Button onClick={onImport}>Import statement</Button>
        {filtered.length > 0 && (
          <Button onClick={() => download(`\uFEFF${toCSV(filtered, accounts)}`, `transactions-${today}.csv`, 'text/csv;charset=utf-8')}>
            Export CSV
          </Button>
        )}
      </div>

      {filtered.length > 0 && (
        <dl className="facts" style={{ marginBlock: '1.75rem' }}>
          <div><dt>Money in</dt><dd className="is-in">{fmt(income)}</dd></div>
          <div><dt>Money out</dt><dd>{fmt(expense)}</dd></div>
          {bank ? (
            <>
              <div><dt>Moved in from your accounts</dt><dd>{fmt(movedIn)}</dd></div>
              <div><dt>Moved out to your accounts</dt><dd>{fmt(movedOut)}</dd></div>
            </>
          ) : (
            <div><dt>{net < 0 ? 'Overspent' : 'Left over'}</dt><dd className={net < 0 ? 'is-bad' : undefined}>{fmt(Math.abs(net))}</dd></div>
          )}
        </dl>
      )}

      {filtered.length === 0 && (
        <div style={{ paddingBlock: '2.5rem' }}>
          <p style={{ fontWeight: 600, marginBottom: 12 }}>
            {allTransactions.length === 0 ? 'No transactions yet' : inScope.length === 0 ? year ? `No transactions in ${year}` : 'No transactions in this period' : 'Nothing matches your filters'}
          </p>
          {allTransactions.length === 0 && <Button variant="primary" onClick={onAdd}>Add your first transaction</Button>}
        </div>
      )}

      {[...days].map(([date, txs]) => {
        const day = parseLocalDate(date)
        return (
          <section key={date} className="day-group">
            <h3>
              {fmtDay(date, scope === 'all')}
              <span>{day.toLocaleDateString('en-US', { weekday: 'long' })}</span>
            </h3>
            <ul className="rows">
              {txs.map(tx => (
                <li key={tx.id} className="row">
                  <div className="row-main">
                    <p className="row-name">{tx.description || tx.category}</p>
                    <p className="quiet">{details(tx)}{tx.recurringId && ', repeats'}</p>
                  </div>
                  <Amount tx={tx} bank={bank} />
                  <div style={{ display: 'flex', flexShrink: 0, marginRight: -8 }}>
                    <IconButton label={`Edit ${tx.description || tx.category}`} onClick={() => onEdit(tx)}>
                      <svg width="15" height="15" viewBox="0 0 12 12" fill="none">
                        <path d="M8.5 1.5L10.5 3.5L4 10H2V8L8.5 1.5Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                      </svg>
                    </IconButton>
                    <IconButton label={`Delete ${tx.description || tx.category}`} onClick={() => onDelete(tx)}>
                      <svg width="14" height="14" viewBox="0 0 11 11" fill="none">
                        <path d="M1 2.5h9M4 2.5V1.5h3v1M3 2.5l.5 7h4l.5-7" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </IconButton>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
