import { isDateStr } from '../utils/dates'
import { accountOf } from './money'

const pad = n => String(n).padStart(2, '0')

export function parseCSV(text) {
  const input = text.replace(/^\uFEFF/, '')
  // Bank exports use commas, semicolons or tabs. Pick the most common one.
  const delimiter = [',', ';', '\t']
    .map(d => [d, input.split(d).length])
    .sort((a, b) => b[1] - a[1])[0][0]

  const rows = []
  let row = [], cell = '', quoted = false
  const endCell = () => { row.push(cell.trim()); cell = '' }
  const endRow = () => { endCell(); if (row.some(c => c !== '')) rows.push(row); row = [] }

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    }
    else if (ch === '"' && cell.trim() === '') { quoted = true; cell = '' }
    else if (ch === delimiter) endCell()
    else if (ch === '\n') endRow()
    else if (ch !== '\r') cell += ch
  }
  endRow()
  return rows
}

const HEADERS = {
  date:        [/^(trans(action)?\.?\s*)?date\b/i, /date/i],
  description: [/narration|description|details|remarks|particulars/i, /reference|memo|payee/i],
  debit:       [/debit|withdraw|money out|paid out/i],
  credit:      [/credit|deposit|lodge?ment|money in|paid in/i],
  amount:      [/amount/i, /value(?!\s*date)/i],
}

// Finds the header row (banks often put account details above it) and guesses
// which column is which. Columns are indexes, or -1 when not found.
export function detectColumns(rows) {
  const find = (row, name, taken = []) => {
    for (const pattern of HEADERS[name]) {
      const i = row.findIndex((c, idx) => c.length < 40 && !taken.includes(idx) && pattern.test(c))
      if (i >= 0) return i
    }
    return -1
  }
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const date = find(rows[i], 'date')
    if (date < 0) continue
    const debit = find(rows[i], 'debit', [date])
    const credit = find(rows[i], 'credit', [date, debit])
    const split = debit >= 0 && credit >= 0
    const amount = split ? -1 : find(rows[i], 'amount', [date])
    if (!split && amount < 0) continue
    return {
      headerRow: i,
      columns: {
        date,
        description: find(rows[i], 'description', [date, debit, credit, amount]),
        amount,
        debit: split ? debit : -1,
        credit: split ? credit : -1,
      },
    }
  }
  return { headerRow: 0, columns: { date: -1, description: -1, amount: -1, debit: -1, credit: -1 } }
}

// Returns a signed number, or null if the text isn't an amount.
export function parseAmount(text) {
  let s = (text ?? '').trim()
  if (!s) return null
  const negative = /^\(.*\)$/.test(s) || /^[^\d]*[-−]/.test(s) || /-$/.test(s) || /\bDR\.?$/i.test(s)
  s = s.replace(/NGN|₦|\b[CD]R\b\.?|[()\s+−-]/gi, '')
  if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.') // 1.234,56
  else s = s.replace(/,/g, '')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null
  const n = Math.round(Number(s) * 100) / 100
  return negative ? -n : n
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

// `order` is 'dmy' or 'mdy' and only matters for dates like 03/04/2026.
export function parseDate(text, order = 'dmy') {
  const s = (text ?? '').trim()
  let y, m, d, match
  if ((match = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/))) {
    [, y, m, d] = match
  } else if ((match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/))) {
    [, d, m, y] = match
    if (order === 'mdy') [d, m] = [m, d]
  } else if ((match = s.match(/^(\d{1,2})[-/.\s]*([a-z]{3})[a-z]*[-/.,\s]*(\d{4}|\d{2})(?!\d)/i))) {
    d = match[1]; m = MONTHS.indexOf(match[2].toLowerCase()) + 1; y = match[3]
  } else if ((match = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i))) {
    m = MONTHS.indexOf(match[1].toLowerCase()) + 1; d = match[2]; y = match[3]
  } else return null
  if (String(y).length === 2) y = `20${y}`
  const result = `${y}-${pad(Number(m))}-${pad(Number(d))}`
  return isDateStr(result) ? result : null
}

// Day-first unless the file contains a date that only works month-first.
export function detectDateOrder(values) {
  const dmy = values.filter(v => parseDate(v, 'dmy')).length
  const mdy = values.filter(v => parseDate(v, 'mdy')).length
  return mdy > dmy ? 'mdy' : 'dmy'
}

const normalise = s => (s ?? '').toLowerCase().replace(/[^a-z]+/g, ' ').trim()

const KEYWORDS = [
  ['income',  'Salary',        /\b(salary|payroll)\b/],
  ['income',  'Investment',    /\b(interest|dividend)\b/],
  ['expense', 'Bills',         /\b(airtime|mobile data|electricity|electric|dstv|gotv|ikedc|ekedc|aedc|internet|sms|stamp duty|charge|charges|fee|vat)\b/],
  ['expense', 'Transport',     /\b(uber|bolt|fuel|petrol|petroleum|filling station|conoil|lagride|indrive)\b/],
  ['expense', 'Entertainment', /\b(netflix|spotify|showmax|cinema|cinemas|betting)\b/],
  ['expense', 'Food & Drink',  /\b(restaurant|chowdeck|glovo|eatery|cafe|supermarket|pizza|chicken|kitchen|foods?|bakery|grills?|suya)\b/],
  ['expense', 'Shopping',      /\b(jumia|konga|mart|stores?|boutique|shoprite)\b/],
  ['expense', 'Housing',       /\b(rent)\b/],
  ['expense', 'Health',        /\b(pharmacy|hospital|clinic)\b/],
]

// Who the money went to or came from, without the words banks add around it.
export function payeeOf(description) {
  const name = normalise(description.split(/[|,]/)[0])
    .replace(/^(transfer|trf|nip|pos|web|card|payment|purchase|opay)\b/, '')
    .replace(/^( (transfer|trf|nip|pos|web|card|payment|purchase|to|from|at))+\b/, '')
    .trim()
  return name || normalise(description)
}

// Reuses the category last given to the same description or payee, then to a
// similar payee ("Shoprite Lekki" and "Shoprite Ikeja"), then tries keywords.
export function makeCategoriser(transactions) {
  const past = new Map()
  const similar = new Map() // first word(s) -> category, or null if they disagree
  // One shared word is enough for a shop, but not for a person's first name.
  const stems = description => {
    const [first, second] = payeeOf(description).split(' ')
    return [
      second && `${first} ${second}`,
      first?.length > 3 && !/^\s*transfer\b/i.test(description) && first,
    ].filter(Boolean)
  }
  for (const t of [...transactions].sort((a, b) => a.date.localeCompare(b.date))) {
    if (t.type === 'transfer' || !normalise(t.description)) continue
    past.set(`${t.type}:${normalise(t.description)}`, t.category)
    past.set(`${t.type}:payee:${payeeOf(t.description)}`, t.category)
    for (const stem of stems(t.description)) {
      const key = `${t.type}:${stem}`
      similar.set(key, similar.has(key) && similar.get(key) !== t.category ? null : t.category)
    }
  }
  return (type, description) => {
    const text = normalise(description)
    return past.get(`${type}:${text}`)
      ?? past.get(`${type}:payee:${payeeOf(description)}`)
      ?? stems(description).map(stem => similar.get(`${type}:${stem}`)).find(Boolean)
      ?? KEYWORDS.find(([t, , pattern]) => t === type && pattern.test(text))?.[1]
      ?? 'Other'
  }
}

// OPay's automatic moves in and out of OWealth, which aren't real transactions.
const SWEEP = /^(auto-save to owealth|owealth withdrawal|withdrawal and payment|withdrawal payout returned)/i

export function readStatement(rows, { headerRow, columns, order }) {
  const entries = []
  let skipped = 0
  let sweeps = 0
  for (const row of rows.slice(headerRow + 1)) {
    const date = parseDate(row[columns.date], order)
    let signed
    if (columns.amount >= 0) signed = parseAmount(row[columns.amount])
    else {
      const debit = Math.abs(parseAmount(row[columns.debit]) ?? 0)
      const credit = Math.abs(parseAmount(row[columns.credit]) ?? 0)
      signed = Math.round((credit - debit) * 100) / 100
    }
    if (!date || !signed) { skipped++; continue }
    const description = (row[columns.description] ?? '').replace(/\s+/g, ' ')
    if (SWEEP.test(description)) { sweeps++; continue }
    entries.push({ date, flow: signed > 0 ? 'in' : 'out', amount: Math.abs(signed), description, own: false })
  }
  return { entries, skipped, sweeps }
}

// Marks entries already recorded in the account: by the bank's reference where
// there is one, otherwise by date and amount. Each recorded transaction matches
// once, so two identical purchases are both kept.
export function markDuplicates(entries, transactions, accountId) {
  const refKey = (ref, amount) => `${ref}|${/^owealth-interest/.test(ref) ? '' : Math.round(amount * 100)}`
  const refs = new Set()
  const counts = new Map()
  const key = (date, flow, amount) => `${date}|${flow}|${Math.round(amount * 100)}`
  const count = (t, flow) => {
    const k = key(t.date, flow, t.amount)
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  for (const t of transactions) {
    const from = accountOf(t) === accountId
    const to = t.toAccountId === accountId
    if (!from && !to) continue
    if (t.ref) refs.add(refKey(t.ref, t.amount))
    else {
      if (from) count(t, t.type === 'income' ? 'in' : 'out')
      if (to) count(t, 'in')
    }
  }
  return entries.map(entry => {
    if (entry.ref && refs.has(refKey(entry.ref, entry.amount))) return { ...entry, duplicate: true }
    const k = key(entry.date, entry.flow, entry.amount)
    const left = counts.get(k) ?? 0
    if (left > 0) counts.set(k, left - 1)
    return { ...entry, duplicate: left > 0 }
  })
}

export function toCSV(transactions, accounts) {
  const nameOf = id => accounts.find(a => a.id === id)?.name ?? ''
  const quote = v => `"${String(v ?? '').replace(/"/g, '""')}"`
  return [
    ['Date', 'Type', 'Category', 'Description', 'Amount (₦)', 'Account', 'To account'],
    ...transactions.map(t => [t.date, t.type, t.category, t.description, t.amount, nameOf(accountOf(t)), nameOf(t.toAccountId)]),
  ].map(row => row.map(quote).join(',')).join('\n')
}

export function download(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
