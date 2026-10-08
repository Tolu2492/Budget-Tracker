-- Clean schema for Ledgerly Budget Tracker.
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE master_categories (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK(kind IN ('expense', 'income', 'transfer')),
  budgetable INTEGER NOT NULL CHECK(budgetable IN (0, 1)),
  sort_order INTEGER NOT NULL,
  description TEXT NOT NULL
);

CREATE TABLE budgets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  month TEXT NOT NULL,
  category_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, month, category_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES master_categories(id)
);

CREATE TABLE merchant_overrides (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  merchant_key TEXT NOT NULL,
  merchant_label TEXT NOT NULL,
  category_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, merchant_key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES master_categories(id)
);

CREATE TABLE transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  merchant_name TEXT,
  merchant_key TEXT,
  category_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('manual', 'plaid', 'demo', 'mock')),
  category_source TEXT NOT NULL CHECK(category_source IN ('manual', 'user_override', 'merchant_override', 'plaid_detailed', 'plaid_primary', 'fallback', 'demo')),
  external_id TEXT,
  plaid_primary TEXT,
  plaid_detailed TEXT,
  plaid_confidence TEXT,
  plaid_category_version TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, source, external_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES master_categories(id)
);

CREATE INDEX idx_transactions_user_date ON transactions(user_id, date);
CREATE INDEX idx_transactions_user_category ON transactions(user_id, category_id);
CREATE INDEX idx_transactions_user_merchant ON transactions(user_id, merchant_key);

CREATE TABLE plaid_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  access_token TEXT NOT NULL,
  item_id TEXT NOT NULL,
  institution_name TEXT,
  cursor TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE plaid_category_mappings (
  pfc_version TEXT NOT NULL,
  level TEXT NOT NULL CHECK(level IN ('primary', 'detailed')),
  plaid_code TEXT NOT NULL,
  category_id TEXT NOT NULL,
  PRIMARY KEY (pfc_version, level, plaid_code),
  FOREIGN KEY (category_id) REFERENCES master_categories(id)
);
