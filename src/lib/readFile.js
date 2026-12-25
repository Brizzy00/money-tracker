import { parseCSV } from './csv'
import { isOPay, parseOPay } from './opay'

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
      pages.push(items.filter(i => i.str?.trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], y: height - i.transform[5] })))
      page.cleanup()
    }
    return pages
  } finally {
    task.destroy()
  }
}

const cellText = v => v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim()

// Returns { statement } for a recognised PDF, or { rows } for a table whose
// columns still need to be matched.
export async function readStatementFile(file, { password, onProgress } = {}) {
  const name = file.name.toLowerCase()
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const pages = await readPDF(file, password, onProgress)
    if (pages.every(p => p.length === 0)) throw new Error('This PDF is a scan or photo, so there’s no text to read')
    if (!isOPay(pages)) throw new Error('Only OPay PDFs can be read for now. For other banks, use a CSV or Excel statement')
    return { statement: parseOPay(pages) }
  }
  if (name.endsWith('.xls')) throw new Error('Old .xls files can’t be read. Open it in Excel and save it as .xlsx or CSV')
  let rows
  if (name.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser')
    try {
      rows = (await readSheet(file)).map(r => r.map(cellText)).filter(r => r.some(Boolean))
    } catch (err) {
      throw new Error('This Excel file couldn’t be opened. It may be damaged or password-protected', { cause: err })
    }
  } else {
    rows = parseCSV(await file.text())
  }
  if (rows.length < 2) throw new Error('No rows were found in this file')
  return { rows }
}
