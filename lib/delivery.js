export const deliveryOptions = [
  {
    id: 'inside_dhaka',
    name: 'Inside Dhaka',
    key: 'delivery_fee_inside_dhaka',
  },
  {
    id: 'outside_dhaka',
    name: 'Outside Dhaka',
    key: 'delivery_fee_outside_dhaka',
  },
];

export async function deliveryRates(db) {
  const { results } = await db
    .prepare(
      `SELECT key,value FROM store_settings WHERE key IN
    ('delivery_fee','delivery_fee_inside_dhaka','delivery_fee_outside_dhaka')`,
    )
    .all();
  const rates = Object.fromEntries(
    results
      .filter((row) => row.value !== '')
      .map((row) => [row.key, Number(row.value)]),
  );
  return Object.fromEntries(
    deliveryOptions.map(({ id, key }) => [
      id,
      rates[key] ?? rates.delivery_fee ?? 0,
    ]),
  );
}
