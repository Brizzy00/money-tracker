# Money Tracker

A local-only personal finance tracker. All data lives in your browser's localStorage — no accounts, no servers.

## Features

- **Dashboard** — net balance, monthly income/expenses, budget alerts, top spending categories, 6-month trend chart
- **Transactions** — add, edit, delete, search, and filter; grouped by day with daily totals; CSV export
- **Budgets** — per-category monthly limits with progress bars and over-budget warnings
- **Recurring transactions** — daily/weekly/monthly entries auto-generated on app load
- **Salary-anchored months** — periods run from payday to payday (detected from Salary income transactions), with a fixed-day fallback configurable in Settings
- **Backup** — export/import all data as JSON

## Tech

Vite + React, inline styles with CSS variables, localStorage persistence. No backend.

## Development

```bash
npm install
npm run dev      # start dev server
npm run build    # production build to dist/
npm run lint     # eslint
```
