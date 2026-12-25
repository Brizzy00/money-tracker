import { SWEEP, parseAmount, parseDate } from './csv'
import { sum } from './money'

// Reads an OPay statement PDF from positioned text: one list per page of
// { s: text, x, y } with y measured from the top.
//
// OPay sweeps the wallet into OWealth savings after money arrives and pulls it
// back just before a payment. Each sweep is printed in both the Wallet and the
// Savings section with the same reference, so sweeps are dropped by matching
// references and only real movements remain.

const ROW_START = /^\d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2}$/
const SECTION = /^(Wallet|Savings) Account$/
const HEADERS = {
  time: 'Trans. Time', valueDate: 'Value Date', description: 'Description', debit: 'Debit',
  credit: 'Credit', balance: 'Balance After', channel: 'Channel', reference: 'Transaction Reference',
}
// OPay's own savings plans, and savings apps.
const SAVINGS = /\bTargets\b|^Transfer (to|from) (PIGGYVEST|COWRYWISE)\b/i
const LINE_GAP = 10.5 // lines of one description are closer than this

export function isOPay(pages) {
  const first = pages[0]?.map(i => i.s) ?? []
  return first.includes('Wallet Account') && first.includes(HEADERS.time) && first.includes(HEADERS.reference)
}

const near = (a, b, by) => Math.abs(a - b) <= by
const text = items => items.map(i => i.s).join(' ').replace(/\s+/g, ' ').trim()

// The value printed just below a label such as "Opening Balance".
function valueUnder(items, label, from, to) {
  const l = items.find(i => i.s === label && i.y >= from && i.y < to)
  if (!l) return null
  const below = items.filter(i => i.y > l.y + 4 && i.y < l.y + 16 && i.x > l.x - 3 && i.x < l.x + 60)
  return parseAmount(text(below.sort((a, b) => a.x - b.x)))
}

function readSections(pages) {
  const sections = []
  let columns = null
  let loose = [] // description text at the foot of a page, cut off from its row
  let previous = null

  for (const items of pages) {
    const heads = items.filter(i => SECTION.test(i.s)).sort((a, b) => a.y - b.y)
    const headerYs = items.filter(i => i.s === HEADERS.time).map(i => i.y)
    if (headerYs.length) {
      const at = Object.fromEntries(Object.entries(HEADERS).map(([k, label]) =>
        [k, items.find(i => i.s === label && near(i.y, headerYs[0], 2))?.x]))
      if (Object.values(at).every(x => x !== undefined)) columns = at
    }
    if (!columns) continue

    const rows = items
      .filter(i => i.x < columns.valueDate - 10 && ROW_START.test(i.s))
      .sort((a, b) => a.y - b.y)
      .map(i => ({ y: i.y, time: i.s, lines: [] }))
    const cell = (row, from, to) => text(items.filter(i => near(i.y, row.y, 3) && i.x >= from - 4 && i.x < to - 4).sort((a, b) => a.x - b.x))
    for (const row of rows) {
      row.debit = cell(row, columns.debit, columns.credit)
      row.credit = cell(row, columns.credit, columns.balance)
      row.balance = cell(row, columns.balance, columns.channel)
      row.ref = cell(row, columns.reference, Infinity)
    }

    // A description is centred on its row, so group its lines and match centres.
    const isHeader = i => headerYs.some(y => near(i.y, y, 3))
    const lines = items
      .filter(i => i.x >= columns.description - 4 && i.x < columns.debit - 4 && !isHeader(i))
      .filter(i => rows.length && i.y > rows[0].y - 30 && i.y < rows.at(-1).y + 30)
      .sort((a, b) => a.y - b.y || a.x - b.x)
    const blocks = []
    for (const line of lines) {
      if (blocks.length && line.y - blocks.at(-1).at(-1).y < LINE_GAP) blocks.at(-1).push(line)
      else blocks.push([line])
    }
    const top = [], bottom = []
    for (const block of blocks) {
      const centre = (block[0].y + block.at(-1).y) / 2
      const row = rows.find(r => near(r.y, centre, 4))
      if (row) row.lines.push(...block)
      else if (centre < (rows[0].y + rows.at(-1).y) / 2) top.push(...block)
      else bottom.push(...block)
    }

    // Join descriptions that were split across a page break.
    if (rows.length) {
      const first = rows[0]
      const firstIsBare = first.lines.length === 0
      if (loose.length) {
        if (previous && previous.lines.length === 0) previous.lines.push(...loose)
        else first.lines.unshift(...loose)
      }
      if (top.length) {
        if (firstIsBare || !previous) first.lines.push(...top)
        else previous.lines.push(...top)
      }
      previous = rows.at(-1)
      loose = bottom
    }

    for (let i = 0; i < heads.length; i++) {
      const range = [heads[i].y, heads[i + 1]?.y ?? Infinity]
      sections.push({
        name: heads[i].s.split(' ')[0],
        opening: valueUnder(items, 'Opening Balance', ...range),
        closing: valueUnder(items, 'Closing Balance', ...range),
        rows: [],
        page: items, y: heads[i].y,
      })
    }
    for (const row of rows) {
      const section = sections.findLast(s => s.page !== items || s.y < row.y)
      section?.rows.push(row)
    }
  }
  if (loose.length && previous && previous.lines.length === 0) previous.lines.push(...loose)
  return sections
}

const words = s => new Set(s.toUpperCase().match(/[A-Z]+/g) ?? [])

// The account holder, whatever order the bank prints the names in and even if
// it leaves one out. At least two names must match, with no extra ones.
export function isHolder(name, holder) {
  const [x, y] = [words(name), words(holder)]
  return x.size >= 2 && [...x].every(w => y.has(w))
}

// "Transfer to ADA OBI | GTBank | 0123456789 | rent" becomes
// "Transfer to ADA OBI, rent". Account numbers aren't kept.
function tidy(description) {
  const parts = description.split('|').map(p => p.trim()).filter(Boolean)
  const isTransfer = /^Transfer (to|from) /.test(parts[0] ?? '')
  return parts
    .filter((p, i) => i === 0 || (!(isTransfer && i === 1) && !/^[\d*]{6,}$/.test(p)))
    .join(', ').slice(0, 140)
}

// Sections are { name, opening, closing, rows: [{ time, description, debit, credit, ref }] }.
function interpret(sections, holder) {
  const wallet = sections.find(s => s.name === 'Wallet')
  const savings = sections.find(s => s.name === 'Savings')
  const complete = Boolean(wallet && savings)
  const refs = section => new Set((section?.rows ?? []).map(r => r.ref))
  const [walletRefs, savingsRefs] = [refs(wallet), refs(savings)]
  let sweeps = 0
  let unreadable = 0
  let net = 0 // in kobo
  const entries = []
  const interest = new Map()

  for (const section of [wallet, savings].filter(Boolean)) {
    const isWallet = section === wallet
    const otherRefs = isWallet ? savingsRefs : walletRefs
    for (const row of section.rows) {
      const { description } = row
      const date = parseDate(row.time)
      const debit = row.debit === '--' ? 0 : parseAmount(row.debit)
      const credit = row.credit === '--' ? 0 : parseAmount(row.credit)
      if (!date || debit === null || credit === null || !row.ref || (debit > 0) === (credit > 0)) {
        unreadable++
        continue
      }
      // Bonuses paid inside a Targets plan are listed but never reach the wallet.
      if (credit > 0 && /^Targets Deposit/.test(description)) continue
      const amount = debit || credit
      const flow = debit ? 'out' : 'in'
      net += Math.round(amount * 100) * (debit ? -1 : 1)

      // With one section there's nothing to match against, so go by the name.
      if (complete ? otherRefs.has(row.ref) : SWEEP.test(description)) {
        if (isWallet || !complete) sweeps++
        continue
      }
      if (!isWallet && /Interest Earned/.test(description)) {
        // Interest is paid daily in kobo, so keep one entry a month.
        const month = date.slice(0, 7)
        const entry = interest.get(month) ?? { flow, amounts: [], description: 'OWealth interest', ref: `owealth-interest-${month}` }
        interest.set(month, { ...entry, date, time: row.time, amounts: [...entry.amounts, amount] })
        continue
      }
      const other = description.match(/^Transfer (?:to|from) ([^|]+)/)?.[1] ?? ''
      entries.push({
        date, time: row.time, flow, amount, ref: row.ref,
        description: tidy(description) || 'No description',
        bank: other ? description.split('|')[1]?.trim() : undefined,
        own: isHolder(other, holder) || SAVINGS.test(description),
      })
    }
  }
  for (const { amounts, ...entry } of interest.values()) entries.push({ ...entry, amount: sum(amounts, n => n), own: false })

  const add = key => {
    const values = [wallet, savings].filter(Boolean).map(s => s[key])
    return values.includes(null) ? null : sum(values, n => n)
  }
  const [opening, closing] = [add('opening'), add('closing')]
  entries.sort((a, b) => a.date.localeCompare(b.date) || a.time.slice(-8).localeCompare(b.time.slice(-8)))

  return {
    source: 'OPay', holder, entries, sweeps, unreadable, complete, opening, closing,
    // How far the rows are from explaining the change in balance. Zero means
    // nothing was missed or counted twice.
    difference: opening === null || closing === null ? null : sum([opening, net / 100, -closing], n => n),
  }
}

export function parseOPay(pages) {
  const sections = readSections(pages).map(s => ({ ...s, rows: s.rows.map(r => ({ ...r, description: text(r.lines) })) }))
  if (!sections.some(s => s.name === 'Wallet' && s.rows.length)) throw new Error('No transactions were found in this statement')
  const label = pages[0].find(i => i.s === 'Account Name')
  const holder = label ? text(pages[0].filter(i => i.y > label.y + 4 && i.y < label.y + 16 && near(i.x, label.x, 5))) : ''
  return interpret(sections, holder)
}

const TITLE = /^(Wallet|Savings) Account Statement$/

// OPay's CSV has one section per file. Its Excel file has a sheet for each.
export const isOPayTable = tables => tables.some(rows => TITLE.test(rows[0]?.[0] ?? ''))

export function parseOPayTable(tables) {
  let holder = ''
  const sections = tables.filter(rows => TITLE.test(rows[0]?.[0] ?? '')).map(rows => {
    const top = rows.slice(0, 12)
    const after = label => {
      const row = top.find(r => r.includes(label))
      return row ? row[row.indexOf(label) + 1] : ''
    }
    holder ||= after('Account Name')
    const headerRow = rows.findIndex(r => r.includes('Transaction Reference'))
    const column = pattern => rows[headerRow]?.findIndex(h => pattern.test(h)) ?? -1
    const at = {
      time: column(/^Trans/), description: column(/^Description/), debit: column(/^Debit/),
      credit: column(/^Credit/), ref: column(/^Transaction Reference/),
    }
    if (headerRow < 0 || Object.values(at).includes(-1)) throw new Error('This OPay statement has a layout the app doesn’t know')
    return {
      name: rows[0][0].match(TITLE)[1],
      opening: parseAmount(after('Opening Balance')), closing: parseAmount(after('Closing Balance')),
      rows: rows.slice(headerRow + 1).map(r => Object.fromEntries(Object.entries(at).map(([k, i]) => [k, r[i] ?? '']))),
    }
  })
  return interpret(sections, holder)
}
