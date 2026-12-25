import { useState } from 'react'
import { salaryAnchoredRange } from '../utils/fiscal'
import { fmtShort } from '../utils/format'

function barColor(pct) {
  if (pct >= 100) return 'var(--red)'
  if (pct >= 75)  return 'var(--amber)'
  return 'var(--green)'
}

const fieldStyle = {
  background: 'var(--surface-2)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  color: 'var(--text)',
  padding: '0.5rem 0.75rem',
  fontSize: '0.85rem',
  fontFamily: 'inherit',
  outline: 'none',
  transition: 'border-color 0.15s, box-shadow 0.15s',
}

function Field({ as: Tag = 'input', style: extra, ...props }) {
  const [focused, setFocused] = useState(false)
  return (
    <Tag
      style={{
        ...fieldStyle, ...extra,
        ...(focused ? { borderColor: 'var(--violet)', boxShadow: '0 0 0 3px var(--violet-dim)' } : {}),
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      {...props}
    />
  )
}

export default function Budgets({ budgets, setBudget, clearBudget, transactions, allCategories, addCategory, removeCategory, custom, selectedMonth, fiscalStartDay }) {
  const [drafts, setDrafts]       = useState({})
  const [newCatType, setNewCatType] = useState('expense')
  const [newCatName, setNewCatName] = useState('')
  const [catError, setCatError]   = useState('')

  const { year, month } = selectedMonth
  const { start, end } = salaryAnchoredRange(year, month, transactions, fiscalStartDay)
  const thisMonthSpend = transactions
    .filter(tx => tx.type === 'expense' && tx.date >= start && tx.date <= end)
    .reduce((acc, tx) => ({ ...acc, [tx.category]: (acc[tx.category] ?? 0) + tx.amount }), {})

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
    const ok = addCategory(newCatType, newCatName)
    if (ok) setNewCatName('')
    else setCatError('Category already exists or name is empty.')
  }

  const draft = (cat) => drafts[cat] ?? (budgets[cat] != null ? String(budgets[cat]) : '')
  const expenseCategories = allCategories('expense')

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
                      type="number" min="1" step="1000"
                      placeholder="No limit"
                      value={draft(cat)}
                      onChange={e => setDrafts(prev => ({ ...prev, [cat]: e.target.value }))}
                      onKeyDown={e => e.key === 'Enter' && handleSave(cat)}
                      style={{ width: 110 }}
                    />
                    <SaveBtn onClick={() => handleSave(cat)}>Save</SaveBtn>
                    {budget != null && (
                      <GhostBtn onClick={() => handleClear(cat)}>Clear</GhostBtn>
                    )}
                  </div>
                </div>

                {/* Progress bar */}
                {budget != null ? (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontSize: '0.75rem', color, fontWeight: 500 }}>{fmtShort(spent)} spent</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-3)' }}>{fmtShort(budget)} limit</span>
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
                    {spent > 0 ? `${fmtShort(spent)} spent this month · no limit set` : 'No limit set'}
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
            value={newCatName}
            onChange={e => { setNewCatName(e.target.value); setCatError('') }}
            onKeyDown={e => e.key === 'Enter' && handleAddCategory()}
            style={{ flex: '1 1 150px' }}
          />
          <SaveBtn onClick={handleAddCategory}>Add</SaveBtn>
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

function SaveBtn({ onClick, children }) {
  const [h, setH] = useState(false)
  return (
    <button
      type="button" onClick={onClick}
      style={{
        background: h ? 'var(--violet)' : 'var(--violet-dim)',
        border: '1px solid var(--violet-border)',
        borderRadius: 10,
        color: h ? '#fff' : 'var(--violet)',
        padding: '0.5rem 0.85rem',
        fontSize: '0.82rem', fontWeight: 600,
        cursor: 'pointer', transition: 'all 0.15s',
        fontFamily: 'inherit', whiteSpace: 'nowrap',
      }}
      onMouseEnter={() => setH(true)}
      onMouseLeave={() => setH(false)}
    >
      {children}
    </button>
  )
}

function GhostBtn({ onClick, children }) {
  const [h, setH] = useState(false)
  return (
    <button
      type="button" onClick={onClick}
      style={{
        background: 'transparent',
        border: '1px solid var(--border)',
        borderRadius: 10,
        color: h ? 'var(--text)' : 'var(--text-2)',
        padding: '0.5rem 0.85rem',
        fontSize: '0.82rem', fontWeight: 500,
        cursor: 'pointer', transition: 'all 0.15s',
        fontFamily: 'inherit', whiteSpace: 'nowrap',
      }}
      onMouseEnter={() => setH(true)}
      onMouseLeave={() => setH(false)}
    >
      {children}
    </button>
  )
}
