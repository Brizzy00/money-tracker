import { useState, useEffect } from 'react'

export default function SettingsModal({ settings, onSave, onCancel }) {
  const [fiscalStartDay, setFiscalStartDay] = useState(settings.fiscalStartDay)

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  function handleSave() {
    const day = Math.max(1, Math.min(28, Number(fiscalStartDay) || 25))
    onSave({ fiscalStartDay: day })
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        background: 'rgba(0,0,0,0.55)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem',
      }}
      onClick={onCancel}
    >
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 18,
          padding: '1.5rem',
          width: '100%', maxWidth: 380,
          display: 'flex', flexDirection: 'column', gap: '1.25rem',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text)', margin: 0 }}>
            Settings
          </h2>
          <button
            onClick={onCancel}
            style={{
              width: 28, height: 28, borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'transparent',
              color: 'var(--text-3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <path d="M1 1l9 9M10 1L1 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        </div>

        {/* Field */}
        <div>
          <label style={{
            display: 'block',
            fontSize: '0.82rem', fontWeight: 500,
            color: 'var(--text-2)',
            marginBottom: '0.5rem',
          }}>
            Pay date (day of month)
          </label>
          <input
            type="number"
            min={1} max={28}
            value={fiscalStartDay}
            onChange={e => setFiscalStartDay(e.target.value)}
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: 10,
              color: 'var(--text)',
              padding: '0.55rem 0.85rem',
              fontSize: '0.9rem',
              fontFamily: 'inherit',
              outline: 'none',
              width: 80,
            }}
          />
          <p style={{
            fontSize: '0.75rem', color: 'var(--text-3)',
            marginTop: '0.5rem', lineHeight: 1.6,
          }}>
            The app uses your actual Salary transactions to set period boundaries.
            This day is only used as a fallback when no salary is found for a period
            (e.g. the current month before pay arrives).
          </p>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            onClick={onCancel}
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: 10,
              color: 'var(--text-2)',
              padding: '0.5rem 1.1rem',
              fontSize: '0.85rem', fontWeight: 500,
              cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            style={{
              background: 'var(--violet)',
              border: 'none',
              borderRadius: 10,
              color: '#fff',
              padding: '0.5rem 1.1rem',
              fontSize: '0.85rem', fontWeight: 600,
              cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
