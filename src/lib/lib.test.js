import { describe, expect, it, vi } from 'vitest'
import { addMonths } from '../utils/dates'
import { fmt, fmtWhole, shortName } from '../utils/format'
import { periodContaining, periodRange, shiftMonth } from '../utils/fiscal'
import { migrateRecurring, nextOccurrence, occurrencesBetween, resumeRule, runRules, upcoming } from './recurring'
import { accountBalance, safeToSpend, sum, totals } from './money'
import { createStore, defaultData } from './store'
import { buildBackup, parseBackup } from './backup'
import { detectColumns, detectDateOrder, markDuplicates, parseAmount, parseCSV, parseDate, readStatement, toCSV } from './csv'
import { makeCategoriser } from './smart'

const salary = date => ({ id: date, type: 'income', category: 'Salary', amount: 1000, date })
const expense = (date, amount, extra) => ({ id: `${date}-${amount}`, type: 'expense', category: 'Other', amount, date, ...extra })
const rule = extra => ({ id: 'r', type: 'expense', category: 'Bills', amount: 100, description: 'Rent', accountId: 'main', interval: 'monthly', anchor: '2026-01-31', lastRun: '2026-01-31', paused: false, ...extra })

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    get length() { return map.size },
    key: i => [...map.keys()][i],
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem: vi.fn((k, v) => { map.set(k, String(v)) }),
    removeItem: k => { map.delete(k) },
    map,
  }
}

describe('formatting', () => {
  it('shows exact amounts', () => {
    expect(fmt(12345)).toBe('₦12,345')
    expect(fmt(12345.5)).toBe('₦12,345.50')
    expect(fmt(-50)).toBe('−₦50')
  })
  it('drops kobo where they’re clutter', () => {
    expect(fmtWhole(1234.5)).toBe('₦1,235')
    expect(fmtWhole(-0.2)).toBe('₦0')
  })
  it('shortens bank descriptions', () => {
    expect(shortName('Transfer to GRACE ADA OBI, for fuel')).toBe('Grace Ada Obi')
    expect(shortName('Mama Put Kitchen')).toBe('Mama Put Kitchen')
    expect(shortName(undefined)).toBe('')
  })
})

describe('pay periods', () => {
  it('moves to the new period as soon as an early salary lands', () => {
    const txs = [salary('2026-12-23'), salary('2026-11-25')]
    const now = periodContaining('2026-12-24', txs, 25)
    expect(now).toEqual({ year: 2027, month: 0 })
    expect(periodRange(now, txs, 25)).toEqual({ start: '2026-12-23', end: '2027-01-24' })
  })
  it('extends the old period up to a late salary', () => {
    expect(periodRange({ year: 2026, month: 11 }, [salary('2026-12-29')], 25)).toEqual({ start: '2026-11-25', end: '2026-12-28' })
  })
  it('handles a payday early in the month', () => {
    const txs = ['2026-05-05', '2026-06-05', '2026-07-05'].map(salary)
    expect(periodContaining('2026-07-08', txs, 5)).toEqual({ year: 2026, month: 6 })
    expect(periodRange({ year: 2026, month: 5 }, txs, 5)).toEqual({ start: '2026-06-05', end: '2026-07-04' })
    expect(periodRange({ year: 2026, month: 6 }, txs, 5)).toEqual({ start: '2026-07-05', end: '2026-08-04' })
  })
  it('uses calendar months for a payday on the 1st', () => {
    expect(periodRange({ year: 2026, month: 1 }, [], 1)).toEqual({ start: '2026-02-01', end: '2026-02-28' })
  })
  it('picks the salary closest to payday, whatever order they were added in', () => {
    const txs = [salary('2026-06-02'), salary('2026-05-26')]
    for (const list of [txs, [...txs].reverse()]) {
      expect(periodRange({ year: 2026, month: 5 }, list, 25).start).toBe('2026-05-26')
    }
  })
  it('has no gaps, overlaps or empty periods for any payday', () => {
    for (let day = 1; day <= 28; day++) {
      const txs = []
      for (let m = 0; m < 24; m += 2) {
        const [y, mo] = [2026 + Math.floor(m / 12), m % 12]
        txs.push(salary(`${y}-${String(mo + 1).padStart(2, '0')}-${String(1 + (m * 7 + day) % 28).padStart(2, '0')}`))
      }
      let ym = { year: 2026, month: 0 }
      for (let i = 0; i < 26; i++) {
        const { start, end } = periodRange(ym, txs, day)
        expect(start <= end).toBe(true)
        expect(periodContaining(start, txs, day)).toEqual(ym)
        expect(periodContaining(end, txs, day)).toEqual(ym)
        ym = shiftMonth(ym, 1)
      }
    }
  })
})

describe('repeating transactions', () => {
  it('uses the last day of short months, then returns to the 31st', () => {
    expect(occurrencesBetween(rule(), '2026-01-31', '2026-05-31')).toEqual(['2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31'])
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
  })
  it('creates what is due once, even if run again', () => {
    const first = runRules([rule()], [], '2026-03-31')
    expect(first.transactions.map(t => t.date)).toEqual(['2026-02-28', '2026-03-31'])
    const again = runRules([rule()], first.transactions, '2026-03-31')
    expect(again.transactions).toBe(first.transactions)
    expect(runRules(first.rules, first.transactions, '2026-03-31').rules).toBe(first.rules)
  })
  it('does nothing while paused and does not catch up afterwards', () => {
    const paused = rule({ interval: 'weekly', anchor: '2026-01-01', lastRun: '2026-01-01', paused: true })
    expect(runRules([paused], [], '2026-02-10').transactions).toEqual([])
    const resumed = resumeRule(paused, '2026-02-10')
    expect(runRules([resumed], [], '2026-02-12').transactions.map(t => t.date)).toEqual(['2026-02-12'])
  })
  it('finds the next date', () => {
    expect(nextOccurrence(rule(), '2026-02-10')).toBe('2026-02-28')
    expect(nextOccurrence(rule({ lastRun: '2026-02-28' }), '2026-02-28')).toBe('2026-03-31')
    expect(nextOccurrence(rule({ anchor: '2026-09-15', lastRun: '2026-02-28' }), '2026-03-01')).toBe('2026-09-15')
  })
  it('lists upcoming entries without repeating today’s', () => {
    const r = rule({ interval: 'weekly', anchor: '2026-03-02', lastRun: '2026-03-09' })
    expect(upcoming([r], '2026-03-09', '2026-03-23').map(u => u.date)).toEqual(['2026-03-16', '2026-03-23'])
  })
  it('converts the old format and recovers from earlier drift', () => {
    const old = [{ ...expense('2026-01-31', 100), id: 'a', recurring: 'monthly', recurringLastRun: '2026-04-03' }, { ...expense('2026-02-01', 5), recurring: null }]
    const { transactions, rules } = migrateRecurring(old, [])
    expect(transactions.some(t => 'recurring' in t || 'recurringLastRun' in t)).toBe(false)
    expect(transactions[0].recurringId).toBe('a')
    expect(nextOccurrence(rules[0], '2026-04-10')).toBe('2026-04-30')
    expect(migrateRecurring(old, rules).rules).toHaveLength(1)
  })
})

describe('money', () => {
  const accounts = [
    { id: 'main', name: 'Bank', opening: 1000, everyday: true },
    { id: 's', name: 'Savings', opening: 0, everyday: false },
  ]
  it('adds decimals exactly', () => {
    expect(sum([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3)
  })
  it('moves transfers between accounts without counting them as spending', () => {
    const txs = [{ ...expense('2026-03-01', 300), type: 'transfer', accountId: 'main', toAccountId: 's' }]
    expect(accounts.map(a => accountBalance(a, txs, '2026-03-02'))).toEqual([700, 300])
    expect(totals(txs)).toEqual({ income: 0, expense: 0, net: 0 })
  })
  it('ignores future transactions in the balance', () => {
    expect(accountBalance(accounts[0], [expense('2026-03-05', 100)], '2026-03-04')).toBe(1000)
  })
  it('sets aside bills and savings due before payday', () => {
    const result = safeToSpend({
      accounts, today: '2026-03-10', periodEnd: '2026-03-19',
      transactions: [expense('2026-03-12', 50), expense('2026-03-25', 999)],
      rules: [
        rule({ anchor: '2026-02-15', lastRun: '2026-02-15', amount: 200 }),
        rule({ id: 't', type: 'transfer', toAccountId: 's', anchor: '2026-02-19', lastRun: '2026-02-19', amount: 150 }),
        rule({ id: 'i', type: 'income', anchor: '2026-02-18', lastRun: '2026-02-18', amount: 5000 }),
        rule({ id: 'p', paused: true, anchor: '2026-02-16', lastRun: '2026-02-16', amount: 70 }),
      ],
    })
    expect(result).toEqual({ balance: 1000, committed: 400, amount: 600, daysLeft: 10, perDay: 60, payday: '2026-03-20' })
  })
})

describe('storage', () => {
  it('keeps a copy of unreadable data before anything overwrites it', () => {
    const storage = fakeStorage({ 'money-tracker-transactions': '[{"id":' })
    const store = createStore(storage)
    store.refresh('2026-03-01')
    expect(storage.getItem('money-tracker-transactions')).toBe('[{"id":')
    store.update(s => ({ transactions: [expense('2026-03-01', 1), ...s.transactions] }))
    expect(store.getState().unreadable).toHaveLength(1)
    expect(Object.values(store.readUnreadable())).toEqual(['[{"id":'])
    expect(store.getState().transactions).toHaveLength(1)
  })
  it('does not lose changes made in another tab', () => {
    const storage = fakeStorage()
    const [a, b] = [createStore(storage), createStore(storage)]
    a.refresh('2026-03-01'); b.refresh('2026-03-01')
    a.update(s => ({ transactions: [expense('2026-03-01', 1), ...s.transactions] }))
    b.update(s => ({ transactions: [expense('2026-03-01', 2), ...s.transactions] }))
    expect(b.getState().transactions.map(t => t.amount)).toEqual([2, 1])
  })
  it('undoes a partial write and reports the failure', () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    const storage = fakeStorage({ 'money-tracker-transactions': '[]' })
    const store = createStore(storage)
    store.refresh('2026-03-01')
    const set = storage.setItem.getMockImplementation()
    storage.setItem.mockImplementation((k, v) => { if (k.endsWith('budgets')) throw new Error('full'); set(k, v) })
    expect(store.update(() => ({ transactions: [expense('2026-03-01', 1)], budgets: { Other: 5 } }))).toBe(false)
    expect(storage.getItem('money-tracker-transactions')).toBe('[]')
    expect(store.getState().transactions).toEqual([])
    expect(store.getState().error).toBeTruthy()
  })
  it('loads data saved by the first version', () => {
    const store = createStore(fakeStorage({
      'money-tracker-transactions': JSON.stringify([{ ...expense('2026-01-31', 100), id: 'a', recurring: 'monthly' }]),
      'money-tracker-settings': '{"fiscalStartDay":20}',
    }))
    store.refresh('2026-03-01')
    const s = store.getState()
    expect(s.transactions.map(t => t.date)).toEqual(['2026-02-28', '2026-01-31'])
    expect(s.rules).toHaveLength(1)
    expect(s.settings.fiscalStartDay).toBe(20)
  })
})

describe('backup', () => {
  const settings = { fiscalStartDay: 25 }
  const file = extra => JSON.stringify({ version: 1, transactions: [expense('2026-03-01', 10)], ...extra })
  it('round-trips everything, including settings', () => {
    const state = { ...defaultData(), transactions: [expense('2026-03-01', 10, { accountId: 'main' })], rules: [rule()], budgets: { Bills: 5 }, settings: { fiscalStartDay: 3 } }
    expect(parseBackup(JSON.stringify(buildBackup(state)), settings)).toEqual(state)
  })
  it('accepts version 1 files and keeps the current settings', () => {
    const data = parseBackup(file({ transactions: [{ ...expense('2026-03-01', 10), recurring: 'weekly', recurringLastRun: null }] }), settings)
    expect(data.settings).toBe(settings)
    expect(data.rules).toHaveLength(1)
    expect(data.accounts).toHaveLength(1)
  })
  it.each([
    ['not json', /not valid JSON/],
    ['{}', /not a Money Tracker backup/],
    [file({ version: 3 }), /newer version/],
    [file({ transactions: [expense('2026-02-30', 10)] }), /Transaction 1 has an invalid date/],
    [file({ transactions: [expense('2026-03-01', -4)] }), /invalid amount/],
    [file({ transactions: [expense('2026-03-01', 4, { accountId: 'x' })] }), /account that isn't in the file/],
    [file({ transactions: [expense('2026-03-01', 4), expense('2026-03-01', 4)] }), /duplicate/],
    [file({ budgets: { Bills: 'lots' } }), /budgets are invalid/],
    [file({ settings: {} }), /payday setting/],
  ])('rejects invalid file %#', (text, message) => {
    expect(() => parseBackup(text, settings)).toThrow(message)
  })
})

describe('bank statements', () => {
  const statement = [
    'Account Name:,TEST USER',
    'Trans. Date,Value Date,Narration,Debit,Credit,Balance',
    '01/03/2026,01/03/2026,"POS, SHOPRITE ""LEKKI""","12,500.50",,"87,499.50"',
    '13/03/2026,13/03/2026,SALARY MARCH,,"250,000.00","337,499.50"',
    ',,Closing balance,,,"337,499.50"',
  ].join('\r\n')

  it('reads a statement with separate debit and credit columns', () => {
    const rows = parseCSV(statement)
    const layout = detectColumns(rows)
    expect(layout).toMatchObject({ headerRow: 1, columns: { date: 0, description: 2, amount: -1, debit: 3, credit: 4 } })
    expect(readStatement(rows, { ...layout, order: 'dmy' })).toMatchObject({
      skipped: 0,
      sweeps: 0,
      entries: [
        { date: '2026-03-01', flow: 'out', amount: 12500.5, description: 'POS, SHOPRITE "LEKKI"', own: false },
        { date: '2026-03-13', flow: 'in', amount: 250000, description: 'SALARY MARCH', own: false },
      ],
    })
  })
  it('reads a signed amount column with semicolons', () => {
    const rows = parseCSV('Date;Description;Amount\n2026-03-01;Lunch;-20\n2026-03-02;Gift;50')
    expect(readStatement(rows, { ...detectColumns(rows), order: 'dmy' }).entries.map(e => [e.flow, e.amount])).toEqual([['out', 20], ['in', 50]])
  })
  it.each([['₦1,200.00', 1200], ['(45.10)', -45.1], ['-3', -3], ['300 DR', -300], ['NGN 5 CR', 5], ['1.234,56', 1234.56], ['', null], ['n/a', null], ['--', null]])(
    'parses amount %s', (text, value) => expect(parseAmount(text)).toBe(value))
  it.each([['05/03/2026', '2026-03-05'], ['5-Mar-26', '2026-03-05'], ['05 March 2026', '2026-03-05'], ['2026-03-05 10:22:01', '2026-03-05'], ['Mar 5, 2026', '2026-03-05'], ['31/02/2026', null], ['Total', null]])(
    'parses date %s', (text, value) => expect(parseDate(text)).toBe(value))
  it('spots month-first dates', () => {
    expect(detectDateOrder(['03/04/2026', '03/25/2026'])).toBe('mdy')
    expect(detectDateOrder(['03/04/2026'])).toBe('dmy')
  })
  it('flags only as many duplicates as are recorded, per account', () => {
    const entries = [1, 2].map(() => ({ date: '2026-03-01', flow: 'out', amount: 5 }))
    expect(markDuplicates(entries, [expense('2026-03-01', 5)], 'main').map(e => e.duplicate)).toEqual([true, false])
    expect(markDuplicates(entries, [expense('2026-03-01', 5)], 'other').map(e => e.duplicate)).toEqual([false, false])
  })
  it('reuses past categories, then keywords', () => {
    const guess = makeCategoriser([expense('2026-01-01', 5, { description: 'POS 123 MAMA PUT', category: 'Food & Drink' })])
    expect(guess('expense', 'POS 987 Mama Put')).toBe('Food & Drink')
    expect(guess('income', 'SALARY MARCH')).toBe('Salary')
    expect(guess('expense', 'xyz')).toBe(null)
  })
  it('quotes every exported field', () => {
    const csv = toCSV([expense('2026-03-01', 5, { category: 'Food, drink', description: 'a "b"' })], [{ id: 'main', name: 'Bank' }])
    expect(parseCSV(csv)[1].slice(0, 6)).toEqual(['2026-03-01', 'expense', 'Food, drink', 'a "b"', '5', 'Bank'])
  })
})
