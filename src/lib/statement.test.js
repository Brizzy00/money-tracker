import { describe, expect, it } from 'vitest'
import { accessPages, bankPages, opayPages, opayTables } from '../../test/statement'
import { isAccess, parseAccess } from './access'
import { isOPay, isOPayTable, parseOPay, parseOPayTable } from './opay'
import { NEW_ACCOUNT, buildImport, groupByPayee } from './importBatch'
import { detectColumns, markDuplicates, parseCSV, readStatement } from './csv'
import { findBank, isHolder, tidyTransfer } from './banks'
import { readPDFTable } from './pdfTable'
import { makeCategoriser, payeeOf } from './smart'
import { accountBalance, moved, totalBalance, totals } from './money'

const main = { id: 'main', name: 'Main account', opening: 0, everyday: true }
const past = (description, category, type = 'expense') => ({ id: description, date: '2026-01-01', type, amount: 1, description, category })

function importAll(accounts = [main]) {
  const statement = parseOPay(opayPages())
  const groups = groupByPayee(statement.entries, makeCategoriser([]))
  return buildImport({ groups, accounts, accountId: NEW_ACCOUNT, source: 'OPay', opening: statement.opening })
}

function importStatements(...statements) {
  let accounts = [main]
  let transactions = []
  for (const s of statements) {
    const groups = groupByPayee(s.entries, makeCategoriser(transactions, { holder: s.holder }))
    const result = buildImport({ groups, accounts, accountId: NEW_ACCOUNT, source: s.source, opening: s.opening })
    accounts = result.accounts
    transactions = [...transactions, ...result.transactions]
  }
  return { accounts, transactions }
}

describe('OPay statements', () => {
  const statement = parseOPay(opayPages())

  it('recognises the layout', () => {
    expect(isOPay(opayPages())).toBe(true)
    expect(isOPay([[{ s: 'Some other bank', x: 0, y: 0 }]])).toBe(false)
  })
  it('drops OWealth moves and adds up to the closing balance', () => {
    expect(statement).toMatchObject({ sweeps: 5, unreadable: 0, opening: 500, closing: 72000.25, difference: 0 })
    expect(statement.entries.map(e => [e.date, e.flow, e.amount, e.description, e.own])).toEqual([
      ['2026-03-01', 'in', 100000, 'Transfer from BAYO TEST STORES, March salary', false],
      ['2026-03-02', 'in', 0.75, 'OWealth interest', false],
      ['2026-03-02', 'out', 2500.5, 'Transfer to MAMA PUT KITCHEN', false],
      ['2026-03-03', 'out', 20000, 'Transfer to EXAMPLE ADA TESTER', true],
      ['2026-03-04', 'out', 5000, 'Targets Deposit', true],
      ['2026-03-05', 'out', 1000, 'Transfer to MAMA PUT KITCHEN, party', false],
    ])
  })
  it('reports when something doesn’t add up', () => {
    expect(parseOPay(opayPages({ closing: 72500.25 })).difference).toBe(-500)
  })
  it('counts a row it can’t read instead of guessing', () => {
    const pages = opayPages()
    pages[0].find(i => i.s === '2,500.50' && i.x === 290).s = '2,5??'
    const result = parseOPay(pages)
    expect(result.unreadable).toBe(1)
    expect(result.difference).toBe(2500.5)
  })
})

describe('OPay CSV and Excel exports', () => {
  it('reads both sheets exactly like the PDF', () => {
    expect(isOPayTable(opayTables())).toBe(true)
    expect(isOPayTable([[['Date', 'Amount']]])).toBe(false)
    const { entries, ...rest } = parseOPayTable(opayTables())
    const pdf = parseOPay(opayPages())
    expect(rest).toMatchObject({ holder: 'ADA EXAMPLE TESTER', complete: true, sweeps: 5, difference: 0, closing: 72000.25 })
    const key = e => [e.date, e.flow, e.amount, e.description, e.own, e.ref]
    expect(entries.map(key)).toEqual(pdf.entries.map(key))
  })
  it('reads one section on its own', () => {
    const wallet = parseOPayTable([opayTables()[0]])
    expect(wallet).toMatchObject({ complete: false, sweeps: 5, difference: 0 })
    expect(wallet.entries).toHaveLength(5)
  })
  it('recognises what the PDF already added', () => {
    const { transactions, accounts } = importAll()
    const opay = accounts.find(a => a.source === 'OPay')
    expect(markDuplicates(parseOPayTable(opayTables()).entries, transactions, opay.id).every(e => e.duplicate)).toBe(true)
  })
})

describe('Access Bank statements', () => {
  const statement = parseAccess(accessPages())

  it('tells the two banks apart', () => {
    expect([isAccess(accessPages()), isAccess(opayPages()), isOPay(accessPages())]).toEqual([true, false, false])
  })
  it('tidies descriptions, joins fees and drops reversed transfers', () => {
    expect(statement).toMatchObject({ source: 'Access Bank', holder: 'ADA EXAMPLE TESTER', reversed: 1, unreadable: 0, difference: 0 })
    expect(statement.entries.map(e => [e.date, e.flow, e.amount, e.description, e.own])).toEqual([
      ['2026-03-02', 'in', 500, 'Transfer from GRACE OBI', false],
      ['2026-03-03', 'in', 20000, 'Transfer from ADA EXAMPLE TESTER', true],
      ['2026-03-04', 'out', 4000, 'Transfer to ADA EXAMPLE TESTER', true],
      ['2026-03-04', 'out', 10.75, 'Bank charges', false],
      ['2026-03-05', 'out', 1500, 'Transfer to MUSA BELLO, Fuel', false],
      ['2026-03-25', 'in', 90000, 'Transfer from EXAMPLE WORKS LIMITED, MARCH 2026 SALARY', false],
      ['2026-04-25', 'in', 90000, 'Transfer from EXAMPLE WORKS LIMITED', false],
      ['2026-04-26', 'in', 8000, 'Transfer from EXAMPLE WORKS LIMITED, 2026 EOY Bonus', false],
    ])
  })
  it('finds every salary, even one without the word, but not the bonus', () => {
    const { transactions } = importStatements(statement)
    expect(transactions.filter(t => t.category === 'Salary').map(t => t.date)).toEqual(['2026-03-25', '2026-04-25'])
    expect(transactions.find(t => t.amount === 8000).category).toBe('Bonus')
  })
  it('keeps both balances right whichever bank is imported first', () => {
    const opay = parseOPay(opayPages())
    for (const order of [[opay, statement], [statement, opay]]) {
      const { accounts, transactions } = importStatements(...order)
      const balance = source => accountBalance(accounts.find(a => a.source === source), transactions, '2026-12-31')
      expect([balance('OPay'), balance('Access Bank')]).toEqual([72000.25, 203989.25])
      expect(totals(transactions).expense).toBe(3500.5 + 1510.75)
    }
  })
})

describe('any bank’s PDF', () => {
  const read = options => {
    const table = readPDFTable(bankPages(options))
    return { ...table, ...readStatement(table.rows, { ...detectColumns(table.rows), order: 'dmy' }, { holder: table.holder }) }
  }
  const expected = [
    ['2026-03-01', 'in', 90000, 'Transfer from EXAMPLE WORKS LIMITED, March salary', false],
    ['2026-03-02', 'out', 1500, 'Transfer to GRACE OBI, for fuel', false],
    ['2026-03-03', 'out', 20000, 'Transfer to ADA TESTER', true],
    ['2026-03-04', 'out', 2500.5, 'POS PURCHASE MAMA PUT KITCHEN LAGOS NG', false],
  ]
  const summary = entries => entries.map(e => [e.date, e.flow, e.amount, e.description, e.own]).sort((a, b) => a[0].localeCompare(b[0]))

  it.each([
    ['wrapped text below the row', {}],
    ['wrapped text centred on the row', { style: 'middle' }],
    ['newest first', { newestFirst: true }],
    ['a DR/CR column', { amounts: 'drcr' }],
    ['amounts with no sign', { amounts: 'plain' }],
    ['amounts with no sign, newest first', { amounts: 'plain', newestFirst: true }],
    ['several pages', { perPage: 2, style: 'middle' }],
  ])('reads %s', (_, options) => {
    const result = read(options)
    expect(result).toMatchObject({ source: 'Zenith Bank', holder: 'ADA EXAMPLE TESTER', opening: 1000, closing: 66999.5, difference: 0, complete: true, skipped: 0 })
    expect(summary(result.entries)).toEqual(expected)
  })
  it('says when there’s nothing to check against', () => {
    const result = read({ balance: false })
    expect(result).toMatchObject({ difference: null, complete: false, unclear: false })
    expect(summary(result.entries)).toEqual(expected)
    expect(read({ balance: false, amounts: 'plain' }).unclear).toBe(true)
  })
  it('notices a missing row', () => {
    const { rows } = readPDFTable(bankPages())
    rows.splice(3, 1)
    expect(readStatement(rows, { ...detectColumns(rows), order: 'dmy' }).difference).not.toBe(0)
  })
  it('finds no table in a letter', () => {
    expect(readPDFTable([[{ s: 'Dear customer, your balance on this date is below.', x: 40, y: 40, w: 200 }]])).toBe(null)
  })
  it('uses the running balance to tell a reversal from a payment', () => {
    const rows = parseCSV('Date,Description,Debit,Credit,Balance\n01/03/2026,Lunch,500,,500\n02/03/2026,Lunch reversed,-500,,1000\n')
    const result = readStatement(rows, { ...detectColumns(rows), order: 'dmy' })
    expect(result).toMatchObject({ difference: 0, opening: 1000 })
    expect(result.entries.map(e => e.flow)).toEqual(['out', 'in'])
  })
})

describe('bank wording', () => {
  it('names the bank', () => {
    expect(findBank(['Guaranty Trust Bank Ltd', 'www.gtbank.com'])).toBe('GTBank')
    expect(findBank(['Some other bank'])).toBe(undefined)
  })
  it('tidies transfers and leaves the rest alone', () => {
    expect(tidyTransfer('NIP/UBA/GRACE OBI/rent/000012345678', 'out')).toBe('Transfer to GRACE OBI, rent')
    expect(tidyTransfer('POS/SHOPRITE LEKKI', 'out')).toBe('POS/SHOPRITE LEKKI')
    expect(tidyTransfer('Transfer to GRACE OBI', 'out')).toBe('Transfer to GRACE OBI')
  })
  it('doesn’t mistake a relative for the holder', () => {
    expect(isHolder('TESTER ADA', 'ADA EXAMPLE TESTER')).toBe(true)
    expect(isHolder('BAYO TESTER', 'ADA EXAMPLE TESTER')).toBe(false)
    expect(isHolder('TESTER', 'ADA EXAMPLE TESTER')).toBe(false)
  })
})

describe('one bank at a time', () => {
  it('shows transfers from that bank’s side', () => {
    const all = [
      { type: 'transfer', amount: 30, accountId: 'a', toAccountId: 'b' },
      { type: 'transfer', amount: 5, accountId: 'b', toAccountId: 'a' },
      { type: 'expense', amount: 9, accountId: 'a' },
    ]
    expect(moved(all, 'a')).toEqual({ movedIn: 5, movedOut: 30 })
    expect(moved(all, 'b')).toEqual({ movedIn: 30, movedOut: 5 })
  })
})

describe('importing a statement', () => {
  it('groups payments by payee', () => {
    const groups = groupByPayee(parseOPay(opayPages()).entries, makeCategoriser([]))
    const kitchen = groups.find(g => g.description.includes('KITCHEN'))
    expect(kitchen).toMatchObject({ category: 'Food & Drink', total: 3500.5 })
    expect(kitchen.entries).toHaveLength(2)
  })
  it('matches the bank balance, and keeps own transfers out of spending', () => {
    const { transactions, accounts } = importAll()
    const opay = accounts.find(a => a.name === 'OPay')
    expect(accountBalance(opay, transactions, '2026-03-31')).toBe(72000.25)
    expect(totalBalance(accounts, transactions, '2026-03-31')).toBe(72000.25)
    expect(totals(transactions)).toEqual({ income: 100000.75, expense: 3500.5, net: 96500.25 })
    expect(accounts.filter(a => a.untracked)).toHaveLength(1)
  })
  it('sends a transfer to the account named after that bank', () => {
    const access = { id: 'access', name: 'Access Bank', opening: 0, everyday: true }
    const { transactions } = importAll([main, access])
    expect(transactions.find(t => t.amount === 20000)).toMatchObject({ type: 'transfer', toAccountId: 'access' })
  })
  it('counts a transfer once when both banks have statements', () => {
    // Access's own statement already recorded the 20,000 arriving.
    const access = { id: 'access', name: 'Access Bank', opening: 0, everyday: true, hasStatement: true }
    const arrived = { id: 'x', date: '2026-03-03', type: 'transfer', amount: 20000, category: 'Transfer', accountId: 'others', toAccountId: 'access' }
    const { transactions, accounts } = importAll([main, access, { id: 'others', name: 'My other accounts', opening: 0, untracked: true }])
    const all = [...transactions, arrived]
    expect(accountBalance(access, all, '2026-03-31')).toBe(20000)
    expect(totalBalance(accounts, all, '2026-03-31')).toBe(92000.25)
  })
  it('gives a payment its own row when the note says something else', () => {
    const pay = (description, amount) => ({ date: '2026-03-01', flow: 'out', amount, description })
    const groups = groupByPayee([
      pay('Transfer to GRACE OBI', 100), pay('Transfer to GRACE OBI, for fuel', 50), pay('Transfer to GRACE OBI, thanks', 25),
    ], makeCategoriser([]))
    expect(groups.map(g => [g.category, g.ask, g.total])).toEqual([['Other', true, 125], ['Transport', false, 50]])
    expect(groupByPayee([pay('Transfer to GRACE OBI', 100), pay('Transfer to GRACE OBI', 50)], makeCategoriser([]), new Set([groups[0].base]))).toHaveLength(2)
  })
  it('recognises every entry when the same statement is imported again', () => {
    const { transactions, accounts } = importAll()
    const opay = accounts.find(a => a.name === 'OPay')
    expect(markDuplicates(parseOPay(opayPages()).entries, transactions, opay.id).every(e => e.duplicate)).toBe(true)
  })
  it('leaves OWealth moves out of CSV and Excel statements too', () => {
    const rows = [['Date', 'Description', 'Amount'], ['2026-03-01', 'Auto-save to OWealth Balance', '-50'], ['2026-03-01', 'Lunch', '-20']]
    const result = readStatement(rows, { headerRow: 0, columns: { date: 0, description: 1, amount: 2, debit: -1, credit: -1 }, order: 'dmy' })
    expect(result).toMatchObject({ sweeps: 1, entries: [{ description: 'Lunch' }] })
  })
})

describe('category suggestions', () => {
  it('finds the payee', () => {
    expect(payeeOf('Transfer to TUSH MART | MONIE POINT | 123')).toBe('tush mart')
    expect(payeeOf('POS PURCHASE SHOPRITE LEKKI 0042')).toBe('shoprite lekki')
  })
  it('reuses a category for another branch of the same shop', () => {
    expect(makeCategoriser([past('POS SHOPRITE LEKKI', 'Food & Drink')])('expense', 'POS SHOPRITE IKEJA')).toBe('Food & Drink')
  })
  it('reads the note first, then past answers, then the name', () => {
    const guess = makeCategoriser([past('Transfer to GRACE OBI', 'Housing'), past('Transfer to GRACE OBI, loan', 'Loans')])
    expect(guess('expense', 'Transfer to GRACE OBI')).toBe('Housing')
    expect(guess('expense', 'Transfer to GRACE OBI, loan repayment')).toBe('Loans')
    expect(guess('expense', 'Transfer to TESTER OIL AND GAS LTD')).toBe('Transport')
    expect(guess('expense', 'Transfer to TESTER STATION - LPG')).toBe('Bills')
    expect(guess('expense', 'POS Transfer - GRACE BELLO')).toBe('Cash')
    expect(guess('expense', 'Transfer to TESTER PHARMACEUTICALS - MAIN STORE')).toBe('Health')
  })
  it('treats people with your surname as family', () => {
    const guess = makeCategoriser([], { holder: 'ADA EXAMPLE TESTER' })
    expect(guess('expense', 'Transfer to BAYO TESTER')).toBe('Family & friends')
    expect(guess('expense', 'Transfer to BAYO OBI')).toBe(null)
  })
  it('doesn’t treat Other as an answer', () => {
    expect(makeCategoriser([past('Transfer to GRACE OBI', 'Other')])('expense', 'Transfer to GRACE OBI')).toBe(null)
  })
  it('doesn’t confuse two people who share a first name', () => {
    expect(makeCategoriser([past('Transfer to GRACE OBI', 'Housing')])('expense', 'Transfer to GRACE BELLO')).toBe(null)
  })
  it('makes no guess when similar payees had different categories', () => {
    const guess = makeCategoriser([past('POS ZENVIA ONE', 'Health'), past('POS ZENVIA TWO', 'Shopping')])
    expect(guess('expense', 'POS ZENVIA THREE')).toBe(null)
  })
})
