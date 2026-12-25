import { expect, test } from '@playwright/test'
import writeXlsxFile from 'write-excel-file/node'
import { accessPages, bankPages, opayPDF, opayTables } from '../test/statement.js'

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
  await page.getByRole('navigation').getByRole('button', { name: 'Transactions' }).click()
  await page.getByLabel('Dates').selectOption('all')
  await expect(page.locator('.facts')).toContainText('₦3,500.50')
  await page.getByRole('navigation').getByRole('button', { name: 'Accounts' }).click()
  await expect(page.getByText('₦72,000.25').first()).toBeVisible()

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

const csv = rows => ({ name: 's.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n')) })
const people = [
  ['Date', 'Description', 'Debit', 'Credit'],
  ['01/03/2026', 'Transfer to GRACE OBI', '3000', ''],
  ['02/03/2026', 'Transfer to GRACE OBI', '2000', ''],
  ['03/03/2026', 'Transfer to GRACE OBI for fuel', '1000', ''],
  ['04/03/2026', 'Transfer to MUSA BELLO', '700', ''],
  ['05/03/2026', 'BOLT RIDE', '500', ''],
]

test('asks what unexplained transfers were for, and remembers the answer', async ({ page }) => {
  let dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles(csv(people.slice(0, 3).concat(people.slice(4))))
  await expect(dialog.getByRole('button', { name: 'Needs your answer (2)' })).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog).toContainText('2 payees left, worth ₦5,700')
  await expect(dialog.getByLabel('Category for BOLT RIDE')).toHaveCount(0)
  await dialog.getByLabel('Category for Transfer to GRACE OBI').selectOption('Housing')
  await expect(dialog).toContainText('1 payee left, worth ₦700')
  await dialog.getByRole('button', { name: 'Import 4 transactions' }).click()

  dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles(csv([people[0], ['08/03/2026', 'Transfer to GRACE OBI', '900', '']]))
  await expect(dialog.getByLabel('Category for Transfer to GRACE OBI')).toHaveValue('Housing')
})

test('one payee can be answered payment by payment', async ({ page }) => {
  const dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles(csv(people.slice(0, 3)))
  await dialog.getByRole('button', { name: 'Set each payment for Transfer to GRACE OBI' }).click()
  const choices = dialog.getByLabel('Category for Transfer to GRACE OBI')
  await expect(choices).toHaveCount(2)
  await choices.nth(0).selectOption('Housing')
  await choices.nth(1).selectOption('Loans')
  await dialog.getByRole('button', { name: 'Import 2 transactions' }).click()
  expect((await saved(page, 'transactions')).map(t => [t.amount, t.category]).sort((a, b) => a[0] - b[0])).toEqual([[2000, 'Loans'], [3000, 'Housing']])
})

test('changing one saved payment offers to change the payee’s others', async ({ page }) => {
  const dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles(csv(people.slice(0, 3).concat([people[4]])))
  await dialog.getByRole('button', { name: 'Import 3 transactions' }).click()
  await page.getByRole('button', { name: /^Edit.*GRACE OBI/ }).first().click()
  await page.getByRole('dialog').getByLabel('Category').selectOption('Housing')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  const categories = async () => (await saved(page, 'transactions')).map(t => t.category).sort()
  expect(await categories()).toEqual(['Housing', 'Other', 'Other'])
  await page.getByRole('button', { name: 'Change it too' }).click()
  expect(await categories()).toEqual(['Housing', 'Housing', 'Other'])
  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await categories()).toEqual(['Housing', 'Other', 'Other'])
})

test('reads OPay’s Excel file, both sheets', async ({ page }) => {
  const sheets = opayTables().map((rows, i) => ({ sheet: `Sheet${i + 1}`, data: rows.map(r => r.map(value => ({ type: String, value }))) }))
  const file = await writeXlsxFile(sheets)
  const buffer = Buffer.isBuffer(file) ? file : await file.toBuffer()
  const dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles({ name: 'opay.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer })
  await expect(dialog).toContainText('add up exactly to the closing balance of ₦72,000.25')
  await expect(dialog.getByRole('button', { name: 'Import 6 transactions' })).toBeEnabled()
})

test('reads an Access Bank PDF and starts months on its salary', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-04-28T10:00:00+01:00'))
  await page.reload()
  const dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles(await pdf({ pages: accessPages() }))
  await expect(dialog).toContainText('add up exactly to the closing balance of ₦203,989.25')
  await expect(dialog).toContainText('Left out 1 failed transfer that the bank reversed')
  await dialog.getByRole('button', { name: 'Import 8 transactions' }).click()
  const all = await saved(page, 'transactions')
  expect(all.filter(t => t.category === 'Salary').map(t => t.date).sort()).toEqual(['2026-03-25', '2026-04-25'])
})

test('reads a PDF from a bank it has no special reader for', async ({ page }) => {
  const dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles(await pdf({ pages: bankPages({ style: 'middle' }) }))
  await expect(dialog).toContainText('add up exactly to the closing balance of ₦66,999.50')
  await dialog.getByLabel('Into account').selectOption({ label: 'New account: Zenith Bank' })
  await dialog.getByRole('button', { name: 'Import 4 transactions' }).click()
  expect((await saved(page, 'accounts')).map(a => a.name)).toContain('Zenith Bank')
})

test('shows one bank at a time, with months still starting on payday', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-28T10:00:00+01:00'))
  await page.reload()
  for (const pages of [undefined, accessPages()]) {
    const dialog = await openImport(page)
    await dialog.getByLabel('Statement file').setInputFiles(await pdf(pages && { pages }))
    await dialog.getByRole('button', { name: /^Import \d/ }).click()
    await expect(dialog).toBeHidden()
  }
  await page.getByRole('navigation').getByRole('button', { name: 'Dashboard' }).click()
  const banks = page.getByRole('group', { name: 'Show' })
  await expect(banks.getByRole('button')).toHaveText([/All accounts/, /OPay/, /Access Bank/])
  const period = await page.locator('.period-bar').innerText()
  await banks.getByRole('button', { name: /OPay/ }).click()
  await expect(page.getByText('in OPay today')).toBeVisible()
  await expect(page.locator('.figure')).toHaveText('₦72,000')
  expect(await page.locator('.period-bar').innerText()).toBe(period)

  // The choice carries over to Transactions.
  await page.getByRole('navigation').getByRole('button', { name: 'Transactions' }).click()
  await page.getByLabel('Dates').selectOption('all')
  await expect(page.getByText('MAMA PUT KITCHEN').first()).toBeVisible()
  await expect(page.getByText('MUSA BELLO')).toHaveCount(0)
  await banks.getByRole('button', { name: /Access Bank/ }).click()
  await expect(page.getByText('MUSA BELLO')).toBeVisible()
  await expect(page.getByText('MAMA PUT KITCHEN')).toHaveCount(0)

  await page.getByRole('navigation').getByRole('button', { name: 'Accounts' }).click()
  await page.getByRole('button', { name: 'View OPay' }).click()
  await expect(page.getByText('in OPay today')).toBeVisible()
})

test('money moved to untracked accounts is shown beside spending', async ({ page }) => {
  const dialog = await openImport(page)
  await dialog.getByLabel('Statement file').setInputFiles(await pdf())
  await dialog.getByRole('button', { name: 'Import 6 transactions' }).click()
  await page.getByRole('navigation').getByRole('button', { name: 'Dashboard' }).click()
  await page.getByRole('button', { name: 'Year', exact: true }).click()
  await expect(page.locator('.figure')).toHaveText('₦3,501')
  await expect(page.getByText('Another ₦25,000 went to accounts not tracked here')).toBeVisible()
})
