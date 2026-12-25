import { store } from '../hooks/useStore'
import { resumeRule } from './recurring'

// Every change the UI can make. Each returns false if it couldn't be saved.

const without = (list, id) => list.filter(x => x.id !== id)
const replace = (list, id, change) => list.map(x => x.id === id ? change(x) : x)

function cleanEntry({ type, amount, category, description, accountId, toAccountId }) {
  const entry = { type, amount, category, description: description.trim(), accountId }
  if (type === 'transfer') entry.toAccountId = toAccountId
  return entry
}

export function saveTransaction(existing, form, today) {
  const entry = cleanEntry(form)
  const ruleId = form.interval ? crypto.randomUUID() : existing?.recurringId
  const ok = store.update(s => {
    const tx = {
      id: existing?.id ?? crypto.randomUUID(),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      ...entry,
      date: form.date,
      ...(ruleId ? { recurringId: ruleId } : {}),
      ...(existing?.ref ? { ref: existing.ref } : {}),
    }
    const changes = {
      transactions: existing ? replace(s.transactions, tx.id, () => tx) : [tx, ...s.transactions],
    }
    if (form.interval) {
      changes.rules = [...s.rules, {
        id: ruleId, ...entry, interval: form.interval, anchor: form.date, lastRun: form.date, paused: false,
      }]
    }
    return changes
  })
  return ok && (!form.interval || store.refresh(today))
}

export const deleteTransaction = id =>
  store.update(s => ({ transactions: without(s.transactions, id) }))

export const addTransactions = txs =>
  store.update(s => ({ transactions: [...txs, ...s.transactions] }))

// Gives other transactions the same type and category as one just edited.
export function applyToAll(ids, { type, category, toAccountId }) {
  const chosen = new Set(ids)
  return store.update(s => ({
    transactions: s.transactions.map(t => {
      if (!chosen.has(t.id)) return t
      const next = { ...t, type, category }
      if (type === 'transfer') next.toAccountId = toAccountId
      else delete next.toAccountId
      return next
    }),
  }))
}

export const restoreTransactions = originals => {
  const byId = new Map(originals.map(t => [t.id, t]))
  return store.update(s => ({ transactions: s.transactions.map(t => byId.get(t.id) ?? t) }))
}

// Adds the transactions and any account changes they need in one step.
export const importStatement = ({ transactions, accounts }) =>
  store.update(s => ({ transactions: [...transactions, ...s.transactions], accounts }))

export function undoImport({ transactions }, previousAccounts) {
  const gone = new Set(transactions.map(t => t.id))
  return store.update(s => ({ transactions: s.transactions.filter(t => !gone.has(t.id)), accounts: previousAccounts }))
}

// `form.date` is the next date. The schedule restarts from it only if the date
// or interval changed, so a rule for the 31st isn't reset by a price change.
export function saveRule(rule, form, nextDate, today) {
  const moved = form.date !== nextDate || form.interval !== rule.interval
  const ok = store.update(s => ({
    rules: replace(s.rules, rule.id, r => {
      const next = { id: r.id, ...cleanEntry(form), interval: form.interval, anchor: r.anchor, lastRun: r.lastRun, paused: r.paused }
      return moved ? { ...next, anchor: form.date } : next
    }),
  }))
  return ok && store.refresh(today)
}

export const pauseRule = id =>
  store.update(s => ({ rules: replace(s.rules, id, r => ({ ...r, paused: true })) }))

export function resumeRuleById(id, today) {
  return store.update(s => ({ rules: replace(s.rules, id, r => resumeRule(r, today)) })) && store.refresh(today)
}

export const deleteRule = id => store.update(s => ({ rules: without(s.rules, id) }))
export const restoreRule = rule => store.update(s => ({ rules: [...without(s.rules, rule.id), rule] }))

export const setBudget = (category, amount) =>
  store.update(s => ({ budgets: { ...s.budgets, [category]: amount } }))

export const clearBudget = category =>
  store.update(s => {
    const budgets = { ...s.budgets }
    delete budgets[category]
    return { budgets }
  })

export const addCategory = (type, name) =>
  store.update(s => ({ categories: { ...s.categories, [type]: [...s.categories[type], name] } }))

export const removeCategory = (type, name) =>
  store.update(s => ({ categories: { ...s.categories, [type]: s.categories[type].filter(c => c !== name) } }))

export const saveAccount = account =>
  store.update(s => ({
    accounts: s.accounts.some(a => a.id === account.id)
      ? replace(s.accounts, account.id, () => account)
      : [...s.accounts, account],
  }))

export const deleteAccount = id => store.update(s => ({ accounts: without(s.accounts, id) }))

export const saveSettings = settings =>
  store.update(s => ({ settings: { ...s.settings, ...settings } }))

export const replaceAll = data => store.update(() => data)
