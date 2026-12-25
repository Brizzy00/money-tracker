import { useEffect, useState } from 'react'

const fieldStyle = {
  background: 'var(--surface-2)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  color: 'var(--text)',
  padding: '0.55rem 0.8rem',
  fontSize: '0.86rem',
  fontFamily: 'inherit',
  outline: 'none',
  transition: 'border-color 0.15s, box-shadow 0.15s',
}

export function Field({ as: Tag = 'input', style, ...props }) {
  const [focused, setFocused] = useState(false)
  return (
    <Tag
      style={{
        ...fieldStyle, ...style,
        ...(focused ? { border: '1px solid var(--violet)', boxShadow: '0 0 0 3px var(--violet-dim)' } : {}),
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      {...props}
    />
  )
}

export function Labelled({ label, hint, children }) {
  return (
    <label style={{ display: 'block' }}>
      <span style={{ display: 'block', fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-2)', marginBottom: 6 }}>{label}</span>
      {children}
      {hint && <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-3)', marginTop: 6 }}>{hint}</span>}
    </label>
  )
}

const variants = {
  primary: { background: 'var(--violet-strong)', border: '1px solid transparent', color: '#fff', fontWeight: 600 },
  soft:    { background: 'var(--violet-dim)', border: '1px solid var(--violet-border)', color: 'var(--violet)', fontWeight: 600 },
  ghost:   { background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text-2)', fontWeight: 500 },
}

export function Button({ variant = 'ghost', style, ...props }) {
  return (
    <button
      type="button"
      className="btn"
      style={{
        borderRadius: 10, padding: '0.5rem 0.9rem', fontSize: '0.83rem',
        cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
        ...variants[variant], ...style,
      }}
      {...props}
    />
  )
}

export function IconButton({ label, color = 'var(--text-2)', style, ...props }) {
  return (
    <button
      type="button"
      className="btn"
      aria-label={label}
      title={label}
      style={{
        width: 32, height: 32, borderRadius: 8, flexShrink: 0,
        border: '1px solid var(--border)', background: 'transparent', color,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer', fontFamily: 'inherit', ...style,
      }}
      {...props}
    />
  )
}

export function Card({ title, note, action, children, style }) {
  return (
    <section style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '1.4rem', minWidth: 0, ...style }}>
      {title && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: '1.1rem' }}>
          <div>
            <h2 style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text)' }}>{title}</h2>
            {note && <p style={{ fontSize: '0.8rem', color: 'var(--text-3)', marginTop: 3 }}>{note}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Modal({ title, onClose, children, width = 440 }) {
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 50, padding: '1rem',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
      }}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        role="dialog" aria-modal="true" aria-label={title}
        style={{
          background: 'var(--surface)', border: '1px solid var(--border-2)', borderRadius: 20,
          width: '100%', maxWidth: width, maxHeight: '90vh', overflowY: 'auto',
          boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
        }}
      >
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '1.1rem 1.4rem', borderBottom: '1px solid var(--border)',
        }}>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 600 }}>{title}</h2>
          <IconButton label="Close" onClick={onClose}>×</IconButton>
        </div>
        <div style={{ padding: '1.4rem' }}>{children}</div>
      </div>
    </div>
  )
}

export function Toast({ toast, onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 8000)
    return () => clearTimeout(timer)
  }, [toast, onClose])

  return (
    <div
      role="status"
      style={{
        position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', zIndex: 60,
        display: 'flex', alignItems: 'center', gap: 14, maxWidth: 'calc(100vw - 2rem)',
        background: 'var(--surface-3)', border: '1px solid var(--border-2)', borderRadius: 12,
        padding: '0.6rem 0.7rem 0.6rem 1rem', fontSize: '0.85rem', boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
      }}
    >
      <span>{toast.message}</span>
      {toast.undo && <Button variant="soft" onClick={() => { toast.undo(); onClose() }}>Undo</Button>}
      <IconButton label="Dismiss" onClick={onClose} style={{ border: 'none' }}>×</IconButton>
    </div>
  )
}

export function Notice({ children, actions }) {
  return (
    <div role="alert" style={{
      background: 'var(--rose-dim)', border: '1px solid var(--rose-border)', borderRadius: 12,
      padding: '0.8rem 1rem', marginBottom: '1.25rem', color: 'var(--rose)', fontSize: '0.84rem',
      display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between',
    }}>
      <span style={{ flex: '1 1 240px' }}>{children}</span>
      {actions && <span style={{ display: 'flex', gap: 8 }}>{actions}</span>}
    </div>
  )
}
