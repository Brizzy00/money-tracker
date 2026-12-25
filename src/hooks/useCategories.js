import { useState, useEffect } from 'react'

const STORAGE_KEY = 'money-tracker-categories'

export const PRESET = {
  expense: ['Food & Drink', 'Housing', 'Transport', 'Shopping', 'Health', 'Entertainment', 'Bills', 'Other'],
  income: ['Salary', 'Freelance', 'Investment', 'Gift', 'Other'],
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : { expense: [], income: [] }
  } catch {
    return { expense: [], income: [] }
  }
}

export function useCategories() {
  const [custom, setCustom] = useState(load)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(custom))
  }, [custom])

  function allCategories(type) {
    return [...PRESET[type], ...custom[type].filter(c => !PRESET[type].includes(c))]
  }

  function addCategory(type, name) {
    const trimmed = name.trim()
    if (!trimmed || allCategories(type).includes(trimmed)) return false
    setCustom(prev => ({ ...prev, [type]: [...prev[type], trimmed] }))
    return true
  }

  function removeCategory(type, name) {
    setCustom(prev => ({ ...prev, [type]: prev[type].filter(c => c !== name) }))
  }

  return { custom, allCategories, addCategory, removeCategory }
}
