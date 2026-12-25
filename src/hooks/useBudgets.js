import { useState, useEffect } from 'react'

const STORAGE_KEY = 'money-tracker-budgets'

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export function useBudgets() {
  const [budgets, setBudgets] = useState(load)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(budgets))
  }, [budgets])

  function setBudget(category, amount) {
    setBudgets(prev => ({ ...prev, [category]: amount }))
  }

  function clearBudget(category) {
    setBudgets(prev => {
      const next = { ...prev }
      delete next[category]
      return next
    })
  }

  return { budgets, setBudget, clearBudget }
}
