import { useState } from 'react'
import { Button, Card, Field, Labelled, Modal } from './ui'
import { accountBalance, accountOf, sum } from '../lib/money'
import { fmt } from '../utils/format'

export default function Accounts({ accounts, transactions, rules, today, onSave, onDelete }) {
  const [editing, setEditing] = useState(null)
  const balances = accounts.map(a => accountBalance(a, transactions, today))
  const inUse = id => [...transactions, ...rules].some(t => accountOf(t) === id || t.toAccountId === id)

  return (
    <Card
      title="Accounts"
      note="Set each opening balance to what the account held before your first recorded transaction."
      action={<Button variant="soft" onClick={() => setEditing({ name: '', opening: 0, everyday: true })}>Add account</Button>}
    >
      <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {accounts.map((a, i) => (
          <li key={a.id} style={{
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '0.9rem 1rem',
            background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12,
          }}>
            <div style={{ flex: '1 1 160px', minWidth: 0 }}>
              <p style={{ fontSize: '0.88rem', fontWeight: 500, overflowWrap: 'anywhere' }}>{a.name}</p>
              <p style={{ fontSize: '0.77rem', color: 'var(--text-3)' }}>
                {a.everyday ? 'Counts towards safe to spend' : 'Not counted in safe to spend'}
              </p>
            </div>
            <span style={{ fontSize: '1rem', fontWeight: 600, color: balances[i] < 0 ? 'var(--rose)' : 'var(--text)' }}>{fmt(balances[i])}</span>
            <Button aria-label={`Edit ${a.name}`} onClick={() => setEditing(a)}>Edit</Button>
          </li>
        ))}
      </ul>
      <p style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.1rem', fontSize: '0.88rem', fontWeight: 600 }}>
        <span>Total</span><span>{fmt(sum(balances, n => n))}</span>
      </p>

      {editing && (
        <AccountForm
          account={editing}
          balance={editing.id ? accountBalance(editing, transactions, today) : null}
          canDelete={editing.id && accounts.length > 1 && !inUse(editing.id)}
          onSave={account => { if (onSave(account)) setEditing(null) }}
          onDelete={() => { if (onDelete(editing)) setEditing(null) }}
          onCancel={() => setEditing(null)}
        />
      )}
    </Card>
  )
}

function AccountForm({ account, balance, canDelete, onSave, onDelete, onCancel }) {
  const [name, setName] = useState(account.name)
  const [opening, setOpening] = useState(String(account.opening))
  const [everyday, setEveryday] = useState(account.everyday)
  const value = Math.round(Number(opening) * 100) / 100
  const valid = name.trim() !== '' && opening !== '' && Number.isFinite(value)

  function handleSubmit(e) {
    e.preventDefault()
    if (valid) onSave({ id: account.id ?? crypto.randomUUID(), name: name.trim(), opening: value, everyday })
  }

  return (
    <Modal title={account.id ? 'Edit account' : 'New account'} onClose={onCancel}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <Labelled label="Name">
          <Field required autoFocus placeholder="e.g. Savings" style={{ width: '100%' }} value={name} onChange={e => setName(e.target.value)} />
        </Labelled>
        <Labelled
          label="Opening balance (₦)"
          hint={balance !== null && valid ? `Balance today with this opening amount: ${fmt(sum([balance, -account.opening, value], n => n))}` : null}
        >
          <Field type="number" step="0.01" required style={{ width: '100%' }} value={opening} onChange={e => setOpening(e.target.value)} />
        </Labelled>
        <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: '0.85rem', color: 'var(--text-2)' }}>
          <input type="checkbox" checked={everyday} onChange={e => setEveryday(e.target.checked)} />
          Count towards safe to spend
        </label>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          {canDelete && <Button onClick={onDelete} style={{ marginRight: 'auto', color: 'var(--rose)' }}>Delete</Button>}
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary">Save</Button>
        </div>
      </form>
    </Modal>
  )
}
