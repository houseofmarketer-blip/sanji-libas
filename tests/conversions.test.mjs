import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commerceEvent } from '../lib/conversions.js';

test('conversion tracking respects opt-in, strips personal data and deduplicates purchases', () => {
  const map = new Map();
  const oldStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    'localStorage',
  );
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => map.get(key),
      setItem: (key, value) => map.set(key, value),
    },
  });
  globalThis.window = {};
  try {
    const settings = {
      ga4_id: 'G-TEST',
      gtm_id: 'GTM-TEST',
      facebook_pixel: '12345',
    };
    const purchase = {
      transaction_id: 'sample-order',
      value: 250,
      shipping: 60,
      phone: 'private',
      items: [{ item_id: '42', quantity: 1, price: 250, address: 'private' }],
    };
    commerceEvent(settings, 'purchase', purchase, 'purchase:sample-order');
    assert.equal(window.dataLayer, undefined);
    map.set('sl-measurement', 'allow');
    commerceEvent({}, 'purchase', purchase, 'purchase:sample-order');
    assert.equal(window.dataLayer, undefined);
    commerceEvent(settings, 'purchase', purchase, 'purchase:sample-order');
    commerceEvent(settings, 'purchase', purchase, 'purchase:sample-order');
    assert.deepEqual(window.dataLayer, [
      { ecommerce: null },
      {
        event: 'purchase',
        ecommerce: {
          currency: 'BDT',
          transaction_id: 'sample-order',
          value: 250,
          shipping: 60,
          items: [{ item_id: '42', price: 250, quantity: 1 }],
        },
      },
    ]);
    assert.equal(window.slGaQueue, undefined);
    assert.equal(window.slMetaQueue.length, 1);
    assert.equal(window.slMetaQueue[0][2].eventID, 'purchase:sample-order');
    commerceEvent({ ga4_id: 'G-ONLY' }, 'begin_checkout', {
      value: 250,
      items: [],
    });
    assert.equal(window.slGaQueue[0][0], 'begin_checkout');
  } finally {
    if (oldStorage)
      Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else delete globalThis.localStorage;
    delete globalThis.window;
  }
});
