import { useCallback, useState } from 'react'
import { store, useStore, useToday } from './hooks/useStore'
import { useFileDrop } from './hooks/useFileDrop'
import * as actions from './lib/actions'
import { buildBackup, parseBackup } from './lib/backup'
import { download } from './lib/csv'
import { accountOf, touches } from './lib/money'
import { payeeOf } from './lib/smart'
import { compareMonths, periodContaining, periodRange, yearRange } from './utils/fiscal'
import { fmt } from './utils/format'
import Dashboard from './components/Dashboard'
import TransactionList from './components/TransactionList'
import TransactionForm from './components/TransactionForm'
import BankPicker from './components/BankPicker'
import Budgets from './components/Budgets'
import Recurring from './components/Recurring'
import Accounts from './components/Accounts'
import MonthPicker from './components/MonthPicker'
import SettingsModal from './components/SettingsModal'
import StatementImport from './components/StatementImport'
import { Button, Notice, Toast } from './components/ui'

const TABS = ['Dashboard', 'Transactions', 'Budgets', 'Recurring', 'Accounts']
const BANK_TABS = ['Dashboard', 'Transactions']
const PERIOD_TABS = ['Dashboard', 'Transactions', 'Budgets']

export default function App() {
  const state = useStore()
  const today = useToday()
  const { transactions, rules, budgets, categories, accounts, settings } = state
  const { fiscalStartDay } = settings

  const [tab, setTab] = useState('Dashboard')
  const [modal, setModal] = useState(null) // { kind: 'transaction' | 'rule' | 'settings' | 'statement', ... }
  const [pickedYear, setPickedYear] = useState(null) // null shows one month
  const [bankId, setBankId] = useState(null) // null shows every account
  const [toast, setToast] = useState(null)
  const [pickedMonth, setPickedMonth] = useState(null) // null follows the current period

  const closeModal = useCallback(() => setModal(null), [])
  const closeToast = useCallback(() => setToast(null), [])

  const dropStatement = useCallback(file => setModal({ kind: 'statement', file }), [])
  const dragging = useFileDrop(modal === null ? dropStatement : null)

  const currentMonth = periodContaining(today, transactions, fiscalStartDay)
  const lastDate = transactions.reduce((max, t) => t.date > max ? t.date : max, today)
  const lastMonth = periodContaining(lastDate, transactions, fiscalStartDay)
  const selectedMonth = pickedMonth ?? currentMonth

  // Budgets are monthly, so that page always shows a month.
  const canShowYear = BANK_TABS.includes(tab)
  const year = canShowYear ? pickedYear : null
  const thisYear = Number(today.slice(0, 4))

  // Periods always come from all transactions: payday is the same whichever bank
  // is showing.
  const tracked = accounts.filter(a => !a.untracked && (a.opening !== 0 || transactions.some(t => touches(t, a.id))))
  const bank = tracked.length > 1 ? tracked.find(a => a.id === bankId) ?? null : null
  const shown = bank ? transactions.filter(t => touches(t, bank.id)) : transactions

  function pickMonth(ym) {
    setPickedMonth(compareMonths(ym, currentMonth) === 0 ? null : ym)
  }

  function saveTransaction(form) {
    const before = modal.tx
    if (!actions.saveTransaction(before, form, today)) return
    closeModal()
    if (!before || (before.category === form.category && before.type === form.type)) return

    // Offer the same change for the payee's other transactions.
    const payee = payeeOf(before.description)
    const others = payee ? transactions.filter(t =>
      t.id !== before.id && t.type === before.type && t.category === before.category
      && accountOf(t) === form.accountId && payeeOf(t.description) === payee) : []
    if (others.length === 0) return
    const name = form.type === 'transfer' ? 'an own transfer' : form.category
    setToast({
      message: `Saved as ${name}. ${others.length} more from the same payee ${others.length === 1 ? 'is' : 'are'} still ${before.category}.`,
      action: `Change ${others.length === 1 ? 'it' : 'them'} too`,
      run: () => {
        if (actions.applyToAll(others.map(t => t.id), form)) {
          setToast({ message: `Changed ${others.length} more`, undo: () => actions.restoreTransactions(others) })
        }
      },
    })
  }

  function saveRule(form) {
    if (actions.saveRule(modal.rule, form, modal.next, today)) closeModal()
  }

  function deleteTransaction(tx) {
    if (actions.deleteTransaction(tx.id)) {
      setToast({ message: `Deleted ${tx.description || tx.category} (${fmt(tx.amount)})`, undo: () => actions.addTransactions([tx]) })
    }
  }

  function deleteRule(rule) {
    if (actions.deleteRule(rule.id)) {
      setToast({ message: `${rule.description || rule.category} will no longer repeat`, undo: () => actions.restoreRule(rule) })
    }
  }

  function importStatement(batch) {
    const previous = accounts
    if (!actions.importStatement(batch)) return
    closeModal()
    const count = batch.transactions.length
    setToast({
      message: `Imported ${count.toLocaleString()} transaction${count === 1 ? '' : 's'}`,
      undo: () => actions.undoImport(batch, previous),
    })
  }

  function exportBackup() {
    download(JSON.stringify(buildBackup(state), null, 2), `money-tracker-backup-${today}.json`, 'application/json')
  }

  // Throws if the file is invalid; the settings window shows the message.
  function importBackup(text) {
    const data = parseBackup(text, settings)
    const ok = confirm(
      `Replace everything in the app with this backup?\n\nNow: ${transactions.length} transactions\nBackup: ${data.transactions.length} transactions`,
    )
    if (!ok) return
    const previous = { transactions, rules, budgets, categories, accounts, settings }
    if (!actions.replaceAll(data)) return
    store.refresh(today)
    setPickedMonth(null)
    closeModal()
    setToast({ message: 'Backup restored', undo: () => actions.replaceAll(previous) })
  }

  const period = { selectedMonth, fiscalStartDay, allTransactions: transactions, year }

  return (
    <div>
      <header className="band">
        <div className="wrap">
          <div className="band-top">
            <h1 className="wordmark">Money Tracker</h1>
            <div className="band-actions">
              <button type="button" className="band-link" onClick={() => setModal({ kind: 'settings' })}>Settings</button>
              <Button variant="primary" onClick={() => setModal({ kind: 'transaction' })}>+ Add</Button>
            </div>
          </div>
          <nav className="tabs">
            {TABS.map(t => (
              <button type="button" key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>{t}</button>
            ))}
          </nav>
        </div>
        <div className="stripes" />
      </header>

      <main className="wrap">
        {state.error && <Notice>{state.error}</Notice>}
        {state.unreadable.length > 0 && (
          <Notice actions={<>
            <Button onClick={() => download(JSON.stringify(store.readUnreadable(), null, 2), `money-tracker-unreadable-${today}.json`, 'application/json')}>
              Download copy
            </Button>
            <Button onClick={() => { if (confirm('Permanently delete the unreadable copy?')) store.discardUnreadable() }}>Delete copy</Button>
          </>}>
            Some saved data was damaged and couldn’t be read. A copy was kept. Restore your latest backup from Settings.
          </Notice>
        )}

        {PERIOD_TABS.includes(tab) && (
          <div className="controls">
        {BANK_TABS.includes(tab) && tracked.length > 1 && (
          <BankPicker accounts={accounts} shown={tracked} transactions={transactions} today={today} value={bank?.id ?? null} onChange={setBankId} />
        )}
                  <MonthPicker
            value={selectedMonth} range={year ? yearRange(year) : periodRange(selectedMonth, transactions, fiscalStartDay)}
            max={compareMonths(lastMonth, currentMonth) > 0 ? lastMonth : currentMonth} onChange={pickMonth}
            year={year} thisYear={thisYear} maxYear={Math.max(thisYear, Number(lastDate.slice(0, 4)))}
            onYear={canShowYear ? setPickedYear : undefined}
          />
                  </div>
        )}

        {tab === 'Dashboard' && (
          <Dashboard
            {...period} transactions={shown} budgets={budgets} rules={rules} accounts={accounts} bank={bank}
            today={today} currentMonth={currentMonth} showsBalance={tracked.length > 1} onSeeAll={() => setTab('Transactions')}
          />
        )}
        {tab === 'Transactions' && (
          <TransactionList
            {...period} transactions={shown} accounts={accounts} bank={bank} today={today}
            onEdit={tx => setModal({ kind: 'transaction', tx })}
            onDelete={deleteTransaction}
            onAdd={() => setModal({ kind: 'transaction' })}
            onImport={() => setModal({ kind: 'statement' })}
          />
        )}
        {tab === 'Budgets' && <Budgets selectedMonth={selectedMonth} fiscalStartDay={fiscalStartDay} budgets={budgets} transactions={transactions} categories={categories} />}
        {tab === 'Recurring' && (
          <Recurring
            rules={rules} accounts={accounts} today={today}
            onEdit={(rule, next) => setModal({ kind: 'rule', rule, next })}
            onPause={rule => actions.pauseRule(rule.id)}
            onResume={rule => actions.resumeRuleById(rule.id, today)}
            onDelete={deleteRule}
          />
        )}
        {tab === 'Accounts' && (
          <Accounts
            accounts={accounts} transactions={transactions} rules={rules} today={today}
            onView={a => { setBankId(a.id); setTab('Dashboard') }}
            onSave={actions.saveAccount} onDelete={a => actions.deleteAccount(a.id)}
          />
        )}
      </main>

      {modal?.kind === 'transaction' && (
        <TransactionForm initial={modal.tx} today={today} categories={categories} accounts={accounts} onSave={saveTransaction} onCancel={closeModal} />
      )}
      {modal?.kind === 'rule' && (
        <TransactionForm rule initial={{ ...modal.rule, date: modal.next }} today={today} categories={categories} accounts={accounts} onSave={saveRule} onCancel={closeModal} />
      )}
      {modal?.kind === 'statement' && (
        <StatementImport file={modal.file} transactions={transactions} accounts={accounts} categories={categories} onImport={importStatement} onCancel={closeModal} />
      )}
      {modal?.kind === 'settings' && (
        <SettingsModal
          settings={settings} onExport={exportBackup} onImport={importBackup} onCancel={closeModal}
          onSave={changes => { if (actions.saveSettings(changes)) { setPickedMonth(null); closeModal() } }}
        />
      )}
      {dragging && <div className="drop-hint" aria-hidden="true"><p>Drop your bank statement to import it</p></div>}
      {toast && <Toast toast={toast} onClose={closeToast} />}
    </div>
  )
}
