import { isHolder } from './banks'
import { parseAmount, parseDate } from './csv'
import { sum } from './money'

// Reads an Access Bank statement PDF from positioned text: one list per page of
// { s: text, x, y } with y measured from the top.

const HEADERS = {
  date: 'Posted Date', valueDate: 'Value Date', description: 'Description',
  debit: 'Debit (NGN)', credit: 'Credit (NGN)', balance: 'Balance (NGN)',
}
const ROW_START = /^\d{2}-[A-Z]{3}-\d{2}$/
const LINE_GAP = 10 // lines of one description are closer than this
const FEE = /^(COMMISSION|VAT|WHT|FGN STAMP DUTY|SMS ALERT FEE|CHARGE)\b/i
// Savings and investment apps, and loading or closing a virtual card.
const OWN = /piggy ?(vest|tech)|cowrywise|\bucap\b|united capital|virtual card \d/i
// The codes Access prints for wallets the app may also have an account for.
const BANKS = { PAY: 'OPay', PPL: 'PalmPay' }

const REVERSAL = /^Reversal of-\s*/i

const near = (a, b, by) => Math.abs(a - b) <= by
const text = items => items.map(i => i.s).join(' ').replace(/\s+/g, ' ').trim()

export function isAccess(pages) {
  const first = new Set(pages[0]?.map(i => i.s))
  return Object.values(HEADERS).every(h => first.has(h)) && pages.some(p => p.some(i => /accessbankplc/i.test(i.s)))
}

const withNote = (name, note) => note ? `${name}, ${note}` : name
// Paystack prints the sender's name twice with no space between.
const once = s => s.replace(/^(.{3,}?)\s*\1$/, '$1')

// A failed transfer is paid out, then printed again as "Reversal of-..." with a
// negative debit. It never happened, so both rows and their fees are dropped.
function dropReversed(rows) {
  const key = raw => raw.replace(REVERSAL, '').replace(/^HANDLING CHARGE/i, 'COMMISSION').replace(/\s/g, '').toLowerCase()
  const dropped = new Set()
  let reversed = 0
  rows.forEach((row, i) => {
    if (!REVERSAL.test(row.raw) || !(row.debit < 0)) return
    const original = rows.findLastIndex((r, j) => j < i && !dropped.has(j) && r.debit === -row.debit && key(r.raw) === key(row.raw))
    if (original < 0) return
    dropped.add(original).add(i)
    if (!FEE.test(row.raw.replace(REVERSAL, '').replace(/^HANDLING /i, ''))) reversed++
  })
  return { rows: rows.filter((_, i) => !dropped.has(i)), reversed }
}

function tidy(raw) {
  if (REVERSAL.test(raw)) return { description: `Reversal of ${tidy(raw.replace(REVERSAL, '')).description}`, name: '' }
  const mobile = raw.match(/^MOBILE TRF (TO|FROM) (\w+)\/(.*)$/i)
  if (mobile) {
    // "PAY/ NAME", or "FBN/ note /NAME/branch".
    const parts = mobile[3].split('/').map(p => p.trim())
    let [note, name] = parts.length > 1 && parts[1] ? parts : ['', parts[0]]
    name = name.replace(/\s*\([\d,.]+\)$/, '')
    return {
      description: withNote(`Transfer ${mobile[1].toLowerCase()} ${name}`, note), name,
      bank: BANKS[mobile[2].toUpperCase()],
    }
  }
  const bill = raw.match(/^MOBILE BILLS PYMT\/\s*([^/]+)/i)
  if (bill) return { description: `Bill payment ${bill[1].trim()}`, name: '' }

  let from = raw.match(/^(?:Paystack\/|NIP )?(?:Transfer|TFR) from (.+)$/i)?.[1]
  if (from) return { description: `Transfer from ${once(from)}`, name: once(from) }
  const paystack = raw.match(/^Paystack\/(.*?salary)\s*(.*)$/i)
  if (paystack) return { description: withNote(`Transfer from ${once(paystack[2]) || 'Paystack'}`, paystack[1]), name: paystack[2] }
  if (/^TRF\//i.test(raw)) return { description: raw.slice(4).trim(), name: '' }
  // "SENDER/note/reference" or "SENDER:account number".
  from = raw.match(/^([A-Za-z][^/:|]+)(?:\/([^/]*)|:\d+$)/)
  if (from) return { description: withNote(`Transfer from ${from[1].trim()}`, from[2]?.trim()), name: from[1] }
  return { description: raw, name: '' }
}

function readRows(pages) {
  const rows = []
  let columns = null
  for (const items of pages) {
    const head = items.find(i => i.s === HEADERS.date)
    if (head) {
      const at = Object.fromEntries(Object.entries(HEADERS).map(([k, label]) =>
        [k, items.find(i => i.s === label && near(i.y, head.y, 2))?.x]))
      if (Object.values(at).every(x => x !== undefined)) columns = at
    }
    if (!columns) continue
    const body = items.filter(i => !head || i.y > head.y + 3)
    const found = body.filter(i => near(i.x, columns.date, 4) && ROW_START.test(i.s)).sort((a, b) => a.y - b.y)
      .map(i => ({ y: i.y, date: i.s, lines: [] }))
    if (!found.length) continue
    const cell = (row, from, to) => text(body.filter(i => near(i.y, row.y, 2) && i.x >= from - 4 && i.x < to - 4))
    for (const row of found) {
      row.debit = cell(row, columns.debit, columns.credit)
      row.credit = cell(row, columns.credit, columns.balance)
    }
    // A description is centred on its row, so group its lines and match centres.
    const blocks = []
    for (const line of body.filter(i => near(i.x, columns.description, 4)).sort((a, b) => a.y - b.y)) {
      if (blocks.length && line.y - blocks.at(-1).at(-1).y < LINE_GAP) blocks.at(-1).push(line)
      else blocks.push([line])
    }
    for (const block of blocks) {
      const centre = (block[0].y + block.at(-1).y) / 2
      found.reduce((best, r) => Math.abs(r.y - centre) < Math.abs(best.y - centre) ? r : best).lines.push(...block)
    }
    rows.push(...found)
  }
  return rows
}

export function parseAccess(pages) {
  const beside = label => {
    const l = pages[0].find(i => i.s === label)
    return l ? text(pages[0].filter(i => near(i.y, l.y, 2) && i.x > l.x + 20 && i.x < l.x + 200)) : ''
  }
  const holder = beside('Account Name:')
  const [opening, closing] = [parseAmount(beside('Opening Balance:')), parseAmount(beside('Closing Balance:'))]

  let unreadable = 0
  let net = 0 // in kobo
  const entries = []
  const fees = new Map()
  const { rows, reversed } = dropReversed(readRows(pages).map(row => ({
    raw: text(row.lines),
    date: parseDate(row.date),
    debit: row.debit === '-' ? 0 : parseAmount(row.debit),
    credit: row.credit === '-' ? 0 : parseAmount(row.credit),
  })))
  for (const { raw, date, debit: out, credit: paidIn } of rows) {
    if (raw === 'Opening Balance') continue
    if (!date || out === null || paidIn === null || Boolean(out) === Boolean(paidIn)) {
      unreadable++
      continue
    }
    // A negative debit is money coming back, and the other way round.
    const change = paidIn - out
    const amount = Math.abs(change)
    const debit = change < 0
    net += Math.round(change * 100)
    // Every transfer adds a commission row and a VAT row. Keep one a day.
    if (debit && FEE.test(raw)) {
      if (!fees.has(date)) {
        fees.set(date, { date, flow: 'out', amounts: [], description: 'Bank charges', own: false })
        entries.push(fees.get(date))
      }
      fees.get(date).amounts.push(amount)
      continue
    }
    const { description, name, bank } = tidy(raw)
    entries.push({
      date, flow: debit ? 'out' : 'in', amount, description: description || 'No description', bank,
      own: isHolder(name, holder) || OWN.test(raw),
    })
  }
  if (!entries.length) throw new Error('No transactions were found in this statement')

  return {
    source: 'Access Bank', holder, sweeps: 0, reversed, unreadable, complete: true, opening, closing,
    entries: entries.map(({ amounts, ...e }) => amounts ? { ...e, amount: sum(amounts, n => n) } : e),
    difference: opening === null || closing === null ? null : sum([opening, net / 100, -closing], n => n),
  }
}
