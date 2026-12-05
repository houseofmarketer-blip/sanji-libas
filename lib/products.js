import { getCloudflareContext } from '@opennextjs/cloudflare';
import { variantRows } from './inventory';
import { mergeDetails } from './catalog';

const select = (
  withVariants = true,
) => `SELECT p.id,p.name,p."group",p.category,COALESCE(p.sale_price,p.price) AS price,
  p.price AS regular_price,p.sku,CASE WHEN p.image LIKE 'data:image/%' THEN '/api/media/'||p.id ELSE p.image END AS image,
  p.color,p.stock,p.variant_tracked,${withVariants ? variantRows : "'[]' AS variants_json"},CASE WHEN json_valid(d.data) THEN json_remove(d.data,'$.galleryImages') END AS details,
  CASE WHEN json_valid(d.data) THEN json_array_length(d.data,'$.galleryImages') ELSE 0 END AS gallery_count,
  COALESCE((SELECT SUM(i.quantity) FROM order_items i JOIN orders o ON o.id=i.order_id
    WHERE i.product_id=p.id AND o.status='delivered'),0) AS sold_units
  FROM products p LEFT JOIN product_details d ON p.id=d.product_id WHERE p.active=1 AND p.archived_at IS NULL`;

export async function catalogProducts({ withVariants = true } = {}) {
  const { env } = await getCloudflareContext({ async: true });
  const { results } = await env.DB.prepare(
    select(withVariants) + ' ORDER BY p.id DESC LIMIT 500',
  ).all();
  return results.map(mergeDetails);
}

export async function catalogProduct(id) {
  if (!/^\d+$/.test(id)) return null;
  const { env } = await getCloudflareContext({ async: true });
  const row = await env.DB.prepare(select() + ' AND p.id=?')
    .bind(id)
    .first();
  return row ? mergeDetails(row) : null;
}

export async function relatedProducts(product) {
  const { env } = await getCloudflareContext({ async: true });
  const { results } = await env.DB.prepare(
    select(false) +
      ` AND p.id<>? AND COALESCE(NULLIF(TRIM(CASE WHEN json_valid(d.data) THEN json_extract(d.data,'$.brand') END),''),'Sanji Libas') COLLATE NOCASE=?
      ORDER BY (p.category=?) DESC,p.id DESC LIMIT 12`,
  )
    .bind(product.id, product.brand?.trim() || 'Sanji Libas', product.category)
    .all();
  return results.map(mergeDetails);
}
