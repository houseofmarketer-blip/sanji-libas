const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
assert.ok(
  ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname),
  'Use a local test database',
);
const key = process.env.TEST_ADMIN_KEY;
const owner = process.env.TEST_OWNER_EMAIL || 'sajibrayhan2002@gmail.com';
assert.ok(key, 'Set TEST_ADMIN_KEY to the test preview key');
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
      cv.width = 24;
      cv.height = 32;
      cv.getContext('2d').fillRect(0, 0, 24, 32);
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
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await page.getByText('Product saved successfully').waitFor();

    const api = await fetch(base + '/api/products').then((r) => r.json());
    const row = api.find((row) => row.name === product);
    assert.equal(row.gallery_count, 2);
    assert.equal(row.price, 1400);
    assert.equal(row.regular_price, 1500);
    assert.equal(row.purchase_cost, undefined);

    await page.goto(base);
    await page.getByRole('heading', { name: 'New arrivals' }).waitFor();
    await page.getByRole('link', { name: product }).first().click();
    await page.getByRole('heading', { name: product, exact: true }).waitFor();
    await page.getByRole('button', { name: 'Show photo 2' }).click();
    await page.getByRole('button', { name: 'Zoom product photo' }).click();
    await page
      .getByRole('dialog', { name: product + ' enlarged photo' })
      .waitFor();
    await page.getByRole('button', { name: 'Close zoom' }).click();
    await page.getByRole('link', { name: 'Choose size and shop' }).click();
    const details = page.getByRole('dialog', { name: 'Product details' });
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
    await page.goto(base + '/track?order=' + orderId);
    await page.getByLabel('Checkout phone number').fill('01700000000');
    await page.getByRole('button', { name: 'Track order' }).click();
    await page.getByText('Order status · delivered').waitFor();
    const stock = await fetch(base + '/api/products')
      .then((r) => r.json())
      .then((products) => products.find((p) => p.id === row.id).stock);
    assert.equal(stock, 2);
    assert.deepEqual(failures, []);
    console.log(
      'Chromium passed admin image upload and publishing, gallery zoom, variant cart, both checkout layouts, courier zone, percentage coupon, interrupted submit + reload, D1 confirmation and tracking.',
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
