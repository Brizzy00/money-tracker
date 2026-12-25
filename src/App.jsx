import { useState } from 'react'
import { useTransactions } from './hooks/useTransactions'
import { useBudgets } from './hooks/useBudgets'
import { useCategories } from './hooks/useCategories'
import { useSettings } from './hooks/useSettings'
import { currentFiscalMonth } from './utils/fiscal'
import Dashboard from './components/Dashboard'
import TransactionList from './components/TransactionList'
import TransactionForm from './components/TransactionForm'
import Budgets from './components/Budgets'
import MonthPicker from './components/MonthPicker'
import DataManager from './components/DataManager'
import SettingsModal from './components/SettingsModal'

const TABS = ['Dashboard', 'Transactions', 'Budgets']

export default function App() {
  const { settings, updateSetting } = useSettings()
  const { transactions, addTransaction, updateTransaction, deleteTransaction } = useTransactions()
  const { budgets, setBudget, clearBudget } = useBudgets()
  const { custom, allCategories, addCategory, removeCategory } = useCategories()
  const [tab, setTab] = useState('Dashboard')
  const [modal, setModal] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [selectedMonth, setSelectedMonth] = useState(() => currentFiscalMonth(settings.fiscalStartDay))

  function handleSave(data) {
    if (modal && typeof modal === 'object') {
      updateTransaction(modal.id, data)
    } else {
      addTransaction(data)
    }
    setModal(null)
  }

  function handleDelete(id) {
    if (confirm('Delete this transaction?')) deleteTransaction(id)
  }

  function handleSettingsSave(updates) {
    Object.entries(updates).forEach(([k, v]) => updateSetting(k, v))
    if (updates.fiscalStartDay !== undefined && updates.fiscalStartDay !== settings.fiscalStartDay) {
      setSelectedMonth(currentFiscalMonth(updates.fiscalStartDay))
    }
    setSettingsOpen(false)
  }

  const showMonthPicker = tab === 'Dashboard' || tab === 'Transactions' || tab === 'Budgets'
  const { fiscalStartDay } = settings

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      {/* ── Header ── */}
      <header style={{
        background: 'rgba(9,9,11,0.88)',
        borderBottom: '1px solid var(--border)',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        position: 'sticky',
        top: 0,
        zIndex: 40,
      }}>
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 1.25rem' }}>
          {/* Top row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 60 }}>
            {/* Logo */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 34, height: 34,
                borderRadius: 10,
                background: 'var(--violet-dim)',
                border: '1px solid var(--violet-border)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'var(--violet)',
                fontSize: '1rem',
                fontWeight: 700,
                lineHeight: 1,
              }}>
                ₦
              </div>
              <span style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text)', letterSpacing: '-0.01em' }}>
                Money Tracker
              </span>
            </div>

            {/* Right controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <DataManager />
              <button
                onClick={() => setSettingsOpen(true)}
                title="Settings"
                style={{
                  width: 34, height: 34, borderRadius: 10,
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-3)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer', transition: 'all 0.15s',
                  fontFamily: 'inherit',
                }}
                onMouseOver={e => { e.currentTarget.style.borderColor = 'var(--border-2)'; e.currentTarget.style.color = 'var(--text-2)' }}
                onMouseOut={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-3)' }}
              >
                <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
                  <path d="M7.5 9.5a2 2 0 100-4 2 2 0 000 4z" stroke="currentColor" strokeWidth="1.3"/>
                  <path d="M12.1 9.1l.9.5a.5.5 0 01.2.7l-1 1.7a.5.5 0 01-.7.2l-.9-.5a5 5 0 01-1 .6l-.1 1a.5.5 0 01-.5.4H8a.5.5 0 01-.5-.4l-.1-1a5 5 0 01-1-.6l-.9.5a.5.5 0 01-.7-.2l-1-1.7a.5.5 0 01.2-.7l.9-.5a5.1 5.1 0 010-1.2l-.9-.5a.5.5 0 01-.2-.7l1-1.7a.5.5 0 01.7-.2l.9.5a5 5 0 011-.6l.1-1A.5.5 0 018 3h2a.5.5 0 01.5.4l.1 1a5 5 0 011 .6l.9-.5a.5.5 0 01.7.2l1 1.7a.5.5 0 01-.2.7l-.9.5a5.1 5.1 0 010 1.2z" stroke="currentColor" strokeWidth="1.3"/>
                </svg>
              </button>
              {showMonthPicker && (
                <MonthPicker value={selectedMonth} onChange={setSelectedMonth} fiscalStartDay={fiscalStartDay} />
              )}
              <button
                onClick={() => setModal('add')}
                style={{
                  background: 'var(--violet)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '0.48rem 1.1rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 6,
                  transition: 'opacity 0.15s',
                  fontFamily: 'inherit',
                }}
                onMouseOver={e => e.currentTarget.style.opacity = '0.85'}
                onMouseOut={e => e.currentTarget.style.opacity = '1'}
              >
                <svg width="13" height="13" viewBox="0 0 13 13" fill="none"><path d="M6.5 1v11M1 6.5h11" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
                Add
              </button>
            </div>
          </div>

          {/* Tab row */}
          <div style={{ display: 'flex', gap: 4, paddingBottom: 10 }}>
            {TABS.map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                style={{
                  padding: '0.38rem 1rem',
                  borderRadius: 8,
                  border: tab === t ? '1px solid var(--border-2)' : '1px solid transparent',
                  background: tab === t ? 'var(--surface-2)' : 'transparent',
                  color: tab === t ? 'var(--text)' : 'var(--text-3)',
                  fontSize: '0.82rem',
                  fontWeight: tab === t ? 500 : 400,
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                  fontFamily: 'inherit',
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* ── Main ── */}
      <main style={{ maxWidth: 900, margin: '0 auto', padding: '1.75rem 1.25rem 4rem' }}>
        {tab === 'Dashboard' && (
          <Dashboard transactions={transactions} budgets={budgets} selectedMonth={selectedMonth} fiscalStartDay={fiscalStartDay} />
        )}
        {tab === 'Transactions' && (
          <TransactionList
            transactions={transactions}
            onEdit={tx => setModal(tx)}
            onDelete={handleDelete}
            onAdd={() => setModal('add')}
            selectedMonth={selectedMonth}
            fiscalStartDay={fiscalStartDay}
          />
        )}
        {tab === 'Budgets' && (
          <Budgets
            budgets={budgets}
            setBudget={setBudget}
            clearBudget={clearBudget}
            transactions={transactions}
            allCategories={allCategories}
            addCategory={addCategory}
            removeCategory={removeCategory}
            custom={custom}
            selectedMonth={selectedMonth}
            fiscalStartDay={fiscalStartDay}
          />
        )}
      </main>

      {/* ── Transaction modal ── */}
      {modal !== null && (
        <TransactionForm
          initial={typeof modal === 'object' ? modal : undefined}
          onSave={handleSave}
          onCancel={() => setModal(null)}
          allCategories={allCategories}
        />
      )}

      {/* ── Settings modal ── */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onSave={handleSettingsSave}
          onCancel={() => setSettingsOpen(false)}
        />
      )}
    </div>
  )
}
