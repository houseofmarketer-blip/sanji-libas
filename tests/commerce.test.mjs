import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
const owner = process.env.TEST_OWNER_EMAIL;
const key = process.env.TEST_ADMIN_KEY;
if (key) assert.ok(owner, 'Set TEST_OWNER_EMAIL for the isolated test Worker');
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
    await call('/api/admin/tracking', {
      authorization: catalogAuth,
      status: 403,
    });
    await call('/api/admin/tracking', {
      authorization: catalogAuth,
      body: { id: 'GTM-TEST1234', enabled: true },
      status: 403,
    });
    await call('/api/admin/tracking', {
      authorization,
      body: { id: 'GTM-TEST</script>', enabled: true },
      status: 400,
    });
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
      image:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAfQAAAH0CAMAAAD8CC+4AAAAA1BMVEWmeGTXtkq3AAABCUlEQVR42u3BAQEAAACCIP+vbkhAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAlwHSsQABI3OGOgAAAABJRU5ErkJggg==',
    });
    await call('/api/admin/products', {
      status: 400,
      authorization,
      body: {
        name: 'Undersized photo',
        group: 'Women',
        category: 'Kurti',
        price: 100,
        stock: 1,
        active: 1,
        image: 'data:image/png;base64,iVBORw0KGgo=',
      },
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

test(
  'delivery quotes, guest checkout, varied stock, account history and safe replays',
  { skip: !key && 'Set TEST_ADMIN_KEY for an isolated local Worker' },
  async () => {
    assert.ok(
      ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname),
      'Use a local test database',
    );
    const authorization = auth(owner, key);
    const tag = randomUUID().slice(0, 8);
    const productName = 'Zoned order ' + tag;
    await call('/api/admin/products', {
      authorization,
      body: {
        name: productName,
        group: 'Matching',
        category: 'Mother & Daughter',
        price: 1500,
        stock: 4,
        active: 1,
        color: 'Rust, Ivory',
        sizes: 'M, L',
        image: '',
      },
    });
    const product = (await call('/api/products')).find(
      (row) => row.name === productName,
    );
    for (const [setting, fee] of [
      ['delivery_fee_inside_dhaka', '65'],
      ['delivery_fee_outside_dhaka', '125'],
    ]) {
      await call('/api/admin/operations/setup', {
        authorization,
        body: { key: setting, value: fee },
      });
    }
    const code = 'ZONE-' + tag.toUpperCase();
    await call('/api/admin/operations/coupons', {
      authorization,
      body: {
        code,
        amount: 100,
        minimum: 1000,
        enabled: 1,
        expires: '2099-12-31',
      },
    });
    const items = [{ id: product.id, size: 'M', color: 'Ivory', quantity: 1 }];
    const quote = (zone, coupon = code) =>
      call('/api/orders/quote', { body: { items, zone, coupon } });
    assert.equal((await quote('inside_dhaka')).total, 1465);
    assert.equal((await quote('outside_dhaka')).total, 1525);
    await call('/api/orders/quote', {
      status: 409,
      body: {
        items: [{ ...items[0], color: 'Unknown' }],
        zone: 'inside_dhaka',
      },
    });
    const body = {
      name: 'Guest delivery',
      phone: '01733344455',
      address: '10 Test Road',
      district: 'Gazipur',
      area: 'Tongi',
      zone: 'outside_dhaka',
      items,
      coupon: code,
      expectedTotal: 1525,
      paymentMethod: 'cod',
      requestKey: randomUUID(),
    };
    await call('/api/orders', {
      status: 400,
      body: { ...body, paymentMethod: 'bkash' },
    });
    await call('/api/orders', {
      status: 409,
      body: { ...body, expectedTotal: 1 },
    });
    const guest = await call('/api/orders', { body, status: 201 });
    assert.equal((await call('/api/orders', { body })).id, guest.id);
    const placed = await call('/api/admin/orders?id=' + guest.id, {
      authorization,
    });
    assert.equal(placed.order.delivery_zone, 'outside_dhaka');
    assert.equal(placed.items[0].color, 'Ivory');
    assert.match(placed.order.address, /10 Test Road, Tongi, Gazipur/);

    const filtered = await call(
      '/api/admin/orders?page=0&channel=web&status=pending&q=' + guest.id,
      { authorization },
    );
    assert.equal(filtered.total, 1);
    assert.equal(filtered.rows[0].id, guest.id);
    const exportResponse = await fetch(
      base + '/api/admin/orders?download=csv&q=' + guest.id,
      { headers: { Authorization: authorization } },
    );
    assert.equal(exportResponse.status, 200);
    assert.match(exportResponse.headers.get('content-type'), /text\/csv/);
    assert.match(await exportResponse.text(), new RegExp(guest.id));
    const email = tag + '@example.com';
    const password = 'Local test only #' + randomUUID();
    const register = await fetch(base + '/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'register',
        email,
        name: 'Test Customer',
        password,
      }),
    });
    assert.equal(register.status, 200, await register.text());
    assert.match(register.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
    const cookie = register.headers.get('set-cookie').split(';')[0];
    const accountOrder = await fetch(base + '/api/orders', {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, requestKey: randomUUID() }),
    });
    assert.equal(accountOrder.status, 201);
    const order = await accountOrder.json();
    const history = await (
      await fetch(base + '/api/account', { headers: { Cookie: cookie } })
    ).json();
    assert.deepEqual(
      history.orders.map((row) => row.id),
      [order.id],
    );
    assert.equal(history.account.email, email);
    assert.equal((await call('/api/account')).account, null);
    await call('/api/account', {
      status: 401,
      body: { action: 'login', email, password: 'An incorrect password' },
    });
    const reviewBody = {
      product: product.id,
      rating: 5,
      body: 'Verified purchase moderation coverage.',
    };
    const submitReview = () =>
      fetch(base + '/api/reviews', {
        method: 'POST',
        headers: { Cookie: cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify(reviewBody),
      });
    assert.equal((await submitReview()).status, 409);
    for (const next of ['confirmed', 'processing', 'courier', 'delivered']) {
      await call('/api/admin/orders', {
        method: 'PATCH',
        authorization,
        body: { id: order.id, status: next },
      });
    }
    assert.equal((await submitReview()).status, 201);
    assert.equal((await submitReview()).status, 409);
    assert.deepEqual(await call('/api/reviews?product=' + product.id), []);
    const reviews = await call('/api/admin/operations/reviews', {
      authorization,
    });
    const review = reviews.rows.find((row) => row.product === productName);
    await call('/api/admin/operations/reviews', {
      authorization,
      body: { id: review.id, status: 'published' },
    });
    assert.equal(
      (await call('/api/reviews?product=' + product.id))[0].rating,
      5,
    );
    const logout = await fetch(base + '/api/account', {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    });
    assert.equal(logout.status, 200);
    assert.equal(
      (
        await (
          await fetch(base + '/api/account', { headers: { Cookie: cookie } })
        ).json()
      ).account,
      null,
    );
  },
);

test(
  'staff cookie revocation, ledger transfers, dashboards and versioned store settings',
  { skip: !key && 'Set TEST_ADMIN_KEY for an isolated local Worker' },
  async () => {
    assert.ok(
      ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname),
      'Use a local test database',
    );
    const authorization = auth(owner, key);
    const tag = randomUUID().slice(0, 8);
    const ops = '/api/admin/operations/';
    const email = 'finance-' + tag + '@example.com';
    const { key: staffKey } = await call(ops + 'organization', {
      authorization,
      body: { email, name: 'Finance QA', role: 'finance' },
    });
    const login = await fetch(base + '/api/admin/session', {
      method: 'POST',
      headers: { Authorization: auth(email, staffKey) },
    });
    assert.equal(login.status, 200, await login.text());
    assert.match(login.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const staff = (path) => fetch(base + path, { headers: { Cookie: cookie } });
    assert.equal((await staff('/api/admin/orders')).status, 403);
    assert.equal((await staff(ops + 'organization')).status, 403);
    assert.ok((await (await staff('/api/admin/dashboard')).json()).cash);
    const from = 'Cash ' + tag,
      to = 'Settlement ' + tag;
    await call(ops + 'money', {
      authorization,
      body: { name: from, opening: 1000 },
    });
    await call(ops + 'money', {
      authorization,
      body: { name: to, opening: 0 },
    });
    await call(ops + 'finance', {
      authorization,
      body: {
        kind: 'expense',
        amount: 100,
        description: 'Recorded shipping expense',
        account: from,
      },
    });
    await call(ops + 'transfers', {
      authorization,
      body: { from_account: from, to_account: to, amount: 400 },
    });
    await call(ops + 'transfers', {
      authorization,
      status: 409,
      body: { from_account: from, to_account: to, amount: 600 },
    });
    const money = (await call(ops + 'money', { authorization })).rows;
    assert.equal(money.find((row) => row.name === from).balance, 500);
    assert.equal(money.find((row) => row.name === to).balance, 400);

    const dashboard = await call('/api/admin/dashboard', { authorization });
    assert.ok(dashboard.cash.expenses >= 100);
    assert.ok(dashboard.trend.some((row) => row.orders > 0));
    await call('/api/admin/dashboard?from=2024-02-30&to=2024-03-01', {
      authorization,
      status: 400,
    });
    await call(ops + 'setup', {
      authorization,
      status: 400,
      body: { key: 'logo_url', value: 'javascript:alert(1)' },
    });
    await call(ops + 'setup', {
      authorization,
      body: { key: 'about', value: 'Sanji Libas fashion in Bangladesh.' },
    });
    const info = await fetch(base + '/info/about');
    assert.equal(info.status, 200);
    assert.match(await info.text(), /Sanji Libas fashion in Bangladesh/);
    assert.match(
      await (await fetch(base + '/sitemap.xml')).text(),
      /info\/about/,
    );
    assert.match(
      await (await fetch(base + '/feeds/google.xml')).text(),
      /g:price/,
    );
    assert.ok(
      (await call(ops + 'activity', { authorization })).rows.some(
        (row) => row.actor === email && row.action === 'signed in',
      ),
    );
    await call(ops + 'organization', {
      authorization,
      body: { email, action: 'revoke' },
    });
    assert.equal((await staff('/api/admin/session')).status, 401);
  },
);

test(
  'a percentage coupon with one remaining use cannot be redeemed twice',
  { skip: !key && 'Set TEST_ADMIN_KEY for an isolated local Worker' },
  async () => {
    assert.ok(
      ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname),
      'Use a local test database',
    );
    const authorization = auth(owner, key);
    const name = 'Coupon concurrency ' + randomUUID().slice(0, 8);
    await call('/api/admin/products', {
      authorization,
      body: {
        name,
        group: 'Women',
        category: 'Kurti',
        price: 1500,
        sale_price: 1000,
        purchase_cost: 600,
        stock: 3,
        active: 1,
        image: '',
      },
    });
    const row = (await call('/api/products')).find(
      (product) => product.name === name,
    );
    const coupon = 'CAPPED-' + randomUUID().slice(0, 8).toUpperCase();
    await call('/api/admin/operations/coupons', {
      authorization,
      body: {
        code: coupon,
        kind: 'percent',
        amount: 25,
        minimum: 0,
        usage_limit: 1,
        enabled: 1,
        expires: '2099-04-01',
      },
    });
    const items = [{ id: row.id, size: 'M', quantity: 1 }];
    const quote = await call('/api/orders/quote', {
      body: { items, coupon, zone: 'inside_dhaka' },
    });
    assert.equal(quote.subtotal, 1000);
    assert.equal(quote.discount, 250);
    const body = {
      name: 'Coupon test',
      phone: '01712345679',
      address: 'House 23, Test Road',
      district: 'Dhaka',
      area: 'Mirpur',
      zone: 'inside_dhaka',
      paymentMethod: 'cod',
      items,
      coupon,
      expectedTotal: quote.total,
    };
    const send = () =>
      fetch(base + '/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, requestKey: randomUUID() }),
      });
    const results = await Promise.all([send(), send()]);
    assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
    assert.equal(
      (await call('/api/products')).find((product) => product.id === row.id)
        .stock,
      2,
    );
    const coupons = (
      await call('/api/admin/operations/coupons', { authorization })
    ).rows;
    assert.equal(coupons.find((row) => row.code === coupon).uses, 1);
  },
);

test(
  'variant stock, receiving, discount allocation and partial refunds are atomic',
  { skip: !key && 'Set TEST_ADMIN_KEY' },
  async () => {
    assert.ok(
      ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname),
      'Use an isolated local database',
    );
    const authorization = auth(owner, key);
    const ops = '/api/admin/operations/';
    const suffix = randomUUID().slice(0, 8);
    const name = 'Variant ' + suffix;
    const admin = (path, body, status) =>
      call(path, { authorization, body, status });
    const stock = async () =>
      (await call('/api/products')).find((row) => row.name === name);
    await admin('/api/admin/products', {
      name,
      group: 'Women',
      category: 'Kurti',
      price: 1000,
      stock: 4,
      active: 1,
      image: '',
      sizes: 'M',
      color: 'Red, Ivory',
    });
    const { id } = await stock();
    const red = { size: 'M', color: 'Red' },
      ivory = { size: 'M', color: 'Ivory' };
    const allocation = {
      action: 'allocate',
      product_id: id,
      rows: [
        { ...red, stock: 3 },
        { ...ivory, stock: 1 },
      ],
    };
    await admin(
      ops + 'inventory',
      {
        ...allocation,
        rows: [
          { ...red, stock: 2 },
          { ...ivory, stock: 1 },
        ],
      },
      400,
    );
    await admin(ops + 'inventory', allocation);
    await admin(ops + 'inventory', allocation, 409);
    assert.equal((await stock()).stock, 4);
    const ids = Object.fromEntries(
      (await stock()).variants.map((row) => [row.color, row.id]),
    );
    await admin(
      ops + 'inventory',
      { product_id: id, delta: 2, reason: 'Invalid pooled adjustment' },
      409,
    );
    await admin(
      ops + 'purchases',
      { product_id: id, supplier: suffix, quantity: 2, unit_cost: 200 },
      409,
    );
    await admin(ops + 'purchases', {
      product_id: id,
      variant_id: ids.Ivory,
      supplier: suffix,
      quantity: 2,
      unit_cost: 200,
    });
    const purchase = (await admin(ops + 'purchases')).rows.find(
      (row) => row.supplier === suffix,
    );
    await admin(ops + 'purchases', { action: 'receive', id: purchase.id });
    await admin(ops + 'purchases', { action: 'receive', id: purchase.id }, 409);
    const coupon = 'VN-' + suffix.toUpperCase();
    await admin(ops + 'coupons', {
      code: coupon,
      amount: 101,
      minimum: 0,
      expires: '2099-12-31',
      enabled: 1,
    });
    await call('/api/orders/quote', {
      status: 409,
      body: { items: [{ id, ...red, quantity: 4 }] },
    });
    const order = await call('/api/orders', {
      status: 201,
      body: {
        name: 'Variant test',
        phone: '01700100100',
        address: '50 Test Road Dhaka',
        requestKey: randomUUID(),
        coupon,
        items: [{ id, ...red, quantity: 3 }],
      },
    });
    const setStatus = (status) =>
      call('/api/admin/orders', {
        method: 'PATCH',
        authorization,
        body: { id: order.id, status },
      });
    for (const status of ['confirmed', 'processing', 'courier', 'delivered'])
      await setStatus(status);
    const detail = await admin('/api/admin/orders?id=' + order.id);
    const line_key = detail.items[0].line_key;
    assert.equal(detail.items[0].variant_id, ids.Red);
    const item = (quantity) => ({
      action: 'request_item',
      line_key,
      quantity,
      reason: 'Variant test return',
    });
    await admin(ops + 'returns', item(1));
    await admin(ops + 'returns', item(2));
    await admin(ops + 'returns', item(1), 409);
    await admin(
      ops + 'returns',
      { order_id: order.id, reason: 'Conflicting whole return' },
      409,
    );
    const returns = (await admin(ops + 'returns')).items.filter(
      (row) => row.order_id === order.id,
    );
    const first = returns.find((row) => row.quantity === 1),
      second = returns.find((row) => row.quantity === 2);
    await admin(ops + 'returns', {
      action: 'receive_item',
      id: first.id,
      restocked: 1,
    });
    await admin(
      ops + 'returns',
      { action: 'receive_item', id: first.id, restocked: 1 },
      409,
    );
    await admin(ops + 'returns?refund=' + first.id, undefined, 409);
    await call('/api/admin/orders', {
      method: 'PATCH',
      authorization,
      body: { id: order.id, action: 'collect' },
    });
    assert.equal((await admin(ops + 'returns?refund=' + first.id)).amount, 966);
    await admin(
      ops + 'returns',
      { action: 'refund_item', id: first.id, expected_refund: 965 },
      409,
    );
    await admin(ops + 'returns', {
      action: 'refund_item',
      id: first.id,
      expected_refund: 966,
    });
    await admin(
      ops + 'returns',
      { action: 'refund_item', id: first.id, expected_refund: 966 },
      409,
    );
    await admin(ops + 'returns', {
      action: 'receive_item',
      id: second.id,
      restocked: 1,
    });
    assert.equal(
      (await admin(ops + 'returns?refund=' + second.id)).amount,
      1933,
    );
    await admin(ops + 'returns', {
      action: 'refund_item',
      id: second.id,
      expected_refund: 1933,
    });
    const result = await stock();
    assert.equal(result.stock, 5);
    assert.equal(result.variants.find((row) => row.color === 'Red').stock, 2);
    assert.equal(result.variants.find((row) => row.color === 'Ivory').stock, 3);
    const history = (await admin(ops + 'finance')).rows.filter((row) =>
      [first.id, second.id].some((id) => row.description.includes(id)),
    );
    assert.equal(history.length, 2);
    assert.equal(
      history.reduce((sum, row) => sum + row.amount, 0),
      2899,
    );
    const tracking = await call('/api/orders/track', {
      body: { id: order.id, phone: '01700100100' },
    });
    assert.equal(tracking.items_returned, 3);
    assert.equal(tracking.item_refunds, 2899);
  },
);

test(
  'every admin module reads from the local Worker and D1',
  { skip: !key && 'Set TEST_ADMIN_KEY' },
  async () => {
    assert.ok(
      ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname),
      'Use an isolated local database',
    );
    const authorization = auth(owner, key);
    const modules = [
      'reviews',
      'groups',
      'money',
      'transfers',
      'manual',
      'suppliers',
      'activity',
      'receivables',
      'sales',
      'reports',
      'returns',
      'shipments',
      'categories',
      'brands',
      'variants',
      'inventory',
      'purchases',
      'finance',
      'customers',
      'coupons',
      'marketing',
      'setup',
      'organization',
      'pos',
    ];
    const ops = '/api/admin/operations/';
    for (const module of modules) {
      const payload = await call(ops + module, { authorization });
      assert.ok(Array.isArray(payload.rows), module);
    }
    const shipments = await call(ops + 'shipments', { authorization });
    assert.equal(shipments.steadfast, false);
    const token = randomUUID().slice(0, 8);
    const customer = (await call(ops + 'customers', { authorization })).rows[0];
    await call(ops + 'groups', { authorization, body: { name: token } });
    await call(ops + 'groups', {
      authorization,
      body: { name: token, phone: customer.phone },
    });
    assert.equal(
      (await call(ops + 'groups?group=' + token, { authorization })).rows[0]
        .phone,
      customer.phone,
    );
    await call(ops + 'groups', {
      authorization,
      body: { name: token, phone: customer.phone, action: 'remove' },
    });
    assert.equal(
      (await call(ops + 'groups?group=' + token, { authorization })).rows
        .length,
      0,
    );
    for (const [path, body] of [
      ['categories', { name: token, collection: 'Women' }],
      ['brands', { name: token }],
      ['suppliers', { name: token, notes: 'QA supplier' }],
      [
        'marketing',
        {
          slug: token,
          title: 'QA promotion',
          copy: 'Integration test campaign',
          collection: 'Women',
          enabled: 0,
        },
      ],
    ]) {
      await call(ops + path, { authorization, body });
      assert.ok(
        (await call(ops + path, { authorization })).rows.some(
          (row) => row.name === token || row.slug === token,
        ),
        path,
      );
    }
    const categoryPath = ops + 'categories';
    const another = token + '-unused';
    await call(categoryPath, {
      authorization,
      body: { name: another, collection: 'Women' },
    });
    await call('/api/admin/products', {
      authorization,
      body: {
        name: token + ' item',
        group: 'Women',
        category: token,
        price: 450,
        stock: 2,
        active: 0,
        image: '',
      },
    });
    await call(categoryPath, {
      authorization,
      status: 409,
      body: { action: 'remove', name: token, collection: 'Women' },
    });
    const edit = {
      action: 'edit',
      original_name: token,
      original_collection: 'Women',
      collection: 'Kids',
    };
    await call(categoryPath, {
      authorization,
      status: 409,
      body: { ...edit, name: another },
    });
    const renamed = token + '-renamed';
    await call(categoryPath, {
      authorization,
      body: { ...edit, name: renamed },
    });
    const entries = (await call(categoryPath, { authorization })).rows;
    assert.ok(
      entries.some(
        (row) =>
          row.name === renamed &&
          row.collection === 'Kids' &&
          row.products === 1 &&
          row.managed === 1,
      ),
    );
    assert.ok(
      !entries.some((row) => row.name === token && row.collection === 'Women'),
    );
    await call(categoryPath, {
      authorization,
      body: { action: 'remove', name: another, collection: 'Women' },
    });
    assert.ok(
      !(await call(categoryPath, { authorization })).rows.some(
        (row) => row.name === another,
      ),
    );
    const campaign = {
      slug: token,
      title: 'Test offer campaign',
      copy: 'Promotional fixture',
      collection: 'Women',
      enabled: 1,
      image_url: 'https://assets.example.test/campaign.webp',
    };
    await call(ops + 'marketing', { authorization, body: campaign });
    const publicStore = await call('/api/store');
    assert.equal(
      publicStore.campaigns.find((row) => row.slug === token).image_url,
      campaign.image_url,
    );
    await call(ops + 'marketing', {
      authorization,
      body: { ...campaign, enabled: 0 },
    });
  },
);
