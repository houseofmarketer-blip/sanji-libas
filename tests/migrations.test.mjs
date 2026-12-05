import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const migration = (name) =>
  readFileSync(new URL('../migrations/' + name, import.meta.url), 'utf8');

test('operations migration preserves legacy catalog details, stock and orders', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(migration('0001_baseline.sql'));
    db.exec(`CREATE TABLE product_details (product_id INTEGER PRIMARY KEY, data TEXT NOT NULL);
      INSERT INTO products(id,name,"group",category,price,stock,active) VALUES(1,'Legacy item','Matching','Family Matching',1500,4,1);
      INSERT INTO product_details VALUES(1,'{"description":"Existing description"}');
      INSERT INTO orders(id,customer_name,phone,address,total) VALUES('1700000000000123','Legacy customer','01700000000','Address in Dhaka',1500);
      INSERT INTO order_items VALUES('1700000000000123',1,'M',1,1500);`);
    db.exec(migration('0001_baseline.sql'));
    db.exec(migration('0002_operations.sql'));
    db.exec(migration('0003_checkout_accounts.sql'));
    db.exec(migration('0004_catalog_operations.sql'));
    db.exec(migration('0005_security_reviews_finance.sql'));
    db.exec(migration('0006_staff_revocation.sql'));
    db.exec(migration('0007_variant_returns.sql'));
    db.exec(migration('0008_rollback_order_lines.sql'));
    db.exec(migration('0009_campaign_images.sql'));
    db.exec(migration('0010_order_tracking_snapshot.sql'));
    db.exec(`INSERT INTO orders(id,customer_name,phone,address,total)
      VALUES('1700000000000124','Rollback order','01700000000','Address in Dhaka',1500);
      INSERT INTO order_items(order_id,product_id,size,quantity,unit_price)
      VALUES('1700000000000124',1,'S',1,1500);`);
    assert.equal(
      db
        .prepare(
          'SELECT COUNT(*) AS missing FROM order_items WHERE line_key IS NULL',
        )
        .get().missing,
      0,
    );
    assert.equal(
      db.prepare('SELECT length(line_key) AS n FROM order_items').get().n,
      32,
    );

    assert.equal(
      db.prepare('SELECT stock FROM products WHERE id=1').get().stock,
      4,
    );
    assert.equal(
      db.prepare('SELECT data FROM product_details WHERE product_id=1').get()
        .data,
      '{"description":"Existing description"}',
    );
    assert.equal(
      db.prepare('SELECT total FROM orders WHERE id=?').get('1700000000000123')
        .total,
      1500,
    );
    db.exec("UPDATE orders SET status='canceled' WHERE id='1700000000000123'");
    db.exec("UPDATE orders SET status='canceled' WHERE id='1700000000000123'");
    assert.equal(
      db.prepare('SELECT stock FROM products WHERE id=1').get().stock,
      5,
    );
    assert.equal(
      db.prepare('SELECT COUNT(*) AS count FROM stock_movements').get().count,
      1,
    );
  } finally {
    db.close();
  }
});
