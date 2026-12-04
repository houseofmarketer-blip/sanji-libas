ALTER TABLE products ADD COLUMN variant_tracked INTEGER NOT NULL DEFAULT 0 CHECK(variant_tracked IN (0,1));
CREATE TABLE product_variants (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id),
  size TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '',
  stock INTEGER NOT NULL DEFAULT 0 CHECK(stock>=0),
  UNIQUE(product_id,size,color)
);
ALTER TABLE order_items ADD COLUMN variant_id INTEGER REFERENCES product_variants(id);
ALTER TABLE order_items ADD COLUMN line_key TEXT;
UPDATE order_items SET line_key=lower(hex(randomblob(16))) WHERE line_key IS NULL;
CREATE UNIQUE INDEX order_items_line_key ON order_items(line_key);
ALTER TABLE purchases ADD COLUMN variant_id INTEGER REFERENCES product_variants(id);
ALTER TABLE stock_movements ADD COLUMN variant_id INTEGER REFERENCES product_variants(id);

CREATE TRIGGER variant_insert_stock AFTER INSERT ON product_variants
BEGIN
  UPDATE products SET stock=stock+NEW.stock WHERE id=NEW.product_id AND variant_tracked=1;
END;
CREATE TRIGGER variant_update_stock AFTER UPDATE OF stock ON product_variants
BEGIN
  UPDATE products SET stock=stock+NEW.stock-OLD.stock WHERE id=NEW.product_id AND variant_tracked=1;
END;
CREATE TRIGGER order_variant_reserve BEFORE INSERT ON order_items
WHEN EXISTS(SELECT 1 FROM products WHERE id=NEW.product_id AND variant_tracked=1)
BEGIN
  SELECT CASE WHEN NOT EXISTS(
    SELECT 1 FROM product_variants WHERE id=NEW.variant_id AND product_id=NEW.product_id
    AND size=NEW.size AND color=COALESCE(NEW.color,'') AND stock>=NEW.quantity
  ) THEN RAISE(ABORT,'variant stock constraint') END;
  UPDATE product_variants SET stock=stock-NEW.quantity WHERE id=NEW.variant_id;
  INSERT INTO stock_movements(product_id,variant_id,delta,source)
    VALUES(NEW.product_id,NEW.variant_id,-NEW.quantity,'order:'||NEW.order_id);
END;
CREATE TRIGGER purchase_variant_required BEFORE INSERT ON purchases
WHEN EXISTS(SELECT 1 FROM products WHERE id=NEW.product_id AND variant_tracked=1)
 AND NOT EXISTS(SELECT 1 FROM product_variants WHERE id=NEW.variant_id AND product_id=NEW.product_id)
BEGIN
  SELECT RAISE(ABORT,'purchase variant constraint');
END;
DROP TRIGGER receive_purchase;
CREATE TRIGGER receive_purchase AFTER UPDATE OF status ON purchases
WHEN OLD.status='ordered' AND NEW.status='received'
BEGIN
  SELECT CASE WHEN EXISTS(SELECT 1 FROM products WHERE id=NEW.product_id AND variant_tracked=1)
    AND NOT EXISTS(SELECT 1 FROM product_variants WHERE id=NEW.variant_id AND product_id=NEW.product_id)
    THEN RAISE(ABORT,'purchase variant constraint') END;
  UPDATE product_variants SET stock=stock+NEW.quantity WHERE id=NEW.variant_id AND product_id=NEW.product_id;
  UPDATE products SET stock=stock+NEW.quantity WHERE id=NEW.product_id AND variant_tracked=0;
  INSERT INTO stock_movements(product_id,variant_id,delta,source) VALUES(NEW.product_id,NEW.variant_id,NEW.quantity,'purchase:'||NEW.id);
  INSERT INTO ledger(kind,amount,description)
    SELECT 'expense',NEW.unit_cost*NEW.quantity,'Purchase #'||NEW.id WHERE NEW.unit_cost>0;
END;

CREATE TABLE item_returns (
  id TEXT PRIMARY KEY,
  line_key TEXT NOT NULL REFERENCES order_items(line_key),
  quantity INTEGER NOT NULL CHECK(quantity>0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','received','rejected','refunded')),
  restocked INTEGER NOT NULL DEFAULT 0 CHECK(restocked>=0 AND restocked<=quantity),
  refund_amount INTEGER NOT NULL DEFAULT 0 CHECK(refund_amount>=0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  received_at TEXT,
  refunded_at TEXT
);
CREATE INDEX item_returns_line ON item_returns(line_key,status);
CREATE TRIGGER item_return_insert_guard BEFORE INSERT ON item_returns
BEGIN
  SELECT CASE WHEN NOT EXISTS(
    SELECT 1 FROM order_items i JOIN orders o ON o.id=i.order_id
    WHERE i.line_key=NEW.line_key AND o.status='delivered'
    AND NOT EXISTS(SELECT 1 FROM returns r WHERE r.order_id=o.id AND r.status<>'rejected')
    AND i.quantity>=NEW.quantity+COALESCE((SELECT SUM(quantity) FROM item_returns WHERE line_key=NEW.line_key AND status<>'rejected'),0)
  ) THEN RAISE(ABORT,'return quantity constraint') END;
END;
CREATE TRIGGER full_return_insert_guard BEFORE INSERT ON returns
WHEN EXISTS(SELECT 1 FROM order_items i JOIN item_returns r ON r.line_key=i.line_key
  WHERE i.order_id=NEW.order_id AND r.status<>'rejected')
BEGIN
  SELECT RAISE(ABORT,'item return constraint');
END;
CREATE TRIGGER item_return_record_refund AFTER UPDATE OF status ON item_returns
WHEN OLD.status='received' AND NEW.status='refunded' AND NEW.refund_amount>0
BEGIN
  INSERT INTO ledger(kind,amount,description) VALUES('expense',NEW.refund_amount,'Item refund #'||NEW.id);
END;
DROP TRIGGER restock_cancel;
CREATE TRIGGER restock_cancel AFTER UPDATE OF status ON orders
WHEN NEW.status='canceled' AND OLD.status IN ('pending','confirmed','processing')
BEGIN
  UPDATE products SET stock=stock+(
    SELECT SUM(i.quantity) FROM order_items i WHERE i.order_id=NEW.id AND i.product_id=products.id
  ) WHERE variant_tracked=0 AND id IN (SELECT i.product_id FROM order_items i WHERE i.order_id=NEW.id);
  INSERT INTO product_variants(product_id,size,color,stock)
    SELECT i.product_id,i.size,COALESCE(i.color,''),SUM(i.quantity) FROM order_items i
      JOIN products p ON p.id=i.product_id WHERE i.order_id=NEW.id AND p.variant_tracked=1
      GROUP BY i.product_id,i.size,COALESCE(i.color,'')
    ON CONFLICT(product_id,size,color) DO UPDATE SET stock=stock+excluded.stock;
  INSERT INTO stock_movements(product_id,variant_id,delta,source)
    SELECT i.product_id,v.id,SUM(i.quantity),'cancel:'||NEW.id FROM order_items i
      JOIN products p ON p.id=i.product_id LEFT JOIN product_variants v
        ON p.variant_tracked=1 AND v.product_id=i.product_id AND v.size=i.size AND v.color=COALESCE(i.color,'')
      WHERE i.order_id=NEW.id GROUP BY i.product_id,v.id;
END;
DROP TRIGGER receive_return;
CREATE TRIGGER receive_return AFTER UPDATE OF status ON returns
WHEN OLD.status='requested' AND NEW.status='received'
BEGIN
  UPDATE products SET stock=stock+(
    SELECT SUM(i.quantity) FROM order_items i WHERE i.order_id=NEW.order_id AND i.product_id=products.id
  ) WHERE variant_tracked=0 AND id IN (SELECT i.product_id FROM order_items i WHERE i.order_id=NEW.order_id);
  INSERT INTO product_variants(product_id,size,color,stock)
    SELECT i.product_id,i.size,COALESCE(i.color,''),SUM(i.quantity) FROM order_items i
      JOIN products p ON p.id=i.product_id WHERE i.order_id=NEW.order_id AND p.variant_tracked=1
      GROUP BY i.product_id,i.size,COALESCE(i.color,'')
    ON CONFLICT(product_id,size,color) DO UPDATE SET stock=stock+excluded.stock;
  INSERT INTO stock_movements(product_id,variant_id,delta,source)
    SELECT i.product_id,v.id,SUM(i.quantity),'return:'||NEW.order_id FROM order_items i
      JOIN products p ON p.id=i.product_id LEFT JOIN product_variants v
        ON p.variant_tracked=1 AND v.product_id=i.product_id AND v.size=i.size AND v.color=COALESCE(i.color,'')
      WHERE i.order_id=NEW.order_id GROUP BY i.product_id,v.id;
END;
CREATE TRIGGER receive_item_return AFTER UPDATE OF status ON item_returns
WHEN OLD.status='requested' AND NEW.status='received' AND NEW.restocked>0
BEGIN
  UPDATE products SET stock=stock+(
    SELECT SUM(NEW.restocked) FROM order_items i WHERE i.line_key=NEW.line_key AND i.product_id=products.id
  ) WHERE variant_tracked=0 AND id IN (SELECT i.product_id FROM order_items i WHERE i.line_key=NEW.line_key);
  INSERT INTO product_variants(product_id,size,color,stock)
    SELECT i.product_id,i.size,COALESCE(i.color,''),SUM(NEW.restocked) FROM order_items i
      JOIN products p ON p.id=i.product_id WHERE i.line_key=NEW.line_key AND p.variant_tracked=1
      GROUP BY i.product_id,i.size,COALESCE(i.color,'')
    ON CONFLICT(product_id,size,color) DO UPDATE SET stock=stock+excluded.stock;
  INSERT INTO stock_movements(product_id,variant_id,delta,source)
    SELECT i.product_id,v.id,SUM(NEW.restocked),'item-return:'||NEW.id FROM order_items i
      JOIN products p ON p.id=i.product_id LEFT JOIN product_variants v
        ON p.variant_tracked=1 AND v.product_id=i.product_id AND v.size=i.size AND v.color=COALESCE(i.color,'')
      WHERE i.line_key=NEW.line_key GROUP BY i.product_id,v.id;
END;
