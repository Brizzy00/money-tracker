import { isDateStr } from '../utils/dates'
import { FEE, SAVINGS_APP, isHolder, tidyTransfer, transferName } from './banks'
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
  date:        [/^(trans(action)?\.?\s*)?date\b/i, /^(trans(action)?\.?\s*)?time\b/i, /date/i],
  description: [/narration|description|details|remarks|particulars/i, /reference|memo|payee/i],
  debit:       [/debit|withdraw|money out|paid out|pay out/i, /^dr\b/i],
  credit:      [/credit|deposit|lodge?ment|money in|paid in|pay in/i, /^cr\b/i],
  amount:      [/amount/i, /value(?!\s*date)/i],
  balance:     [/balance/i],
  type:        [/^(dr\s*\/\s*cr|cr\s*\/\s*dr|(trans(action)?\.?\s*)?type|direction)$/i],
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
    const balance = find(rows[i], 'balance', [date])
    const type = find(rows[i], 'type', [date])
    const debit = find(rows[i], 'debit', [date, balance, type])
    const credit = find(rows[i], 'credit', [date, balance, type, debit])
    const split = debit >= 0 && credit >= 0
    const amount = split ? -1 : find(rows[i], 'amount', [date, balance, type])
    if (!split && amount < 0) continue
    return {
      headerRow: i,
      columns: {
        date,
        description: find(rows[i], 'description', [date, debit, credit, amount, balance, type]),
        amount,
        debit: split ? debit : -1,
        credit: split ? credit : -1,
        balance,
        type: split ? -1 : type,
      },
    }
  }
  return { headerRow: 0, columns: { date: -1, description: -1, amount: -1, debit: -1, credit: -1, balance: -1, type: -1 } }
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

// OPay's automatic moves in and out of OWealth, which aren't real transactions.
export const SWEEP = /^(auto-save to owealth|owealth withdrawal|withdrawal and payment|withdrawal payout returned)/i

const add = numbers => numbers.reduce((total, n) => total + Math.round(n * 100), 0) / 100
const BALANCE_ROW = /^(opening|closing) balance|balance (b\/?f|c\/?f|brought|carried)|^(sub)?totals?\b/i
const LOOKS_IN = /\bfrom\b|\bcredit\b|\bcr\b|salary|deposit|interest|refund|reversal/i

// Rows can be read in more than one way: a negative debit may be a payment or a
// reversal, an amount may have no sign, and the newest row may come first. The
// statement's running balance shows which reading is right.
function settle(rows) {
  const split = rows.map(r => add([Math.abs(r.credit), -Math.abs(r.debit)]))
  const withReversals = rows.map(r => add([r.credit, -r.debit]))
  if (rows.some(r => r.balance === null)) return { signed: split, opening: null, closing: null, difference: null }

  const newestFirst = rows[0].date > rows.at(-1).date
  const options = []
  for (const reverse of [newestFirst, !newestFirst]) {
    const order = rows.map((_, i) => i)
    if (reverse) order.reverse()
    const fromBalance = [...split]
    order.forEach((i, n) => {
      if (!rows[i].unsigned) return
      const size = Math.abs(split[i])
      const before = n > 0 ? rows[order[n - 1]].balance : null
      const change = before === null ? null : add([rows[i].balance, -before])
      fromBalance[i] = Math.abs(change ?? 0) === size && size ? change : LOOKS_IN.test(rows[i].description) ? size : -size
    })
    for (const signed of [fromBalance, withReversals]) {
      const [first, last] = [order[0], order.at(-1)]
      const opening = add([rows[first].balance, -signed[first]])
      const closing = rows[last].balance
      const breaks = order.filter((i, n) => n > 0 && add([rows[order[n - 1]].balance, signed[i], -rows[i].balance]) !== 0).length
      options.push({ signed, opening, closing, breaks, difference: add([opening, ...signed, -closing]) })
    }
  }
  const { signed, opening, closing, difference } = options.sort((a, b) =>
    (a.difference !== 0) - (b.difference !== 0) || a.breaks - b.breaks)[0]
  return { signed, opening, closing, difference }
}

export function readStatement(rows, { headerRow, columns, order }, { holder = '' } = {}) {
  const cell = (row, name) => row[columns[name] ?? -1]
  let skipped = 0
  const readable = []
  for (const row of rows.slice(headerRow + 1)) {
    const date = parseDate(cell(row, 'date'), order)
    const description = (cell(row, 'description') ?? '').replace(/\s+/g, ' ').trim()
    let [debit, credit] = [parseAmount(cell(row, 'debit')) ?? 0, parseAmount(cell(row, 'credit')) ?? 0]
    let unsigned = false
    if (columns.amount >= 0) {
      const amount = parseAmount(cell(row, 'amount')) ?? 0
      const type = cell(row, 'type') ?? ''
      const out = /\b(dr|debit|out|withdrawal)/i.test(type) || (amount < 0 && !/\b(cr|credit)/i.test(type))
      const paidIn = /\b(cr|credit|in|deposit)\b/i.test(type) || /\bcr\.?$|^\s*\+/i.test(cell(row, 'amount') ?? '')
      unsigned = !out && !paidIn
      debit = out ? Math.abs(amount) : 0
      credit = out ? 0 : amount
    }
    if (!date || (!debit && !credit)) {
      if (!BALANCE_ROW.test(description)) skipped++
      continue
    }
    readable.push({ date, description, debit, credit, unsigned, balance: parseAmount(cell(row, 'balance')) })
  }
  if (!readable.length) return { entries: [], skipped, sweeps: 0, difference: null }
  // Once one amount has a sign, the ones without are money in.
  if (readable.some(r => !r.unsigned)) for (const r of readable) r.unsigned = false

  const { signed, ...balances } = settle(readable)
  let sweeps = 0
  const entries = []
  readable.forEach((r, i) => {
    if (!signed[i]) return
    if (SWEEP.test(r.description)) { sweeps++; return }
    const flow = signed[i] > 0 ? 'in' : 'out'
    const description = flow === 'out' && FEE.test(r.description) ? 'Bank charges' : tidyTransfer(r.description, flow)
    entries.push({
      date: r.date, flow, amount: Math.abs(signed[i]), description,
      own: isHolder(transferName(description), holder) || SAVINGS_APP.test(description),
    })
  })
  return {
    entries, skipped, sweeps, ...balances, complete: balances.difference === 0,
    // Nothing shows whether these amounts came in or went out.
    unclear: balances.difference === null && readable.every(r => r.unsigned),
  }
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
    // Two references can be compared directly. Date and amount are only for
    // when either side has none.
    if (t.ref && entries[0]?.ref) continue
    if (from) count(t, t.type === 'income' ? 'in' : 'out')
    if (to) count(t, 'in')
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
