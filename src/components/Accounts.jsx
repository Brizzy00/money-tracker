import { useState } from 'react'
import { Button, Section, Field, Labelled, Modal } from './ui'
import { accountBalance, accountOf, sum, totalBalance } from '../lib/money'
import { fmt } from '../utils/format'

export default function Accounts({ accounts, transactions, rules, today, onView, onSave, onDelete }) {
  const [editing, setEditing] = useState(null)
  const balances = accounts.map(a => accountBalance(a, transactions, today))
  const inUse = id => [...transactions, ...rules].some(t => accountOf(t) === id || t.toAccountId === id)

  return (
    <Section
      title="Accounts"
      note="Set each opening balance to what the account held before your first recorded transaction."
      action={<Button onClick={() => setEditing({ name: '', opening: 0, everyday: true })}>Add account</Button>}
    >
      <ul className="rows">
        {accounts.map((a, i) => (
          <li key={a.id} className="row row-wrap">
            <div style={{ flex: '1 1 220px', minWidth: 0 }}>
              <p className="row-name">{a.name}</p>
              <p className="quiet">
                {a.untracked ? 'Balance not tracked, so it’s not in your total' : a.everyday ? 'Counts towards safe to spend' : 'Not counted in safe to spend'}
              </p>
            </div>
            {!a.untracked && <span className={balances[i] < 0 ? 'amount is-bad' : 'amount'} style={{ fontSize: '1.15rem' }}>{fmt(balances[i])}</span>}
            {!a.untracked && accounts.filter(b => !b.untracked).length > 1 && (a.opening !== 0 || inUse(a.id)) && <Button aria-label={`View ${a.name}`} onClick={() => onView(a)}>View</Button>}
            <Button aria-label={`Edit ${a.name}`} onClick={() => setEditing(a)}>Edit</Button>
          </li>
        ))}
      </ul>
      <p style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '0.9rem', borderTop: '2px solid var(--text)', fontSize: '1.15rem', fontWeight: 700 }}>
        <span>Total</span><span>{fmt(totalBalance(accounts, transactions, today))}</span>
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
    </Section>
  )
}

function AccountForm({ account, balance, canDelete, onSave, onDelete, onCancel }) {
  const [name, setName] = useState(account.name)
  const [opening, setOpening] = useState(String(account.opening))
  const [everyday, setEveryday] = useState(account.everyday)
  const [untracked, setUntracked] = useState(Boolean(account.untracked))
  const value = Math.round(Number(opening) * 100) / 100
  const valid = name.trim() !== '' && opening !== '' && Number.isFinite(value)

  function handleSubmit(e) {
    e.preventDefault()
    if (valid) onSave({ ...account, id: account.id ?? crypto.randomUUID(), name: name.trim(), opening: value, everyday, untracked })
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
        <label style={{ display: 'flex', gap: 10, alignItems: 'center', }}>
          <input type="checkbox" checked={everyday} onChange={e => setEveryday(e.target.checked)} />
          Count towards safe to spend
        </label>
        {account.untracked && (
          <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input type="checkbox" checked={!untracked} onChange={e => setUntracked(!e.target.checked)} />
            Include its balance in my total
          </label>
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          {canDelete && <Button onClick={onDelete} style={{ marginRight: 'auto', color: 'var(--bad)' }}>Delete</Button>}
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary">Save</Button>
        </div>
      </form>
    </Modal>
  )
}
