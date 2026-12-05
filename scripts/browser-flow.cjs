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
    page.on('pageerror', (error) => failures.push(error.message));
    await page.goto(base + '/admin');
    await page.getByLabel('Email address').fill(owner);
    await page.getByLabel('Password', { exact: true }).fill(key);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('heading', { name: 'Dashboard' }).waitFor();
    await page.getByRole('button', { name: 'Manage products' }).click();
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

    await page.goto(base);
    await page.getByRole('heading', { name: 'New arrivals' }).waitFor();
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
    await page.getByRole('heading', { name: product, exact: true }).waitFor();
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
    await page.reload();
    await page
      .getByRole('button', { name: 'Retry order confirmation' })
      .click();
    await page.getByRole('heading', { name: 'Order confirmed' }).waitFor();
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
        'Sales & Fulfillment',
        [
          ['Sales', 'sales'],
          ['Manual Orders', 'manual'],
          ['Returns', 'returns'],
          ['Shipments', 'shipments'],
          ['Point of Sale', 'pos'],
        ],
      ],
      [
        'Products & Stock',
        [
          ['Categories', 'categories'],
          ['Brands', 'brands'],
          ['Variants', 'variants'],
          ['Inventory list', 'inventory'],
          ['Purchases', 'purchases'],
          ['Suppliers', 'suppliers'],
        ],
      ],
      [
        'Financials',
        [
          ['Finance', 'finance'],
          ['Money Accounts', 'money'],
          ['Transfers', 'transfers'],
          ['Courier Receivables', 'receivables'],
          ['Reports', 'reports'],
        ],
      ],
      [
        'Customers & Growth',
        [
          ['Customers', 'customers'],
          ['Customer Groups', 'groups'],
          ['Reviews', 'reviews'],
          ['Coupons', 'coupons'],
          ['Marketing', 'marketing'],
        ],
      ],
      [
        'Store & Team',
        [
          ['Store Setup', 'setup'],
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
    assert.deepEqual(failures, []);
    console.log(
      'Chromium passed admin image upload and publishing, gallery zoom, variant allocation, out-of-stock variant selection, both checkout layouts, courier zone, percentage coupon, interrupted submit + reload, D1 confirmation, item return, refund, tracking, mobile dashboard and all 24 admin module destinations.',
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
