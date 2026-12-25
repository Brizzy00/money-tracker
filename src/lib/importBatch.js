import { payeeOf } from './csv'
import { accountOf } from './money'

export const TRANSFER = 'Transfer'
export const NEW_ACCOUNT = 'new'
const OTHER_NAME = 'My other accounts'

// A payment to or from the user's own accounts is neither income nor spending.
export function typeOf({ category, flow }) {
  if (category === TRANSFER) return 'transfer'
  return flow === 'in' ? 'income' : 'expense'
}

// Groups entries by payee, so one choice covers every payment to them.
// Biggest totals come first.
export function groupByPayee(entries, categorise) {
  const groups = new Map()
  for (const e of entries) {
    const key = `${e.own ? 'own' : ''}:${e.flow}:${payeeOf(e.description)}`
    if (!groups.has(key)) groups.set(key, { key, own: e.own, flow: e.flow, description: e.description, kobo: 0, entries: [] })
    const g = groups.get(key)
    g.entries.push(e)
    g.kobo += Math.round(e.amount * 100)
  }
  return [...groups.values()]
    .map(({ kobo, ...g }) => ({
      ...g,
      // Notes differ between payments, so a shared row shows only the payee.
      label: (g.entries.length > 1 ? g.description.split(',')[0] : g.description) || 'No description',
      total: kobo / 100, category: g.own ? TRANSFER : categorise(typeOf(g), g.description),
    }))
    .sort((a, b) => b.total - a.total)
}

// Turns the chosen groups into transactions, creating accounts where needed.
export function buildImport({ groups, accounts, accountId, source, opening }) {
  let next = accounts
  let target = accountId
  if (accountId === NEW_ACCOUNT) {
    target = crypto.randomUUID()
    next = [...next, { id: target, name: source ?? 'New account', opening: opening ?? 0, everyday: true }]
  } else if (opening !== null) {
    next = next.map(a => a.id === target ? { ...a, opening } : a)
  }

  // Remembered so the next statement goes to the same account.
  if (source) next = next.map(a => a.id === target ? { ...a, source } : a)

  // Transfers go to the account named after that bank, or to a catch-all.
  let other = next.find(a => a.untracked && a.id !== target)
  const otherSide = entry => {
    const bank = entry.bank?.toLowerCase()
    const named = bank && next.find(a => a.id !== target && !a.untracked && a.name.toLowerCase() === bank)
    if (named) return named.id
    if (!other) {
      other = { id: crypto.randomUUID(), name: OTHER_NAME, opening: 0, everyday: false, untracked: true }
      next = [...next, other]
    }
    return other.id
  }

  const now = Date.now()
  let n = 0
  const transactions = groups.flatMap(g => g.entries.map(e => {
    const type = typeOf(g)
    const tx = {
      id: crypto.randomUUID(), date: e.date, type, amount: e.amount,
      category: g.category, description: e.description, accountId: target,
      // Keeps the statement's order within a day.
      createdAt: new Date(e.time ? Date.parse(e.time) : now + n++).toISOString(),
    }
    if (e.ref) tx.ref = e.ref
    if (type === 'transfer') {
      const side = otherSide(e)
      Object.assign(tx, g.flow === 'out' ? { toAccountId: side } : { accountId: side, toAccountId: target })
    }
    return tx
  }))
  return { transactions, accounts: next }
}

export const hasTransactions = (accountId, transactions) =>
  transactions.some(t => accountOf(t) === accountId || t.toAccountId === accountId)
