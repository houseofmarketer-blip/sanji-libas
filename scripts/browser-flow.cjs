const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
assert.ok(
  ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname),
  'Use a local test database',
);
const key = process.env.TEST_ADMIN_KEY;
const owner = process.env.TEST_OWNER_EMAIL;
assert.ok(
  owner && key,
  'Set TEST_OWNER_EMAIL and TEST_ADMIN_KEY for the local preview',
);
const authorization =
  'Basic ' + Buffer.from(owner + ':' + key).toString('base64');

(async () => {
  const configPath = base + '/api/admin/tracking';
  const headers = {
    Authorization: authorization,
    'Content-Type': 'application/json',
  };
  const originalTracking = await fetch(configPath, { headers }).then((res) =>
    res.json(),
  );
  const events = async (page) =>
    page.evaluate(() => (window.dataLayer || []).filter((row) => row.event));
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 940 },
    });
    const failures = [];
    let googleRequests = 0;
    await page.route('https://www.googletagmanager.com/**', (route) => {
      googleRequests++;
      return route.fulfill({ contentType: 'application/javascript', body: '' });
    });
    page.on('pageerror', (error) => failures.push(error.message));
    await page.goto(base + '/admin');
    await page.getByLabel('Email address').fill(owner);
    await page.getByLabel('Password', { exact: true }).fill(key);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('heading', { name: 'Dashboard' }).waitFor();
    await page.getByRole('button', { name: 'Manage products' }).click();
    await page.getByRole('heading', { name: 'All Products' }).waitFor();
    await page
      .getByRole('button', { name: '+ Add Product', exact: true })
      .click();
    await page.getByLabel('Product name').waitFor();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('heading', { name: 'All Products' }).waitFor();
    await page
      .locator('.navgroup')
      .filter({ hasText: /^Products/ })
      .click();
    await page
      .locator('.sl-side')
      .getByRole('button', { name: 'Add Product', exact: true })
      .click();
    assert.ok(
      await page.evaluate(
        () =>
          devicePixelRatio === 1 &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const product = 'Checkout browser ' + Date.now();
    await page.getByLabel('Product name').fill(product);
    const png = await page.evaluate(() => {
      const cv = document.createElement('canvas');
      cv.width = 640;
      cv.height = 800;
      cv.getContext('2d').fillRect(0, 0, 640, 800);
      return cv.toDataURL().split(',')[1];
    });
    const image = {
      name: 'qa-image.png',
      mimeType: 'image/png',
      buffer: Buffer.from(png, 'base64'),
    };
    await page.locator('.uploadbox input[type=file]').setInputFiles(image);
    await page.getByLabel('Gallery images').setInputFiles([image, image]);
    await page.getByText('Gallery images added.', { exact: false }).waitFor();
    await page
      .getByRole('button', { name: 'Pricing', exact: false })
      .first()
      .click();
    await page.getByLabel('Regular price').fill('1500');
    await page.getByLabel('Sale price').fill('1400');
    await page.getByLabel('Purchase cost').fill('900');
    await page
      .getByRole('button', { name: /Inventory/ })
      .filter({ hasText: 'Inventory' })
      .last()
      .click();
    await page.getByLabel('Stock quantity').fill('3');
    await page
      .getByRole('button', { name: /Variants/ })
      .filter({ hasText: 'Variants' })
      .last()
      .click();
    await page.getByLabel('Colors').fill('Ivory, Rust');
    await page
      .getByRole('button', { name: 'Basics', exact: false })
      .first()
      .click();
    await page
      .getByLabel('YouTube video URL')
      .fill('https://youtu.be/abcdefghijk');
    await page
      .getByRole('button', { name: 'Remove image', exact: true })
      .click();
    await page.locator('.uploadbox input[type=file]').setInputFiles(image);
    await page.locator('.uploadbox img').waitFor();
    const gallery = page.locator('.admin-gallery');
    await gallery
      .getByRole('button', { name: 'Remove', exact: true })
      .first()
      .click();
    await page
      .getByLabel('Gallery images')
      .setInputFiles([{ ...image, name: 'qa-replacement.png' }]);
    await gallery.locator('img').nth(1).waitFor();
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await page.getByText('Product saved successfully').waitFor();

    const api = await fetch(base + '/api/products').then((r) => r.json());
    const row = api.find((row) => row.name === product);
    assert.equal(row.gallery_count, 2);
    assert.equal(row.price, 1400);
    assert.equal(row.regular_price, 1500);
    assert.equal(row.purchase_cost, undefined);

    await page
      .locator('.navgroup')
      .filter({ hasText: /^Inventory/ })
      .click();
    await page
      .getByRole('button', { name: 'Inventory list', exact: true })
      .click();
    await page
      .getByLabel('Variant inventory product')
      .selectOption(String(row.id));
    await page.getByLabel('M / Rust', { exact: true }).fill('3');
    await page
      .getByRole('button', { name: 'Enable variant inventory' })
      .click();
    await page.getByRole('button', { name: 'Adjust variant stock' }).waitFor();

    const growth = page
      .locator('.navgroup')
      .filter({ hasText: 'Marketing & SEO' });
    if ((await growth.getAttribute('aria-expanded')) === 'false')
      await growth.click();
    await page
      .getByRole('button', { name: 'Marketing & Tracking', exact: true })
      .click();
    await page.getByLabel('GTM Container ID').fill('GTM-TEST1234');
    await page
      .getByRole('switch', { name: 'Enable storefront tracking' })
      .check();
    await page.getByRole('button', { name: 'Save tracking settings' }).click();
    await page.getByText('Tracking settings saved.').waitFor();
    assert.deepEqual(
      await fetch(configPath, { headers }).then((res) => res.json()),
      {
        id: 'GTM-TEST1234',
        enabled: true,
      },
    );
    const denied = await fetch(base).then((res) => res.text());
    const consentHeaders = { Cookie: 'sl-measurement=allow' };
    const allowed = await fetch(base, { headers: consentHeaders }).then((res) =>
      res.text(),
    );
    const admin = await fetch(base + '/admin', {
      headers: consentHeaders,
    }).then((res) => res.text());
    const frame = 'https://www.googletagmanager.com/ns.html?id=GTM-TEST1234';
    assert.ok(allowed.includes(frame));
    assert.ok(!denied.includes(frame));
    assert.ok(!admin.includes(frame));
    await page.goto(base);
    await page.getByRole('heading', { name: 'New arrivals' }).waitFor();
    assert.equal(googleRequests, 0);
    assert.deepEqual(await events(page), []);
    await page
      .getByRole('button', { name: 'Allow analytics and marketing cookies' })
      .click();
    await page.waitForFunction(() =>
      window.dataLayer?.some((row) => row.event === 'page_view'),
    );
    const catalogSearch = page.getByRole('textbox', {
      name: 'Search products',
    });
    await catalogSearch.fill(product);
    await page.waitForFunction(() =>
      window.dataLayer?.some((row) => row.event === 'search'),
    );
    const productLink = page
      .locator('#shop')
      .getByRole('link', { name: product });
    await productLink.scrollIntoViewIfNeeded();
    await page.waitForFunction(() =>
      window.dataLayer?.some((row) => row.event === 'view_item_list'),
    );
    const menu = page.getByRole('navigation', { name: 'Collections' });
    await menu.getByRole('button', { name: 'Women', exact: true }).click();
    await menu
      .getByRole('link', { name: 'Three Piece', exact: true })
      .waitFor();
    await page.keyboard.press('Escape');
    await menu
      .getByRole('link', { name: 'Three Piece', exact: true })
      .waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Shop menu', exact: true }).click();
    await menu.getByRole('button', { name: 'Women', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Shop menu', exact: true }).click();
    await page.setViewportSize({ width: 1366, height: 940 });
    await page.getByRole('link', { name: product }).first().click();
    await page
      .getByRole('heading', { name: product, exact: true, level: 1 })
      .waitFor();
    await page.waitForFunction(() =>
      window.dataLayer?.some((row) => row.event === 'view_item'),
    );
    const shopEvents = await events(page);
    assert.ok(shopEvents.some((event) => event.event === 'select_item'));
    assert.equal(
      shopEvents.filter((event) => event.event === 'page_view').length,
      2,
    );
    assert.equal(
      shopEvents.filter((event) => event.event === 'gtm.js').length,
      1,
    );
    const video = page.getByRole('link', {
      name: 'Watch product video on YouTube',
    });
    assert.equal(
      await video.getAttribute('href'),
      'https://www.youtube.com/watch?v=abcdefghijk',
    );
    await page.getByRole('button', { name: 'Show photo 2' }).click();
    await page.getByRole('button', { name: 'Zoom product photo' }).click();
    await page
      .getByRole('dialog', { name: product + ' enlarged photo' })
      .waitFor();
    await page.getByRole('button', { name: 'Close zoom' }).click();
    const details = page.locator('.fashion-buy-form');
    await details.getByLabel('Color').selectOption('Ivory');
    assert.equal(
      await details.getByRole('button', { name: 'Add to bag' }).isDisabled(),
      true,
    );
    await details.getByLabel('Color').selectOption('Rust');
    await details.getByRole('button', { name: 'Add to bag' }).click();
    await page.waitForFunction(() =>
      window.dataLayer?.some((row) => row.event === 'view_cart'),
    );
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    assert.ok(
      (await events(page)).some((event) => event.event === 'remove_from_cart'),
    );
    await page.getByRole('button', { name: 'Continue shopping' }).click();
    await details.getByRole('button', { name: 'Add to bag' }).click();
    const add = (await events(page)).find(
      (event) => event.event === 'add_to_cart',
    );
    assert.ok(add.ecommerce.items[0].variant_id);
    assert.equal(add.ecommerce.items[0].discount, 100);
    await page.getByRole('link', { name: 'Checkout', exact: true }).click();
    await page
      .getByRole('heading', { name: 'Checkout', exact: true })
      .waitFor();
    await page.getByRole('button', { name: 'Complete order' }).waitFor();
    assert.equal(
      await page
        .locator('.checkout-layout')
        .evaluate((el) => getComputedStyle(el).display),
      'grid',
    );
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await page
        .locator('.checkout-layout')
        .evaluate((el) => getComputedStyle(el).display),
      'block',
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.getByLabel('Checkout language').selectOption('bn');
    await page.getByRole('heading', { name: 'চেকআউট', exact: true }).waitFor();
    await page.getByLabel('Checkout language').selectOption('en');
    assert.ok(await page.getByRole('radio', { name: /bKash/ }).isDisabled());
    assert.ok(
      await page.getByRole('radio', { name: /Online payment/ }).isDisabled(),
    );
    await page.getByRole('radio', { name: /Outside Dhaka/ }).check();
    await page.getByLabel('Full name').fill('Checkout QA');
    await page.getByLabel('Phone number').fill('01700000000');
    await page.getByLabel('Street address').fill('House 10, Test Road');
    await page.getByLabel('Area or upazila').fill('Tongi');
    await page.getByLabel('District').fill('Gazipur');
    const code = 'BROWSERQA-' + Date.now();
    const coupon = await fetch(base + '/api/admin/operations/coupons', {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        amount: 10,
        kind: 'percent',
        minimum: 100,
        expires: '2099-01-01',
        enabled: 1,
      }),
    });
    assert.equal(coupon.status, 200, await coupon.text());
    await page.getByLabel('Discount code').fill(code);
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await page.getByText('Coupon applied').waitFor();
    await page.getByText('−৳140', { exact: true }).waitFor();
    let interrupted = true;
    await page.route('**/api/orders', async (route) => {
      if (interrupted) {
        interrupted = false;
        const original = await route.fetch();
        assert.equal(original.status(), 201);
        await route.abort();
      } else await route.continue();
    });
    await page.getByRole('button', { name: 'Complete order' }).click();
    await page
      .getByRole('button', { name: 'Retry order confirmation' })
      .waitFor();
    const checkoutEvents = await events(page);
    for (const name of [
      'begin_checkout',
      'add_shipping_info',
      'add_payment_info',
    ]) {
      assert.ok(
        checkoutEvents.some((event) => event.event === name),
        name,
      );
    }
    assert.ok(!checkoutEvents.some((event) => event.event === 'purchase'));
    await page.reload();
    await page
      .getByRole('button', { name: 'Retry order confirmation' })
      .click();
    await page.getByRole('heading', { name: 'Order confirmed' }).waitFor();
    const purchase = (await events(page)).filter(
      (event) => event.event === 'purchase',
    );
    assert.equal(purchase.length, 1);
    assert.equal(purchase[0].ecommerce.value, 1260);
    assert.equal(purchase[0].ecommerce.currency, 'BDT');
    assert.equal(purchase[0].ecommerce.coupon, code);
    assert.equal(purchase[0].ecommerce.items[0].quantity, 1);
    assert.equal(
      purchase[0].ecommerce.items[0].variant_id,
      add.ecommerce.items[0].variant_id,
    );
    assert.equal(
      purchase[0].event_id,
      'purchase:' + purchase[0].ecommerce.transaction_id,
    );
    assert.equal(
      purchase[0].order_value,
      purchase[0].ecommerce.value + purchase[0].ecommerce.shipping,
    );
    assert.ok(!JSON.stringify(purchase).includes('01700000000'));
    await page.reload();
    await page.getByRole('heading', { name: 'Order confirmed' }).waitFor();
    assert.ok(
      !(await events(page)).some((event) => event.event === 'purchase'),
    );
    const track = page.getByRole('link', { name: 'Track your order' });
    const orderId = (await track.getAttribute('href')).split('=')[1];
    await track.click();
    await page.getByLabel('Checkout phone number').fill('01700000000');
    await page.getByRole('button', { name: 'Track order' }).click();
    await page.getByText('Order status · pending').waitFor();
    const adminOrder = await fetch(base + '/api/admin/orders?id=' + orderId, {
      headers: { Authorization: authorization },
    }).then((r) => r.json());
    assert.equal(adminOrder.order.delivery_zone, 'outside_dhaka');
    assert.equal(adminOrder.items[0].color, 'Rust');
    assert.ok(adminOrder.items[0].variant_id);
    assert.equal(adminOrder.items[0].unit_cost, 900);
    assert.equal(adminOrder.order.total, 1260 + adminOrder.order.shipping);
    await page.goto(base + '/admin');
    await page.getByRole('heading', { name: 'Dashboard' }).waitFor();
    assert.deepEqual(await events(page), []);
    await page.getByLabel('Search products, orders or customers').fill(orderId);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page
      .getByRole('button', { name: new RegExp('Order #' + orderId) })
      .click();
    await page.getByRole('button', { name: 'Print invoice' }).waitFor();
    const statusControl = page.locator('.sl-ordergrid select');
    for (const next of ['confirmed', 'processing', 'courier', 'delivered']) {
      const [update] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.request().method() === 'PATCH' &&
            res.url().includes('/api/admin/orders'),
        ),
        statusControl.selectOption(next),
      ]);
      assert.equal(update.status(), 200, await update.text());
      await page.waitForFunction(
        (status) =>
          document.querySelector('.sl-ordergrid select')?.value === status,
        next,
      );
    }
    await page.getByRole('button', { name: 'Record COD collected' }).click();
    await page
      .getByRole('button', { name: 'Record COD collected' })
      .waitFor({ state: 'hidden' });
    const ordersMenu = page.locator('.navgroup').filter({ hasText: /^Orders/ });
    if ((await ordersMenu.getAttribute('aria-expanded')) === 'false') {
      await ordersMenu.click();
    }
    await page.getByRole('button', { name: 'Returns', exact: true }).click();
    await page.getByLabel('Delivered order number').fill(orderId);
    await page.getByRole('button', { name: 'Find order items' }).click();
    await page.getByLabel('Return quantity').fill('1');
    const itemReturnForm = page.locator('form').filter({
      has: page.getByRole('button', { name: 'Request item return' }),
    });
    await itemReturnForm
      .getByLabel('Return reason')
      .fill('Browser return test');
    await itemReturnForm
      .getByRole('button', { name: 'Request item return' })
      .click();
    const returnRow = page.getByRole('row').filter({ hasText: orderId });
    await returnRow.getByRole('button', { name: 'Receive items' }).click();
    await returnRow.getByRole('button', { name: 'Review refund' }).click();
    await returnRow
      .getByText('Merchandise refund ৳1260.', { exact: false })
      .waitFor();
    await returnRow
      .getByRole('button', { name: 'Cancel', exact: true })
      .click();
    await returnRow.getByRole('button', { name: 'Review refund' }).click();
    await returnRow.getByRole('button', { name: 'Record item refund' }).click();
    await returnRow.getByText('refunded', { exact: true }).waitFor();
    await page.goto(base + '/track?order=' + orderId);
    await page.getByLabel('Checkout phone number').fill('01700000000');
    await page.getByRole('button', { name: 'Track order' }).click();
    await page.getByText('Order status · delivered').waitFor();
    const stock = await fetch(base + '/api/products')
      .then((r) => r.json())
      .then((products) => products.find((p) => p.id === row.id).stock);
    assert.equal(stock, 3);
    await page.getByText('Item refunds recorded · ৳1260').waitFor();
    await page.setViewportSize({ width: 1366, height: 940 });
    await page.goto(base + '/admin');
    await page.getByRole('heading', { name: 'Dashboard' }).waitFor();
    const sections = [
      [
        'Orders',
        [
          ['Sales', 'sales'],
          ['Manual Orders', 'manual'],
          ['Returns', 'returns'],
          ['Shipments', 'shipments'],
          ['Point of Sale', 'pos'],
        ],
      ],
      [
        'Products',
        [
          ['Categories', 'categories'],
          ['Brands', 'brands'],
          ['Variants', 'variants'],
        ],
      ],
      [
        'Inventory',
        [
          ['Inventory list', 'inventory'],
          ['Purchases', 'purchases'],
          ['Suppliers', 'suppliers'],
        ],
      ],
      [
        'Accounts & Reports',
        [
          ['Finance', 'finance'],
          ['Money Accounts', 'money'],
          ['Transfers', 'transfers'],
          ['Courier Receivables', 'receivables'],
          ['Reports', 'reports'],
        ],
      ],
      [
        'Customers',
        [
          ['All Customers', 'customers'],
          ['Customer Groups', 'groups'],
          ['Reviews', 'reviews'],
        ],
      ],
      ['Offers & Coupons', [['Coupons', 'coupons']]],
      ['Marketing & SEO', [['Marketing', 'marketing']]],
      ['Website Customization', [['Store Setup', 'setup']]],
      [
        'Settings',
        [
          ['Organization', 'organization'],
          ['Activity Log', 'activity'],
        ],
      ],
    ];
    for (const [group, modules] of sections) {
      const menu = page
        .locator('.sl-side .navgroup')
        .filter({ hasText: group });
      if ((await menu.getAttribute('aria-expanded')) === 'false')
        await menu.click();
      for (const [name, path] of modules) {
        const [response] = await Promise.all([
          page.waitForResponse(
            (response) =>
              new URL(response.url()).pathname ===
                '/api/admin/operations/' + path &&
              response.request().method() === 'GET',
          ),
          page
            .locator('.sl-side')
            .getByRole('button', { name, exact: true })
            .click(),
        ]);
        assert.equal(response.status(), 200, name);
        if (path === 'shipments')
          assert.equal(
            await page
              .getByRole('button', { name: 'Book with Steadfast' })
              .count(),
            0,
          );
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + '/admin');
    await page.getByRole('heading', { name: 'Dashboard' }).waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      'Mobile dashboard has no horizontal overflow',
    );
    const mobileGrowth = page
      .locator('.navgroup')
      .filter({ hasText: 'Marketing & SEO' });
    if (await mobileGrowth.isVisible()) {
      if ((await mobileGrowth.getAttribute('aria-expanded')) === 'false')
        await mobileGrowth.click();
      await page
        .getByRole('button', { name: 'Marketing & Tracking', exact: true })
        .click();
      await page.getByLabel('GTM Container ID').waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await page.goto(base + '/track');
    await page.waitForFunction(() =>
      window.dataLayer?.some((event) => event.event === 'page_view'),
    );
    await Promise.all([
      page.waitForNavigation(),
      page
        .getByRole('button', {
          name: 'Disable analytics and marketing cookies',
        })
        .click(),
    ]);
    assert.deepEqual(await events(page), []);
    assert.ok(!(await page.content()).includes(frame));
    assert.deepEqual(failures, []);
    console.log(
      'Chromium passed admin image upload and publishing, gallery zoom, variant allocation, out-of-stock variant selection, both checkout layouts, courier zone, percentage coupon, interrupted submit + reload, D1 confirmation, item return, refund, tracking, mobile dashboard, all 24 existing admin modules, Marketing & Tracking, consent gating, SPA page views and all 11 ecommerce events.',
    );
  } finally {
    await browser.close();
    await fetch(configPath, {
      method: 'POST',
      headers,
      body: JSON.stringify(originalTracking),
    });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
