import { useState } from 'react'
import { currentFiscalMonth } from '../utils/fiscal'

export default function MonthPicker({ value, onChange, fiscalStartDay }) {
  const fiscal    = currentFiscalMonth(fiscalStartDay)
  const isCurrent = value.year === fiscal.year && value.month === fiscal.month

  function prev() {
    onChange(value.month === 0
      ? { year: value.year - 1, month: 11 }
      : { year: value.year, month: value.month - 1 })
  }

  function next() {
    if (isCurrent) return
    onChange(value.month === 11
      ? { year: value.year + 1, month: 0 }
      : { year: value.year, month: value.month + 1 })
  }

  const label = new Date(value.year, value.month, 1)
    .toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 2,
      background: 'var(--surface-2)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      padding: '3px 4px',
    }}>
      <NavBtn onClick={prev} disabled={false}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M7.5 9L4.5 6l3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </NavBtn>

      <span style={{
        fontSize: '0.78rem', fontWeight: 500,
        color: 'var(--text-2)',
        padding: '0 0.5rem',
        minWidth: 84, textAlign: 'center',
        userSelect: 'none',
      }}>
        {label}
      </span>

      <NavBtn onClick={next} disabled={isCurrent}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M4.5 3L7.5 6l-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </NavBtn>
    </div>
  )
}

function NavBtn({ onClick, disabled, children }) {
  const [h, setH] = useState(false)
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        width: 26, height: 26, borderRadius: 7,
        background: h && !disabled ? 'var(--surface-3)' : 'transparent',
        border: 'none',
        color: disabled ? 'var(--text-3)' : 'var(--text-2)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer',
        transition: 'background 0.15s, color 0.15s',
        opacity: disabled ? 0.3 : 1,
        fontFamily: 'inherit',
      }}
      onMouseEnter={() => setH(true)}
      onMouseLeave={() => setH(false)}
    >
      {children}
    </button>
  )
}
