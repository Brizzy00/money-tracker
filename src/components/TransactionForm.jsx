import { useState } from 'react'
import { Button, Field, Labelled, Modal } from './ui'
import { allCategories } from '../lib/categories'
import { accountOf } from '../lib/money'

const TYPE_STYLE = {
  expense:  { label: 'Expense',  name: 'rose' },
  income:   { label: 'Income',   name: 'gold' },
  transfer: { label: 'Transfer', name: 'violet' },
}
const full = { width: '100%' }

// Used for a transaction, or with `rule` for a repeating one, where the date is
// the next time it will happen.
export default function TransactionForm({ initial, rule = false, today, categories, accounts, onSave, onCancel }) {
  const [form, setForm] = useState(() => ({
    type: 'expense',
    amount: '',
    category: allCategories(categories, 'expense')[0],
    description: '',
    date: today,
    interval: '',
    toAccountId: '',
    ...initial,
    accountId: initial ? accountOf(initial) : accounts[0].id,
  }))
  const [error, setError] = useState('')

  const set = (name, value) => setForm(prev => ({ ...prev, [name]: value }))

  function setType(type) {
    if (type === form.type) return
    const other = accounts.find(a => a.id !== form.accountId)
    setForm(prev => ({
      ...prev, type,
      category: allCategories(categories, type)[0],
      toAccountId: type === 'transfer' ? other?.id ?? '' : '',
    }))
  }

  function handleSubmit(e) {
    e.preventDefault()
    const amount = Math.round(Number(form.amount) * 100) / 100
    if (!(amount > 0) || !Number.isFinite(amount)) return setError('Enter an amount above zero.')
    if (form.type === 'transfer' && (!form.toAccountId || form.toAccountId === form.accountId)) {
      return setError('Choose two different accounts.')
    }
    onSave({ ...form, amount })
  }

  // Keep the current category even if it has since been removed from the list.
  const options = [...new Set([...allCategories(categories, form.type), form.category])]
  const types = ['expense', 'income', ...(accounts.length > 1 || form.type === 'transfer' ? ['transfer'] : [])]
  const partOfSeries = !rule && initial?.recurringId
  const accountOptions = accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)

  const title = rule ? 'Edit repeating transaction' : initial ? 'Edit transaction' : 'New transaction'

  return (
    <Modal title={title} onClose={onCancel}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div role="group" aria-label="Type" style={{
          display: 'grid', gridTemplateColumns: `repeat(${types.length}, 1fr)`, gap: 4, padding: 4,
          background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12,
        }}>
          {types.map(type => {
            const { label, name } = TYPE_STYLE[type]
            const active = form.type === type
            return (
              <button
                key={type} type="button" aria-pressed={active} onClick={() => setType(type)}
                style={{
                  padding: '0.55rem', borderRadius: 9, cursor: 'pointer', fontFamily: 'inherit',
                  fontSize: '0.85rem', fontWeight: 600,
                  border: `1px solid ${active ? `var(--${name}-border)` : 'transparent'}`,
                  background: active ? `var(--${name}-dim)` : 'transparent',
                  color: active ? `var(--${name})` : 'var(--text-3)',
                }}
              >
                {label}
              </button>
            )
          })}
        </div>

        <Labelled label="Amount (₦)">
          <Field
            type="number" step="0.01" min="0.01" placeholder="0" required autoFocus
            value={form.amount} onChange={e => set('amount', e.target.value)}
            style={{ ...full, fontSize: '1rem', fontWeight: 500 }}
          />
        </Labelled>

        {form.type !== 'transfer' && (
          <Labelled label="Category">
            <Field as="select" style={full} value={form.category} onChange={e => set('category', e.target.value)}>
              {options.map(c => <option key={c}>{c}</option>)}
            </Field>
          </Labelled>
        )}

        {accounts.length > 1 && (
          <div style={{ display: 'grid', gridTemplateColumns: form.type === 'transfer' ? '1fr 1fr' : '1fr', gap: 10 }}>
            <Labelled label={form.type === 'transfer' ? 'From account' : 'Account'}>
              <Field as="select" style={full} value={form.accountId} onChange={e => set('accountId', e.target.value)}>{accountOptions}</Field>
            </Labelled>
            {form.type === 'transfer' && (
              <Labelled label="To account">
                <Field as="select" style={full} value={form.toAccountId} onChange={e => set('toAccountId', e.target.value)}>{accountOptions}</Field>
              </Labelled>
            )}
          </div>
        )}

        <Labelled label="Description (optional)">
          <Field type="text" placeholder="What was this for?" style={full}
            value={form.description ?? ''} onChange={e => set('description', e.target.value)} />
        </Labelled>

        <Labelled label={rule ? 'Next date' : 'Date'}>
          <Field type="date" required min={rule ? today : undefined} style={full}
            value={form.date} onChange={e => set('date', e.target.value)} />
        </Labelled>

        {partOfSeries ? (
          <p style={{ fontSize: '0.78rem', color: 'var(--text-3)' }}>
            This changes only this entry. To change future ones, use the Recurring tab.
          </p>
        ) : (
          <Labelled
            label="Repeat"
            hint={form.interval && !rule ? 'New entries are added automatically from the date above, including any already due.' : null}
          >
            <Field as="select" style={full} value={form.interval} onChange={e => set('interval', e.target.value)}>
              {!rule && <option value="">Does not repeat</option>}
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </Field>
          </Labelled>
        )}

        {error && <p role="alert" style={{ fontSize: '0.8rem', color: 'var(--rose)' }}>{error}</p>}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, paddingTop: 4 }}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary">{initial ? 'Save changes' : 'Add transaction'}</Button>
        </div>
      </form>
    </Modal>
  )
}
