import { useState } from 'react'
import { Button, Field, IconButton } from './ui'
import { periodRange } from '../utils/fiscal'
import { byDateDesc, fmt, parseLocalDate } from '../utils/format'
import { accountOf, sum, totals } from '../lib/money'
import { download, toCSV } from '../lib/csv'

const LOOK = {
  income:   { name: 'gold',   sign: '+', path: 'M5 8V2M2 5l3-3 3 3' },
  expense:  { name: 'rose',   sign: '−', path: 'M5 2v6M2 5l3 3 3-3' },
  transfer: { name: 'violet', sign: '',  path: 'M2 5h6M5.5 2.5L8 5 5.5 7.5' },
}

export function TypeIcon({ type }) {
  const { name, path } = LOOK[type]
  return (
    <span aria-hidden="true" style={{
      width: 34, height: 34, borderRadius: 10, flexShrink: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: `var(--${name}-dim)`, border: `1px solid var(--${name}-border)`,
    }}>
      <svg width="11" height="11" viewBox="0 0 10 10" fill="none">
        <path d={path} stroke={`var(--${name})`} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

export function Amount({ tx }) {
  const { name, sign } = LOOK[tx.type]
  return <span style={{ fontSize: '0.88rem', fontWeight: 600, flexShrink: 0, color: `var(--${name})` }}>{sign}{fmt(tx.amount)}</span>
}

export default function TransactionList({ transactions, accounts, today, onEdit, onDelete, onAdd, onImport, selectedMonth, fiscalStartDay }) {
  const [search, setSearch] = useState('')
  const [scope, setScope] = useState('period')
  const [type, setType] = useState('all')
  const [category, setCategory] = useState('all')
  const [account, setAccount] = useState('all')

  const { start, end } = periodRange(selectedMonth, transactions, fiscalStartDay)
  const inScope = scope === 'all' ? transactions : transactions.filter(t => t.date >= start && t.date <= end)

  // A chosen category stays listed even when this period has none of it.
  const categories = [...new Set([...inScope.map(t => t.category), ...(category === 'all' ? [] : [category])])].sort()
  const query = search.trim().toLowerCase()

  const filtered = inScope.filter(t =>
    (!query || `${t.description ?? ''}\n${t.category}`.toLowerCase().includes(query))
    && (type === 'all' || t.type === type)
    && (category === 'all' || t.category === category)
    && (account === 'all' || accountOf(t) === account || t.toAccountId === account)
  ).sort(byDateDesc)

  const { income, expense, net } = totals(filtered)
  const days = new Map()
  for (const t of filtered) days.set(t.date, [...(days.get(t.date) ?? []), t])

  const nameOf = id => accounts.find(a => a.id === id)?.name
  const details = tx => tx.type === 'transfer'
    ? `${nameOf(accountOf(tx))} → ${nameOf(tx.toAccountId)}`
    : accounts.length > 1 ? `${tx.category} · ${nameOf(accountOf(tx))}` : tx.category

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
        <Field type="search" aria-label="Search transactions" placeholder="Search transactions…"
          value={search} onChange={e => setSearch(e.target.value)} style={{ flex: '1 1 200px', minWidth: 0 }} />
        <Field as="select" aria-label="Dates" value={scope} onChange={e => setScope(e.target.value)}>
          <option value="period">This period</option>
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
        {accounts.length > 1 && (
          <Field as="select" aria-label="Account" value={account} onChange={e => setAccount(e.target.value)}>
            <option value="all">All accounts</option>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Field>
        )}
        <Button onClick={onImport}>Import statement</Button>
        {filtered.length > 0 && (
          <Button onClick={() => download(`\uFEFF${toCSV(filtered, accounts)}`, `transactions-${today}.csv`, 'text/csv;charset=utf-8')}>
            Export CSV
          </Button>
        )}
      </div>

      {filtered.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.6rem' }}>
          {[
            ['Income', income, 'var(--gold)'],
            ['Expenses', expense, 'var(--rose)'],
            ['Net', net, net >= 0 ? 'var(--gold)' : 'var(--rose)'],
          ].map(([label, value, color]) => (
            <div key={label} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '0.7rem 1rem' }}>
              <p style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-3)', marginBottom: 3 }}>{label}</p>
              <p style={{ fontSize: '0.95rem', fontWeight: 600, color }}>{fmt(value)}</p>
            </div>
          ))}
        </div>
      )}

      {filtered.length === 0 && (
        <div style={{ textAlign: 'center', padding: '4rem 0' }}>
          <p style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-2)', marginBottom: 10 }}>
            {transactions.length === 0 ? 'No transactions yet' : inScope.length === 0 ? 'No transactions in this period' : 'Nothing matches your filters'}
          </p>
          {transactions.length === 0 && <Button variant="soft" onClick={onAdd}>Add your first transaction</Button>}
        </div>
      )}

      {[...days].map(([date, txs]) => {
        const dayNet = sum(txs, t => t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0)
        return (
          <section key={date}>
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              marginBottom: '0.5rem', paddingBottom: '0.4rem', borderBottom: '1px solid var(--border)',
            }}>
              <h2 style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-3)' }}>
                {parseLocalDate(date).toLocaleDateString('en-US', {
                  weekday: 'long', month: 'short', day: 'numeric', ...(scope === 'all' ? { year: 'numeric' } : {}),
                })}
              </h2>
              {dayNet !== 0 && (
                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: dayNet > 0 ? 'var(--gold)' : 'var(--rose)' }}>
                  {dayNet > 0 ? '+' : ''}{fmt(dayNet)}
                </span>
              )}
            </div>
            <ul style={{ listStyle: 'none', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' }}>
              {txs.map((tx, i) => (
                <li key={tx.id} className="tx-row" style={{ borderTop: i ? '1px solid var(--border)' : 'none' }}>
                  <TypeIcon type={tx.type} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: '0.88rem', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {tx.description || tx.category}
                    </p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-3)' }}>{details(tx)}{tx.recurringId && ' · ↻ repeats'}</p>
                  </div>
                  <Amount tx={tx} />
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    <IconButton label={`Edit ${tx.description || tx.category}`} onClick={() => onEdit(tx)}>
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                        <path d="M8.5 1.5L10.5 3.5L4 10H2V8L8.5 1.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                      </svg>
                    </IconButton>
                    <IconButton label={`Delete ${tx.description || tx.category}`} onClick={() => onDelete(tx)}>
                      <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
                        <path d="M1 2.5h9M4 2.5V1.5h3v1M3 2.5l.5 7h4l.5-7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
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
