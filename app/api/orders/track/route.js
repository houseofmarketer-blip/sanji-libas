import { getCloudflareContext } from '@opennextjs/cloudflare';
import { problem } from '../../../../lib/admin';

export async function POST(req) {
  try {
    const { id, phone } = await req.json();
    if (!/^\d{10,17}$/.test(String(id)) || !/^01\d{9}$/.test(String(phone))) {
      return problem('Enter your order number and checkout phone number');
    }
    const { env } = await getCloudflareContext({ async: true });
    const ip = req.headers.get('CF-Connecting-IP');
    if (
      ip &&
      env.TRACKING_LIMIT &&
      !(await env.TRACKING_LIMIT.limit({ key: ip })).success
    ) {
      return problem('Too many requests. Try again in a minute.', 429);
    }
    const order = await env.DB.prepare(
      `SELECT o.id,o.status,o.created_at,o.total,s.provider,s.tracking,
      s.status AS shipment_status,r.status AS return_status
      FROM orders o LEFT JOIN shipments s ON s.order_id=o.id
      LEFT JOIN returns r ON r.order_id=o.id WHERE o.id=? AND o.phone=?`,
    )
      .bind(String(id), String(phone))
      .first();
    return order
      ? Response.json(order, { headers: { 'Cache-Control': 'no-store' } })
      : problem('Order was not found', 404);
  } catch (error) {
    return problem(
      error instanceof SyntaxError
        ? 'Invalid tracking details'
        : 'Tracking is temporarily unavailable',
      error instanceof SyntaxError ? 400 : 503,
    );
  }
}
