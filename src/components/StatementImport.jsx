import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Field, Labelled, Modal } from './ui'
import { allCategories } from '../lib/categories'
import { detectColumns, detectDateOrder, markDuplicates, readStatement } from '../lib/csv'
import { sum } from '../lib/money'
import { makeCategoriser } from '../lib/smart'
import { NEW_ACCOUNT, TRANSFER, buildImport, groupByPayee, hasTransactions, typeOf } from '../lib/importBatch'
import { PasswordNeeded, readStatementFile } from '../lib/readFile'
import { fmt, fmtDay } from '../utils/format'

const COLUMN_LABELS = {
  date: 'Date', description: 'Description', amount: 'Amount (one column)', debit: 'Money out', credit: 'Money in', balance: 'Balance',
}
const FIRST = 40

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

export default function StatementImport({ file: dropped, transactions, accounts, categories, onImport, onCancel }) {
  const [file, setFile] = useState(null)
  const [status, setStatus] = useState({ step: 'choose' }) // choose | reading | password | ready
  const [result, setResult] = useState(null) // { statement } or { rows }
  const [layout, setLayout] = useState(null)
  const [password, setPassword] = useState('')
  const [over, setOver] = useState(false)
  const [chosenAccount, setChosenAccount] = useState(null)
  const [newName, setNewName] = useState('')
  const [setsOpening, setSetsOpening] = useState(true)
  const [withDuplicates, setWithDuplicates] = useState(false)
  const [edits, setEdits] = useState({}) // group key -> { include?, category? }
  const [showAll, setShowAll] = useState(false)
  const [split, setSplit] = useState(() => new Set())
  const [view, setView] = useState('ask') // ask | all
  const latest = useRef(0)

  async function read(next, pass) {
    const run = ++latest.current
    const current = () => run === latest.current
    setFile(next)
    setNewName('')
    setChosenAccount(null)
    setResult(null)
    setEdits({})
    setShowAll(false)
    setSplit(new Set())
    setView('ask')
    setStatus({ step: 'reading' })
    try {
      const found = await readStatementFile(next, {
        password: pass,
        onProgress: (page, pages) => { if (current()) setStatus({ step: 'reading', page, pages }) },
      })
      if (!current()) return
      if (found.rows) {
        const detected = detectColumns(found.rows)
        const dates = found.rows.slice(detected.headerRow + 1).map(r => r[detected.columns.date])
        setLayout({ ...detected, order: detectDateOrder(dates) })
      }
      setResult(found)
      setPassword('')
      setStatus({ step: 'ready' })
    } catch (err) {
      if (!current()) return
      if (err instanceof PasswordNeeded) setStatus({ step: 'password', error: err.wrong ? err.message : null })
      else setStatus({ step: 'choose', error: `${err.message}.` })
    }
  }

  // A file dropped on the page before this window opened.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (dropped) read(dropped)
    const runs = latest
    return () => { runs.current++ }
  }, [dropped])

  const statement = result?.statement
  const source = statement?.source ?? result?.source
  const holder = statement?.holder ?? result?.holder
  const matching = source && (accounts.find(a => a.source === source) ?? accounts.find(a => a.name.toLowerCase().includes(source.toLowerCase())))
  const accountId = chosenAccount
    ?? matching?.id
    ?? (source && hasTransactions(accounts[0].id, transactions) ? NEW_ACCOUNT : accounts[0].id)

  const parsed = useMemo(() => {
    if (!result) return { entries: [], skipped: 0, sweeps: 0 }
    if (result.statement) return { ...result.statement, skipped: result.statement.unreadable }
    return readStatement(result.rows, layout, { holder: result.holder })
  }, [result, layout])

  const marked = useMemo(() => markDuplicates(parsed.entries, transactions, accountId), [parsed, transactions, accountId])
  const duplicates = marked.filter(e => e.duplicate).length
  const groups = useMemo(
    () => groupByPayee(marked.filter(e => withDuplicates || !e.duplicate), makeCategoriser(transactions, { holder }), split),
    [marked, withDuplicates, transactions, holder, split],
  )
  const final = groups.map(g => ({ include: true, ...g, ...edits[g.key] }))
  const chosen = final.filter(g => g.include)
  const count = chosen.reduce((n, g) => n + g.entries.length, 0)
  const edit = (key, change) => setEdits(prev => ({ ...prev, [key]: { ...prev[key], ...change } }))

  const isEmpty = accountId === NEW_ACCOUNT || !hasTransactions(accountId, transactions)
  // An unused starting account takes the bank's name.
  const target = accounts.find(a => a.id === accountId)
  const rename = Boolean(source && target && isEmpty && target.name === 'Main account')
  const canSetOpening = isEmpty && parsed.complete && parsed.opening !== null
  const own = final.filter(g => g.category === TRANSFER).reduce((n, g) => n + g.entries.length, 0)

  const asked = final.filter(g => g.ask)
  const open = asked.filter(g => g.include && g.category === 'Other')
  const asking = view === 'ask' && asked.length > 0
  const listed = asking ? asked : final

  function changeLayout(change) {
    setLayout(prev => ({ ...prev, ...change }))
    setEdits({})
  }

  function handleImport() {
    onImport(buildImport({
      groups: chosen, accounts, accountId, source, name: newName, rename,
      opening: canSetOpening && setsOpening ? parsed.opening : null,
    }))
  }

  const dropProps = {
    onDragOver: e => { e.preventDefault(); setOver(true) },
    onDragLeave: () => setOver(false),
    onDrop: e => {
      e.preventDefault()
      setOver(false)
      if (e.dataTransfer.files[0]) read(e.dataTransfer.files[0])
    },
  }

  return (
    <Modal title="Import bank statement" onClose={onCancel} width={status.step === 'ready' ? 860 : 520}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
        <label className={over ? 'drop-zone is-over' : 'drop-zone'} {...dropProps}>
          <strong style={{ overflowWrap: 'anywhere' }}>{file ? file.name : 'Drop your statement here, or choose a file'}</strong>
          <span className="quiet" style={{ display: 'block', marginTop: 4 }}>
            {file ? 'Drop or choose another file to replace it.' : 'PDF, CSV or Excel from any bank. It’s read on this device and never uploaded.'}
          </span>
          <input
            type="file" aria-label="Statement file" className="visually-hidden" accept=".pdf,.csv,.txt,.xlsx,.xls"
            onChange={e => { const next = e.target.files[0]; e.target.value = ''; if (next) read(next) }}
          />
        </label>

        {status.error && status.step === 'choose' && <p role="alert" className="is-bad">{status.error}</p>}
        {status.step === 'reading' && (
          <p role="status">{status.pages ? `Reading page ${status.page} of ${status.pages}…` : 'Opening the file…'}</p>
        )}

        {status.step === 'password' && (
          <form onSubmit={e => { e.preventDefault(); read(file, password) }}>
            <Labelled label="PDF password" hint="Your bank usually gives this in the email the statement came with. It isn’t saved.">
              <span style={{ display: 'flex', gap: 8 }}>
                <Field type="password" required autoFocus autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
                <Button type="submit" variant="primary">Open</Button>
              </span>
            </Labelled>
            {status.error && <p role="alert" className="is-bad" style={{ marginTop: 8 }}>{status.error}.</p>}
          </form>
        )}

        {status.step === 'ready' && (
          <>
            {result.rows && (
              <details open={parsed.entries.length === 0 || Boolean(parsed.difference) || parsed.unclear}>
                <summary style={{ cursor: 'pointer' }}>Columns and date format</summary>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
                  {Object.entries(COLUMN_LABELS).map(([name, label]) => (
                    <Labelled key={name} label={label}>
                      <Field as="select" style={{ maxWidth: 170 }} value={layout.columns[name]}
                        onChange={e => changeLayout({ columns: { ...layout.columns, [name]: Number(e.target.value) } })}>
                        <option value={-1}>None</option>
                        {result.rows[layout.headerRow].map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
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
            )}

            <div>
              <p style={{ fontWeight: 600 }}>
                {plural(parsed.entries.length, 'transaction')} found{duplicates > 0 && `, ${duplicates.toLocaleString()} already recorded`}.
              </p>
              {parsed.difference === 0 && (
                <p className="is-in">
                  {parsed.complete
                    ? `Checked: these add up exactly to the closing balance of ${fmt(parsed.closing)}.`
                    : 'Checked: every row adds up to the statement’s own balances.'}
                </p>
              )}
              {Boolean(parsed.difference) && (
                <p role="alert" className="is-bad">
                  These are {fmt(Math.abs(parsed.difference))} away from the statement’s closing balance, so something may be missing or read wrongly.{result.rows && ' Check the columns above.'}
                </p>
              )}
              {parsed.unclear && (
                <p role="alert" className="is-bad">This statement doesn’t show which amounts came in and which went out, so all are listed as money in. Check the columns above.</p>
              )}
              {parsed.difference === null && !parsed.unclear && parsed.entries.length > 0 && (
                <p className="quiet">There’s no running balance to check these against, so compare the totals with your bank.</p>
              )}
              {statement?.reversed > 0 && <p className="quiet">Left out {plural(statement.reversed, 'failed transfer')} that the bank reversed.</p>}
              {parsed.sweeps > 0 && <p className="quiet">Left out {plural(parsed.sweeps, 'automatic OWealth move')}, which would count your money twice.</p>}
              {own > 0 && <p className="quiet">{plural(own, 'transfer')} between your own accounts won’t count as income or spending.</p>}
              {parsed.skipped > 0 && <p className="quiet">{plural(parsed.skipped, 'row')} without a date and amount ignored.</p>}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: '0.8rem 1.5rem' }}>
              <Labelled label="Into account">
                <Field as="select" value={accountId} onChange={e => { setChosenAccount(e.target.value); setEdits({}) }}>
                  {accounts.filter(a => !a.untracked).map(a => <option key={a.id} value={a.id}>{a.name}{rename && a.id === accountId ? ` (renamed to ${source})` : ''}</option>)}
                  <option value={NEW_ACCOUNT}>New account{source ? `: ${source}` : ''}</option>
                </Field>
              </Labelled>
              {accountId === NEW_ACCOUNT && (
                <Labelled label="Account name">
                  <Field value={newName} placeholder={source ?? 'e.g. GTBank'} onChange={e => setNewName(e.target.value)} />
                </Labelled>
              )}
              {canSetOpening && (
                <label style={{ display: 'flex', gap: 10, alignItems: 'center', paddingBottom: 8 }}>
                  <input type="checkbox" checked={setsOpening} onChange={e => setSetsOpening(e.target.checked)} />
                  Set its opening balance to {fmt(parsed.opening)}
                </label>
              )}
              {duplicates > 0 && (
                <label style={{ display: 'flex', gap: 10, alignItems: 'center', paddingBottom: 8 }}>
                  <input type="checkbox" checked={withDuplicates} onChange={e => setWithDuplicates(e.target.checked)} />
                  Also import the {duplicates.toLocaleString()} already recorded
                </label>
              )}
            </div>

            {final.length > 0 && (
              <div>
                {asked.length > 0 && (
                  <div className="segments" role="group" aria-label="Show" style={{ maxWidth: 420, marginBottom: 10 }}>
                    <button type="button" aria-pressed={asking} onClick={() => { setView('ask'); setShowAll(false) }}>Needs your answer ({asked.length})</button>
                    <button type="button" aria-pressed={!asking} onClick={() => { setView('all'); setShowAll(false) }}>All ({final.length})</button>
                  </div>
                )}
                <p className="quiet" style={{ marginBottom: 8 }} aria-live="polite">
                  {asking
                    ? open.length > 0
                      ? `The statement doesn’t say what these were for. ${plural(open.length, 'payee')} left, worth ${fmt(sum(open, g => g.total))}. Your answers are remembered next time, and anything you skip is saved as Other.`
                      : 'All answered.'
                    : 'Biggest first. A category applies to every payment in that row. If your salary is paid into this account, set it to Salary.'}
                </p>
                <div style={{ maxHeight: '45vh', overflow: 'auto', borderBlock: '1px solid var(--line)' }}>
                  <table className="payees">
                    <thead>
                      <tr><th><span className="visually-hidden">Import</span></th><th>Payee</th><th>Category</th><th style={{ textAlign: 'right' }}>Total</th></tr>
                    </thead>
                    <tbody>
                      {(showAll ? listed : listed.slice(0, FIRST)).map(g => (
                        <tr key={g.key} style={{ opacity: g.include ? 1 : 0.6 }}>
                          <td>
                            <input type="checkbox" checked={g.include} aria-label={`Import ${g.label}`}
                              onChange={e => edit(g.key, { include: e.target.checked })} />
                          </td>
                          <td style={{ overflowWrap: 'anywhere' }}>
                            {g.label}
                            <span className="quiet" style={{ display: 'block' }}>
                              {g.entries.length === 1 ? fmtDay(g.entries[0].date, true) : `${g.entries.length} times`}
                              {g.entries.length > 1 && (
                                <button type="button" className="link" aria-label={`Set each payment for ${g.label}`}
                                  onClick={() => setSplit(prev => new Set(prev).add(g.base))}>
                                  Set one by one
                                </button>
                              )}
                            </span>
                          </td>
                          <td>
                            <Field as="select" value={g.category} aria-label={`Category for ${g.label}`}
                              onChange={e => edit(g.key, { category: e.target.value })}>
                              {[...new Set([...allCategories(categories, g.flow === 'in' ? 'income' : 'expense'), g.category])]
                                .filter(c => c !== TRANSFER).map(c => <option key={c}>{c}</option>)}
                              <option value={TRANSFER}>Own transfer</option>
                            </Field>
                          </td>
                          <td className={typeOf(g) === 'income' ? 'amount is-in' : 'amount'}>
                            {g.flow === 'in' ? '+' : '−'}{fmt(g.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!showAll && listed.length > FIRST && (
                  <Button onClick={() => setShowAll(true)} style={{ marginTop: 10 }}>Show {plural(listed.length - FIRST, 'more payee')}</Button>
                )}
              </div>
            )}
          </>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button onClick={onCancel}>Cancel</Button>
          {status.step === 'ready' && (
            <Button variant="primary" disabled={count === 0} onClick={handleImport}>
              Import {count > 0 ? plural(count, 'transaction') : 'transactions'}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
