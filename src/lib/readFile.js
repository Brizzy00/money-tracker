import { isAccess, parseAccess } from './access'
import { detectColumns, parseCSV } from './csv'
import { findBank } from './banks'
import { isOPay, isOPayTable, parseOPay, parseOPayTable } from './opay'
import { findHolder, readPDFTable } from './pdfTable'

// The PDF and Excel readers are large, so they load only when needed.

export class PasswordNeeded extends Error {
  constructor(wrong) {
    super(wrong ? 'That password didn’t work' : 'This PDF needs a password')
    this.wrong = wrong
  }
}

async function readPDF(file, password, onProgress) {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password, verbosity: 0 })
  try {
    let doc
    try {
      doc = await task.promise
    } catch (err) {
      if (err.name === 'PasswordException') throw new PasswordNeeded(Boolean(password))
      throw new Error('This PDF couldn’t be opened. It may be damaged', { cause: err })
    }
    const pages = []
    for (let n = 1; n <= doc.numPages; n++) {
      onProgress?.(n, doc.numPages)
      const page = await doc.getPage(n)
      const { height } = page.getViewport({ scale: 1 })
      const { items } = await page.getTextContent()
      pages.push(items.filter(i => i.str?.trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], y: height - i.transform[5], w: i.width })))
      page.cleanup()
    }
    return pages
  } finally {
    task.destroy()
  }
}

const cellText = v => v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim()

async function readExcel(file) {
  const [{ default: readSheets }, { unzipSync, zipSync }] = await Promise.all([import('read-excel-file/browser'), import('fflate')])
  try {
    // Some banks write zip files that the Excel reader rejects, so repack first.
    const packed = zipSync(unzipSync(new Uint8Array(await file.arrayBuffer())), { level: 0 })
    const sheets = await readSheets(new Blob([packed]))
    return sheets.map(({ data }) => data.map(r => r.map(cellText)).filter(r => r.some(Boolean)))
  } catch (err) {
    throw new Error('This Excel file couldn’t be opened. It may be damaged or password-protected', { cause: err })
  }
}

// Returns { statement } for a recognised statement, or { rows } for a table whose
// columns still need to be matched, with the bank and account holder if known.
export async function readStatementFile(file, { password, onProgress } = {}) {
  const name = file.name.toLowerCase()
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const pages = await readPDF(file, password, onProgress)
    if (pages.every(p => p.length === 0)) throw new Error('This PDF is a scan or photo, so there’s no text to read')
    if (isAccess(pages)) return { statement: parseAccess(pages) }
    if (isOPay(pages)) return { statement: parseOPay(pages) }
    const table = readPDFTable(pages)
    if (!table) throw new Error('No table of transactions was found in this PDF. If your bank offers a CSV or Excel statement, try that')
    return table
  }
  if (name.endsWith('.xls')) throw new Error('Old .xls files can’t be read. Open it in Excel and save it as .xlsx or CSV')
  const tables = name.endsWith('.xlsx') ? await readExcel(file) : [parseCSV(await file.text())]
  if (isOPayTable(tables)) return { statement: parseOPayTable(tables) }
  const rows = tables.reduce((most, t) => t.length > most.length ? t : most, [])
  if (rows.length < 2) throw new Error('No rows were found in this file')
  const above = rows.slice(0, detectColumns(rows).headerRow)
  return {
    rows, source: findBank(above.flat()),
    holder: findHolder(above.map(r => ({ tokens: r.filter(Boolean).map(t => ({ s: t, x0: 0 })) }))),
  }
}
