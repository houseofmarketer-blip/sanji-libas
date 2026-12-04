import { getCloudflareContext } from '@opennextjs/cloudflare';
import { placeOrder } from '../../../lib/checkout';
import { problem } from '../../../lib/admin';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const ip = req.headers.get('CF-Connecting-IP');
    if (
      ip &&
      env.CHECKOUT_LIMIT &&
      !(await env.CHECKOUT_LIMIT.limit({ key: ip })).success
    ) {
      return problem('Too many requests. Try again in a minute.', 429);
    }
    const body = await req.json();
    if (!body || typeof body !== 'object')
      return problem('Invalid checkout details');
    return await placeOrder(env.DB, body);
  } catch (error) {
    if (error instanceof SyntaxError)
      return problem('Invalid checkout details');
    return problem('Checkout is temporarily unavailable', 503);
  }
}
