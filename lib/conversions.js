// The browser analytics payload contains only catalog and transaction fields.
export function commerceEvent(settings, name, fields, onceKey) {
  try {
    if (
      localStorage.getItem('sl-measurement') !== 'allow' ||
      !(settings.ga4_id || settings.gtm_id || settings.facebook_pixel)
    )
      return;
    if (onceKey) {
      const seen = JSON.parse(
        localStorage.getItem('sl-commerce-events') || '[]',
      );
      if (seen.includes(onceKey)) return;
      localStorage.setItem(
        'sl-commerce-events',
        JSON.stringify([...seen.slice(-99), onceKey]),
      );
    }
    const payload = {
      currency: 'BDT',
      value: fields.value,
      items: fields.items?.map(({ item_id, price, quantity }) => ({
        item_id,
        price,
        quantity,
      })),
      ...(fields.transaction_id
        ? { transaction_id: fields.transaction_id, shipping: fields.shipping }
        : {}),
    };
    window.dataLayer ||= [];
    if (settings.gtm_id) {
      window.dataLayer.push({ ecommerce: null });
      window.dataLayer.push({ event: name, ecommerce: payload });
    } else if (settings.ga4_id) {
      if (window.gtag) window.gtag('event', name, payload);
      else (window.slGaQueue ||= []).push([name, payload]);
    }
    if (settings.facebook_pixel) {
      const event = {
        add_to_cart: 'AddToCart',
        begin_checkout: 'InitiateCheckout',
        purchase: 'Purchase',
      }[name];
      const details = {
        currency: 'BDT',
        value: payload.value,
        content_type: 'product',
        contents: payload.items?.map((item) => ({
          id: item.item_id,
          quantity: item.quantity,
          item_price: item.price,
        })),
      };
      if (window.fbq)
        window.fbq(
          'track',
          event,
          details,
          onceKey ? { eventID: onceKey } : undefined,
        );
      else
        (window.slMetaQueue ||= []).push([
          event,
          details,
          onceKey ? { eventID: onceKey } : undefined,
        ]);
    }
  } catch {
    // Store functions do not depend on analytics.
  }
}
