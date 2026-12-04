CREATE TABLE admin_sessions (
  token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, credential_hash TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX admin_sessions_expiry ON admin_sessions(expires);
CREATE TABLE product_reviews (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id),
  customer_id TEXT NOT NULL REFERENCES customer_accounts(id),
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','hidden')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(product_id,customer_id)
);
CREATE INDEX product_reviews_public ON product_reviews(product_id,status);
CREATE TABLE customer_groups (name TEXT PRIMARY KEY);
CREATE TABLE customer_group_members (
  phone TEXT NOT NULL, group_name TEXT NOT NULL REFERENCES customer_groups(name),
  PRIMARY KEY(phone,group_name)
);
CREATE TABLE money_accounts (name TEXT PRIMARY KEY, opening INTEGER NOT NULL DEFAULT 0);
ALTER TABLE ledger ADD COLUMN account TEXT REFERENCES money_accounts(name);
CREATE TABLE money_transfers (
  id INTEGER PRIMARY KEY,
  from_account TEXT NOT NULL REFERENCES money_accounts(name),
  to_account TEXT NOT NULL REFERENCES money_accounts(name),
  amount INTEGER NOT NULL CHECK(amount>0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(from_account<>to_account)
);
CREATE VIEW money_account_balances AS
SELECT a.name,a.opening,
  a.opening+COALESCE((SELECT SUM(CASE kind WHEN 'income' THEN amount ELSE -amount END) FROM ledger l WHERE l.account=a.name),0)
  +COALESCE((SELECT SUM(amount) FROM money_transfers t WHERE t.to_account=a.name),0)
  -COALESCE((SELECT SUM(amount) FROM money_transfers t WHERE t.from_account=a.name),0) AS balance
FROM money_accounts a;
