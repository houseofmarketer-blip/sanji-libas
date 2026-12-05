import { getCloudflareContext } from '@opennextjs/cloudflare';
import { productPath } from '../lib/catalog';
import { infoPages, publicStore } from '../lib/store-settings';

export const dynamic = 'force-dynamic';

export default async function sitemap() {
  const base = 'https://www.sanjilibas.com';
  const pages = [{ url: base }];
  try {
    const { env } = await getCloudflareContext({ async: true });
    const { results } = await env.DB.prepare(
      'SELECT id,name FROM products WHERE active=1 AND archived_at IS NULL LIMIT 49990',
    ).all();
    const { settings } = await publicStore(env.DB);
    return [
      ...pages,
      ...results.map((row) => ({ url: base + productPath(row) })),
      ...Object.entries(infoPages)
        .filter(([, page]) => settings[page.key])
        .map(([slug]) => ({ url: base + '/info/' + slug })),
    ];
  } catch {
    return pages;
  }
}
