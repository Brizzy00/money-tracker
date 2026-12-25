// A made-up OPay statement, laid out like a real one. No real data.

const X = { time: 56, valueDate: 123, description: 164, debit: 290, credit: 331, balance: 372, channel: 420, reference: 461 }

// [time, description lines, debit, credit, balance, reference]
const WALLET = [
  ['01 Mar 2026 08:00:00', ['Transfer from BAYO TEST STORES | GTBank | 012****789 | March salary'], 0, 100000, 100000, 'R1'],
  ['01 Mar 2026 08:01:00', ['Auto-save to OWealth Balance'], 100000, 0, 0, 'S1'],
  ['02 Mar 2026 09:00:00', ['Transfer to MAMA PUT KITCHEN | MONIE POINT |', '5550001111'], 2500.5, 0, 0, 'R2'],
  ['02 Mar 2026 09:00:05', ['Withdrawal and Payment'], 0, 2500.5, 2500.5, 'S2'],
  ['03 Mar 2026 10:00:00', ['Transfer to EXAMPLE ADA TESTER | Access Bank |', '0001112223'], 20000, 0, 0, 'R3'],
  ['03 Mar 2026 10:00:05', ['Withdrawal and Payment'], 0, 20000, 20000, 'S3'],
  ['04 Mar 2026 11:00:00', ['Targets Deposit'], 5000, 0, 0, 'R4'],
  ['04 Mar 2026 11:00:05', ['Withdrawal and Payment'], 0, 5000, 5000, 'S4'],
  ['04 Mar 2026 11:00:09', ['Targets Deposit'], 0, 7, 0, 'R5'], // bonus that never reaches the wallet
  // The description of the next row is cut in two by the page break.
  ['05 Mar 2026 12:00:00', ['Transfer to MAMA PUT KITCHEN | MONIE POINT |', '5550001111 | party'], 1000, 0, 0, 'R6'],
  ['05 Mar 2026 12:00:05', ['Withdrawal and Payment'], 0, 1000, 1000, 'S5'],
]
const SAVINGS = [
  ['01 Mar 2026 02:00:00', ['OWealth Interest Earned'], 0, 0.5, 500.5, 'I1'],
  ['01 Mar 2026 08:01:00', ['Auto-save to OWealth Balance'], 0, 100000, 100500.5, 'S1'],
  ['02 Mar 2026 02:00:00', ['OWealth Interest Earned'], 0, 0.25, 100500.75, 'I2'],
  ['02 Mar 2026 09:00:05', ['Withdrawal and Payment'], 2500.5, 0, 98000.25, 'S2'],
  ['03 Mar 2026 10:00:05', ['Withdrawal and Payment'], 20000, 0, 78000.25, 'S3'],
  ['04 Mar 2026 11:00:05', ['Withdrawal and Payment'], 5000, 0, 73000.25, 'S4'],
  ['05 Mar 2026 12:00:05', ['Withdrawal and Payment'], 1000, 0, 72000.25, 'S5'],
]

const money = n => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const put = (page, x, y, s) => page.push({ s, x, y })

function section(page, y, name, opening, closing) {
  put(page, 51, y, `${name} Account`)
  put(page, 51, y + 18, 'Opening Balance')
  put(page, 51, y + 28, money(opening))
  put(page, 51, y + 46, 'Closing Balance')
  put(page, 51, y + 56, money(closing))
  const labels = { time: 'Trans. Time', valueDate: 'Value Date', description: 'Description', debit: 'Debit', credit: 'Credit', balance: 'Balance After', channel: 'Channel', reference: 'Transaction Reference' }
  for (const [k, label] of Object.entries(labels)) put(page, X[k], y + 81, label)
}

function cells(page, y, [time, , debit, credit, balance, ref]) {
  put(page, X.time, y, time)
  put(page, X.valueDate, y, time.slice(0, 11))
  put(page, X.debit, y, debit ? money(debit) : '--')
  put(page, X.credit, y, credit ? money(credit) : '--')
  put(page, X.balance, y, money(balance))
  put(page, X.channel, y, 'Mobile')
  put(page, X.reference, y, ref)
}

function row(page, y, data) {
  cells(page, y, data)
  data[1].forEach((line, i) => put(page, X.description, y + (i - (data[1].length - 1) / 2) * 9, line))
}

export function opayPages({ closing = 72000.25 } = {}) {
  const one = [], two = []
  put(one, 240, 93, 'Account Statement')
  put(one, 54, 132, 'Account Name')
  put(one, 54, 143, 'ADA EXAMPLE TESTER')
  section(one, 182, 'Wallet', 0, 0)
  let y = 283
  for (const data of WALLET.slice(0, 9)) { row(one, y, data); y += 20 }
  put(one, X.description, y + 3, WALLET[9][1][0])
  cells(two, 42, WALLET[9])
  put(two, X.description, 48, WALLET[9][1][1])
  row(two, 64, WALLET[10])
  section(two, 100, 'Savings', 500, closing)
  y = 200
  for (const data of SAVINGS) { row(two, y, data); y += 20 }
  return [one, two]
}

// The same statement as OPay's Excel file: a sheet for each section.
export function opayTables() {
  const sheet = (name, opening, closing, data) => [
    [`${name} Account Statement`],
    ['Account Name', 'ADA EXAMPLE TESTER'],
    ['Opening Balance', `₦${money(opening)}`, 'Closing Balance', `₦${money(closing)}`],
    ['Trans. Time', 'Value Date', 'Description', 'Debit(₦)', 'Credit(₦)', 'Balance After(₦)', 'Channel', 'Transaction Reference'],
    ...data.map(([time, lines, debit, credit, balance, ref]) =>
      [time, time.slice(0, 11), lines.join(' '), debit ? money(debit) : '--', credit ? money(credit) : '--', money(balance), 'Mobile', ref]),
  ]
  return [sheet('Wallet', 0, 0, WALLET), sheet('Savings', 500, 72000.25, SAVINGS)]
}

// A made-up Access Bank statement: [date, description lines, debit, credit].
const ACCESS = [
  ['01-MAR-26', ['Opening Balance'], '-', '0.00'],
  ['02-MAR-26', ['Transfer from GRACE OBI'], '-', '500.00'],
  ['03-MAR-26', ['Transfer from ADA EXAMPLE', 'TESTER'], '-', '20,000.00'],
  ['04-MAR-26', ['MOBILE TRF TO PAY/ ADA EXAMPLE TESTER'], '4,000.00', '-'],
  ['04-MAR-26', ['COMMISSION MOBILE TRF TO PAY/ ADA EXAMPLE', 'TESTER'], '10.00', '-'],
  ['04-MAR-26', ['VAT MOBILE TRF TO PAY/ ADA EXAMPLE TESTER'], '0.75', '-'],
  ['05-MAR-26', ['MOBILE TRF TO FBN/ Fuel /MUSA BELLO'], '1,500.00', '-'],
  ['06-MAR-26', ['MOBILE TRF TO ZIB/ /BAYO OBI'], '7,000.00', '-'],
  ['06-MAR-26', ['COMMISSION MOBILE TRF TO ZIB/ /BAYO OBI'], '25.00', '-'],
  ['07-MAR-26', ['Reversal of-MOBILE TRF TO ZIB/ /BAYO OBI'], '-7,000.00', '-'],
  ['07-MAR-26', ['Reversal of-HANDLING CHARGE MOBILE TRF', 'TO ZIB/ /BAYO OBI'], '-25.00', '-'],
  ['25-MAR-26', ['Paystack/MARCH 2026 SALARYEXAMPLE WORKS', 'LIMITED'], '-', '90,000.00'],
  ['25-APR-26', ['Paystack/Transfer from EXAMPLE WORKS', 'LIMITEDEXAMPLE WORKS LIMITED'], '-', '90,000.00'],
  ['26-APR-26', ['EXAMPLE WORKS LIMITED/2026 EOY Bonus'], '-', '8,000.00'],
]

export function accessPages() {
  const page = []
  put(page, 63.5, 100, 'Account Name:')
  put(page, 130, 100, 'ADA EXAMPLE TESTER')
  put(page, 320, 100, 'Opening Balance:')
  put(page, 460, 100, '1,000.00')
  put(page, 320, 116, 'Closing Balance:')
  put(page, 460, 116, '203,989.25')
  const at = [59, 120, 181, 363, 424, 485]
  const line = (y, cells) => cells.forEach((s, i) => s && put(page, at[i], y, s))
  line(150, ['Posted Date', 'Value Date', 'Description', 'Debit (NGN)', 'Credit (NGN)', 'Balance (NGN)'])
  let y = 172
  for (const [date, lines, debit, credit] of ACCESS) {
    line(y, [date, date, '', debit, credit, '0.00'])
    lines.forEach((l, i) => put(page, at[2], y + (i - (lines.length - 1) / 2) * 7.5, l))
    y += 24
  }
  put(page, 58, y, 'Send an email to contactcenter@accessbankplc.com')
  return [page]
}

export async function opayPDF({ password, pages = opayPages() } = {}) {
  const { default: PDFDocument } = await import('pdfkit')
  const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false, ...(password ? { userPassword: password } : {}) })
  const chunks = []
  doc.on('data', c => chunks.push(c))
  const done = new Promise(resolve => doc.on('end', resolve))
  for (const page of pages) {
    doc.addPage().font('Helvetica').fontSize(4.5)
    for (const { s, x, y } of page) doc.text(s, x, y, { lineBreak: false, baseline: 'alphabetic' })
  }
  doc.end()
  await done
  return Buffer.concat(chunks)
}

// Made-up statements in the styles different banks use. Every one records the
// same four payments, so every one should read the same.
const PAYMENTS = [
  ['01-Mar-2026', 'NIP/GTBANK/EXAMPLE WORKS LIMITED/March salary/000013260301', 0, 90000, 91000],
  ['02-Mar-2026', 'NIP TRANSFER TO GRACE OBI/UBA/for fuel', 1500, 0, 89500],
  ['03-Mar-2026', 'MOBILE TRF TO ADA TESTER/OPAY', 20000, 0, 69500],
  ['04-Mar-2026', 'POS PURCHASE MAMA PUT KITCHEN LAGOS NG', 2500.5, 0, 66999.5],
]
const LINES = {
  one: t => [t],
  // Broken after about 24 letters, as in a narrow column.
  wrapped: t => t.split(/(?<=[\s/])/).reduce((lines, w) => {
    if (lines.length && (lines.at(-1) + w).length <= 24) lines[lines.length - 1] += w
    else lines.push(w)
    return lines
  }, []).map(l => l.trim()),
}
const width = s => s.length * 4

// style: 'top' prints a description below the row's first line, 'middle' centres
// it. amounts: 'split', 'drcr' (a DR/CR column) or 'plain' (no sign at all).
export function bankPages({ style = 'top', amounts = 'split', newestFirst = false, balance = true, perPage = 4 } = {}) {
  const labels = [
    { x: 40, lines: ['Trans', 'Date'] }, { x: 110, lines: ['Narration'] },
    ...(amounts === 'split' ? [{ x: 290, lines: ['Debit', '(NGN)'] }, { x: 370, lines: ['Credit', '(NGN)'] }]
      : [{ x: 290, lines: ['Amount'] }, ...(amounts === 'drcr' ? [{ x: 380, lines: ['DR/CR'] }] : [])]),
    ...(balance ? [{ x: 450, lines: ['Balance'] }] : []),
  ]
  const edge = Object.fromEntries(labels.map(l => [l.lines[0], l.x + Math.max(...l.lines.map(width))]))
  const list = newestFirst ? [...PAYMENTS].reverse() : PAYMENTS
  const pages = []
  for (let start = 0; start < list.length; start += perPage) {
    const page = []
    const text = (x, y, s) => page.push({ s, x, y, w: width(s) })
    const right = (label, y, s) => edge[label] && text(edge[label] - width(s), y, s)
    if (start === 0) {
      text(40, 40, 'Zenith Bank Plc')
      text(40, 60, 'Account Name:'); text(130, 60, 'ADA EXAMPLE TESTER')
      text(40, 72, 'Account Number:'); text(130, 72, '0001112223')
    }
    for (const l of labels) l.lines.forEach((s, i) => text(l.x, 100 + i * 9, s))
    let y = 140
    for (const [date, description, debit, credit, after] of list.slice(start, start + perPage)) {
      const lines = LINES.wrapped(description)
      text(40, y, date)
      if (amounts === 'split') { right('Debit', y, debit ? money(debit) : '-'); right('Credit', y, credit ? money(credit) : '-') }
      else right('Amount', y, money(debit || credit))
      if (amounts === 'drcr') text(380, y, debit ? 'DR' : 'CR')
      if (balance) right('Balance', y, money(after))
      lines.forEach((l, i) => text(110, y + (style === 'middle' ? i - (lines.length - 1) / 2 : i) * 9, l))
      y += 50
    }
    text(40, 780, `Page ${pages.length + 1}. Transfers to Kuda and OPay may take a day.`)
    pages.push(page)
  }
  return pages
}
