import { digest, problem } from './admin';
import { measurements, productSizes } from './catalog';

export async function placeOrder(db, body, channel = 'web') {
  const { items, requestKey } = body;
  const name = String(body.name || '').trim();
  const phone = String(body.phone || '').trim();
  const address =
    channel === 'pos' ? 'In-store pickup' : String(body.address || '').trim();
  const code = String(body.coupon || '')
    .trim()
    .toUpperCase();
  if (
    !name ||
    name.length > 120 ||
    !/^01[0-9]{9}$/.test(phone) ||
    address.length < 8 ||
    address.length > 500 ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > 20 ||
    (requestKey != null &&
      (typeof requestKey !== 'string' ||
        !/^[a-f0-9-]{36}$/i.test(requestKey))) ||
    (code && !/^[A-Z0-9-]{2,24}$/.test(code))
  )
    return problem('Invalid checkout details');

  const requestHash = requestKey
    ? await digest(
        JSON.stringify({ name, phone, address, items, code, channel }),
      )
    : null;
  async function replay() {
    if (!requestKey) return null;
    const order = await db
      .prepare(
        `SELECT o.id,o.total,c.shipping,c.discount,c.request_hash
      FROM order_commerce c JOIN orders o ON o.id=c.order_id WHERE request_key=?`,
      )
      .bind(requestKey)
      .first();
    if (!order) return null;
    const { request_hash, ...receipt } = order;
    return request_hash === requestHash
      ? Response.json(receipt)
      : problem('Checkout reference already used', 409);
  }
  const existing = await replay();
  if (existing) return existing;

  const products = new Map();
  const lines = [];
  let subtotal = 0;
  for (const item of items) {
    const id = Number(item?.id);
    const quantity = Number(item?.quantity);
    const size = String(item?.size || '').trim();
    if (
      !Number.isSafeInteger(id) ||
      id < 1 ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 20
    ) {
      return problem('Invalid item quantity');
    }
    if (!products.has(id)) {
      const row = await db
        .prepare(
          `SELECT p.price,p.stock,p."group",
        CASE WHEN json_valid(d.data) THEN json_extract(d.data,'$.sizes') END AS sizes
        FROM products p LEFT JOIN product_details d ON d.product_id=p.id WHERE p.id=? AND p.active=1`,
        )
        .bind(id)
        .first();
      if (!row) return problem('Product unavailable', 409);
      products.set(id, { ...row, quantity: 0 });
    }
    const product = products.get(id);
    if (!productSizes(product).includes(size)) {
      return problem('Size is unavailable for this product');
    }
    let custom = null;
    if (size === 'Custom') {
      custom = Object.fromEntries(
        measurements.map((field) => [
          field,
          Number(item.measurements?.[field]),
        ]),
      );
      if (
        Object.values(custom).some(
          (value) => !Number.isFinite(value) || value < 5 || value > 120,
        )
      ) {
        return problem('Enter all custom measurements in inches');
      }
    }
    product.quantity += quantity;
    if (product.quantity > product.stock)
      return problem('Insufficient stock', 409);
    subtotal += product.price * quantity;
    lines.push({ id, quantity, size, price: product.price, custom });
  }

  const shippingSetting =
    channel === 'web'
      ? await db
          .prepare("SELECT value FROM store_settings WHERE key='delivery_fee'")
          .first()
      : null;
  const shipping = Number(shippingSetting?.value || 0);
  let offer;
  if (code) {
    offer = await db
      .prepare(
        `SELECT amount FROM coupons WHERE code=? AND enabled=1 AND minimum<=?
      AND expires>=date('now','+6 hours')`,
      )
      .bind(code, subtotal)
      .first();
    if (!offer)
      return problem('Coupon is invalid or the minimum spend was not met', 409);
  }
  const discount = Math.min(subtotal, offer?.amount || 0);
  const total = subtotal - discount + shipping;
  const id = String(
    Date.now() * 1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 1000),
  );
  const status = channel === 'pos' ? 'delivered' : 'pending';
  const statements = [
    db
      .prepare(
        'INSERT INTO orders(id,customer_name,phone,address,total,status) VALUES(?,?,?,?,?,?)',
      )
      .bind(id, name, phone, address, total, status),
    db
      .prepare('INSERT INTO order_commerce VALUES(?,?,?,?,?,?,?,?,?)')
      .bind(
        id,
        channel,
        channel === 'pos' ? 'cash' : 'cod',
        channel === 'pos' ? 'paid' : 'unpaid',
        code || null,
        discount,
        shipping,
        requestKey || null,
        requestHash,
      ),
  ];
  if (offer) {
    statements.push(
      db
        .prepare(
          `UPDATE order_commerce SET discount=CASE WHEN EXISTS(
      SELECT 1 FROM coupons WHERE code=? AND enabled=1 AND minimum<=? AND amount=? AND expires>=date('now','+6 hours')
    ) THEN discount ELSE NULL END WHERE order_id=?`,
        )
        .bind(code, subtotal, offer.amount, id),
    );
  }
  for (const [pid, product] of products) {
    statements.push(
      db
        .prepare(
          `UPDATE products SET stock=CASE WHEN stock>=? AND active=1 AND price=? THEN stock-? ELSE NULL END WHERE id=?`,
        )
        .bind(product.quantity, product.price, product.quantity, pid),
    );
    statements.push(
      db
        .prepare(
          'INSERT INTO stock_movements(product_id,delta,source) VALUES(?,?,?)',
        )
        .bind(pid, -product.quantity, channel + ':' + id),
    );
  }
  for (const [index, line] of lines.entries()) {
    statements.push(
      db
        .prepare(
          'INSERT INTO order_items(order_id,product_id,size,quantity,unit_price) VALUES(?,?,?,?,?)',
        )
        .bind(id, line.id, line.size, line.quantity, line.price),
    );
    if (line.custom)
      statements.push(
        db
          .prepare('INSERT INTO order_measurements VALUES(?,?,?,?)')
          .bind(id, index, line.id, JSON.stringify(line.custom)),
      );
  }
  try {
    await db.batch(statements);
  } catch (error) {
    const receipt = await replay();
    if (receipt) return receipt;
    if (String(error).includes('constraint'))
      return problem(
        'Price, coupon or stock changed. Refresh and try again.',
        409,
      );
    throw error;
  }
  return Response.json({ id, total, shipping, discount }, { status: 201 });
}
