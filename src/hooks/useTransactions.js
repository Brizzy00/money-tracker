import { useState, useEffect } from 'react'
import { parseLocalDate } from '../utils/format'

const STORAGE_KEY = 'money-tracker-transactions'

function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function save(transactions) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions))
}

function addInterval(date, interval) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  if (interval === 'daily') d.setDate(d.getDate() + 1)
  if (interval === 'weekly') d.setDate(d.getDate() + 7)
  if (interval === 'monthly') d.setMonth(d.getMonth() + 1)
  return d
}

function generateRecurring(transactions) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const newEntries = []
  const updates = {}

  transactions.filter(tx => tx.recurring).forEach(tx => {
    const base = parseLocalDate(tx.recurringLastRun ?? tx.date)

    let next = addInterval(base, tx.recurring)

    while (next <= today) {
      newEntries.push({
        ...tx,
        id: crypto.randomUUID(),
        date: toDateStr(next),
        recurring: null,
        recurringId: tx.id,
        recurringLastRun: null,
        createdAt: new Date().toISOString(),
      })
      next = addInterval(next, tx.recurring)
    }

    const generated = newEntries.filter(e => e.recurringId === tx.id)
    if (generated.length > 0) {
      updates[tx.id] = { recurringLastRun: generated.at(-1).date }
    }
  })

  return { newEntries, updates }
}

export function useTransactions() {
  const [transactions, setTransactions] = useState(() => {
    const loaded = load()
    const { newEntries, updates } = generateRecurring(loaded)
    if (newEntries.length === 0 && Object.keys(updates).length === 0) return loaded
    const updated = loaded.map(tx => updates[tx.id] ? { ...tx, ...updates[tx.id] } : tx)
    const result = [...newEntries, ...updated]
    save(result)
    return result
  })

  useEffect(() => {
    save(transactions)
  }, [transactions])

  function addTransaction(data) {
    const tx = { ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString() }
    setTransactions(prev => [tx, ...prev])
    return tx
  }

  function updateTransaction(id, data) {
    setTransactions(prev => prev.map(tx => tx.id === id ? { ...tx, ...data } : tx))
  }

  function deleteTransaction(id) {
    setTransactions(prev => prev.filter(tx => tx.id !== id))
  }

  return { transactions, addTransaction, updateTransaction, deleteTransaction }
}
