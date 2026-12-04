import { getCloudflareContext } from '@opennextjs/cloudflare';
import { mergeDetails } from './catalog';

const select = `SELECT p.id,p.name,p."group",p.category,p.price,CASE WHEN p.image LIKE 'data:image/%' THEN '/api/media/'||p.id ELSE p.image END AS image,p.color,p.stock,d.data AS details
  FROM products p LEFT JOIN product_details d ON p.id=d.product_id WHERE p.active=1`;

export async function catalogProducts() {
  const { env } = await getCloudflareContext({ async: true });
  const { results } = await env.DB.prepare(
    select + ' ORDER BY p.id DESC LIMIT 500',
  ).all();
  return results.map(mergeDetails);
}

export async function catalogProduct(id) {
  if (!/^\d+$/.test(id)) return null;
  const { env } = await getCloudflareContext({ async: true });
  const row = await env.DB.prepare(select + ' AND p.id=?')
    .bind(id)
    .first();
  return row ? mergeDetails(row) : null;
}
