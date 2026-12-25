import { Button, Section } from './ui'
import { Amount } from './TransactionList'
import { nextOccurrence } from '../lib/recurring'
import { accountOf } from '../lib/money'
import { fmtDay } from '../utils/format'

const EVERY = { daily: 'Every day', weekly: 'Every week', monthly: 'Every month' }

export default function Recurring({ rules, accounts, today, onEdit, onPause, onResume, onDelete }) {
  const sorted = rules
    .map(rule => ({ rule, next: nextOccurrence(rule, today) }))
    .sort((a, b) => a.rule.paused - b.rule.paused || a.next.localeCompare(b.next))
  const nameOf = id => accounts.find(a => a.id === id)?.name

  return (
    <Section title="Recurring" note="Bills and income that repeat. Changes here affect future entries only.">
      {sorted.length === 0 && (
        <p className="quiet">
          Nothing repeats yet. Add a transaction and choose how often it repeats.
        </p>
      )}
      <ul className="rows">
        {sorted.map(({ rule, next }) => (
          <li key={rule.id} className="row row-wrap">
            <div style={{ flex: '1 1 220px', minWidth: 0 }}>
              <p className="row-name">{rule.description || rule.category}</p>
              <p className="quiet">
                {EVERY[rule.interval]}. {rule.paused ? 'Paused.' : `Next ${fmtDay(next, true)}.`}
                {rule.type === 'transfer'
                  ? ` ${nameOf(accountOf(rule))} to ${nameOf(rule.toAccountId)}.`
                  : accounts.length > 1 && ` ${nameOf(accountOf(rule))}.`}
              </p>
            </div>
            <Amount tx={rule} />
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
    </Section>
  )
}
