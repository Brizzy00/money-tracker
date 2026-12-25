import { addDays, addMonths, daysBetween } from '../utils/dates'

// A rule describes a repeating transaction:
//   { id, type, amount, category, description, accountId, toAccountId?,
//     interval: 'daily' | 'weekly' | 'monthly',
//     anchor:  date of the first occurrence,
//     lastRun: last date already handled, or null,
//     paused:  boolean }

export const INTERVALS = ['daily', 'weekly', 'monthly']

// Always counted from the anchor, so a rule for the 31st returns to the 31st
// after a shorter month.
function occurrence(rule, n) {
  if (rule.interval === 'monthly') return addMonths(rule.anchor, n)
  return addDays(rule.anchor, n * (rule.interval === 'weekly' ? 7 : 1))
}

// Occurrences after `after` (exclusive) up to `until` (inclusive).
export function occurrencesBetween(rule, after, until) {
  let n = 0
  if (after && after >= rule.anchor) {
    const days = daysBetween(rule.anchor, after)
    const step = rule.interval === 'monthly' ? 31 : rule.interval === 'weekly' ? 7 : 1
    n = Math.floor(days / step)
  }
  const dates = []
  for (let d = occurrence(rule, n); d <= until; d = occurrence(rule, ++n)) {
    if (!after || d > after) dates.push(d)
  }
  return dates
}

export function nextOccurrence(rule, today) {
  const after = !rule.lastRun || rule.lastRun < addDays(today, -1) ? addDays(today, -1) : rule.lastRun
  const horizon = [after, rule.anchor].sort().at(-1)
  return occurrencesBetween(rule, after, addDays(horizon, 32))[0]
}

function toTransaction(rule, date) {
  const tx = {
    // The id is fixed per rule and date, so a repeat run can't add it twice.
    id: `${rule.id}:${date}`,
    type: rule.type,
    amount: rule.amount,
    category: rule.category,
    description: rule.description,
    date,
    accountId: rule.accountId,
    recurringId: rule.id,
    createdAt: new Date().toISOString(),
  }
  if (rule.toAccountId) tx.toAccountId = rule.toAccountId
  return tx
}

// Creates every transaction that has come due. Returns the inputs unchanged
// when there is nothing to do.
export function runRules(rules, transactions, today) {
  const ids = new Set(transactions.map(t => t.id))
  const added = []
  let changed = false
  const nextRules = rules.map(rule => {
    if (rule.paused) return rule
    const due = occurrencesBetween(rule, rule.lastRun, today)
    if (due.length === 0) return rule
    changed = true
    for (const date of due) {
      const tx = toTransaction(rule, date)
      if (!ids.has(tx.id)) added.push(tx)
    }
    return { ...rule, lastRun: due.at(-1) }
  })
  return {
    rules: changed ? nextRules : rules,
    transactions: added.length ? [...added, ...transactions] : transactions,
  }
}

// Resuming skips whatever fell due during the pause.
export function resumeRule(rule, today) {
  const yesterday = addDays(today, -1)
  const lastRun = rule.lastRun && rule.lastRun > yesterday ? rule.lastRun : yesterday
  return { ...rule, paused: false, lastRun }
}

// Upcoming occurrences from today to `until`, soonest first.
export function upcoming(rules, today, until) {
  return rules
    .filter(r => !r.paused)
    .flatMap(rule => {
      const yesterday = addDays(today, -1)
      const after = rule.lastRun && rule.lastRun > yesterday ? rule.lastRun : yesterday
      return occurrencesBetween(rule, after, until).map(date => ({ rule, date }))
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

// Older versions kept the repeat settings on the first transaction itself.
export function migrateRecurring(transactions, rules) {
  if (!transactions.some(t => 'recurring' in t || 'recurringLastRun' in t)) return { transactions, rules }
  const known = new Set(rules.map(r => r.id))
  const added = []
  const cleaned = transactions.map(tx => {
    const { recurring, recurringLastRun, ...rest } = tx
    if (!INTERVALS.includes(recurring)) return rest
    if (!known.has(tx.id)) {
      added.push({
        id: tx.id,
        type: tx.type,
        amount: tx.amount,
        category: tx.category,
        description: tx.description ?? '',
        accountId: tx.accountId ?? 'main',
        interval: recurring,
        anchor: tx.date,
        lastRun: recurringLastRun ?? tx.date,
        paused: false,
      })
    }
    return { ...rest, recurringId: tx.id }
  })
  return { transactions: cleaned, rules: [...rules, ...added] }
}
