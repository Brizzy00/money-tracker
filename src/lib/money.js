import { addDays, daysBetween } from '../utils/dates'
import { upcoming } from './recurring'

export const DEFAULT_ACCOUNT_ID = 'main'

// Transactions from before accounts existed belong to the main account.
export const accountOf = tx => tx.accountId ?? DEFAULT_ACCOUNT_ID

// Works in kobo so that sums of decimals stay exact.
export function sum(items, pick = t => t.amount) {
  return items.reduce((total, item) => total + Math.round(pick(item) * 100), 0) / 100
}

export function totals(transactions) {
  const income  = sum(transactions.filter(t => t.type === 'income'))
  const expense = sum(transactions.filter(t => t.type === 'expense'))
  return { income, expense, net: sum([income, -expense], n => n) }
}

export function spendByCategory(transactions) {
  const groups = {}
  for (const t of transactions) {
    if (t.type === 'expense') (groups[t.category] ??= []).push(t)
  }
  return Object.fromEntries(Object.entries(groups).map(([cat, txs]) => [cat, sum(txs)]))
}

// Whether a transaction moved money in or out of the account.
export const touches = (tx, accountId) => accountOf(tx) === accountId || tx.toAccountId === accountId

// Transfers between the user's accounts, seen from one of them.
export function moved(transactions, accountId) {
  const transfers = transactions.filter(t => t.type === 'transfer')
  return {
    movedIn: sum(transfers.filter(t => t.toAccountId === accountId)),
    movedOut: sum(transfers.filter(t => accountOf(t) === accountId)),
  }
}

// What a transaction does to a set of accounts.
export function effectOn(tx, accountIds) {
  let effect = 0
  if (accountIds.has(accountOf(tx))) effect += tx.type === 'income' ? tx.amount : -tx.amount
  if (tx.type === 'transfer' && accountIds.has(tx.toAccountId)) effect += tx.amount
  return effect
}

// Balance as of `today`. Future-dated transactions haven't happened yet.
export function accountBalance(account, transactions, today) {
  const ids = new Set([account.id])
  return sum([account.opening, ...transactions.filter(t => t.date <= today).map(t => effectOn(t, ids))], n => n)
}

// Accounts whose balance isn't known are left out of the total.
export function totalBalance(accounts, transactions, today) {
  return sum(accounts.filter(a => !a.untracked), a => accountBalance(a, transactions, today))
}

// Money in everyday accounts, less whatever is due to leave them before the
// next payday. Expected income isn't counted until it arrives.
export function safeToSpend({ accounts, transactions, rules, today, periodEnd }) {
  const everyday = accounts.filter(a => a.everyday)
  const ids = new Set(everyday.map(a => a.id))
  const balance = sum(everyday, a => accountBalance(a, transactions, today))
  const planned = [
    ...upcoming(rules, today, periodEnd).map(u => u.rule),
    ...transactions.filter(t => t.date > today && t.date <= periodEnd),
  ]
  const committed = sum(planned, t => Math.max(0, -effectOn(t, ids)))
  const amount = sum([balance, -committed], n => n)
  const daysLeft = Math.max(1, daysBetween(today, periodEnd) + 1)
  return {
    balance, committed, amount, daysLeft,
    perDay: amount > 0 ? Math.floor(amount / daysLeft) : 0,
    payday: addDays(periodEnd, 1),
  }
}
