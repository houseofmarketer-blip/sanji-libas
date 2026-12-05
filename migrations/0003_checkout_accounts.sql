ALTER TABLE order_commerce ADD COLUMN delivery_zone TEXT CHECK (delivery_zone IN ('inside_dhaka','outside_dhaka'));
ALTER TABLE order_items ADD COLUMN color TEXT;
CREATE TABLE customer_accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE customer_sessions (
  token_hash TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX customer_sessions_expiry ON customer_sessions(expires);
CREATE TABLE customer_orders (
  order_id TEXT PRIMARY KEY REFERENCES orders(id),
  customer_id TEXT NOT NULL REFERENCES customer_accounts(id)
);
CREATE INDEX customer_orders_by_customer ON customer_orders(customer_id,order_id);
