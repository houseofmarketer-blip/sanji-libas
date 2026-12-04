import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
const owner = process.env.TEST_OWNER_EMAIL || 'sajibrayhan2002@gmail.com';
const key = process.env.TEST_ADMIN_KEY;
const auth = (email, secret) =>
  'Basic ' + Buffer.from(email + ':' + secret).toString('base64');

async function call(path, { status = 200, body, method, authorization } = {}) {
  const response = await fetch(base + path, {
    method: method || (body ? 'POST' : 'GET'),
    headers: {
      ...(authorization ? { Authorization: authorization } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  assert.equal(response.status, status, JSON.stringify(data));
  return data;
}

test(
  'Worker and D1 commerce workflows',
  { skip: !key && 'Set TEST_ADMIN_KEY for an isolated local Worker' },
  async () => {
    assert.ok(
      ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname),
      'Use a local test database',
    );
    const authorization = auth(owner, key);
    const operations = '/api/admin/operations/';
    const orderPath = '/api/admin/orders';
    const webOrders = '/api/orders';
    const tag = randomUUID().slice(0, 8);
    const code = ('T-' + tag).toUpperCase();
    const email = 'catalog-' + tag + '@example.com';
    const adminGet = (path) => call(path, { authorization });
    const adminPost = (path, body) => call(path, { body, authorization });
    const status = (id, next) =>
      call(orderPath, {
        method: 'PATCH',
        body: { id, status: next },
        authorization,
      });

    await call('/api/admin/session', { status: 401 });
    assert.equal((await adminGet('/api/admin/session')).role, 'owner');
    const credential = await adminPost(operations + 'organization', {
      email,
      name: 'Catalog test',
      role: 'catalog',
    });
    const catalogAuth = auth(email, credential.key);
    await call(orderPath, { authorization: catalogAuth, status: 403 });
    await call(operations + 'finance', {
      authorization: catalogAuth,
      status: 403,
    });

    const name = 'Matching custom ' + tag;
    await adminPost('/api/admin/products', {
      name,
      group: 'Custom Made',
      category: 'Custom Size',
      price: 1200,
      stock: 5,
      active: 1,
      description: 'Made to measure.',
      sizes: 'Petite, Tall',
      image: 'data:image/png;base64,iVBORw0KGgo=',
    });
    const product = (await call('/api/products')).find(
      (row) => row.name === name,
    );
    assert.equal(product.description, 'Made to measure.');
    const productPage = await fetch(base + '/products/' + product.id);
    assert.equal(productPage.status, 200);
    assert.match(await productPage.text(), /Made to measure\./);
    assert.equal(
      (await fetch(base + product.image)).headers.get('Content-Type'),
      'image/png',
    );

    await adminPost(operations + 'setup', { key: 'delivery_fee', value: '80' });
    await adminPost(operations + 'coupons', {
      code,
      amount: 100,
      minimum: 1000,
      expires: '2099-01-01',
      enabled: 1,
    });
    const details = {
      name: 'Test Customer',
      phone: '01712345678',
      address: 'Test road, Dhaka',
      coupon: code,
      requestKey: randomUUID(),
      items: [
        {
          id: product.id,
          size: 'Custom',
          quantity: 2,
          measurements: { Bust: 34, Waist: 29, Hip: 37, Length: 42 },
        },
      ],
    };
    const results = await Promise.all([
      fetch(base + webOrders, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(details),
      }),
      fetch(base + webOrders, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(details),
      }),
    ]);
    assert.deepEqual(results.map((result) => result.status).sort(), [200, 201]);
    const [order, replay] = await Promise.all(
      results.map((result) => result.json()),
    );
    assert.equal(order.id, replay.id);
    assert.equal(order.total, 2380);
    await call(webOrders, {
      status: 409,
      body: { ...details, phone: '01999999999' },
    });
    await call(webOrders, {
      status: 409,
      body: {
        ...details,
        requestKey: randomUUID(),
        items: [{ id: product.id, size: 'Petite', quantity: 4 }],
      },
    });
    await call(webOrders + '/track', {
      status: 404,
      body: { id: order.id, phone: '01999999999' },
    });
    const tracking = await call(webOrders + '/track', {
      body: { id: order.id, phone: details.phone },
    });
    assert.equal(tracking.status, 'pending');
    assert.equal(tracking.address, undefined);
    const detail = await adminGet(orderPath + '?id=' + order.id);
    assert.equal(JSON.parse(detail.measurements[0].measurements).Bust, 34);
    const stock = async () =>
      (await call('/api/products')).find((row) => row.id === product.id).stock;
    assert.equal(await stock(), 3);

    await call(orderPath, {
      method: 'PATCH',
      body: { id: order.id, status: 'delivered' },
      authorization,
      status: 409,
    });
    await status(order.id, 'confirmed');
    await status(order.id, 'processing');
    await adminPost(operations + 'shipments', {
      order_id: order.id,
      provider: 'Test courier',
      tracking: 'TEST-' + tag,
      status: 'booked',
    });
    await call(orderPath, {
      method: 'PATCH',
      body: { id: order.id, status: 'canceled' },
      authorization,
      status: 409,
    });
    await status(order.id, 'courier');
    await status(order.id, 'delivered');
    await call(orderPath, {
      method: 'PATCH',
      body: { id: order.id, action: 'collect' },
      authorization,
    });
    await adminPost(operations + 'returns', {
      order_id: order.id,
      reason: 'Test return',
    });
    await adminPost(operations + 'returns', {
      order_id: order.id,
      action: 'received',
    });
    await call(operations + 'returns', {
      authorization,
      status: 409,
      body: { order_id: order.id, action: 'received' },
    });
    await status(order.id, 'refunded');
    assert.equal(await stock(), 5);

    const purchase = {
      supplier: 'Supplier ' + tag,
      product_id: product.id,
      quantity: 3,
      unit_cost: 300,
    };
    await adminPost(operations + 'purchases', purchase);
    const { id: purchaseId } = (
      await adminGet(operations + 'purchases')
    ).rows.find((row) => row.supplier === purchase.supplier);
    await adminPost(operations + 'purchases', {
      id: purchaseId,
      action: 'receive',
    });
    await call(operations + 'purchases', {
      authorization,
      status: 409,
      body: { id: purchaseId, action: 'receive' },
    });
    assert.equal(await stock(), 8);

    await adminPost(operations + 'inventory', {
      product_id: product.id,
      delta: -1,
      reason: 'Count correction',
    });
    assert.equal(await stock(), 7);
    const pos = await call(operations + 'pos', {
      authorization,
      status: 201,
      body: {
        name: details.name,
        phone: details.phone,
        requestKey: randomUUID(),
        items: [{ id: product.id, size: 'Tall', quantity: 1 }],
      },
    });
    assert.equal(pos.total, 1200);
    assert.equal(await stock(), 6);

    const finance = (await adminGet(operations + 'finance')).rows;
    assert.ok(
      finance.some(
        (row) =>
          row.kind === 'income' &&
          row.description.includes(pos.id) &&
          row.amount === 1200,
      ),
    );
    assert.ok(
      finance.some(
        (row) =>
          row.kind === 'expense' &&
          row.description.includes(order.id) &&
          row.amount === 2380,
      ),
    );
    await adminPost(operations + 'organization', { email, action: 'revoke' });
    await call('/api/admin/session', {
      authorization: catalogAuth,
      status: 401,
    });
  },
);
