export const validContainer = (id) =>
  typeof id === 'string' && /^GTM-[A-Z0-9]{4,16}$/.test(id);

export async function readTracking(db) {
  const { results } = await db
    .prepare(
      "SELECT key,value FROM store_settings WHERE key IN ('gtm_id','gtm_enabled')",
    )
    .all();
  const settings = Object.fromEntries(
    results.map(({ key, value }) => [key, value]),
  );
  const id = validContainer(settings.gtm_id) ? settings.gtm_id : '';
  return { id, enabled: Boolean(id && settings.gtm_enabled === '1') };
}
