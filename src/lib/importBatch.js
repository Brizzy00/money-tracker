import { categoryFromNote, payeeOf } from './smart'
import { accountOf, sum } from './money'

export const TRANSFER = 'Transfer'
export const NEW_ACCOUNT = 'new'
const OTHER_NAME = 'My other accounts'

// A payment to or from the user's own accounts is neither income nor spending.
export function typeOf({ category, flow }) {
  if (category === TRANSFER) return 'transfer'
  return flow === 'in' ? 'income' : 'expense'
}

// Groups entries by payee, so one choice covers every payment to them. A
// payment whose note says something different gets its own group, and groups in
// `split` are listed one payment at a time. Biggest totals come first.
export function groupByPayee(entries, categorise, split = new Set()) {
  const groups = new Map()
  // An employer sometimes leaves "salary" out of the note.
  const employers = new Set(entries
    .filter(e => e.flow === 'in' && !e.own && categoryFromNote('income', e.description) === 'Salary')
    .map(e => payeeOf(e.description)))
  entries.forEach((e, i) => {
    const type = e.flow === 'in' ? 'income' : 'expense'
    const noted = e.own ? null : categoryFromNote(type, e.description)
      ?? (type === 'income' && !e.description.includes(',') && employers.has(payeeOf(e.description)) ? 'Salary' : null)
    const base = `${e.own ? 'own' : ''}:${e.flow}:${payeeOf(e.description)}:${noted ?? ''}`
    const key = split.has(base) ? `${base}:${i}` : base
    if (!groups.has(key)) groups.set(key, { key, base, own: e.own, noted, flow: e.flow, type, description: e.description, entries: [] })
    groups.get(key).entries.push(e)
  })
  return [...groups.values()].map(({ type, ...g }) => {
    const known = g.own ? TRANSFER : g.noted ?? categorise(type, g.description.split(',')[0])
    const single = g.entries.length === 1
    return {
      ...g,
      // Notes differ between payments, so a shared row shows only the payee.
      label: (single ? g.description : g.description.split(',')[0]) || 'No description',
      total: sum(g.entries),
      category: known ?? 'Other',
      ask: known === null,
    }
  }).sort((a, b) => b.total - a.total)
}

// Turns the chosen groups into transactions, creating accounts where needed.
export function buildImport({ groups, accounts, accountId, source, name, rename = false, opening }) {
  let next = accounts
  let target = accountId
  if (accountId === NEW_ACCOUNT) {
    target = crypto.randomUUID()
    next = [...next, { id: target, name: name?.trim() || source || 'New account', opening: opening ?? 0, everyday: true }]
  } else if (opening != null) {
    next = next.map(a => a.id === target ? { ...a, opening } : a)
  }

  // Remembered so the next statement goes to the same account.
  next = next.map(a => a.id === target ? { ...a, hasStatement: true, ...(source && { source }), ...(source && rename && { name: source }) } : a)

  // Transfers go to the account named after that bank, or to a catch-all. An
  // account with its own statement already gets its side of the transfer from
  // there, so using it here would count the money twice.
  let other = next.find(a => a.untracked && a.id !== target)
  const otherSide = entry => {
    const bank = entry.bank?.toLowerCase()
    const named = bank && next.find(a => a.id !== target && !a.untracked && !a.hasStatement && !a.source && a.name.toLowerCase() === bank)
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
