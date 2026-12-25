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

export async function opayPDF({ password } = {}) {
  const { default: PDFDocument } = await import('pdfkit')
  const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false, ...(password ? { userPassword: password } : {}) })
  const chunks = []
  doc.on('data', c => chunks.push(c))
  const done = new Promise(resolve => doc.on('end', resolve))
  for (const page of opayPages()) {
    doc.addPage().font('Helvetica').fontSize(4.5)
    for (const { s, x, y } of page) doc.text(s, x, y, { lineBreak: false, baseline: 'alphabetic' })
  }
  doc.end()
  await done
  return Buffer.concat(chunks)
}
