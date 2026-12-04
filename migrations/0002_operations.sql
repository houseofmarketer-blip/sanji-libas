CREATE TABLE IF NOT EXISTS product_details (product_id INTEGER PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE staff (email TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('operations','catalog','finance')), key_hash TEXT NOT NULL);
CREATE TABLE categories (name TEXT PRIMARY KEY, collection TEXT NOT NULL);
CREATE TABLE brands (name TEXT PRIMARY KEY);
CREATE TABLE store_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE coupons (
  code TEXT PRIMARY KEY, amount INTEGER NOT NULL CHECK(amount>0),
  minimum INTEGER NOT NULL CHECK(minimum>=0), expires TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1))
);
CREATE TABLE order_commerce (
  order_id TEXT PRIMARY KEY REFERENCES orders(id), channel TEXT NOT NULL,
  payment_method TEXT NOT NULL, payment_status TEXT NOT NULL,
  coupon TEXT, discount INTEGER NOT NULL, shipping INTEGER NOT NULL,
  request_key TEXT UNIQUE, request_hash TEXT
);
CREATE TABLE order_measurements (
  order_id TEXT NOT NULL REFERENCES orders(id), line INTEGER NOT NULL,
  product_id INTEGER NOT NULL REFERENCES products(id), measurements TEXT NOT NULL,
  PRIMARY KEY(order_id,line)
);
CREATE TABLE shipments (
  order_id TEXT PRIMARY KEY REFERENCES orders(id), provider TEXT NOT NULL,
  tracking TEXT NOT NULL, status TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE returns (
  order_id TEXT PRIMARY KEY REFERENCES orders(id), reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('requested','received','rejected')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE purchases (
  id INTEGER PRIMARY KEY, supplier TEXT NOT NULL, product_id INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL CHECK(quantity>0), unit_cost INTEGER NOT NULL CHECK(unit_cost>=0),
  status TEXT NOT NULL DEFAULT 'ordered' CHECK(status IN ('ordered','received')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE ledger (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('income','expense')),
  amount INTEGER NOT NULL CHECK(amount>0), description TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE campaigns (
  slug TEXT PRIMARY KEY, title TEXT NOT NULL, copy TEXT NOT NULL,
  collection TEXT NOT NULL, enabled INTEGER NOT NULL CHECK(enabled IN (0,1))
);
CREATE TABLE stock_movements (
  id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id),
  delta INTEGER NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE VIEW customer_summary AS
SELECT phone, MAX(customer_name) AS name, COUNT(*) AS orders,
       SUM(CASE WHEN status='delivered' THEN total ELSE 0 END) AS delivered_value,
       MAX(created_at) AS last_order
FROM orders GROUP BY phone;
CREATE TRIGGER receive_purchase AFTER UPDATE OF status ON purchases
WHEN OLD.status='ordered' AND NEW.status='received'
BEGIN
  UPDATE products SET stock=stock+NEW.quantity WHERE id=NEW.product_id;
  INSERT INTO stock_movements(product_id,delta,source) VALUES(NEW.product_id,NEW.quantity,'purchase:'||NEW.id);
  INSERT INTO ledger(kind,amount,description)
    SELECT 'expense',NEW.unit_cost*NEW.quantity,'Purchase #'||NEW.id WHERE NEW.unit_cost>0;
END;
CREATE TRIGGER restock_cancel AFTER UPDATE OF status ON orders
WHEN NEW.status='canceled' AND OLD.status IN ('pending','confirmed','processing')
BEGIN
  UPDATE products SET stock=stock+(
    SELECT SUM(quantity) FROM order_items WHERE order_id=NEW.id AND product_id=products.id
  ) WHERE id IN (SELECT product_id FROM order_items WHERE order_id=NEW.id);
  INSERT INTO stock_movements(product_id,delta,source)
    SELECT product_id,SUM(quantity),'cancel:'||NEW.id FROM order_items WHERE order_id=NEW.id GROUP BY product_id;
END;
CREATE TRIGGER receive_return AFTER UPDATE OF status ON returns
WHEN OLD.status='requested' AND NEW.status='received'
BEGIN
  UPDATE products SET stock=stock+(
    SELECT SUM(quantity) FROM order_items WHERE order_id=NEW.order_id AND product_id=products.id
  ) WHERE id IN (SELECT product_id FROM order_items WHERE order_id=NEW.order_id);
  INSERT INTO stock_movements(product_id,delta,source)
    SELECT product_id,SUM(quantity),'return:'||NEW.order_id FROM order_items WHERE order_id=NEW.order_id GROUP BY product_id;
END;
CREATE INDEX orders_checkout_phone ON orders(phone);
CREATE INDEX order_items_order_id ON order_items(order_id);
CREATE INDEX order_items_product_id ON order_items(product_id);
CREATE INDEX stock_movements_product_id ON stock_movements(product_id);
CREATE TRIGGER payment_sale AFTER INSERT ON order_commerce
WHEN NEW.payment_status='paid'
BEGIN
  INSERT INTO ledger(kind,amount,description)
    SELECT 'income',total,'Payment for order #'||NEW.order_id FROM orders WHERE id=NEW.order_id AND total>0;
END;
CREATE TRIGGER payment_update AFTER UPDATE OF payment_status ON order_commerce
WHEN (OLD.payment_status='unpaid' AND NEW.payment_status='paid') OR
     (OLD.payment_status='paid' AND NEW.payment_status='refunded')
BEGIN
  INSERT INTO ledger(kind,amount,description)
    SELECT CASE NEW.payment_status WHEN 'paid' THEN 'income' ELSE 'expense' END,total,
    CASE NEW.payment_status WHEN 'paid' THEN 'Payment for order #' ELSE 'Refund for order #' END||NEW.order_id
    FROM orders WHERE id=NEW.order_id AND total>0;
END;
CREATE TRIGGER refund_order AFTER UPDATE OF status ON orders
WHEN OLD.status='delivered' AND NEW.status='refunded'
BEGIN
  UPDATE order_commerce SET payment_status='refunded' WHERE order_id=NEW.id AND payment_status='paid';
END;
