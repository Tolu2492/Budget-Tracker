import 'dotenv/config';
import bcrypt from 'bcryptjs';
import {newId} from '../utils/id.js';
import {initDb, getDb} from './connection.js';
import {normalizeMerchantKey} from '../lib/categorization.js';

// Credentials for the seeded demo account.
const demoEmail = process.env.DEMO_EMAIL;
const demoPassword = process.env.DEMO_PASSWORD;
if (!demoEmail || !demoPassword) {
  console.error('Demo seed credentials are not configured.');
  process.exit(1);
}

// Return the first day of a month relative to the current month.
function monthDate(offset) {
  const now = new Date();

  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() + offset,
      1
    )
  );
}

// Convert a Date object into the YYYY-MM format used by budgets.
function formatMonth(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');

  return `${year}-${month}`;
}

// Create YYYY-MM-DD date within the requested month.
function formatDateInMonth(date, requestedDay) {
  const year = date.getUTCFullYear();
  const monthIndex = date.getUTCMonth();

  const daysInMonth = new Date(
    Date.UTC(year, monthIndex + 1, 0)
  ).getUTCDate();

  const today = new Date();
  let maxDay = daysInMonth;

  // Prevent the seed script from generating future transactions
  if (
    year === today.getUTCFullYear() &&
    monthIndex === today.getUTCMonth()
  ) {
    maxDay = today.getUTCDate();
  }

  const day = Math.max(
    1,
    Math.min(requestedDay, maxDay)
  );

  const month = String(monthIndex + 1).padStart(2, '0');
  const formattedDay = String(day).padStart(2, '0');

  return `${year}-${month}-${formattedDay}`;
}

// Convert a dollar amount into integer cents before storing it.
function cents(amount) {
  return Math.round(Number(amount) * 100);
}

await initDb();
const db = getDb();

const now = new Date().toISOString();

// Hash the demo account password before storing it.
const passwordHash = await bcrypt.hash(demoPassword, 12);

// Check whether the demo user already exists.
let demoUser = await db.get(
  'SELECT id FROM users WHERE email = ?',
  [demoEmail]
);

// Create the demo user if this is the first time the seed script is run.
if (!demoUser) {
  demoUser = {
    id: newId(),
  };

  await db.run(
    `INSERT INTO users (
       id,
       email,
       password_hash,
       created_at
     ) VALUES (?, ?, ?, ?)`,
    [
      demoUser.id,
      DEMO_EMAIL,
      passwordHash,
      now,
    ]
  );
} else {
  // Update the password hash when reseeding so the configured
  await db.run(
    'UPDATE users SET password_hash = ? WHERE id = ?',
    [
      passwordHash,
      demoUser.id,
    ]
  );
}

const userId = demoUser.id;
// Remove all previous data belonging to the demo account.
await db.run(
  'DELETE FROM sessions WHERE user_id = ?',
  [userId]
);

await db.run(
  'DELETE FROM plaid_items WHERE user_id = ?',
  [userId]
);

await db.run(
  'DELETE FROM merchant_overrides WHERE user_id = ?',
  [userId]
);

await db.run(
  'DELETE FROM transactions WHERE user_id = ?',
  [userId]
);

await db.run(
  'DELETE FROM budgets WHERE user_id = ?',
  [userId]
);

// Budget limits that will be created for each seeded month.
const budgetTemplates = [
  {
    categoryId: 'groceries',
    amount: 450,
  },
  {
    categoryId: 'dining',
    amount: 220,
  },
  {
    categoryId: 'transportation',
    amount: 180,
  },
  {
    categoryId: 'shopping',
    amount: 200,
  },
  {
    categoryId: 'subscriptions',
    amount: 80,
  },
  {
    categoryId: 'entertainment',
    amount: 150,
  },
  {
    categoryId: 'utilities',
    amount: 180,
  },
];

// Transactions used to populate each seeded month.
const transactionTemplates = [
  {
    day: 2,
    name: 'Publix',
    categoryId: 'groceries',
    amount: 82.34,
  },
  {
    day: 5,
    name: 'Chipotle',
    categoryId: 'dining',
    amount: 15.72,
  },
  {
    day: 7,
    name: 'Shell Gas',
    categoryId: 'transportation',
    amount: 46.18,
  },
  {
    day: 9,
    name: 'Spotify',
    categoryId: 'subscriptions',
    amount: 11.99,
  },
  {
    day: 11,
    name: 'Amazon',
    categoryId: 'shopping',
    amount: 54.67,
  },
  {
    day: 14,
    name: 'Publix',
    categoryId: 'groceries',
    amount: 63.41,
  },
  {
    day: 17,
    name: 'Netflix',
    categoryId: 'subscriptions',
    amount: 22.99,
  },
  {
    day: 20,
    name: 'Uber',
    categoryId: 'transportation',
    amount: 19.84,
  },
  {
    day: 23,
    name: 'Local Coffee',
    categoryId: 'dining',
    amount: 6.45,
  },
  {
    day: 25,
    name: 'Target',
    categoryId: 'shopping',
    amount: 38.26,
  },
  {
    day: 26,
    name: 'Duke Energy',
    categoryId: 'utilities',
    amount: 94.15,
  },
];

// Seed the current month and the five previous months.
for (let offset = -5; offset <= 0; offset++) {
  const date = monthDate(offset);
  const month = formatMonth(date);

  // Create the same set of budget categories for each month.
  for (const budget of budgetTemplates) {
    await db.run(
      `INSERT INTO budgets (
         id,
         user_id,
         month,
         category_id,
         amount_cents,
         created_at,
         updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        userId,
        month,
        budget.categoryId,
        cents(budget.amount),
        now,
        now,
      ]
    );
  }

  const variation = offset + 5;

  for (
    let index = 0;
    index < transactionTemplates.length;
    index++
  ) {
    const tx = transactionTemplates[index];

    const adjustedAmount =
      tx.amount +
      (variation * 1.35) +
      ((index % 3) * 0.77);

    await db.run(
      `INSERT INTO transactions (
         id,
         user_id,
         date,
         name,
         merchant_name,
         merchant_key,
         category_id,
         amount_cents,
         source,
         category_source,
         external_id,
         plaid_primary,
         plaid_detailed,
         plaid_confidence,
         plaid_category_version,
         created_at,
         updated_at
       ) VALUES (
         ?, ?, ?, ?, ?, ?, ?, ?,
         'demo',
         'demo',
         NULL,
         NULL,
         NULL,
         NULL,
         NULL,
         ?,
         ?
       )`,
      [
        newId(),
        userId,
        formatDateInMonth(date, tx.day),
        tx.name,
        tx.name,
        normalizeMerchantKey(tx.name),
        tx.categoryId,
        cents(adjustedAmount),
        now,
        now,
      ]
    );
  }

  await db.run(
    `INSERT INTO transactions (
       id,
       user_id,
       date,
       name,
       merchant_name,
       merchant_key,
       category_id,
       amount_cents,
       source,
       category_source,
       external_id,
       plaid_primary,
       plaid_detailed,
       plaid_confidence,
       plaid_category_version,
       created_at,
       updated_at
     ) VALUES (
       ?, ?, ?, ?, ?, ?, ?, ?,
       'demo',
       'demo',
       NULL,
       NULL,
       NULL,
       NULL,
       NULL,
       ?,
       ?
     )`,
    [
      newId(),
      userId,
      formatDateInMonth(date, 27),
      'Amazon Refund',
      'Amazon',
      normalizeMerchantKey('Amazon'),
      'shopping',
      cents(-18.5),
      now,
      now,
    ]
  );

  await db.run(
    `INSERT INTO transactions (
       id,
       user_id,
       date,
       name,
       merchant_name,
       merchant_key,
       category_id,
       amount_cents,
       source,
       category_source,
       external_id,
       plaid_primary,
       plaid_detailed,
       plaid_confidence,
       plaid_category_version,
       created_at,
       updated_at
     ) VALUES (
       ?, ?, ?, ?, ?, ?, ?, ?,
       'demo',
       'demo',
       NULL,
       NULL,
       NULL,
       NULL,
       NULL,
       ?,
       ?
     )`,
    [
      newId(),
      userId,
      formatDateInMonth(date, 1),
      'Payroll',
      'Employer Payroll',
      normalizeMerchantKey('Employer Payroll'),
      'income',
      cents(-2450),
      now,
      now,
    ]
  );
}

// Seed a few merchant rules so the category-rule functionality
// contains realistic examples when the demo account is used.
const seededRules = [
  {
    merchant: 'Spotify',
    categoryId: 'subscriptions',
  },
  {
    merchant: 'Netflix',
    categoryId: 'subscriptions',
  },
];

// Create each merchant override.
for (const rule of seededRules) {
  await db.run(
    `INSERT INTO merchant_overrides (
       id,
       user_id,
       merchant_key,
       merchant_label,
       category_id,
       created_at,
       updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      userId,
      normalizeMerchantKey(rule.merchant),
      rule.merchant,
      rule.categoryId,
      now,
      now,
    ]
  );
}

// Print the seeded account information for local development.
console.log('Demo account ready:');
console.log(`Email: ${demoEmail}`);
console.log(`Password: ${demoPassword}`);
console.log('Seeded 6 rolling months with canonical categories and merchant rules.');

process.exit(0);