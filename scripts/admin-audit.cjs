const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');

const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
assert.ok(
  ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname),
  'Use an isolated local database',
);
const {
  TEST_OWNER_EMAIL: owner,
  TEST_ADMIN_KEY: key,
  CHROMIUM_PATH: executablePath,
} = process.env;
assert.ok(owner && key, 'Set TEST_OWNER_EMAIL and TEST_ADMIN_KEY');
const authorization =
  'Basic ' + Buffer.from(owner + ':' + key).toString('base64');
const ops = '/api/admin/operations/';
const tag = 'audit-' + randomUUID().slice(0, 8);
const phone = '017' + (Date.now() % 100000000).toString().padStart(8, '0');

async function api(path, body, method = body ? 'POST' : 'GET') {
  const response = await fetch(base + path, {
    method,
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  assert.ok(
    response.ok,
    path +
      ' ' +
      response.status +
      ' ' +
      (!response.ok ? await response.text() : ''),
  );
  return response.json();
}

async function fixture() {
  const make = async (name, stock, options = {}) => {
    await api('/api/admin/products', {
      name,
      price: 500,
      stock,
      active: 1,
      group: 'Women',
      category: 'Kurti',
      image: '',
      ...options,
    });
    return (await api('/api/admin/products')).find((row) => row.name === name);
  };
  const tracked = await make(tag + ' tracked', 90, {
    sizes: 'S, M',
    color: 'Rust, Ivory',
    purchase_cost: 200,
  });
  const pooled = await make(tag + ' pooled', 6);
  await api(ops + 'inventory', {
    action: 'allocate',
    product_id: tracked.id,
    rows: [
      { size: 'S', color: 'Rust', stock: 60 },
      { size: 'S', color: 'Ivory', stock: 10 },
      { size: 'M', color: 'Rust', stock: 10 },
      { size: 'M', color: 'Ivory', stock: 10 },
    ],
  });
  async function order(name, channel = 'manual') {
    return api(ops + channel, {
      name: tag + ' ' + name,
      phone,
      address: '19 Audit Road, Dhaka',
      requestKey: randomUUID(),
      items: [{ id: tracked.id, size: 'S', color: 'Rust', quantity: 1 }],
    });
  }
  async function deliver(id) {
    for (const status of ['confirmed', 'processing', 'courier', 'delivered'])
      await api('/api/admin/orders', { id, status }, 'PATCH');
  }
  const manual = await order('shipment');
  await api(
    '/api/admin/orders',
    { id: manual.id, status: 'confirmed' },
    'PATCH',
  );
  const whole = await order('whole return', 'pos'),
    reject = await order('reject return', 'pos');
  const item = await order('reject item', 'pos');
  const details = await api('/api/admin/orders?id=' + item.id);
  await api(ops + 'returns', {
    action: 'request_item',
    line_key: details.items[0].line_key,
    quantity: 1,
    reason: 'Audit reject item',
  });
  const customer = await fetch(base + '/api/account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'register',
      email: tag + '-customer@example.test',
      name: 'Audit customer',
      password: randomUUID(),
    }),
  });
  assert.equal(customer.status, 200, await customer.text());
  const cookie = customer.headers.get('set-cookie').split(';')[0];
  async function customerPost(path, body) {
    const res = await fetch(base + path, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.ok(
      res.ok,
      path + ' ' + res.status + ' ' + (!res.ok ? await res.text() : ''),
    );
    return res.json();
  }
  const purchased = await customerPost('/api/orders', {
    name: tag + ' review buyer',
    phone,
    address: '19 Audit Road, Dhaka',
    requestKey: randomUUID(),
    items: [{ id: tracked.id, size: 'S', color: 'Rust', quantity: 1 }],
  });
  await deliver(purchased.id);
  const reviewText = tag + ' verified purchase review.';
  await customerPost('/api/reviews', {
    product: tracked.id,
    rating: 4,
    body: reviewText,
  });
  const total = (await api('/api/admin/orders?page=0')).total;
  for (let index = total; index < 51; index++)
    await order('pagination ' + index);
  return { tracked, pooled, manual, whole, reject, item, reviewText };
}

(async () => {
  const data = await fixture();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1350, height: 960 },
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const button = (name, scope = page) =>
      scope.getByRole('button', { name, exact: true });
    const label = (name, scope = page) =>
      scope
        .getByLabel(name, { exact: true })
        .or(scope.getByRole('combobox', { name, exact: true }))
        .or(scope.getByRole('textbox', { name, exact: true }));
    const module = page.locator('.sl-content > .module');
    const sidebar = page.locator('.sl-side');
    const row = (text) => module.getByRole('row').filter({ hasText: text });
    const operation = async (path, control) => {
      const [response] = await Promise.all([
        page.waitForResponse(
          (res) =>
            new URL(res.url()).pathname === ops + path &&
            res.request().method() === 'POST',
        ),
        control.click(),
      ]);
      if (!response.ok())
        throw new Error(
          path + ' ' + response.status() + ' ' + (await response.text()),
        );
      await module.locator('.module-message').first().waitFor();
    };
    const submit = (path, form = module, name = 'Save') =>
      operation(path, button(name, form));
    async function fields(scope, mapping) {
      for (const [name, value] of Object.entries(mapping)) {
        const input = label(name, scope);
        if (await input.evaluate((el) => el.tagName === 'SELECT'))
          await input.selectOption(String(value));
        else await input.fill(String(value));
      }
    }
    async function go(group, name) {
      const menu = sidebar.locator('.navgroup').filter({ hasText: group });
      if ((await menu.getAttribute('aria-expanded')) === 'false')
        await menu.click();
      await button(name, sidebar).click();
    }
    const sales = (name) =>
      go('Orders', name === 'Orders' ? 'All Orders' : name);
    const products = (name) =>
      go(
        ['Inventory list', 'Purchases', 'Suppliers'].includes(name)
          ? 'Inventory'
          : 'Products',
        name,
      );
    const finance = (name) => go('Accounts & Reports', name);
    const growth = (name) =>
      go(
        name === 'Coupons'
          ? 'Offers & Coupons'
          : name === 'Marketing'
            ? 'Marketing & SEO'
            : 'Customers',
        name === 'Customers' ? 'All Customers' : name,
      );
    const org = (name) =>
      go(name === 'Store Setup' ? 'Website Customization' : 'Settings', name);

    await page.goto(base + '/admin');
    await label('Email address').fill(owner);
    await label('Password').fill(key);
    await label('Show password').check();
    assert.equal(await label('Password').getAttribute('type'), 'text');
    await label('Show password').uncheck();
    await button('Sign in').click();
    await page
      .getByRole('heading', { name: 'Dashboard', exact: true })
      .waitFor();
    await page
      .getByRole('heading', { name: 'Delivered sales by day' })
      .waitFor();
    const [dates] = await Promise.all([
      page.waitForResponse((response) =>
        response.url().includes('/api/admin/dashboard?from='),
      ),
      button('Apply dates').click(),
    ]);
    assert.equal(dates.status(), 200);
    await label('Search menu').fill('coupons');
    await button('Coupons', sidebar).waitFor();
    await label('Search menu').clear();
    await page
      .getByRole('button', { name: /Company owner|Preview Owner/i })
      .click();
    await button('Profile', sidebar).click();
    await page
      .getByRole('heading', { name: 'Settings', exact: true })
      .waitFor();
    await button('Store settings').click();
    await module.locator('summary').click();
    await module
      .getByText('Manual courier tracking', { exact: true })
      .waitFor();

    await products('Categories');
    await fields(module, { Category: tag + ' category', Collection: 'Women' });
    await submit('categories');
    await row(tag + ' category').waitFor();
    await products('Brands');
    await fields(module, { 'Brand name': tag + ' brand' });
    await submit('brands');
    await row(tag + ' brand').waitFor();
    await products('Variants');
    await fields(module, {
      Product: data.pooled.id,
      'Sizes (comma separated)': 'S, M',
    });
    await submit('variants');
    await row(data.pooled.name).getByText('S, M', { exact: true }).waitFor();
    await button('Edit', row(data.pooled.name)).click();
    await button('Cancel edit', module).click();

    await products('Inventory list');
    const pooledForm = module.locator('form').filter({ has: label('Product') });
    await fields(pooledForm, {
      Product: data.pooled.id,
      'Quantity adjustment': '2',
      Reason: tag + ' adjustment',
    });
    await submit('inventory', pooledForm);
    await label('Variant inventory product', module).selectOption(
      String(data.tracked.id),
    );
    const variantForm = module
      .locator('form')
      .filter({ has: label('Stock variant') });
    await label('Stock variant', variantForm).selectOption({
      label: 'M / Ivory',
    });
    await fields(variantForm, {
      'Quantity adjustment': '2',
      Reason: tag + ' count',
    });
    await submit('inventory', variantForm, 'Adjust variant stock');
    await products('Suppliers');
    await fields(module, {
      'Supplier name': tag + ' supplier',
      Phone: phone,
      Email: tag + '@example.test',
      Notes: 'Original',
    });
    await submit('suppliers');
    await button('Edit', row(tag + ' supplier')).click();
    await label('Notes', module).fill('Updated');
    await submit('suppliers');
    await row(tag + ' supplier')
      .getByText('Updated', { exact: true })
      .waitFor();

    await products('Purchases');
    await fields(module, {
      Supplier: tag + ' supplier',
      Product: data.tracked.id,
      Quantity: '2',
      'Unit cost (৳)': '90',
    });
    await label('Purchase variant', module).selectOption({
      label: 'M / Ivory',
    });
    await submit('purchases');
    await operation(
      'purchases',
      button('Receive stock', row(tag + ' supplier')),
    );
    await row(tag + ' supplier')
      .getByText('received', { exact: true })
      .waitFor();

    await sales('Manual Orders');
    await fields(module, {
      Product: data.tracked.id,
      Size: 'M',
      Color: 'Ivory',
      Quantity: '1',
    });
    await button('Add item', module).click();
    await button('Remove', module).click();
    assert.ok(await button('Create COD order', module).isDisabled());
    await button('Add item', module).click();
    await fields(module, {
      'Customer name': tag + ' manual ui',
      Phone: phone,
      'Complete delivery address': '17 Test Road Dhaka',
    });
    await submit('manual', module, 'Create COD order');
    await row(tag + ' manual ui').waitFor();
    await sales('Point of Sale');
    await fields(module, {
      Product: data.tracked.id,
      Size: 'M',
      Color: 'Ivory',
      Quantity: '1',
    });
    await button('Add item', module).click();
    await fields(module, { 'Customer name': tag + ' pos ui', Phone: phone });
    await submit('pos', module, 'Record cash sale');
    await row(tag + ' pos ui').waitFor();

    await sales('Shipments');
    assert.equal(await button('Book with Steadfast', module).count(), 0);
    await fields(module, {
      'Order number': data.manual.id,
      Courier: 'Local courier',
      'Tracking code': tag,
      Status: 'booked',
    });
    await submit('shipments');
    await button('Edit', row(tag)).click();
    await label('Status', module).selectOption('in transit');
    await submit('shipments');
    await row(tag).getByText('in transit', { exact: true }).waitFor();

    await sales('Orders');
    const filters = page.locator('.sl-tools');
    await button('Refresh', filters).click();
    await button('Next page').click();
    await page.getByText(/Page 2 of/).waitFor();
    await button('Previous page').click();
    await label('Search orders').fill(data.manual.id);
    await label('Sales channel').selectOption('manual');
    await label('Order status filter').selectOption('confirmed');
    const order = page.getByRole('row').filter({ hasText: data.manual.id });
    await order.waitFor();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: 'Export CSV' }).click(),
    ]);
    assert.equal(download.suggestedFilename(), 'sanji-libas-orders.csv');
    await button('View', order).click();
    await page.evaluate(() => {
      window.print = () => {
        window.auditPrinted = true;
      };
    });
    await button('Print invoice').click();
    assert.ok(await page.evaluate(() => window.auditPrinted));
    await button('Back to orders').click();
    await sidebar.locator('.orderfilter').filter({ hasText: /^All/ }).click();

    await sales('Returns');
    await operation('returns', button('Reject request', row(data.item.id)));
    const legacy = module
      .locator('form')
      .filter({ has: button('Request whole-order return') });
    for (const [fixture, action] of [
      [data.whole, 'Receive and restock'],
      [data.reject, 'Reject'],
    ]) {
      await fields(legacy, {
        'Order number': fixture.id,
        'Return reason': tag + ' full return',
      });
      await submit('returns', legacy, 'Request whole-order return');
      await operation('returns', button(action, row(fixture.id)));
    }

    await label('Search products, orders or customers').fill(data.whole.id);
    await button('Search', page.locator('.sl-top')).click();
    await page
      .locator('.admin-search-results')
      .getByRole('button', { name: new RegExp('Order #' + data.whole.id) })
      .click();
    const orderStatus = page.locator('.sl-ordergrid select');
    const [fullRefund] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/admin/orders') &&
          response.request().method() === 'PATCH',
      ),
      orderStatus.selectOption('refunded'),
    ]);
    assert.equal(fullRefund.status(), 200);
    await page
      .locator('.sl-ordergrid')
      .getByText('cash · refunded', { exact: false })
      .waitFor();

    await finance('Money Accounts');
    for (const suffix of ['cash', 'bank']) {
      await fields(module, {
        'Account name': tag + ' ' + suffix,
        'Opening balance (৳)': '100',
      });
      await submit('money');
      await row(tag + ' ' + suffix).waitFor();
    }
    await finance('Transfers');
    await fields(module, {
      'From account': tag + ' cash',
      'To account': tag + ' bank',
      'Amount (৳)': '15',
    });
    await submit('transfers');
    await row(tag + ' bank').waitFor();
    await finance('Finance');
    await fields(module, {
      Type: 'income',
      'Amount (৳)': '9',
      Description: tag + ' ledger',
    });
    await submit('finance');
    const entry = row(tag + ' ledger');
    await entry.getByRole('combobox').selectOption(tag + ' cash');
    await operation('finance', button('Assign', entry));
    await entry.getByText(tag + ' cash', { exact: true }).waitFor();
    await label('Search finance', module).fill('no-results-' + tag);
    await module.getByText('No records match this search.').waitFor();
    assert.ok(await button('Export CSV', module).isDisabled());
    await label('Search finance', module).fill(tag + ' ledger');
    const [ledgerCsv] = await Promise.all([
      page.waitForEvent('download'),
      button('Export CSV', module).click(),
    ]);
    assert.equal(ledgerCsv.suggestedFilename(), 'sanji-libas-finance.csv');

    await growth('Customers');
    await label('Search customers', module).fill(phone);
    await button('Purchase history', row(phone)).click();
    await module
      .getByRole('heading', { name: 'Purchase history · ' + phone })
      .waitFor();
    await button('Close history', module).click();
    await growth('Customer Groups');
    await fields(module, { 'Group name': tag });
    await submit('groups');
    await fields(module, {
      'Group name': tag,
      'Customer phone (optional)': phone,
      'Membership action': 'add',
    });
    await submit('groups');
    await button('View members', row(tag)).click();
    await module.getByText(phone, { exact: false }).first().waitFor();
    await button('Close members', module).click();
    await label('Membership action', module).selectOption('remove');
    await submit('groups');
    await button('View members', row(tag)).click();
    await module.getByText('No customers in this group.').waitFor();

    await growth('Reviews');
    const review = row(data.reviewText);
    await operation('reviews', button('Publish review', review));
    await review.getByText('published', { exact: true }).waitFor();
    await operation('reviews', button('Hide review', review));
    await review.getByText('hidden', { exact: true }).waitFor();

    await growth('Coupons');
    await fields(module, {
      Code: tag,
      'Discount type': 'percent',
      'Discount amount or percentage': '10',
      'Maximum uses (optional)': '2',
      'Minimum spend (৳)': '1',
      Expires: '2099-12-31',
      Enabled: '1',
    });
    await submit('coupons');
    await button('Edit', row(tag.toUpperCase())).click();
    await label('Enabled', module).selectOption('0');
    await submit('coupons');
    const editedCoupon = (await api(ops + 'coupons')).rows.find(
      (item) => item.code === tag.toUpperCase(),
    );
    assert.equal(editedCoupon.enabled, 0);

    await growth('Marketing');
    await fields(module, {
      'Campaign slug': tag,
      Title: tag + ' campaign',
      'Storefront message': 'Audit campaign',
      Collection: 'Women',
      Published: '1',
    });
    await submit('marketing');
    await button('Edit', row(tag)).click();
    await label('Published', module).selectOption('0');
    await submit('marketing');
    assert.equal(
      (await api(ops + 'marketing')).rows.find((item) => item.slug === tag)
        .enabled,
      0,
    );

    await org('Store Setup');
    const storeForm = module.locator('form');
    await fields(storeForm, {
      Setting: 'low_stock_threshold',
      'Value (clear the field to remove a setting)': '6',
    });
    await submit('setup');
    await button('Edit', row('low_stock_threshold')).click();
    await label('Value (clear the field to remove a setting)', module).fill(
      '5',
    );
    await submit('setup');

    await org('Organization');
    const staff = tag + '@example.test';
    await fields(module, {
      Name: tag + ' staff',
      Email: staff,
      Role: 'catalog',
    });
    await submit('organization', module, 'Issue access key');
    const issuedKey = module.getByText(/Copy this access key now/);
    await issuedKey.waitFor();
    const staffKey = (await issuedKey.textContent()).match(
      /[a-f0-9]{64}$/,
    )?.[0];
    assert.ok(staffKey, 'New staff key is available to the owner');
    const staffPage = await browser.newPage();
    await staffPage.goto(base + '/admin');
    await label('Email address', staffPage).fill(staff);
    await label('Password', staffPage).fill(staffKey);
    await button('Sign in', staffPage).click();
    await staffPage
      .getByRole('heading', { name: 'Dashboard', exact: true })
      .waitFor();
    await staffPage
      .locator('.navgroup')
      .filter({ hasText: /^Products/ })
      .click();
    await button('All Products', staffPage.locator('.sl-side')).waitFor();
    assert.equal(
      await button('Orders', staffPage.locator('.sl-side')).count(),
      0,
    );
    assert.equal(
      await button('Organization', staffPage.locator('.sl-side')).count(),
      0,
    );
    await operation('organization', button('Revoke access', row(staff)));
    await row(staff).waitFor({ state: 'hidden' });
    await staffPage.reload();
    await button('Sign in', staffPage).waitFor();
    await staffPage.close();

    await products('All Products');
    const product = page
      .locator('.sl-content')
      .getByRole('row')
      .filter({ hasText: data.pooled.name });
    await button('Edit', product).click();
    await label('Product name *').fill(tag + ' draft');
    await button('Save as draft').click();
    await page.getByText('Product saved successfully').waitFor();
    const draft = page
      .locator('.sl-content')
      .getByRole('row')
      .filter({ hasText: tag + ' draft' });
    await button('Archive', draft).click();
    await draft.getByText('Archived', { exact: true }).waitFor();
    await button('Restore draft', draft).click();
    await draft.getByText('Draft', { exact: true }).waitFor();
    await button('Edit', draft).click();
    await button('Cancel').click();
    await label('Search products, orders or customers').fill(tag + ' draft');
    await button('Search', page.locator('.sl-top')).click();
    await button('Close search').click();
    await button('Search', page.locator('.sl-top')).click();
    await page
      .locator('.admin-search-results')
      .getByRole('button', { name: new RegExp(tag + ' draft') })
      .click();
    await page.getByRole('button', { name: /Continue to Pricing/ }).click();
    await button('Back').click();
    await page
      .getByRole('button', { name: /Shipping & SEO/ })
      .filter({ hasText: 'Shipping & SEO' })
      .first()
      .click();
    await button('Suggest SEO metadata').click();
    assert.equal(await label('SEO title').inputValue(), tag + ' draft');
    await page.getByRole('button', { name: /Continue to Review/ }).click();
    await button('Publish product').click();
    await draft.getByText('Published', { exact: true }).waitFor();

    await label('Search products, orders or customers').fill(phone);
    await button('Search', page.locator('.sl-top')).click();
    await page
      .locator('.admin-search-results')
      .getByRole('button', { name: /· \d+ orders$/ })
      .first()
      .click();
    await page.getByRole('heading', { name: 'Orders', exact: true }).waitFor();
    assert.equal(await label('Search orders').inputValue(), phone);

    await page.setViewportSize({ width: 390, height: 844 });
    const toggle = button('Toggle sidebar');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.ok(
      await page
        .locator('.sl-work')
        .evaluate((el) => el.getBoundingClientRect().width > 300),
      'Collapsed mobile workspace remains usable',
    );
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    await button('Sign out', page.locator('.sl-top')).click();
    await button('Sign in').waitFor();
    assert.deepEqual(errors, []);
    console.log(
      'Admin audit passed desktop write workflows, searches, filters, CSV, order pagination, role issue/revocation and mobile sidebar/sign-out.',
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
