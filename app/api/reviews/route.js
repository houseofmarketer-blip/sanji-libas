import { getCloudflareContext } from '@opennextjs/cloudflare';
import { problem } from '../../../lib/admin';
import { customerSession } from '../../../lib/customer';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const id = new URL(req.url).searchParams.get('product');
    if (!/^\d+$/.test(id || '')) return problem('Invalid product');
    const { env } = await getCloudflareContext({ async: true });
    const { results } = await env.DB.prepare(
      `SELECT r.id,r.rating,r.body,r.created_at FROM product_reviews r JOIN products p ON p.id=r.product_id
      WHERE p.id=? AND p.active=1 AND p.archived_at IS NULL AND r.status='published' ORDER BY r.id DESC LIMIT 50`,
    )
      .bind(id)
      .all();
    return Response.json(results, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return problem('Reviews unavailable', 503);
  }
}

export async function POST(req) {
  try {
    const origin = req.headers.get('origin');
    if (origin && origin !== new URL(req.url).origin)
      return problem('Invalid request origin', 403);
    const { env } = await getCloudflareContext({ async: true });
    const customer = await customerSession(env.DB, req);
    if (!customer)
      return problem('Sign in to review a delivered purchase', 401);
    const { product, rating, body } = await req.json();
    const text = typeof body === 'string' ? body.trim() : '';
    if (
      !/^\d+$/.test(String(product)) ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      text.length < 10 ||
      text.length > 1000
    ) {
      return problem('Enter a rating and a review of 10 to 1,000 characters');
    }
    const result = await env.DB.prepare(
      `INSERT OR IGNORE INTO product_reviews(product_id,customer_id,rating,body)
      SELECT p.id,?,?,? FROM products p WHERE p.id=? AND p.active=1 AND p.archived_at IS NULL AND EXISTS(
        SELECT 1 FROM customer_orders co JOIN orders o ON o.id=co.order_id JOIN order_items i ON i.order_id=o.id
        WHERE co.customer_id=? AND o.status='delivered' AND i.product_id=p.id
      )`,
    )
      .bind(customer.id, rating, text, String(product), customer.id)
      .run();
    return result.meta.changes
      ? Response.json({ ok: true }, { status: 201 })
      : problem(
          'A delivered purchase and one review per product are required',
          409,
        );
  } catch (error) {
    return error instanceof SyntaxError
      ? problem('Invalid review')
      : problem('Reviews unavailable', 503);
  }
}
