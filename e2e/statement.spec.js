import { expect, test } from '@playwright/test'
import writeXlsxFile from 'write-excel-file/node'
import { opayPDF } from '../test/statement.js'

const pdf = async options => ({ name: 'opay.pdf', mimeType: 'application/pdf', buffer: await opayPDF(options) })
const saved = (page, name) => page.evaluate(k => JSON.parse(localStorage.getItem(`money-tracker-${k}`)), name)

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-10T10:00:00+01:00'))
  await page.goto('/')
})

async function openImport(page) {
  await page.getByRole('navigation').getByRole('button', { name: 'Transactions' }).click()
  await page.getByRole('button', { name: 'Import statement' }).click()
  return page.getByRole('dialog')
}

test('drop an OPay PDF anywhere, import it, and match the bank balance', async ({ page }) => {
  const { buffer } = await pdf()
  const data = await page.evaluateHandle(b64 => {
    const dt = new DataTransfer()
    dt.items.add(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'opay.pdf', { type: 'application/pdf' }))
    return dt
  }, buffer.toString('base64'))
  await page.dispatchEvent('main', 'dragover', { dataTransfer: data })
  await expect(page.getByText('Drop your bank statement to import it')).toBeVisible()
  await page.dispatchEvent('main', 'drop', { dataTransfer: data })

  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('add up exactly to the closing balance of ₦72,000.25')
  await expect(dialog).toContainText('Left out 5 automatic OWealth moves')
  await expect(dialog.getByLabel('Category for Transfer to EXAMPLE ADA TESTER')).toHaveValue('Transfer')
  await dialog.getByLabel('Category for Transfer from BAYO').selectOption('Salary')
  await dialog.getByRole('button', { name: 'Import 6 transactions' }).click()

  await expect(page.getByText('Imported 6 transactions')).toBeVisible()
  await expect(page.locator('.facts')).toContainText('₦72,000.25')
  await expect(page.locator('.facts')).toContainText('₦3,500.50')

  // The same file again adds nothing.
  const again = await openImport(page)
  await again.getByLabel('Statement file').setInputFiles(await pdf())
  await expect(again).toContainText('6 already recorded')
  await expect(again.getByRole('button', { name: 'Import transactions' })).toBeDisabled()
})

test('undo removes the imported transactions and accounts', async ({ page }) => {
  const dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles(await pdf())
  await dialog.getByRole('button', { name: 'Import 6 transactions' }).click()
  expect((await saved(page, 'accounts')).length).toBeGreaterThan(1)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('No transactions yet')).toBeVisible()
  expect(await saved(page, 'accounts')).toHaveLength(1)
})

test('asks for the password of a protected PDF', async ({ page }) => {
  const dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles(await pdf({ password: 'open-me' }))
  await dialog.getByLabel('PDF password').fill('wrong')
  await dialog.getByRole('button', { name: 'Open' }).click()
  await expect(dialog.getByRole('alert')).toContainText('That password didn’t work')
  await dialog.getByLabel('PDF password').fill('open-me')
  await dialog.getByRole('button', { name: 'Open' }).click()
  await expect(dialog).toContainText('6 transactions found')
})

test('reads an Excel statement', async ({ page }) => {
  const rows = [['Date', 'Narration', 'Debit', 'Credit'], ['05/03/2026', 'BOLT RIDE', '1,500.00', ''], ['06/03/2026', 'REFUND', '', '200.00']]
  const file = await writeXlsxFile(rows.map(r => r.map(value => ({ type: String, value }))))
  const buffer = Buffer.isBuffer(file) ? file : await file.toBuffer()
  const dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles({ name: 's.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer })
  await expect(dialog.getByLabel('Category for BOLT RIDE')).toHaveValue('Transport')
  await expect(dialog.getByRole('button', { name: 'Import 2 transactions' })).toBeEnabled()
})

test('explains files it can’t read', async ({ page }) => {
  const dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') })
  await expect(dialog.getByRole('alert')).toContainText('couldn’t be opened')
})
