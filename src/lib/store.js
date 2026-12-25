import { migrateRecurring, runRules } from './recurring'
import { DEFAULT_ACCOUNT_ID } from './money'

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const isListOfObjects = v => Array.isArray(v) && v.every(isObject)

const PREFIX = 'money-tracker-'
const UNREADABLE = `${PREFIX}unreadable-`

// Each slice of data has its own localStorage key.
const SLICES = {
  transactions: { fallback: () => [], valid: isListOfObjects },
  rules:        { fallback: () => [], valid: isListOfObjects },
  budgets:      { fallback: () => ({}), valid: isObject },
  categories:   {
    fallback: () => ({ expense: [], income: [] }),
    valid: v => isObject(v) && Array.isArray(v.expense) && Array.isArray(v.income),
  },
  accounts:     {
    fallback: () => [{ id: DEFAULT_ACCOUNT_ID, name: 'Main account', opening: 0, everyday: true }],
    valid: v => isListOfObjects(v) && v.length > 0,
  },
  settings:     { fallback: () => ({}), valid: isObject },
}
const NAMES = Object.keys(SLICES)
const DEFAULT_SETTINGS = { fiscalStartDay: 25 }

export function defaultData() {
  return Object.fromEntries(NAMES.map(name => [name, SLICES[name].fallback()]))
}

export function createStore(storage) {
  const listeners = new Set()
  let state = { ...defaultData(), error: null, unreadable: [] }

  const emit = () => listeners.forEach(fn => fn())
  const keyOf = name => PREFIX + name

  function listUnreadable() {
    const keys = []
    for (let i = 0; i < storage.length; i++) {
      if (storage.key(i).startsWith(UNREADABLE)) keys.push(storage.key(i))
    }
    return keys.sort()
  }

  // Data that can't be read is copied aside before anything can overwrite it.
  // If even the copy fails, this throws and the original stays untouched.
  function setAside(name, raw) {
    if (listUnreadable().some(key => storage.getItem(key) === raw)) return
    storage.setItem(`${UNREADABLE}${name}-${Date.now()}`, raw)
  }

  function read(name) {
    const raw = storage.getItem(keyOf(name))
    if (raw === null) return SLICES[name].fallback()
    try {
      const value = JSON.parse(raw)
      if (SLICES[name].valid(value)) return value
    } catch { /* handled below */ }
    setAside(name, raw)
    return SLICES[name].fallback()
  }

  function readAll() {
    const data = Object.fromEntries(NAMES.map(name => [name, read(name)]))
    data.settings = { ...DEFAULT_SETTINGS, ...data.settings }
    return data
  }

  // All or nothing: if one write fails (storage full), earlier ones are undone.
  function write(changes) {
    const before = {}
    try {
      for (const [name, value] of Object.entries(changes)) {
        const old = storage.getItem(keyOf(name))
        storage.setItem(keyOf(name), JSON.stringify(value))
        before[name] = old
      }
    } catch (err) {
      for (const [name, raw] of Object.entries(before)) {
        if (raw === null) storage.removeItem(keyOf(name))
        else storage.setItem(keyOf(name), raw)
      }
      throw err
    }
  }

  // `change` gets the latest stored data, not this tab's copy, so a change made
  // in another tab is never overwritten. It returns only the slices it changed.
  function update(change) {
    try {
      const latest = readAll()
      const changes = change(latest)
      if (Object.keys(changes).length > 0) write(changes)
      state = { ...latest, ...changes, error: null, unreadable: listUnreadable() }
      emit()
      return true
    } catch (err) {
      console.error(err)
      state = { ...state, error: 'Your last change could not be saved. Browser storage may be full or blocked.' }
      emit()
      return false
    }
  }

  // Brings old data up to date and creates repeating transactions that are due.
  function refresh(today) {
    return update(latest => {
      const migrated = migrateRecurring(latest.transactions, latest.rules)
      const result = runRules(migrated.rules, migrated.transactions, today)
      const changes = {}
      if (result.rules !== latest.rules) changes.rules = result.rules
      if (result.transactions !== latest.transactions) changes.transactions = result.transactions
      return changes
    })
  }

  return {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    update,
    refresh,
    reload: () => update(() => ({})),
    readUnreadable: () => Object.fromEntries(listUnreadable().map(key => [key, storage.getItem(key)])),
    discardUnreadable() {
      listUnreadable().forEach(key => storage.removeItem(key))
      return update(() => ({}))
    },
  }
}
