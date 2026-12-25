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
