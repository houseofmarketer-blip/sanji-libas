import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  commerceEvent,
  commerceItem,
  itemsValue,
  pricedItems,
  purchaseEventId,
} from '../lib/conversions.js';
import { validContainer } from '../lib/tracking-settings.js';

test('consent and GTM gate events, and confirmed purchase IDs survive a fresh page', () => {
  const entries = new Map();
  globalThis.localStorage = {
    getItem: (key) => entries.get(key),
    setItem: (key, value) => entries.set(key, value),
  };
  globalThis.document = { cookie: 'sl-measurement=deny' };
  globalThis.window = { slTrackingEnabled: true };
  try {
    assert.equal(commerceEvent('view_item'), false);
    assert.equal(window.dataLayer, undefined);
    document.cookie = 'sl-measurement=allow';
    window.slTrackingEnabled = false;
    assert.equal(commerceEvent('view_item'), false);
    window.slTrackingEnabled = true;
    const items = [
      commerceItem(
        {
          id: 2,
          name: 'Dress',
          category: 'Matching',
          price: 725,
          regular_price: 750,
          variants: [{ id: 17, size: 'M', color: 'blue' }],
          phone: 'private',
        },
        { size: 'M', color: 'blue' },
      ),
    ];
    assert.equal(items[0].variant_id, '17');
    assert.equal(items[0].discount, 25);
    const id = purchaseEventId('567');
    assert.equal(
      commerceEvent(
        'purchase',
        { items, transaction_id: '567', shipping: 60, order_value: 785 },
        id,
      ),
      true,
    );
    assert.deepEqual(window.dataLayer[0], { ecommerce: null });
    assert.equal(window.dataLayer[1].event_id, id);
    assert.equal(window.dataLayer[1].ecommerce.currency, 'BDT');
    assert.ok(!JSON.stringify(window.dataLayer).includes('private'));
    globalThis.window = { slTrackingEnabled: true };
    assert.equal(commerceEvent('purchase', {}, id), false);
  } finally {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.localStorage;
  }
});

test('coupon allocation reconciles exactly to the discounted merchandise total', () => {
  const items = pricedItems(
    [
      { id: 1, name: 'Dress', price: 130, quantity: 3 },
      { id: 2, name: 'Scarf', price: 100, quantity: 2 },
    ],
    19,
  );
  assert.equal(itemsValue(items), 571);
  assert.equal(
    items.reduce((sum, item) => sum + item.quantity, 0),
    5,
  );
});

test('container IDs cannot encode HTML or URLs', () => {
  assert.equal(validContainer('GTM-TEST1234'), true);
  for (const id of [
    '',
    'G-TEST1234',
    'GTM-X&foo=bar',
    'GTM-TEST</script>',
    'https://example.com',
  ]) {
    assert.equal(validContainer(id), false);
  }
});
