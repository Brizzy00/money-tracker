# Money Tracker

A personal finance tracker that runs entirely in your browser. No account and no server: your data stays in the browser's localStorage. Amounts are in naira (₦).

**Open it: https://brizzy00.github.io/money-tracker/**

## Features

- **Safe to spend**: what's left until payday, in total and per day, after setting aside bills that are due
- **Pay periods**: months run from payday to payday, starting on the day your salary actually lands
- **Recurring transactions**: daily, weekly or monthly, with edit, pause and stop
- **Accounts**: opening balances, transfers, and savings kept out of safe to spend
- **Bank statement import**: reads CSV exports, suggests categories and skips what's already recorded
- **Budgets**: monthly limits per category, with alerts from 75%
- **Search and filters** for one period or all time, with CSV export
- **Backup and restore** as a JSON file

## Your data

Data lives only in the browser you use. Clearing browser data deletes it, so download a backup from Settings regularly.

## Development

```bash
npm install
npm run dev        # start the app
npm run build      # production build in dist/
npm run lint
npm test           # unit tests (Vitest)

npx playwright install chromium   # once
npm run test:e2e   # browser tests (Playwright)
```

Built with React, Vite and Tailwind CSS.

- `src/lib`: storage, recurring transactions, balances, backups and CSV import
- `src/utils`: dates, pay periods and formatting
- `src/components`: screens
- `e2e`: browser tests

Every push to `main` is checked and published to GitHub Pages.

## How amounts are worked out

- **Balance today** is each account's opening balance plus everything recorded up to today. Future-dated transactions don't count until their date.
- **Safe to spend** is the balance of everyday accounts minus expenses and outgoing transfers due before the next payday. Expected income isn't counted until it arrives.
- **A period's name** depends on payday. With a payday from the 15th onwards, the period starting in May is "June". With an earlier payday, the period starting in June is "June".
