import { useEffect } from 'react'

const cx = (...names) => names.filter(Boolean).join(' ')

export function Field({ as: Tag = 'input', className, ...props }) {
  return <Tag className={cx('field', className)} {...props} />
}

export function Labelled({ label, hint, children }) {
  return (
    <label style={{ display: 'block' }}>
      <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 600, marginBottom: 5 }}>{label}</span>
      {children}
      {hint && <span className="quiet" style={{ display: 'block', marginTop: 6 }}>{hint}</span>}
    </label>
  )
}

export function Button({ variant, className, ...props }) {
  return <button type="button" className={cx('btn', variant === 'primary' && 'btn-primary', className)} {...props} />
}

export function IconButton({ label, className, ...props }) {
  return <button type="button" className={cx('icon-btn', className)} aria-label={label} title={label} {...props} />
}

export function Section({ title, note, action, children }) {
  return (
    <section style={{ minWidth: 0 }}>
      <div className="section-head">
        <div>
          <h2>{title}</h2>
          {note && <p className="quiet" style={{ marginTop: 4, maxWidth: '34rem' }}>{note}</p>}
        </div>
        {action}
      </div>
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
    <div className="backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth: width }}>
        <div className="dialog-head">
          <h2>{title}</h2>
          <IconButton label="Close" onClick={onClose}>×</IconButton>
        </div>
        <div className="dialog-body">{children}</div>
      </div>
    </div>
  )
}

export function Toast({ toast, onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, toast.action ? 15000 : 8000)
    return () => clearTimeout(timer)
  }, [toast, onClose])

  return (
    <div role="status" className="toast">
      <span>{toast.message}</span>
      <span style={{ display: 'flex' }}>
        {toast.undo && <button type="button" onClick={() => { toast.undo(); onClose() }}>Undo</button>}
        {toast.action && <button type="button" style={{ whiteSpace: 'nowrap' }} onClick={() => { onClose(); toast.run() }}>{toast.action}</button>}
        <button type="button" aria-label="Dismiss" onClick={onClose}>×</button>
      </span>
    </div>
  )
}

export function Notice({ children, actions }) {
  return (
    <div role="alert" className="notice">
      <span style={{ flex: '1 1 260px' }}>{children}</span>
      {actions && <span style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{actions}</span>}
    </div>
  )
}
