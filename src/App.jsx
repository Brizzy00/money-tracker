import { useCallback, useState } from 'react'
import { store, useStore, useToday } from './hooks/useStore'
import * as actions from './lib/actions'
import { buildBackup, parseBackup } from './lib/backup'
import { download } from './lib/csv'
import { compareMonths, periodContaining } from './utils/fiscal'
import { fmt } from './utils/format'
import Dashboard from './components/Dashboard'
import TransactionList from './components/TransactionList'
import TransactionForm from './components/TransactionForm'
import Budgets from './components/Budgets'
import Recurring from './components/Recurring'
import Accounts from './components/Accounts'
import MonthPicker from './components/MonthPicker'
import SettingsModal from './components/SettingsModal'
import StatementImport from './components/StatementImport'
import { Button, IconButton, Notice, Toast } from './components/ui'

const TABS = ['Dashboard', 'Transactions', 'Budgets', 'Recurring', 'Accounts']
const PERIOD_TABS = ['Dashboard', 'Transactions', 'Budgets']

export default function App() {
  const state = useStore()
  const today = useToday()
  const { transactions, rules, budgets, categories, accounts, settings } = state
  const { fiscalStartDay } = settings

  const [tab, setTab] = useState('Dashboard')
  const [modal, setModal] = useState(null) // { kind: 'transaction' | 'rule' | 'settings' | 'statement', ... }
  const [toast, setToast] = useState(null)
  const [pickedMonth, setPickedMonth] = useState(null) // null follows the current period

  const closeModal = useCallback(() => setModal(null), [])
  const closeToast = useCallback(() => setToast(null), [])

  const currentMonth = periodContaining(today, transactions, fiscalStartDay)
  const lastDate = transactions.reduce((max, t) => t.date > max ? t.date : max, today)
  const lastMonth = periodContaining(lastDate, transactions, fiscalStartDay)
  const selectedMonth = pickedMonth ?? currentMonth

  function pickMonth(ym) {
    setPickedMonth(compareMonths(ym, currentMonth) === 0 ? null : ym)
  }

  function saveTransaction(form) {
    if (actions.saveTransaction(modal.tx, form, today)) closeModal()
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

  function importStatement(txs) {
    if (!actions.addTransactions(txs)) return
    closeModal()
    setToast({
      message: `Imported ${txs.length} transaction${txs.length === 1 ? '' : 's'}`,
      undo: () => actions.deleteTransactions(txs.map(t => t.id)),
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

  const period = { selectedMonth, fiscalStartDay }

  return (
    <div style={{ minHeight: '100vh' }}>
      <header style={{
        background: 'rgba(9,9,11,0.88)', borderBottom: '1px solid var(--border)',
        backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)',
        position: 'sticky', top: 0, zIndex: 40,
      }}>
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 60, gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div aria-hidden="true" style={{
                width: 34, height: 34, borderRadius: 10, fontWeight: 700,
                background: 'var(--violet-dim)', border: '1px solid var(--violet-border)', color: 'var(--violet)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>₦</div>
              <h1 className="app-name">Money Tracker</h1>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {PERIOD_TABS.includes(tab) && (
                <MonthPicker value={selectedMonth} max={compareMonths(lastMonth, currentMonth) > 0 ? lastMonth : currentMonth} onChange={pickMonth} />
              )}
              <IconButton label="Settings" onClick={() => setModal({ kind: 'settings' })}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" />
                </svg>
              </IconButton>
              <Button variant="primary" onClick={() => setModal({ kind: 'transaction' })}>+ Add</Button>
            </div>
          </div>

          <nav style={{ display: 'flex', gap: 4, paddingBottom: 10, overflowX: 'auto' }}>
            {TABS.map(t => (
              <button
                key={t}
                aria-current={tab === t ? 'page' : undefined}
                onClick={() => setTab(t)}
                style={{
                  padding: '0.38rem 0.9rem', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0,
                  border: `1px solid ${tab === t ? 'var(--border-2)' : 'transparent'}`,
                  background: tab === t ? 'var(--surface-2)' : 'transparent',
                  color: tab === t ? 'var(--text)' : 'var(--text-3)',
                  fontSize: '0.82rem', fontWeight: 500,
                }}
              >
                {t}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main style={{ maxWidth: 900, margin: '0 auto', padding: '1.75rem 1.25rem 5rem' }}>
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

        {tab === 'Dashboard' && (
          <Dashboard
            {...period} transactions={transactions} budgets={budgets} rules={rules} accounts={accounts}
            today={today} currentMonth={currentMonth}
          />
        )}
        {tab === 'Transactions' && (
          <TransactionList
            {...period} transactions={transactions} accounts={accounts} today={today}
            onEdit={tx => setModal({ kind: 'transaction', tx })}
            onDelete={deleteTransaction}
            onAdd={() => setModal({ kind: 'transaction' })}
            onImport={() => setModal({ kind: 'statement' })}
          />
        )}
        {tab === 'Budgets' && <Budgets {...period} budgets={budgets} transactions={transactions} categories={categories} />}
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
        <StatementImport transactions={transactions} accounts={accounts} categories={categories} onImport={importStatement} onCancel={closeModal} />
      )}
      {modal?.kind === 'settings' && (
        <SettingsModal
          settings={settings} onExport={exportBackup} onImport={importBackup} onCancel={closeModal}
          onSave={changes => { if (actions.saveSettings(changes)) { setPickedMonth(null); closeModal() } }}
        />
      )}
      {toast && <Toast toast={toast} onClose={closeToast} />}
    </div>
  )
}
