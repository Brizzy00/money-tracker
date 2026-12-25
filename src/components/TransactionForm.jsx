import { useState, useEffect } from 'react'

const DEFAULT = {
  type: 'expense',
  amount: '',
  category: '',
  description: '',
  date: new Date().toISOString().slice(0, 10),
  recurring: null,
}

const fieldStyle = {
  width: '100%',
  background: 'var(--surface-2)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  color: 'var(--text)',
  padding: '0.6rem 0.85rem',
  fontSize: '0.88rem',
  fontFamily: 'inherit',
  outline: 'none',
  transition: 'border-color 0.15s, box-shadow 0.15s',
}

function Field({ as: Tag = 'input', style: extra, ...props }) {
  const [focused, setFocused] = useState(false)
  return (
    <Tag
      style={{
        ...fieldStyle,
        ...extra,
        ...(focused ? { borderColor: 'var(--violet)', boxShadow: '0 0 0 3px var(--violet-dim)' } : {}),
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      {...props}
    />
  )
}

export default function TransactionForm({ onSave, onCancel, initial, allCategories }) {
  const initForm = (src) => ({
    ...DEFAULT,
    ...src,
    category: src?.category ?? allCategories('expense')[0] ?? '',
  })

  // The form is mounted fresh each time the modal opens, so the useState
  // initializer is the only place `initial` needs to be read.
  const [form, setForm] = useState(() => initForm(initial))

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  function set(field, value) {
    setForm(prev => {
      const next = { ...prev, [field]: value }
      if (field === 'type') next.category = allCategories(value)[0] ?? ''
      return next
    })
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (!form.amount || isNaN(Number(form.amount)) || Number(form.amount) <= 0) return
    onSave({ ...form, amount: parseFloat(Number(form.amount).toFixed(2)) })
  }

  const cats = allCategories(form.type)

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem',
        background: 'rgba(0,0,0,0.65)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
      }}
      onClick={e => { if (e.target === e.currentTarget) onCancel() }}
    >
      <div style={{
        background: 'var(--surface)',
        border: '1px solid var(--border-2)',
        borderRadius: 20,
        width: '100%',
        maxWidth: 440,
        maxHeight: '90vh',
        overflowY: 'auto',
        boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '1.25rem 1.4rem',
          borderBottom: '1px solid var(--border)',
        }}>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text)', letterSpacing: '-0.01em' }}>
            {initial ? 'Edit transaction' : 'New transaction'}
          </h2>
          <button
            onClick={onCancel}
            style={{
              width: 28, height: 28, borderRadius: 8,
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              color: 'var(--text-2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', fontSize: '1.1rem', lineHeight: 1,
              fontFamily: 'inherit',
            }}
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

          {/* Type toggle */}
          <div style={{
            display: 'grid', gridTemplateColumns: '1fr 1fr',
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            padding: 4,
            gap: 4,
          }}>
            {[
              { value: 'expense', label: 'Expense', activeColor: 'var(--rose)', activeDim: 'var(--rose-dim)', activeBorder: 'var(--rose-border)' },
              { value: 'income',  label: 'Income',  activeColor: 'var(--gold)', activeDim: 'var(--gold-dim)', activeBorder: 'var(--gold-border)' },
            ].map(({ value, label, activeColor, activeDim, activeBorder }) => (
              <button
                key={value}
                type="button"
                onClick={() => set('type', value)}
                style={{
                  padding: '0.55rem',
                  borderRadius: 9,
                  border: form.type === value ? `1px solid ${activeBorder}` : '1px solid transparent',
                  background: form.type === value ? activeDim : 'transparent',
                  color: form.type === value ? activeColor : 'var(--text-3)',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                  fontFamily: 'inherit',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Amount */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-2)', marginBottom: 6 }}>
              Amount
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{
                position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
                color: 'var(--text-3)', fontWeight: 600, fontSize: '0.9rem', pointerEvents: 'none',
              }}>₦</span>
              <Field
                type="number"
                step="0.01" min="0.01"
                placeholder="0"
                required
                autoFocus
                value={form.amount}
                onChange={e => set('amount', e.target.value)}
                style={{ paddingLeft: 30, fontSize: '1rem', fontWeight: 500 }}
              />
            </div>
          </div>

          {/* Category */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-2)', marginBottom: 6 }}>
              Category
            </label>
            <Field as="select" value={form.category} onChange={e => set('category', e.target.value)}>
              {cats.map(c => <option key={c}>{c}</option>)}
            </Field>
          </div>

          {/* Description */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-2)', marginBottom: 6 }}>
              Description <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(optional)</span>
            </label>
            <Field
              type="text"
              placeholder="What was this for?"
              value={form.description}
              onChange={e => set('description', e.target.value)}
            />
          </div>

          {/* Date */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-2)', marginBottom: 6 }}>
              Date
            </label>
            <Field
              type="date"
              required
              value={form.date}
              onChange={e => set('date', e.target.value)}
            />
          </div>

          {/* Repeat */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-2)', marginBottom: 6 }}>
              Repeat
            </label>
            <Field as="select" value={form.recurring ?? ''} onChange={e => set('recurring', e.target.value || null)}>
              <option value="">Does not repeat</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </Field>
            {form.recurring && (
              <p style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: 6 }}>
                A new entry will be auto-created every {form.recurring === 'monthly' ? 'month' : form.recurring === 'weekly' ? 'week' : 'day'} from the date above.
              </p>
            )}
          </div>

          {/* Actions */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, paddingTop: 4 }}>
            <button
              type="button"
              onClick={onCancel}
              style={{
                padding: '0.65rem',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--surface-2)',
                color: 'var(--text-2)',
                fontSize: '0.88rem',
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'all 0.15s',
                fontFamily: 'inherit',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={{
                padding: '0.65rem',
                borderRadius: 10,
                border: 'none',
                background: 'var(--violet)',
                color: '#fff',
                fontSize: '0.88rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'opacity 0.15s',
                fontFamily: 'inherit',
              }}
              onMouseOver={e => e.currentTarget.style.opacity = '0.88'}
              onMouseOut={e => e.currentTarget.style.opacity = '1'}
            >
              {initial ? 'Save changes' : 'Add transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
