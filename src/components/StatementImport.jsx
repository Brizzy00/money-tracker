import { useMemo, useState } from 'react'
import { Button, Field, Labelled, Modal } from './ui'
import { allCategories } from '../lib/categories'
import { detectColumns, detectDateOrder, makeCategoriser, markDuplicates, parseCSV, readStatement } from '../lib/csv'
import { fmt, fmtDay } from '../utils/format'

const COLUMN_LABELS = {
  date: 'Date', description: 'Description', amount: 'Amount (one column)', debit: 'Money out', credit: 'Money in',
}

export default function StatementImport({ transactions, accounts, categories, onImport, onCancel }) {
  const [accountId, setAccountId] = useState(accounts[0].id)
  const [rows, setRows] = useState(null)
  const [layout, setLayout] = useState(null)
  const [error, setError] = useState('')
  const [edits, setEdits] = useState({}) // row index -> { include?, category? }

  async function handleFile(e) {
    const file = e.target.files[0]
    if (!file) return
    setError('')
    setRows(null)
    try {
      const parsed = parseCSV(await file.text())
      if (parsed.length < 2) throw new Error('empty')
      const detected = detectColumns(parsed)
      const dates = parsed.slice(detected.headerRow + 1).map(r => r[detected.columns.date])
      setLayout({ ...detected, order: detectDateOrder(dates) })
      setRows(parsed)
      setEdits({})
    } catch {
      setError('No rows found. Export the statement from your bank as CSV and try again.')
    }
  }

  const { entries, skipped } = useMemo(() => {
    if (!rows) return { entries: [], skipped: 0 }
    const { entries, skipped } = readStatement(rows, layout)
    const categorise = makeCategoriser(transactions)
    return {
      skipped,
      entries: markDuplicates(entries, transactions, accountId)
        .map(e => ({ ...e, category: categorise(e.type, e.description) })),
    }
  }, [rows, layout, transactions, accountId])

  const final = entries.map((e, i) => ({ ...e, include: !e.duplicate, ...edits[i] }))
  const chosen = final.filter(e => e.include)
  const duplicates = entries.filter(e => e.duplicate).length
  const edit = (i, change) => setEdits(prev => ({ ...prev, [i]: { ...prev[i], ...change } }))

  function changeLayout(change) {
    setLayout(prev => ({ ...prev, ...change }))
    setEdits({})
  }

  function handleImport() {
    const createdAt = new Date().toISOString()
    onImport(chosen.map(({ date, type, amount, description, category }) => ({
      id: crypto.randomUUID(), date, type, amount, description, category, accountId, createdAt,
    })))
  }

  return (
    <Modal title="Import bank statement" onClose={onCancel} width={820}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          <Labelled label="CSV file" hint="The file is read in your browser and isn't uploaded.">
            <Field type="file" accept=".csv,.txt,text/csv" onChange={handleFile} style={{ maxWidth: '100%' }} />
          </Labelled>
          {accounts.length > 1 && (
            <Labelled label="Into account">
              <Field as="select" value={accountId} onChange={e => { setAccountId(e.target.value); setEdits({}) }}>
                {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Field>
            </Labelled>
          )}
        </div>

        {error && <p role="alert" style={{ color: 'var(--rose)', fontSize: '0.83rem' }}>{error}</p>}

        {rows && (
          <>
            <details open={entries.length === 0}>
              <summary style={{ cursor: 'pointer', fontSize: '0.83rem', color: 'var(--text-2)' }}>Columns and date format</summary>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
                {Object.entries(COLUMN_LABELS).map(([name, label]) => (
                  <Labelled key={name} label={label}>
                    <Field as="select" style={{ maxWidth: 170 }} value={layout.columns[name]}
                      onChange={e => changeLayout({ columns: { ...layout.columns, [name]: Number(e.target.value) } })}>
                      <option value={-1}>None</option>
                      {rows[layout.headerRow].map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                    </Field>
                  </Labelled>
                ))}
                <Labelled label="Date format">
                  <Field as="select" value={layout.order} onChange={e => changeLayout({ order: e.target.value })}>
                    <option value="dmy">Day / month / year</option>
                    <option value="mdy">Month / day / year</option>
                  </Field>
                </Labelled>
              </div>
            </details>

            <p style={{ fontSize: '0.83rem', color: 'var(--text-2)' }}>
              {entries.length} found
              {duplicates > 0 && ` · ${duplicates} already recorded, so not selected`}
              {skipped > 0 && ` · ${skipped} rows without a date and amount ignored`}
            </p>

            {final.length > 0 && (
              <div style={{ maxHeight: '42vh', overflow: 'auto', border: '1px solid var(--border)', borderRadius: 12 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <tbody>
                    {final.map((e, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--border)', opacity: e.include ? 1 : 0.6 }}>
                        <td style={{ padding: '0.5rem 0.7rem' }}>
                          <input type="checkbox" checked={e.include} aria-label={`Import ${e.description || 'row'} on ${e.date}`}
                            onChange={ev => edit(i, { include: ev.target.checked })} />
                        </td>
                        <td style={{ whiteSpace: 'nowrap', color: 'var(--text-2)' }}>{fmtDay(e.date, true)}</td>
                        <td style={{ padding: '0.5rem 0.7rem', minWidth: 160, overflowWrap: 'anywhere' }}>{e.description}</td>
                        <td>
                          <Field as="select" value={e.category} aria-label={`Category for ${e.description || 'row'}`}
                            style={{ padding: '0.3rem 0.5rem', fontSize: '0.8rem' }}
                            onChange={ev => edit(i, { category: ev.target.value })}>
                            {[...new Set([...allCategories(categories, e.type), e.category])].map(c => <option key={c}>{c}</option>)}
                          </Field>
                        </td>
                        <td style={{ padding: '0.5rem 0.7rem', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600, color: e.type === 'income' ? 'var(--gold)' : 'var(--rose)' }}>
                          {e.type === 'income' ? '+' : '−'}{fmt(e.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" disabled={chosen.length === 0} onClick={handleImport}>
            Import {chosen.length || ''} transaction{chosen.length === 1 ? '' : 's'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
