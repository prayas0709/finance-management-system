# Pocketwise: Finance Management System

**Live demo:** https://pocketwise-6t9u.onrender.com - seeded demo data, no login. Hosted on the Render free tier, so the first click after idle can take up to a minute to wake.

Track income and expenses, set monthly budgets, and see where your money goes. Plain-language insights flag overspending and month-on-month jumps. Zero dependencies, Node.js 22.5+.

![Overview](docs/overview.png)

## Features
- **Overview**: income, expenses, savings and savings rate, spending donut, 6-month income vs expense chart.
- **Budgets**: per-category monthly limits with live progress (green under 80%, amber 80-100%, red over).
- **Insights**: rule-based. Low savings rate, over-budget categories, spending up more than 30% on last month.
- **Transactions**: add, delete, search, export CSV. Dates and amounts are validated (real calendar dates only).
- **Exact money**: amounts are stored as integer paise, so totals never drift from float rounding.

## Run it
```bash
npm start      # seeds six months of demo data, then http://localhost:3000
npm test       # 8 tests
```

## API
`GET /api/summary | budgets | insights?month=YYYY-MM`, `GET /api/transactions`, `/api/categories`, `/api/export/transactions.csv`
`POST /api/transactions | budgets`, `DELETE /api/transactions/:id`. Bad input returns 400 with `{error}`.

## Limits
Demo data is generated. Single user, no login, no bank sync. Next steps: recurring transactions, CSV import, multi-user auth, savings goals.
