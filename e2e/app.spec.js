import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const NOW = '2026-12-24T10:00:00+01:00'
const key = name => `money-tracker-${name}`
const tx = (date, type, category, amount, description = '', extra = {}) =>
  ({ id: `${date}-${category}-${amount}`, date, type, category, amount, description, ...extra })

const BASE = [
  tx('2026-11-25', 'income', 'Salary', 300000, 'November pay'),
  tx('2026-12-01', 'expense', 'Transport', 12345, 'Fuel'),
]

// Opens the app on Dec 24 2026 with the given saved data.
async function open(page, data = {}, now = NOW) {
  await page.clock.setFixedTime(new Date(now))
  await page.goto('/favicon.svg')
  await page.evaluate(entries => entries.forEach(([k, v]) => localStorage.setItem(k, v)),
    Object.entries(data).map(([name, v]) => [key(name), typeof v === 'string' ? v : JSON.stringify(v)]))
  await page.goto('/')
}

const tab = (page, name) => page.getByRole('navigation').getByRole('button', { name }).click()
const saved = (page, name) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key(name))
const backup = (name, body) => ({ name, mimeType: 'application/json', buffer: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)) })
const restoreInput = page => page.getByLabel('Restore backup')

test('adds, edits, deletes and undoes, showing exact amounts', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: '+ Add' }).click()
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue('2026-12-24')
  await page.getByLabel('Amount (₦)').fill('12345.50')
  await page.getByLabel('Description (optional)').fill('Groceries')
  await page.getByRole('button', { name: 'Add transaction' }).click()
  await tab(page, 'Transactions')
  const row = page.getByRole('listitem').filter({ hasText: 'Groceries' })
  await expect(row).toContainText('−₦12,345.50')

  await row.getByRole('button', { name: 'Edit Groceries' }).click()
  await page.getByLabel('Amount (₦)').fill('999')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(row).toContainText('−₦999')

  await row.getByRole('button', { name: 'Delete Groceries' }).click()
  await expect(row).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(row).toBeVisible()
  await page.reload()
  await tab(page, 'Transactions')
  await expect(row).toContainText('−₦999')
})

test('an early salary opens the new period straight away', async ({ page }) => {
  await open(page, { transactions: [...BASE, tx('2026-12-23', 'income', 'Salary', 310000, 'December pay')] })
  await expect(page.getByTestId('period')).toHaveText('Jan 2027')
  await tab(page, 'Transactions')
  await expect(page.getByText('December pay')).toBeVisible()
  await page.getByRole('button', { name: 'Previous period' }).click()
  await expect(page.getByText('November pay')).toBeVisible()
  await expect(page.getByText('December pay')).toHaveCount(0)
})

test('restoring a backup asks first, applies at once and can be undone', async ({ page }) => {
  await open(page, { transactions: BASE })
  const file = backup('b.json', { version: 1, transactions: [tx('2026-12-02', 'expense', 'Bills', 777, 'From backup')], budgets: {}, categories: { expense: [], income: [] } })
  await page.getByRole('button', { name: 'Settings' }).click()

  page.once('dialog', d => d.dismiss())
  await restoreInput(page).setInputFiles(file)
  expect(await saved(page, 'transactions')).toHaveLength(2)

  page.once('dialog', d => { expect(d.message()).toContain('Now: 2 transactions'); d.accept() })
  await restoreInput(page).setInputFiles(file)
  await tab(page, 'Transactions')
  await expect(page.getByText('From backup')).toBeVisible()

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Fuel')).toBeVisible()
  await expect(page.getByText('From backup')).toHaveCount(0)
})

test('a broken backup changes nothing', async ({ page }) => {
  await open(page, { transactions: BASE })
  await page.getByRole('button', { name: 'Settings' }).click()
  await restoreInput(page).setInputFiles(backup('b.json', { version: 1, transactions: [{ id: 'x', type: 'expense' }] }))
  await expect(page.getByRole('alert')).toContainText('Nothing was changed. Transaction 1 has an invalid amount.')
  expect(await saved(page, 'transactions')).toHaveLength(2)
})

test('a downloaded backup includes settings and can be restored', async ({ page }) => {
  await open(page, { transactions: BASE, settings: { fiscalStartDay: 20 } })
  await page.getByRole('button', { name: 'Settings' }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()])
  const body = await readFile(await download.path(), 'utf8')
  expect(JSON.parse(body).settings.fiscalStartDay).toBe(20)
  page.once('dialog', d => d.accept())
  await restoreInput(page).setInputFiles(backup('b.json', body))
  await expect(page.getByText('Backup restored')).toBeVisible()
})

test('damaged data is kept and reported', async ({ page }) => {
  await open(page, { transactions: '[{"id": oops' })
  await expect(page.getByRole('alert')).toContainText('A copy was kept')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download copy' }).click()])
  expect(await readFile(await download.path(), 'utf8')).toContain('oops')
})

test('two open tabs do not overwrite each other', async ({ page, context }) => {
  await open(page, { transactions: BASE })
  const second = await context.newPage()
  await second.clock.setFixedTime(new Date(NOW))
  await second.goto('/')
  for (const [p, name] of [[page, 'From first'], [second, 'From second']]) {
    await p.getByRole('button', { name: '+ Add' }).click()
    await p.getByLabel('Amount (₦)').fill('10')
    await p.getByLabel('Description (optional)').fill(name)
    await p.getByRole('button', { name: 'Add transaction' }).click()
    await expect(p.getByRole('dialog')).toHaveCount(0)
  }
  await expect(page.getByText('From second')).toBeVisible()
  expect(await saved(page, 'transactions')).toHaveLength(4)
})

test('repeating bills: create, count towards safe to spend, edit, pause, stop', async ({ page }) => {
  await open(page, { transactions: [tx('2026-12-23', 'income', 'Salary', 100000)] })
  await page.getByRole('button', { name: '+ Add' }).click()
  await page.getByLabel('Amount (₦)').fill('20000')
  await page.getByLabel('Description (optional)').fill('Rent')
  await page.getByLabel('Date', { exact: true }).fill('2026-12-05')
  await page.getByLabel('Repeat').selectOption('monthly')
  await page.getByRole('button', { name: 'Add transaction' }).click()

  // Balance 80,000 less rent due Jan 5; payday Jan 25 is 32 days away.
  const safe = page.getByTestId('safe-to-spend')
  await expect(safe).toContainText('₦60,000')
  await expect(safe).toContainText('₦1,875 a day until Jan 25')

  await tab(page, 'Recurring')
  const item = page.getByRole('listitem').filter({ hasText: 'Rent' })
  await expect(item).toContainText('Next Jan 5, 2027')
  await item.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('Amount (₦)').fill('30000')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(item).toContainText('₦30,000')
  expect((await saved(page, 'transactions')).find(t => t.description === 'Rent').amount).toBe(20000)
  await tab(page, 'Dashboard')
  await expect(safe).toContainText('₦50,000')

  await tab(page, 'Recurring')
  await item.getByRole('button', { name: 'Pause' }).click()
  await tab(page, 'Dashboard')
  await expect(safe).toContainText('₦80,000')
  await tab(page, 'Recurring')
  await item.getByRole('button', { name: 'Resume' }).click()
  await expect(item).toContainText('Next Jan 5, 2027')
  await item.getByRole('button', { name: 'Stop' }).click()
  await expect(item).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(item).toBeVisible()
})

test('repeating entries appear when their day arrives with the app left open', async ({ page }) => {
  await open(page, {
    transactions: BASE,
    rules: [{ id: 'r', type: 'expense', amount: 500, category: 'Bills', description: 'Netflix', accountId: 'main', interval: 'monthly', anchor: '2026-11-25', lastRun: '2026-11-25', paused: false }],
  })
  await tab(page, 'Transactions')
  await expect(page.getByText('Netflix')).toHaveCount(0)
  await page.clock.setFixedTime(new Date('2026-12-25T00:30:00+01:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('Netflix')).toBeVisible()
  await page.getByRole('button', { name: '+ Add' }).click()
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue('2026-12-25')
})

test('accounts: opening balance, transfer to savings', async ({ page }) => {
  await open(page, { transactions: BASE })
  await tab(page, 'Accounts')
  await page.getByRole('button', { name: 'Edit Main account' }).click()
  await page.getByLabel('Opening balance (₦)').fill('12345')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Add account' }).click()
  await page.getByLabel('Name').fill('Savings')
  await page.getByLabel('Count towards safe to spend').uncheck()
  await page.getByRole('button', { name: 'Save' }).click()

  await page.getByRole('button', { name: '+ Add' }).click()
  await page.getByRole('button', { name: 'Transfer' }).click()
  await page.getByLabel('Amount (₦)').fill('100000')
  await page.getByRole('button', { name: 'Add transaction' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Main account' })).toContainText('₦200,000')
  await expect(page.getByRole('listitem').filter({ hasText: 'Savings' })).toContainText('₦100,000')
  await tab(page, 'Dashboard')
  await expect(page.getByTestId('safe-to-spend')).toContainText('₦200,000')
  await expect(page.getByText('₦300,000').first()).toBeVisible()
})

test('imports a bank statement, skipping what is already recorded', async ({ page }) => {
  await open(page, { transactions: BASE })
  await tab(page, 'Transactions')
  await page.getByRole('button', { name: 'Import statement' }).click()
  await page.getByLabel('Statement file').setInputFiles({
    name: 's.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Trans Date,Narration,Debit,Credit\n01/12/2026,FILLING STATION,"12,345.00",\n14/12/2026,UBER TRIP,"2,500.00",\n15/12/2026,REFUND,,900.00\n'),
  })
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('3 transactions found, 1 already recorded')
  await expect(dialog.getByLabel('Category for UBER TRIP')).toHaveValue('Transport')
  await dialog.getByLabel('Category for REFUND').selectOption('Gift')
  await dialog.getByRole('button', { name: 'Import 2 transactions' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'REFUND' })).toContainText('Gift')
  expect(await saved(page, 'transactions')).toHaveLength(4)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('UBER TRIP')).toHaveCount(0)
})

test('search can cover all time', async ({ page }) => {
  await open(page, { transactions: [...BASE, tx('2026-03-01', 'expense', 'Shopping', 50, 'Old shoes')] })
  await tab(page, 'Transactions')
  await page.getByLabel('Search transactions').fill('shoes')
  await expect(page.getByText('Nothing matches your filters')).toBeVisible()
  await page.getByLabel('Dates').selectOption('all')
  await expect(page.getByText('Old shoes')).toBeVisible()
})

test('a budget that is exactly used up is flagged', async ({ page }) => {
  await open(page, { transactions: BASE, budgets: { Transport: 12345 } })
  await expect(page.getByText('Limit reached')).toBeVisible()
})

test('fits a phone screen with readable text', async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await open(page, {
    transactions: [...BASE, tx('2026-12-10', 'expense', 'Entertainment', 1234567.89, 'A fairly long description of a purchase')],
    budgets: { Entertainment: 1000000 },
    rules: [{ id: 'r', type: 'expense', amount: 1500000, category: 'Bills', description: 'Rent', accountId: 'main', interval: 'monthly', anchor: '2026-11-24', lastRun: '2026-12-01', paused: false }],
  })
  for (const name of ['Dashboard', 'Transactions', 'Budgets', 'Recurring', 'Accounts']) {
    await tab(page, name)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect.soft(overflow, name).toBe(0)
    await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true })
  }
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme })
    const contrast = await page.evaluate(() => {
      const css = getComputedStyle(document.documentElement)
      const lum = name => {
        const v = css.getPropertyValue(name).trim()
        const full = v.length === 4 ? `#${[...v.slice(1)].map(c => c + c).join('')}` : v
        const [r, g, b] = [1, 3, 5].map(i => parseInt(full.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
      const pairs = ['--text', '--text-2', '--text-3', '--in', '--bad', '--warn'].flatMap(t => [[t, '--bg'], [t, '--surface-2']])
      return [...pairs, ['--band-ink', '--band'], ['--tab-ink', '--tab'], ['--btn-ink', '--btn']].map(([a, b]) => ({ pair: `${a} on ${b}`, ratio: ratio(a, b) }))
    })
    expect(contrast.filter(c => !(c.ratio >= 4.5)), colorScheme).toEqual([])
  }
})

test('shows a whole year, and other years', async ({ page }) => {
  await open(page, { transactions: [...BASE, tx('2026-02-03', 'expense', 'Shopping', 5000, 'February shoes'), tx('2025-06-03', 'expense', 'Health', 700, 'Old checkup')] })
  const length = page.getByRole('group', { name: 'Length' })
  await length.getByRole('button', { name: 'Year' }).click()
  await expect(page.getByTestId('period')).toHaveText('2026')
  await expect(page.getByText('spent in 2026')).toBeVisible()
  await expect(page.getByText(/left over/i)).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Month by month' })).toBeVisible()
  await expect(page.getByRole('row', { name: 'February ₦0 ₦5,000' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Next year' })).toBeDisabled()

  await tab(page, 'Transactions')
  await expect(page.getByText('February shoes')).toBeVisible()
  await expect(page.getByText('Old checkup')).toHaveCount(0)
  await page.getByRole('button', { name: 'Previous year' }).click()
  await expect(page.getByText('Old checkup')).toBeVisible()
  await expect(page.getByText('February shoes')).toHaveCount(0)

  // Budgets are monthly, and the year is still there afterwards.
  await tab(page, 'Budgets')
  await expect(length).toHaveCount(0)
  await tab(page, 'Transactions')
  await expect(page.getByTestId('period')).toHaveText('2025')
  await length.getByRole('button', { name: 'Month' }).click()
  await expect(page.getByText('February shoes')).toHaveCount(0)
})
