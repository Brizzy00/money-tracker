const KEYS = {
  transactions: 'money-tracker-transactions',
  budgets: 'money-tracker-budgets',
  categories: 'money-tracker-categories',
}

function exportData() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    transactions: JSON.parse(localStorage.getItem(KEYS.transactions) || '[]'),
    budgets: JSON.parse(localStorage.getItem(KEYS.budgets) || '{}'),
    categories: JSON.parse(localStorage.getItem(KEYS.categories) || '{"expense":[],"income":[]}'),
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `money-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

function importData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = e => {
      try {
        const data = JSON.parse(e.target.result)
        if (!data.version || !Array.isArray(data.transactions)) {
          return reject(new Error('Invalid backup file'))
        }
        localStorage.setItem(KEYS.transactions, JSON.stringify(data.transactions))
        localStorage.setItem(KEYS.budgets, JSON.stringify(data.budgets ?? {}))
        localStorage.setItem(KEYS.categories, JSON.stringify(data.categories ?? { expense: [], income: [] }))
        resolve()
      } catch {
        reject(new Error('Could not parse file'))
      }
    }
    reader.readAsText(file)
  })
}

const btnStyle = {
  background: 'var(--surface-2)',
  color: 'var(--text-2)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  padding: '0.38rem 0.85rem',
  fontSize: '0.82rem',
  fontWeight: 500,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  transition: 'all 0.15s',
  fontFamily: 'inherit',
  whiteSpace: 'nowrap',
}

export default function DataManager() {
  function handleImport(e) {
    const file = e.target.files[0]
    if (!file) return
    importData(file)
      .then(() => {
        e.target.value = ''
        if (confirm('Backup restored! Reload the page to see your data?')) {
          window.location.reload()
        }
      })
      .catch(err => {
        alert(`Import failed: ${err.message}`)
        e.target.value = ''
      })
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      {/* Export */}
      <button
        style={btnStyle}
        onClick={exportData}
        title="Download a backup of all your data"
        onMouseOver={e => { e.currentTarget.style.background = 'var(--surface-3)'; e.currentTarget.style.color = 'var(--text)' }}
        onMouseOut={e => { e.currentTarget.style.background = 'var(--surface-2)'; e.currentTarget.style.color = 'var(--text-2)' }}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M6 1v7M3 5.5l3 3 3-3M1 9.5v1a.5.5 0 00.5.5h9a.5.5 0 00.5-.5v-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Export
      </button>

      {/* Import */}
      <label
        style={{ ...btnStyle, cursor: 'pointer' }}
        title="Restore from a backup file"
        onMouseOver={e => { e.currentTarget.style.background = 'var(--surface-3)'; e.currentTarget.style.color = 'var(--text)' }}
        onMouseOut={e => { e.currentTarget.style.background = 'var(--surface-2)'; e.currentTarget.style.color = 'var(--text-2)' }}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M6 8V1M3 3.5l3-3 3 3M1 9.5v1a.5.5 0 00.5.5h9a.5.5 0 00.5-.5v-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Import
        <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleImport} />
      </label>
    </div>
  )
}
