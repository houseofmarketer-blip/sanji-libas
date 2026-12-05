export const measurementChange = 'sl-measurement-change';

export function granted() {
  return (
    typeof document !== 'undefined' &&
    /(?:^|;\s*)sl-measurement=allow(?:;|$)/.test(document.cookie)
  );
}

export const roundMoney = (value) => Math.round(value * 100) / 100;

export function commerceItem(row, options = {}) {
  const size = options.size ?? row.size;
  const color = options.color ?? row.color;
  const variant =
    row.variantId ??
    row.variant_id ??
    row.variants?.find(
      (entry) => entry.size === size && entry.color === (color || ''),
    )?.id;
  return {
    item_id: String(row.id),
    item_name: row.name,
    item_category: row.category,
    item_category2: row.group,
    item_brand: row.brand,
    item_variant: [size, color].filter(Boolean).join(' / ') || undefined,
    variant_id: variant == null ? undefined : String(variant),
    price: row.price,
    discount: Math.max(
      0,
      roundMoney((row.regular_price ?? row.price) - row.price),
    ),
    quantity: options.quantity ?? row.quantity ?? 1,
    index: options.index,
  };
}

export function pricedItems(lines, discount = 0) {
  const subtotal = lines.reduce(
    (sum, line) => sum + Math.round(line.price * 100) * line.quantity,
    0,
  );
  let basis = 0;
  let allocated = 0;
  return lines.flatMap((line) => {
    const item = commerceItem(line);
    basis += Math.round(line.price * 100) * line.quantity;
    const cumulative = subtotal
      ? Math.round((basis * Math.round(discount * 100)) / subtotal)
      : 0;
    const cents = cumulative - allocated;
    allocated = cumulative;
    const perUnit = Math.floor(cents / item.quantity);
    const extra = cents % item.quantity;
    const price = (amount, quantity) => ({
      ...item,
      quantity,
      discount: roundMoney(item.discount + amount / 100),
      price: roundMoney(item.price - amount / 100),
    });
    return [
      price(perUnit, item.quantity - extra),
      ...(extra ? [price(perUnit + 1, extra)] : []),
    ];
  });
}

export const itemsValue = (items) =>
  roundMoney(items.reduce((sum, row) => sum + row.price * row.quantity, 0));
export const purchaseEventId = (id) => 'purchase:' + id;

export function commerceEvent(name, fields = {}, onceKey) {
  if (typeof window === 'undefined' || !window.slTrackingEnabled || !granted())
    return false;
  if (onceKey) {
    try {
      const key = 'sl-tracked:' + onceKey;
      if (localStorage.getItem(key)) return false;
      localStorage.setItem(key, '1');
    } catch {
      // A browser with persistent storage disabled cannot deduplicate reloads.
      return false;
    }
  }
  const { search_term, order_value, ...ecommerce } = fields;
  const layer = (window.dataLayer ||= []);
  layer.push({ ecommerce: null });
  layer.push({
    event: name,
    ...(onceKey ? { event_id: onceKey } : {}),
    ...(order_value != null ? { order_value } : {}),
    ...(name === 'search'
      ? { search_term }
      : { ecommerce: { currency: 'BDT', ...ecommerce } }),
  });
  return true;
}
