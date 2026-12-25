import { useEffect, useState, useSyncExternalStore } from 'react'
import { createStore } from '../lib/store'
import { toDateStr } from '../utils/dates'

export const store = createStore(window.localStorage)
store.refresh(toDateStr(new Date()))

// Another tab changed something.
window.addEventListener('storage', e => {
  if (e.key === null || e.key.startsWith('money-tracker-')) store.reload()
})

export function useStore() {
  return useSyncExternalStore(store.subscribe, store.getState)
}

// Today's date, kept current while the app stays open past midnight.
export function useToday() {
  const [today, setToday] = useState(() => toDateStr(new Date()))

  useEffect(() => {
    const check = () => setToday(toDateStr(new Date()))
    const timer = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  useEffect(() => { store.refresh(today) }, [today])

  return today
}
