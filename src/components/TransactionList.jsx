import { useState } from 'react'
import { salaryAnchoredRange } from '../utils/fiscal'
import { fmtShort, parseLocalDate, byDateDesc } from '../utils/format'

function exportCSV(transactions) {
  const header = ['Date', 'Type', 'Category', 'Description', 'Amount (₦)']
  const rows   = transactions.map(tx => [
    tx.date, tx.type, tx.category,
    `"${(tx.description || '').replace(/"/g, '""')}"`,
    tx.amount,
  ])
  const csv  = [header, ...rows].map(r => r.join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url
  a.download = `transactions-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

const inputStyle = {
  background: 'var(--surface-2)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  color: 'var(--text)',
  padding: '0.55rem 0.85rem',
  fontSize: '0.85rem',
  fontFamily: 'inherit',
  outline: 'none',
  transition: 'border-color 0.15s, box-shadow 0.15s',
}

function Field({ as: Tag = 'input', style: extraStyle, ...props }) {
  const [focused, setFocused] = useState(false)
  return (
    <Tag
      style={{
        ...inputStyle,
        ...extraStyle,
        ...(focused ? { borderColor: 'var(--violet)', boxShadow: '0 0 0 3px var(--violet-dim)' } : {}),
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      {...props}
    />
  )
}

export default function TransactionList({ transactions, onEdit, onDelete, onAdd, selectedMonth, fiscalStartDay }) {
  const [search, setSearch]             = useState('')
  const [filterType, setFilterType]     = useState('all')
  const [filterCategory, setFilterCategory] = useState('all')

  const { year, month } = selectedMonth
  const { start, end } = salaryAnchoredRange(year, month, transactions, fiscalStartDay)

  const monthFiltered = transactions.filter(tx => tx.date >= start && tx.date <= end)

  const categories = [...new Set(monthFiltered.map(t => t.category))].sort()

  const filtered = monthFiltered.filter(tx => {
    const matchSearch = !search
      || (tx.description ?? '').toLowerCase().includes(search.toLowerCase())
      || tx.category.toLowerCase().includes(search.toLowerCase())
    const matchType = filterType === 'all' || tx.type === filterType
    const matchCat  = filterCategory === 'all' || tx.category === filterCategory
    return matchSearch && matchType && matchCat
  }).sort(byDateDesc)

  const totalIncome  = filtered.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const totalExpense = filtered.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const net = totalIncome - totalExpense

  const grouped = filtered.reduce((acc, tx) => {
    const key = parseLocalDate(tx.date).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
    return { ...acc, [key]: [...(acc[key] ?? []), tx] }
  }, {})

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>

      {/* ── Filter bar ── */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center',
      }}>
        {/* Search */}
        <div style={{ position: 'relative', flex: '1 1 200px' }}>
          <svg style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
            width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="6" cy="6" r="4.5" stroke="var(--text-3)" strokeWidth="1.5"/>
            <path d="M9.5 9.5L12 12" stroke="var(--text-3)" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
          <Field
            as="input"
            type="search"
            placeholder="Search transactions…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width: '100%', paddingLeft: 30 }}
          />
        </div>

        {/* Type filter */}
        <Field
          as="select"
          value={filterType}
          onChange={e => setFilterType(e.target.value)}
          style={{ flex: '0 0 auto' }}
        >
          <option value="all">All types</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
        </Field>

        {/* Category filter */}
        <Field
          as="select"
          value={filterCategory}
          onChange={e => setFilterCategory(e.target.value)}
          style={{ flex: '0 0 auto' }}
        >
          <option value="all">All categories</option>
          {categories.map(c => <option key={c}>{c}</option>)}
        </Field>

        {/* Export */}
        {monthFiltered.length > 0 && (
          <button
            onClick={() => exportCSV(filtered.length < monthFiltered.length ? filtered : monthFiltered)}
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: 10,
              padding: '0.55rem 0.9rem',
              fontSize: '0.82rem',
              fontWeight: 500,
              color: 'var(--text-2)',
              cursor: 'pointer',
              fontFamily: 'inherit',
              display: 'flex', alignItems: 'center', gap: 6,
              whiteSpace: 'nowrap',
              transition: 'border-color 0.15s, color 0.15s',
            }}
            onMouseOver={e => { e.currentTarget.style.borderColor = 'var(--border-2)'; e.currentTarget.style.color = 'var(--text)' }}
            onMouseOut={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-2)' }}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M6 1v7M3 6l3 3 3-3M1 10h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Export
          </button>
        )}
      </div>

      {/* ── Month summary ── */}
      {filtered.length > 0 && (
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.6rem',
        }}>
          {[
            { label: 'Income',   value: fmtShort(totalIncome),  color: 'var(--gold)' },
            { label: 'Expenses', value: fmtShort(-totalExpense), color: 'var(--rose)' },
            { label: 'Net',      value: fmtShort(net), color: net >= 0 ? 'var(--gold)' : 'var(--rose)' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: '0.7rem 1rem',
            }}>
              <p style={{ fontSize: '0.68rem', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 3 }}>
                {label}
              </p>
              <p style={{ fontSize: '0.95rem', fontWeight: 600, color }}>{value}</p>
            </div>
          ))}
        </div>
      )}

      {/* ── Empty state ── */}
      {filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-3)' }}>
          <p style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-2)', marginBottom: 6 }}>
            {transactions.length === 0 ? 'No transactions yet' : 'Nothing matches your filters'}
          </p>
          {transactions.length === 0 && (
            <button
              onClick={onAdd}
              style={{ fontSize: '0.82rem', color: 'var(--violet)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}
            >
              Add your first transaction →
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {Object.entries(grouped).map(([date, txs]) => {
            const dayTotal = txs.reduce((sum, tx) => tx.type === 'income' ? sum + tx.amount : sum - tx.amount, 0)
            return (
              <div key={date}>
                {/* Date header */}
                <div style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  marginBottom: '0.5rem',
                  paddingBottom: '0.4rem',
                  borderBottom: '1px solid var(--border)',
                }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-3)' }}>
                    {date}
                  </span>
                  <span style={{
                    fontSize: '0.75rem', fontWeight: 600,
                    color: dayTotal >= 0 ? 'var(--gold)' : 'var(--rose)',
                  }}>
                    {dayTotal >= 0 ? '+' : '−'}{fmtShort(Math.abs(dayTotal))}
                  </span>
                </div>

                {/* Transaction rows */}
                <div style={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 14,
                  overflow: 'hidden',
                }}>
                  {txs.map((tx, i) => (
                    <TxRow
                      key={tx.id}
                      tx={tx}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      isLast={i === txs.length - 1}
                    />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function TxRow({ tx, onEdit, onDelete, isLast }) {
  const [hovered, setHovered] = useState(false)

  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '0.85rem 1.1rem',
        borderBottom: isLast ? 'none' : '1px solid var(--border)',
        background: hovered ? 'var(--surface-2)' : 'transparent',
        transition: 'background 0.15s',
        cursor: 'default',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Icon */}
      <div style={{
        width: 36, height: 36, borderRadius: 10, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: tx.type === 'income' ? 'var(--gold-dim)' : 'var(--rose-dim)',
        border: `1px solid ${tx.type === 'income' ? 'var(--gold-border)' : 'var(--rose-border)'}`,
      }}>
        <svg width="11" height="11" viewBox="0 0 10 10" fill="none">
          {tx.type === 'income'
            ? <path d="M5 8V2M2 5l3-3 3 3" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            : <path d="M5 2v6M2 5l3 3 3-3" stroke="var(--rose)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          }
        </svg>
      </div>

      {/* Text */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <p style={{
            fontSize: '0.88rem', fontWeight: 500, color: 'var(--text)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {tx.description || tx.category}
          </p>
          {tx.recurringId && (
            <span style={{
              fontSize: '0.65rem', color: 'var(--text-3)',
              background: 'var(--surface-3)',
              border: '1px solid var(--border)',
              borderRadius: 99, padding: '0.1rem 0.45rem',
              flexShrink: 0, lineHeight: 1.6,
            }}>
              ↻ auto
            </span>
          )}
        </div>
        <p style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: 1 }}>{tx.category}</p>
      </div>

      {/* Amount */}
      <span style={{
        fontSize: '0.9rem', fontWeight: 600, flexShrink: 0,
        color: tx.type === 'income' ? 'var(--gold)' : 'var(--rose)',
      }}>
        {tx.type === 'income' ? '+' : '−'}{fmtShort(tx.amount)}
      </span>

      {/* Actions */}
      <div style={{
        display: 'flex', gap: 4, flexShrink: 0,
        opacity: hovered ? 1 : 0,
        transition: 'opacity 0.15s',
      }}>
        <ActionBtn onClick={() => onEdit(tx)} title="Edit" color="var(--violet)">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M8.5 1.5L10.5 3.5L4 10H2V8L8.5 1.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
          </svg>
        </ActionBtn>
        <ActionBtn onClick={() => onDelete(tx.id)} title="Delete" color="var(--rose)">
          <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
            <path d="M1 2.5h9M4 2.5V1.5h3v1M3 2.5l.5 7h4l.5-7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </ActionBtn>
      </div>
    </div>
  )
}

function ActionBtn({ onClick, title, color, children }) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        width: 28, height: 28, borderRadius: 7,
        border: `1px solid ${hovered ? color : 'var(--border)'}`,
        background: hovered ? `${color}18` : 'transparent',
        color: hovered ? color : 'var(--text-3)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer', transition: 'all 0.15s',
        fontFamily: 'inherit',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {children}
    </button>
  )
}
