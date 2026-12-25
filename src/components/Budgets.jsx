import { useState } from 'react'
import { Button, Field, Section } from './ui'
import { periodRange } from '../utils/fiscal'
import { fmt } from '../utils/format'
import { spendByCategory, sum } from '../lib/money'
import { allCategories } from '../lib/categories'
import { addCategory, clearBudget, removeCategory, setBudget } from '../lib/actions'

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
    <div className="stack">
      <Section title="Monthly limits" note="Starts again every payday.">
        <ul className="rows">
          {expenseCategories.map(cat => {
            const budget = budgets[cat]
            const spent = thisMonthSpend[cat] ?? 0
            const left = budget ? sum([budget, -spent], n => n) : 0
            const state = !budget ? '' : left <= 0 ? 'over' : spent >= budget * 0.75 ? 'near' : ''
            return (
              <li key={cat} className="row row-wrap">
                <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                  <p className="row-name">{cat}</p>
                  {budget != null && (
                    <div className="meter" aria-hidden="true">
                      <span className={state || undefined} style={{ width: `${Math.min(100, (spent / budget) * 100)}%` }} />
                    </div>
                  )}
                  <p className={state === 'over' ? 'quiet is-bad' : state === 'near' ? 'quiet is-warn' : 'quiet'} style={{ marginTop: 4 }}>
                    {fmt(spent)} spent
                    {budget != null && (left < 0 ? `, over by ${fmt(-left)}` : left === 0 ? ', limit reached' : `, ${fmt(left)} left`)}
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span aria-hidden="true">₦</span>
                  <Field
                    type="number" min="0" step="any" placeholder="No limit" aria-label={`Budget for ${cat}`}
                    value={draft(cat)}
                    onChange={e => setDrafts(prev => ({ ...prev, [cat]: e.target.value }))}
                    onKeyDown={e => e.key === 'Enter' && handleSave(cat)}
                    style={{ width: 118 }}
                  />
                  {drafts[cat] !== undefined && <Button variant="primary" onClick={() => handleSave(cat)}>Save</Button>}
                  {budget != null && drafts[cat] === undefined && <Button onClick={() => handleClear(cat)}>Clear</Button>}
                </div>
              </li>
            )
          })}
        </ul>
      </Section>

      <Section title="Your own categories">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', maxWidth: '34rem' }}>
          <Field as="select" aria-label="Category type" value={newCatType} onChange={e => setNewCatType(e.target.value)}>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </Field>
          <Field
            type="text" placeholder="Category name" aria-label="Category name" value={newCatName}
            onChange={e => { setNewCatName(e.target.value); setCatError('') }}
            onKeyDown={e => e.key === 'Enter' && handleAddCategory()}
            style={{ flex: '1 1 150px', minWidth: 0 }}
          />
          <Button onClick={handleAddCategory}>Add category</Button>
        </div>
        {catError && <p role="alert" className="is-bad" style={{ marginTop: 8 }}>{catError}</p>}

        <ul className="rows" style={{ marginTop: 12, maxWidth: '34rem' }}>
          {['expense', 'income'].flatMap(type => custom[type].map(cat => (
            <li key={`${type}-${cat}`} className="row">
              <span className="row-main row-name">{cat}</span>
              <span className="quiet">{type === 'income' ? 'Income' : 'Expense'}</span>
              <Button aria-label={`Remove ${cat}`} onClick={() => removeCategory(type, cat)}>Remove</Button>
            </li>
          )))}
        </ul>
      </Section>
    </div>
  )
}
