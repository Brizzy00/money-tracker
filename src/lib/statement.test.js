import { describe, expect, it } from 'vitest'
import { opayPages } from '../../test/statement'
import { isOPay, parseOPay } from './opay'
import { NEW_ACCOUNT, buildImport, groupByPayee } from './importBatch'
import { makeCategoriser, markDuplicates, payeeOf, readStatement } from './csv'
import { accountBalance, totalBalance, totals } from './money'

const main = { id: 'main', name: 'Main account', opening: 0, everyday: true }
const past = (description, category, type = 'expense') => ({ id: description, date: '2026-01-01', type, amount: 1, description, category })

function importAll(accounts = [main]) {
  const statement = parseOPay(opayPages())
  const groups = groupByPayee(statement.entries, makeCategoriser([]))
  return buildImport({ groups, accounts, accountId: NEW_ACCOUNT, source: 'OPay', opening: statement.opening })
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
  it('doesn’t confuse two people who share a first name', () => {
    expect(makeCategoriser([past('Transfer to GRACE OBI', 'Housing')])('expense', 'Transfer to GRACE BELLO')).toBe('Other')
  })
  it('makes no guess when similar payees had different categories', () => {
    const guess = makeCategoriser([past('POS ZENVIA ONE', 'Health'), past('POS ZENVIA TWO', 'Shopping')])
    expect(guess('expense', 'POS ZENVIA THREE')).toBe('Other')
  })
})
