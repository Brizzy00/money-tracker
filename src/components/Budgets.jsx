import { useState } from 'react'
import { Button, Field } from './ui'
import { periodRange } from '../utils/fiscal'
import { fmt } from '../utils/format'
import { spendByCategory } from '../lib/money'
import { allCategories } from '../lib/categories'
import { addCategory, clearBudget, removeCategory, setBudget } from '../lib/actions'

function barColor(pct) {
  if (pct >= 100) return 'var(--red)'
  if (pct >= 75)  return 'var(--amber)'
  return 'var(--green)'
}

export default function Budgets({ budgets, transactions, categories: custom, selectedMonth, fiscalStartDay }) {
  const [drafts, setDrafts]         = useState({})
  const [newCatType, setNewCatType] = useState('expense')
  const [newCatName, setNewCatName] = useState('')
  const [catError, setCatError]     = useState('')

  const { start, end } = periodRange(selectedMonth, transactions, fiscalStartDay)
  const thisMonthSpend = spendByCategory(transactions.filter(tx => tx.date >= start && tx.date <= end))

  function handleSave(cat) {
    const val = parseFloat(drafts[cat])
    if (!isNaN(val) && val > 0) {
      setBudget(cat, val)
      setDrafts(prev => { const n = { ...prev }; delete n[cat]; return n })
    }
  }

  function handleClear(cat) {
    clearBudget(cat)
    setDrafts(prev => { const n = { ...prev }; delete n[cat]; return n })
  }

  function handleAddCategory() {
    setCatError('')
    const name = newCatName.trim()
    const exists = allCategories(custom, newCatType).some(c => c.toLowerCase() === name.toLowerCase())
    if (!name || exists) setCatError(name ? 'That category already exists.' : 'Enter a category name.')
    else if (addCategory(newCatType, name)) setNewCatName('')
  }

  const draft = (cat) => drafts[cat] ?? (budgets[cat] != null ? String(budgets[cat]) : '')
  // A budget stays editable even if its custom category was removed.
  const expenseCategories = [...new Set([...allCategories(custom, 'expense'), ...Object.keys(budgets)])]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

      {/* ── Monthly Budgets ── */}
      <div style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        padding: '1.4rem',
      }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>Monthly Budgets</h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-3)' }}>Set spending limits per category. Resets each month.</p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {expenseCategories.map(cat => {
            const budget = budgets[cat]
            const spent  = thisMonthSpend[cat] ?? 0
            const pct    = budget ? Math.min((spent / budget) * 100, 100) : 0
            const over   = budget && spent > budget
            const color  = budget ? barColor((spent / budget) * 100) : 'var(--text-3)'

            return (
              <div
                key={cat}
                style={{
                  background: 'var(--surface-2)',
                  border: `1px solid ${over ? 'var(--rose-border)' : 'var(--border)'}`,
                  borderRadius: 12,
                  padding: '1rem 1.1rem',
                }}
              >
                {/* Top row: name + over badge + input + buttons */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: budget ? 10 : 0 }}>
                  <span style={{ flex: 1, fontSize: '0.88rem', fontWeight: 500, color: 'var(--text)', minWidth: 100 }}>
                    {cat}
                  </span>
                  {over && (
                    <span style={{
                      fontSize: '0.68rem', fontWeight: 600,
                      color: 'var(--rose)',
                      background: 'var(--rose-dim)',
                      border: '1px solid var(--rose-border)',
                      borderRadius: 99, padding: '0.15rem 0.55rem',
                    }}>
                      Over budget
                    </span>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-3)' }}>₦</span>
                    <Field
                      type="number" min="0" step="any"
                      placeholder="No limit"
                      aria-label={`Budget for ${cat}`}
                      value={draft(cat)}
                      onChange={e => setDrafts(prev => ({ ...prev, [cat]: e.target.value }))}
                      onKeyDown={e => e.key === 'Enter' && handleSave(cat)}
                      style={{ width: 110 }}
                    />
                    <Button variant="soft" onClick={() => handleSave(cat)}>Save</Button>
                    {budget != null && (
                      <Button onClick={() => handleClear(cat)}>Clear</Button>
                    )}
                  </div>
                </div>

                {/* Progress bar */}
                {budget != null ? (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontSize: '0.75rem', color, fontWeight: 500 }}>{fmt(spent)} spent</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-3)' }}>{fmt(budget)} limit</span>
                    </div>
                    <div style={{ height: 5, background: 'var(--surface-3)', borderRadius: 99 }}>
                      <div style={{
                        height: 5, borderRadius: 99,
                        background: color,
                        width: `${pct}%`,
                        transition: 'width 0.4s ease',
                      }} />
                    </div>
                  </div>
                ) : (
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: 2 }}>
                    {spent > 0 ? `${fmt(spent)} spent this month · no limit set` : 'No limit set'}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Custom Categories ── */}
      <div style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        padding: '1.4rem',
      }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>Custom Categories</h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-3)' }}>Add categories beyond the defaults.</p>
        </div>

        {/* Add form */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          <Field
            as="select"
            aria-label="Category type"
            value={newCatType}
            onChange={e => setNewCatType(e.target.value)}
            style={{ flex: '0 0 auto' }}
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </Field>
          <Field
            type="text"
            placeholder="Category name"
            aria-label="Category name"
            value={newCatName}
            onChange={e => { setNewCatName(e.target.value); setCatError('') }}
            onKeyDown={e => e.key === 'Enter' && handleAddCategory()}
            style={{ flex: '1 1 150px' }}
          />
          <Button variant="soft" onClick={handleAddCategory}>Add</Button>
        </div>

        {catError && (
          <p style={{ fontSize: '0.78rem', color: 'var(--rose)', marginBottom: 12 }}>{catError}</p>
        )}

        {/* Custom tags */}
        {['expense', 'income'].map(type => (
          custom[type].length > 0 && (
            <div key={type} style={{ marginBottom: 12 }}>
              <p style={{
                fontSize: '0.68rem', fontWeight: 600, letterSpacing: '0.1em',
                textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 8,
              }}>
                {type}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {custom[type].map(cat => (
                  <span
                    key={cat}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      borderRadius: 99,
                      padding: '0.28rem 0.75rem',
                      fontSize: '0.82rem',
                      color: 'var(--text-2)',
                    }}
                  >
                    {cat}
                    <button
                      onClick={() => removeCategory(type, cat)}
                      style={{
                        background: 'none', border: 'none',
                        color: 'var(--text-3)', cursor: 'pointer',
                        lineHeight: 1, fontSize: '0.9rem', padding: 0,
                        display: 'flex', alignItems: 'center',
                        fontFamily: 'inherit',
                      }}
                      onMouseOver={e => e.currentTarget.style.color = 'var(--rose)'}
                      onMouseOut={e => e.currentTarget.style.color = 'var(--text-3)'}
                      title="Remove"
                      aria-label={`Remove ${cat}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )
        ))}

        {custom.expense.length === 0 && custom.income.length === 0 && (
          <p style={{ fontSize: '0.82rem', color: 'var(--text-3)' }}>No custom categories yet.</p>
        )}
      </div>
    </div>
  )
}
