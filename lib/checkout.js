import { pricedItems } from './conversions';
import { activity, digest, problem } from './admin';
import { measurements, productSizes, productColors } from './catalog';

import { variantRows } from './inventory';
import { deliveryOptions, deliveryRates } from './delivery';

const couponCode = (body) =>
  String(body.coupon || '')
    .trim()
    .toUpperCase();
const validCoupon = (code) => !code || /^[A-Z0-9-]{2,24}$/.test(code);

export async function placeOrder(
  db,
  body,
  channel = 'web',
  customerId = null,
  actor = null,
  allowCreate = null,
) {
  const { items, requestKey } = body;
  const name = String(body.name || '').trim();
  const phone = String(body.phone || '').trim();
  const zone = channel !== 'pos' ? body.zone : undefined;
  const district =
    typeof body.district === 'string' ? body.district.trim() : '';
  const area = typeof body.area === 'string' ? body.area.trim() : '';
  const street = String(body.address || '').trim();
  const address =
    channel === 'pos'
      ? 'In-store pickup'
      : zone
        ? [street, area, district].join(', ')
        : street;
  const code = couponCode(body);
  if (
    (channel !== 'pos' &&
      body.paymentMethod != null &&
      body.paymentMethod !== 'cod') ||
    (zone != null &&
      (!deliveryOptions.some((option) => option.id === zone) ||
        !district ||
        district.length > 100 ||
        !area ||
        area.length > 120 ||
        street.length < 8 ||
        !requestKey ||
        !Number.isSafeInteger(body.expectedTotal) ||
        (zone === 'inside_dhaka' &&
          !['dhaka', 'ঢাকা'].includes(district.toLowerCase())))) ||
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
    !validCoupon(code)
  )
    return problem('Invalid checkout details');

  const requestHash = requestKey
    ? await digest(
        JSON.stringify({
          name,
          phone,
          address,
          items,
          code,
          channel,
          ...(zone ? { zone, expectedTotal: body.expectedTotal } : {}),
        }),
      )
    : null;
  async function replay() {
    if (!requestKey) return null;
    const order = await db
      .prepare(
        `SELECT o.id,o.total,c.shipping,c.discount,c.request_hash,c.tracking_items,c.coupon
      FROM order_commerce c JOIN orders o ON o.id=c.order_id WHERE request_key=?`,
      )
      .bind(requestKey)
      .first();
    if (!order) return null;
    const { request_hash, tracking_items, ...receipt } = order;
    if (tracking_items) receipt.items = JSON.parse(tracking_items);
    return request_hash === requestHash
      ? Response.json(receipt)
      : problem('Checkout reference already used', 409);
  }
  const existing = await replay();
  if (existing) return existing;
  if (allowCreate && !(await allowCreate()))
    return problem('Too many requests. Try again in a minute.', 429);

  const priced = await priceOrder(db, body, channel);
  if (priced instanceof Response) return priced;
  const {
    products,
    lines,
    subtotal,
    zoneKey,
    shippingQuery,
    shipping,
    offer,
    discount,
    total,
  } = priced;
  if (body.expectedTotal != null && body.expectedTotal !== total) {
    return problem(
      'Your total changed. Review the updated summary before placing your order.',
      409,
    );
  }
  const id = String(
    Date.now() * 1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 1000),
  );
  const status = channel === 'pos' ? 'delivered' : 'pending';
  const trackingItems = channel === 'web' ? pricedItems(lines, discount) : null;
  const statements = [
    db
      .prepare(
        'INSERT INTO orders(id,customer_name,phone,address,total,status) VALUES(?,?,?,?,?,?)',
      )
      .bind(id, name, phone, address, total, status),
    db
      .prepare(
        'INSERT INTO order_commerce(order_id,channel,payment_method,payment_status,coupon,discount,shipping,request_key,request_hash,delivery_zone,tracking_items) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      )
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
        zone ?? null,
        trackingItems && JSON.stringify(trackingItems),
      ),
  ];
  if (actor)
    statements.push(activity(db, actor, 'created order', channel + ':' + id));
  if (customerId)
    statements.push(
      db
        .prepare('INSERT INTO customer_orders VALUES(?,?)')
        .bind(id, customerId),
    );
  if (zone)
    statements.push(
      db
        .prepare(
          'UPDATE order_commerce SET shipping=CASE WHEN CAST(' +
            shippingQuery +
            ' AS INTEGER)=? THEN shipping ELSE NULL END WHERE order_id=?',
        )
        .bind(zoneKey, shipping, id),
    );
  if (offer) {
    statements.push(
      db
        .prepare(
          `UPDATE coupons SET uses=uses+1 WHERE code=? AND enabled=1
      AND minimum<=? AND amount=? AND kind=? AND (usage_limit IS NULL OR uses<usage_limit)
      AND expires>=date('now','+6 hours')`,
        )
        .bind(code, subtotal, offer.amount, offer.kind),
    );
    statements.push(
      db
        .prepare(
          `UPDATE order_commerce SET discount=CASE WHEN changes()=1 THEN discount ELSE NULL END
      WHERE order_id=?`,
        )
        .bind(id),
    );
  }
  for (const [pid, product] of products) {
    statements.push(
      db
        .prepare(
          `UPDATE products SET stock=CASE WHEN stock>=? AND active=1 AND archived_at IS NULL AND COALESCE(sale_price,price)=? AND variant_tracked=? THEN stock-? ELSE NULL END WHERE id=?`,
        )
        .bind(
          product.quantity,
          product.price,
          product.variant_tracked,
          product.variant_tracked ? 0 : product.quantity,
          pid,
        ),
    );
    if (!product.variant_tracked)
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
          'INSERT INTO order_items(order_id,product_id,size,quantity,unit_price,color,unit_cost,variant_id,line_key) VALUES(?,?,?,?,?,?,?,?,?)',
        )
        .bind(
          id,
          line.id,
          line.size,
          line.quantity,
          line.price,
          line.color,
          line.cost ?? null,
          line.variantId,
          crypto.randomUUID(),
        ),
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
  return Response.json(
    {
      id,
      total,
      shipping,
      discount,
      coupon: code || null,
      ...(trackingItems && { items: trackingItems }),
    },
    { status: 201, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function priceOrder(db, body, channel = 'web') {
  const { items } = body;
  const zone = channel !== 'pos' ? body.zone : undefined;
  const code = couponCode(body);
  if (
    !Array.isArray(items) ||
    !items.length ||
    items.length > 20 ||
    (zone != null && !deliveryOptions.some((option) => option.id === zone)) ||
    !validCoupon(code)
  )
    return problem('Invalid checkout details');
  const ids = [...new Set(items.map((item) => Number(item?.id)))];
  if (ids.some((id) => !Number.isSafeInteger(id) || id < 1))
    return problem('Invalid item');
  const { results } = await db
    .prepare(
      `SELECT p.id,p.name,p.category,p.price AS regular_price,CASE WHEN json_valid(d.data) THEN json_extract(d.data,'$.brand') END AS brand,COALESCE(p.sale_price,p.price) AS price,p.purchase_cost,
    p.stock,p.variant_tracked,p."group",${variantRows},
    CASE WHEN json_valid(d.data) THEN COALESCE(NULLIF(json_extract(d.data,'$.color'),''),p.color) ELSE p.color END AS color,
    CASE WHEN json_valid(d.data) THEN json_extract(d.data,'$.sizes') END AS sizes,
    CASE WHEN p.image LIKE 'data:image/%' THEN '/api/media/'||p.id ELSE p.image END AS image
    FROM products p LEFT JOIN product_details d ON d.product_id=p.id
    WHERE p.active=1 AND p.archived_at IS NULL AND p.id IN (${ids.map(() => '?').join(',')})`,
    )
    .bind(...ids)
    .all();
  if (results.length !== ids.length) return problem('Product unavailable', 409);
  const products = new Map(
    results.map((row) => [
      row.id,
      { ...row, quantity: 0, variants: JSON.parse(row.variants_json) },
    ]),
  );
  const lines = [];
  let subtotal = 0;
  for (const item of items) {
    const id = Number(item.id);
    const quantity = Number(item.quantity);
    const size = String(item.size || '').trim();
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 20)
      return problem('Invalid item quantity');
    const product = products.get(id);
    if (!productSizes(product).includes(size)) {
      return problem('Size is unavailable for this product');
    }
    const colors = productColors(product);
    const color = String(item.color || '').trim() || colors[0] || null;
    if (color && !colors.includes(color))
      return problem('Color is unavailable for this product', 409);
    const variant = product.variants.find(
      (row) => row.size === size && row.color === (color || ''),
    );
    if (product.variant_tracked) {
      const requested = lines
        .filter((line) => line.variantId === variant?.id)
        .reduce((sum, line) => sum + line.quantity, quantity);
      if (!variant || requested > variant.stock)
        return problem('Insufficient stock for this size and color', 409);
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
    lines.push({
      id,
      quantity,
      size,
      color,
      price: product.price,
      cost: product.purchase_cost,
      variantId: variant?.id ?? null,
      custom,
      name: product.name,
      category: product.category,
      group: product.group,
      brand: product.brand,
      regular_price: product.regular_price,
      image: product.image,
    });
  }

  const zoneKey =
    deliveryOptions.find((option) => option.id === zone)?.key || 'delivery_fee';
  const shippingQuery =
    "COALESCE((SELECT NULLIF(value,'') FROM store_settings WHERE key=?),(SELECT value FROM store_settings WHERE key='delivery_fee'),'0')";
  const shipping =
    channel !== 'pos'
      ? Number(
          (
            await db
              .prepare('SELECT ' + shippingQuery + ' AS fee')
              .bind(zoneKey)
              .first()
          ).fee,
        )
      : 0;
  let offer;
  if (code) {
    offer = await db
      .prepare(
        `SELECT amount,kind FROM coupons WHERE code=? AND enabled=1 AND minimum<=? AND (usage_limit IS NULL OR uses<usage_limit)
      AND expires>=date('now','+6 hours')`,
      )
      .bind(code, subtotal)
      .first();
    if (!offer)
      return problem('Coupon is invalid or the minimum spend was not met', 409);
  }
  const discount = Math.min(
    subtotal,
    offer?.kind === 'percent'
      ? Math.floor((subtotal * offer.amount) / 100)
      : offer?.amount || 0,
  );
  const total = subtotal - discount + shipping;
  return {
    products,
    lines,
    subtotal,
    zoneKey,
    shippingQuery,
    shipping,
    offer,
    discount,
    total,
  };
}

export async function quoteOrder(db, body) {
  const priced = await priceOrder(db, body);
  if (priced instanceof Response) return priced;
  const { lines, subtotal, shipping, discount, total } = priced;
  const rates = await deliveryRates(db);
  return Response.json(
    {
      lines: lines.map(({ custom, cost, ...line }) => line),
      subtotal,
      shipping,
      discount,
      total,
      rates,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
