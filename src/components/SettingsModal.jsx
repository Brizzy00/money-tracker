import { useState } from 'react'
import { Button, Field, Labelled, Modal } from './ui'

export default function SettingsModal({ settings, onSave, onExport, onImport, onCancel }) {
  const [day, setDay] = useState(String(settings.fiscalStartDay))
  const [error, setError] = useState('')

  function handleSubmit(e) {
    e.preventDefault()
    onSave({ fiscalStartDay: Math.max(1, Math.min(28, Math.round(Number(day)) || 25)) })
  }

  async function handleFile(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setError('')
    try {
      onImport(await file.text())
    } catch (err) {
      setError(`Nothing was changed. ${err.message}.`)
    }
  }

  return (
    <Modal title="Settings" onClose={onCancel} width={400}>
      <form onSubmit={handleSubmit}>
        <Labelled
          label="Usual payday (day of month)"
          hint="Used until your Salary for the period is recorded. After that, the period starts on the day it landed."
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <Field type="number" min={1} max={28} required value={day} onChange={e => setDay(e.target.value)} style={{ width: 90 }} />
            <Button type="submit" variant="primary">Save</Button>
          </div>
        </Labelled>
      </form>

      <div style={{ borderTop: '1px solid var(--border)', marginTop: '1.4rem', paddingTop: '1.2rem' }}>
        <h3 style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: 4 }}>Backup</h3>
        <p style={{ fontSize: '0.78rem', color: 'var(--text-3)', marginBottom: 12 }}>
          Your data exists only in this browser. Clearing browser data deletes it, so download a backup regularly.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Button onClick={onExport}>Download backup</Button>
          <label className="btn file-btn">
            Restore backup
            <input type="file" accept=".json,application/json" className="visually-hidden" onChange={handleFile} />
          </label>
        </div>
        {error && <p role="alert" style={{ color: 'var(--rose)', fontSize: '0.8rem', marginTop: 10 }}>{error}</p>}
      </div>
    </Modal>
  )
}
