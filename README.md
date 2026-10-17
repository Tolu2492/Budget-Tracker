# Budget Tracker

Ledgerly is a full stack personal finance application for tracking spending, building monthly budgets, reviewing cash flow, and importing transactions through Plaid Sandbox.

## Core features

### Authentication and security
- Email/password authentication with bcrypt
- Server side sessions stored in SQLite
- httpOnly session cookies
- CSRF protection for all state-changing requests
- Rate limiting and Helmet middleware

### Shared activity month
- Dashboard, Budgets, and Transactions share one selected activity month
- The selected month persists across page navigation and browser refreshes

### Categories
- Permanent master category IDs instead of free-form category strings
- Expense, income, and transfer category types
- Only expense categories can be budgeted
- Budget/category drill-down uses category IDs rather than display name matching

### Plaid PFCv2 categorization
- Plaid Sandbox transaction sync explicitly requests PFCv2
- All 127 detailed PFCv2 codes from the supplied taxonomy are mapped
- All 18 PFCv2 primary categories have fallback mappings
- Original Plaid category metadata is preserved on each imported transaction:
  - primary category
  - detailed category
  - confidence level
  - taxonomy version

### Merchant rules
- Change the category on an individual transaction
- Create merchant rules from the Categories page
- Future matching transactions automatically use the selected merchant category
- Individual transaction overrides are preserved during later Plaid syncs

### Budget behavior
- One budget per category per month
- Category spending and budget usage only count positive expense outflows
- Refunds and credits remain visible but do not count as spending
- Income and transfers remain visible in activity but are excluded from expense budgets
- Clicking a budget category opens that category's transactions for the same activity month

### Analytics
- Six month spending trend
- Spending by category
- Budget utilization and remaining amounts
- Separate income and transfer totals

### Plaid Sandbox
- Plaid Link can be opened from the Bank connections card
- Sandbox credentials stay on the backend
- No real financial institution credentials are required
- The app is intentionally locked to Plaid Sandbox

## Tech stack

### Backend
- Node.js
- Express
- SQLite
- Plaid API
- bcrypt
- Zod
- csrf-csrf

### Frontend
- React
- Vite
- React Router
- Fetch API with CSRF handling

## Requirements

- Node.js 24.15 or newer (Node 24 LTS recommended)
- npm 11 or newer

## Backend setup

From `backend`:

```bash
cp .env.example .env
npm install
npm run db:reset
npm run dev
```

`npm run db:reset` deletes the local SQLite database and rebuilds it using the current schema and PFCv2 category mappings.

You can also apply migrations without deleting the existing database:

```bash
npm run db:migrate
```

## Frontend startup

From `frontend`:

```bash
npm install
npm run dev
```

## Plaid Sandbox setup

Create `backend/.env` from `.env.example` and set:

```env
PLAID_ENABLED=true
PLAID_ENV=sandbox
PLAID_CLIENT_ID=your_plaid_client_id
PLAID_SECRET=your_plaid_sandbox_secret
```