import { findBank } from './banks'
import { detectColumns, parseDate } from './csv'

// Rebuilds the transaction table of any bank's PDF from positioned text: one
// list per page of { s: text, x, y, w: width } with y measured from the top.
// Returns the same kind of rows a CSV file gives.

const AMOUNT = /^[(₦N\s+−-]*(NGN\s*)?[−-]?(\d{1,3}(,\d{3})+(\.\d{1,2})?|\d+\.\d{2})\)?\s*([CD]R\.?)?$/i
const EMPTY = /^[-–—]+$/
const SAME_LINE = 2.5
const near = (a, b, by) => Math.abs(a - b) <= by
const join = tokens => tokens.map(t => t.s).join(' ').replace(/\s+/g, ' ').trim()

// Lines of tokens. Words printed one by one are joined into cells.
function readLines(items) {
  const lines = []
  for (const item of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = lines.at(-1)
    if (line && near(line.y, item.y, SAME_LINE)) line.items.push(item)
    else lines.push({ y: item.y, items: [item] })
  }
  return lines.map(({ y, items: found }) => {
    const tokens = []
    for (const { s, x, w = s.length * 4 } of found.sort((a, b) => a.x - b.x)) {
      const last = tokens.at(-1)
      const letter = w / s.length
      const gap = last ? x - last.x1 : Infinity
      // Neighbouring amounts and dates are separate cells however close.
      const separate = last && ((AMOUNT.test(last.s) && AMOUNT.test(s)) || (parseDate(last.s) && parseDate(s)))
      if (gap < letter * 0.9 && !separate) {
        last.s += gap > letter * 0.15 ? ` ${s}` : s
        last.x1 = x + w
      } else tokens.push({ s, x0: x, x1: x + w })
    }
    return { y, tokens }
  })
}

const centre = c => (c.x0 + c.x1) / 2
const distance = (a, b) => Math.min(Math.abs(a.x0 - b.x0), Math.abs(a.x1 - b.x1), Math.abs(centre(a) - centre(b)))
const nearest = (token, columns) => columns.reduce((best, c) => distance(token, c) < distance(token, best) ? c : best)

// Adds the second line of headings such as "Trans" over "Date".
function mergeHeadings(first, second) {
  const cells = first.map(c => ({ ...c }))
  for (const t of second) {
    const over = cells.find(c => t.x0 < c.x1 && t.x1 > c.x0)
    if (over) Object.assign(over, { s: `${over.s} ${t.s}`, x0: Math.min(over.x0, t.x0), x1: Math.max(over.x1, t.x1) })
    else cells.push({ ...t })
  }
  return cells.sort((a, b) => a.x0 - b.x0)
}

function findHeader(lines) {
  for (let i = 0; i < lines.length; i++) {
    const next = lines[i + 1]
    const wrapped = next && next.y - lines[i].y <= 12 && !next.tokens.some(t => AMOUNT.test(t.s) || parseDate(t.s))
    const options = [lines[i].tokens, wrapped && mergeHeadings(lines[i].tokens, next.tokens)].filter(Boolean)
    for (const [n, cells] of options.entries()) {
      const { columns } = detectColumns([cells.map(c => c.s)])
      if (columns.date < 0 || columns.description < 0) continue
      // A second line of units, such as "(NGN)", also belongs to the headings.
      const units = n === 0 && wrapped && next.tokens.some(t => !(t.x0 < cells[columns.description].x1 && t.x1 > cells[columns.description].x0))
      return { cells, columns, last: n === 1 || units ? i + 1 : i }
    }
  }
  return null
}

export function readPDFTable(pages) {
  let header = null
  const rows = []
  const above = [] // text before the table starts
  const outside = [] // other text around it

  for (const items of pages) {
    const lines = readLines(items)
    const found = findHeader(lines)
    if (found) header = found
    if (!header) { above.push(...lines); continue }
    const { cells, columns } = header
    if (found) (rows.length ? outside : above).push(...lines.slice(0, found.last + 1))

    const numeric = [columns.debit, columns.credit, columns.amount, columns.balance].filter(i => i >= 0).map(i => cells[i])
    const dates = cells.filter((c, i) => i === columns.date || /date/i.test(c.s))
    const description = cells[columns.description]
    const place = token => {
      if (AMOUNT.test(token.s) || EMPTY.test(token.s)) {
        const column = nearest(token, numeric)
        if (distance(token, column) < 45) return column
      }
      if (parseDate(token.s) && token.s.length < 24) {
        const column = nearest(token, dates)
        if (distance(token, column) < 45) return column
      }
      const column = cells.filter(c => c.x0 <= token.x0 + 5).at(-1) ?? cells[0]
      // Text can start left of a centred heading, but never belongs to a date or amount.
      return numeric.includes(column) || (dates.includes(column) && !/^\d{1,2}:\d{2}/.test(token.s)) ? description : column
    }

    const body = lines.slice(found ? found.last + 1 : 0)
      .map(l => ({ y: l.y, tokens: l.tokens.map(t => ({ ...t, column: place(t) })) }))
    const starts = body
      .filter(l => l.tokens.some(t => t.column === cells[columns.date] && parseDate(t.s)))
      .map(l => ({ y: l.y, cells: new Map(), text: l.tokens.filter(t => t.column === description), extra: [] }))
    if (!starts.length) { outside.push(...body); continue }

    for (const line of body) {
      const row = starts.reduce((best, r) => Math.abs(r.y - line.y) < Math.abs(best.y - line.y) ? r : best)
      if (!near(row.y, line.y, 6)) continue
      for (const t of line.tokens) {
        if (t.column !== description) row.cells.set(t.column, [...(row.cells.get(t.column) ?? []), t])
      }
    }

    // The rest of each description. Banks print it below the row's first line,
    // or centre it on the row, in which case some rows have no text beside the date.
    const rest = body
      .filter(l => !starts.some(r => r.y === l.y))
      .map(l => ({ y: l.y, tokens: l.tokens.filter(t => t.column === description) }))
      .filter(l => l.tokens.length)
    if (starts.some(r => !r.text.length)) {
      for (const r of starts) r.centred = true
      const blocks = []
      for (const line of [...rest, ...starts.filter(r => r.text.length).map(r => ({ y: r.y, tokens: [], own: true }))].sort((a, b) => a.y - b.y)) {
        const block = blocks.at(-1)
        if (block && line.y - block.at(-1).y < 10.5) block.push(line)
        else blocks.push([line])
      }
      for (const block of blocks) {
        const middle = (block[0].y + block.at(-1).y) / 2
        const row = starts.reduce((best, r) => Math.abs(r.y - middle) < Math.abs(best.y - middle) ? r : best)
        if (near(row.y, middle, 20)) row.extra.push(...block.filter(l => !l.own))
      }
    } else {
      for (const line of rest) {
        const row = starts.filter(r => r.y < line.y).at(-1)
        if (!row) rows.at(-1)?.extra.push(line) // carried over from the last page
        else if (line.y - (row.extra.at(-1)?.y ?? row.y) <= 16) row.extra.push(line)
      }
    }
    outside.push(...body.filter(l => l.y > starts.at(-1).y + 30))
    rows.push(...starts.map(r => ({ ...r, header })))
  }

  if (!rows.length) return null
  const textOf = lines => lines.map(l => join(l.tokens))
  return {
    rows: [
      header.cells.map(c => c.s),
      ...rows.map(r => r.header.cells.map((c, i) => {
        if (i !== r.header.columns.description) return join(r.cells.get(c) ?? [])
        // A centred description also has lines above the row's own.
        const parts = [{ y: r.y, tokens: r.text }, ...r.extra]
        return join((r.centred ? parts.sort((a, b) => a.y - b.y) : parts).flatMap(l => l.tokens))
      })),
    ],
    source: findBank(textOf(above)) ?? findBank(textOf(outside)),
    holder: findHolder(above),
  }
}

const NAME_LABEL = /^(?:account|customer|acct\.?|a\/c)\s*(?:holder(?:['’]?s)?\s*)?name\s*:?\s*/i

// The name beside or just below "Account Name".
export function findHolder(lines) {
  const clean = s => /^[A-Za-z][A-Za-z ,.'’-]{4,60}$/.test(s) ? s.replace(/[,.]/g, ' ').trim() : ''
  for (const [i, line] of lines.entries()) {
    const at = line.tokens.findIndex(t => NAME_LABEL.test(t.s))
    if (at < 0) continue
    const label = line.tokens[at]
    const below = lines[i + 1]?.tokens.find(t => near(t.x0, label.x0, 8))
    const name = clean(label.s.replace(NAME_LABEL, '')) || clean(line.tokens[at + 1]?.s ?? '') || clean(below?.s ?? '')
    if (name) return name
  }
  return ''
}
