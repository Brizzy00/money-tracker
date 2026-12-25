import { accountBalance, totalBalance } from '../lib/money'
import { fmt } from '../utils/format'

// Chooses whose money the page shows: every account's, or one bank's.
export default function BankPicker({ accounts, shown, transactions, today, value, onChange }) {
  const options = [
    { id: null, name: 'All accounts', balance: totalBalance(accounts, transactions, today) },
    ...shown.map(a => ({ id: a.id, name: a.name, balance: accountBalance(a, transactions, today) })),
  ]
  return (
    <div className="banks" role="group" aria-label="Show">
      {options.map(o => (
        <button type="button" key={o.id ?? 'all'} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
          <span>{o.name}</span>
          <span className="bank-balance">{fmt(o.balance)}</span>
        </button>
      ))}
    </div>
  )
}
