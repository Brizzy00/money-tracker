import { isDateStr } from '../utils/dates'
import { INTERVALS, migrateRecurring } from './recurring'
import { accountOf } from './money'
import { defaultData } from './store'

const DATA = ['transactions', 'rules', 'budgets', 'categories', 'accounts', 'settings']
const TYPES = ['income', 'expense', 'transfer']

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const isText = v => typeof v === 'string' && v.trim() !== ''
const isAmount = v => typeof v === 'number' && Number.isFinite(v) && v > 0

export function buildBackup(state) {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    ...Object.fromEntries(DATA.map(name => [name, state[name]])),
  }
}

function check(ok, message) {
  if (!ok) throw new Error(message)
}

function checkEntry(entry, label, accountIds) {
  check(isObject(entry) && isText(entry.id), `${label} has no id`)
  check(TYPES.includes(entry.type), `${label} has an unknown type`)
  check(isAmount(entry.amount), `${label} has an invalid amount`)
  check(isText(entry.category), `${label} has no category`)
  check(entry.description == null || typeof entry.description === 'string', `${label} has an invalid description`)
  check(accountIds.has(accountOf(entry)), `${label} uses an account that isn't in the file`)
  if (entry.type === 'transfer') {
    check(accountIds.has(entry.toAccountId) && entry.toAccountId !== accountOf(entry), `${label} has an invalid transfer account`)
  }
}

function checkUniqueIds(list, label) {
  check(new Set(list.map(x => x.id)).size === list.length, `The file has duplicate ${label}`)
}

// Checks the whole file before anything is replaced, and throws a readable
// error if any part is invalid. Version 1 files (before accounts) still work.
export function parseBackup(text, currentSettings) {
  let file
  try {
    file = JSON.parse(text)
  } catch {
    throw new Error('This file is not valid JSON')
  }
  check(isObject(file) && file.version && Array.isArray(file.transactions), 'This is not a Money Tracker backup')
  check(file.version <= 2, 'This backup was made by a newer version of the app')

  const defaults = defaultData()
  const data = Object.fromEntries(DATA.map(name => [name, file[name] ?? defaults[name]]))
  data.settings = file.settings ?? currentSettings

  check(Array.isArray(data.accounts) && data.accounts.length > 0, 'The accounts are invalid')
  for (const a of data.accounts) {
    check(isObject(a) && isText(a.id) && isText(a.name) && Number.isFinite(a.opening), 'An account is invalid')
  }
  checkUniqueIds(data.accounts, 'accounts')
  const accountIds = new Set(data.accounts.map(a => a.id))

  data.transactions.forEach((tx, i) => {
    checkEntry(tx, `Transaction ${i + 1}`, accountIds)
    check(isDateStr(tx.date), `Transaction ${i + 1} has an invalid date`)
    check(tx.recurringLastRun == null || isDateStr(tx.recurringLastRun), `Transaction ${i + 1} has an invalid repeat date`)
  })
  checkUniqueIds(data.transactions, 'transactions')

  check(Array.isArray(data.rules), 'The repeating transactions are invalid')
  data.rules.forEach((rule, i) => {
    const label = `Repeating transaction ${i + 1}`
    checkEntry(rule, label, accountIds)
    check(INTERVALS.includes(rule.interval) && isDateStr(rule.anchor), `${label} has an invalid schedule`)
    check(rule.lastRun == null || isDateStr(rule.lastRun), `${label} has an invalid schedule`)
  })
  checkUniqueIds(data.rules, 'repeating transactions')

  check(isObject(data.budgets) && Object.values(data.budgets).every(isAmount), 'The budgets are invalid')
  check(
    isObject(data.categories) && ['expense', 'income'].every(t => Array.isArray(data.categories[t]) && data.categories[t].every(isText)),
    'The categories are invalid',
  )
  const day = isObject(data.settings) ? data.settings.fiscalStartDay : null
  check(Number.isInteger(day) && day >= 1 && day <= 28, 'The payday setting is invalid')

  return { ...data, ...migrateRecurring(data.transactions, data.rules) }
}

