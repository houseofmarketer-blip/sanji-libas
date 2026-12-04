import { getCloudflareContext } from '@opennextjs/cloudflare';
import { placeOrder } from '../../../lib/checkout';
import { problem } from '../../../lib/admin';
import { customerSession } from '../../../lib/customer';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const ip = req.headers.get('CF-Connecting-IP');
    const allowCreate = async () =>
      !ip ||
      !env.CHECKOUT_LIMIT ||
      (await env.CHECKOUT_LIMIT.limit({ key: ip })).success;
    const body = await req.json();
    if (!body || typeof body !== 'object')
      return problem('Invalid checkout details');
    const origin = req.headers.get('origin');
    if (origin && origin !== new URL(req.url).origin)
      return problem('Invalid request origin', 403);
    const customer = await customerSession(env.DB, req);
    return await placeOrder(
      env.DB,
      body,
      'web',
      customer?.id,
      null,
      allowCreate,
    );
  } catch (error) {
    if (error instanceof SyntaxError)
      return problem('Invalid checkout details');
    return problem('Checkout is temporarily unavailable', 503);
  }
}
