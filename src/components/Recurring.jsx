import { Button, Card } from './ui'
import { nextOccurrence } from '../lib/recurring'
import { accountOf } from '../lib/money'
import { fmt, fmtDay } from '../utils/format'

const EVERY = { daily: 'Every day', weekly: 'Every week', monthly: 'Every month' }

export default function Recurring({ rules, accounts, today, onEdit, onPause, onResume, onDelete }) {
  const sorted = rules
    .map(rule => ({ rule, next: nextOccurrence(rule, today) }))
    .sort((a, b) => a.rule.paused - b.rule.paused || a.next.localeCompare(b.next))
  const nameOf = id => accounts.find(a => a.id === id)?.name

  return (
    <Card title="Recurring" note="Bills and income that repeat. Changes here affect future entries only.">
      {sorted.length === 0 && (
        <p style={{ fontSize: '0.85rem', color: 'var(--text-3)' }}>
          Nothing repeats yet. Add a transaction and choose how often it repeats.
        </p>
      )}
      <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {sorted.map(({ rule, next }) => (
          <li key={rule.id} style={{
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '0.9rem 1rem',
            background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12,
          }}>
            <div style={{ flex: '1 1 180px', minWidth: 0 }}>
              <p style={{ fontSize: '0.88rem', fontWeight: 500, overflowWrap: 'anywhere' }}>{rule.description || rule.category}</p>
              <p style={{ fontSize: '0.77rem', color: 'var(--text-3)' }}>
                {EVERY[rule.interval]} · {rule.paused ? 'Paused' : `Next ${fmtDay(next, true)}`}
                {rule.type === 'transfer'
                  ? ` · ${nameOf(accountOf(rule))} → ${nameOf(rule.toAccountId)}`
                  : accounts.length > 1 && ` · ${nameOf(accountOf(rule))}`}
              </p>
            </div>
            <span style={{
              fontSize: '0.9rem', fontWeight: 600,
              color: rule.type === 'income' ? 'var(--gold)' : rule.type === 'expense' ? 'var(--rose)' : 'var(--violet)',
            }}>
              {fmt(rule.amount)}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <Button onClick={() => onEdit(rule, next)}>Edit</Button>
              {rule.paused
                ? <Button onClick={() => onResume(rule)}>Resume</Button>
                : <Button onClick={() => onPause(rule)}>Pause</Button>}
              <Button onClick={() => onDelete(rule)}>Stop</Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
