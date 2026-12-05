ALTER TABLE products ADD COLUMN sale_price INTEGER CHECK (sale_price>=0 AND sale_price<=price);
ALTER TABLE products ADD COLUMN purchase_cost INTEGER CHECK (purchase_cost>=0);
ALTER TABLE products ADD COLUMN sku TEXT;
ALTER TABLE products ADD COLUMN barcode TEXT;
ALTER TABLE products ADD COLUMN archived_at TEXT;
CREATE UNIQUE INDEX products_sku ON products(sku) WHERE sku IS NOT NULL;
CREATE UNIQUE INDEX products_barcode ON products(barcode) WHERE barcode IS NOT NULL;
ALTER TABLE order_items ADD COLUMN unit_cost INTEGER CHECK (unit_cost>=0);
ALTER TABLE coupons ADD COLUMN kind TEXT NOT NULL DEFAULT 'fixed' CHECK (kind IN ('fixed','percent'));
ALTER TABLE coupons ADD COLUMN usage_limit INTEGER CHECK (usage_limit>0);
ALTER TABLE coupons ADD COLUMN uses INTEGER NOT NULL DEFAULT 0 CHECK (uses>=0);
UPDATE coupons SET uses=(SELECT COUNT(*) FROM order_commerce WHERE order_commerce.coupon=coupons.code);
CREATE TABLE suppliers (
  name TEXT PRIMARY KEY, phone TEXT, email TEXT, notes TEXT
);
CREATE TABLE activity_log (
  id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL,
  resource TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX orders_created ON orders(created_at);
CREATE INDEX ledger_created ON ledger(created_at);
