import { useState, useEffect } from 'react'

const STORAGE_KEY = 'money-tracker-settings'
const DEFAULTS    = { fiscalStartDay: 25 }

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}

export function useSettings() {
  const [settings, setSettings] = useState(() => ({ ...DEFAULTS, ...load() }))

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }, [settings])

  function updateSetting(key, value) {
    setSettings(prev => ({ ...prev, [key]: value }))
  }

  return { settings, updateSetting }
}
