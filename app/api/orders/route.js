import { getCloudflareContext } from '@opennextjs/cloudflare';
import { placeOrder } from '../../../lib/checkout';
import { problem } from '../../../lib/admin';
import { sendMetaPurchase } from '../../../lib/meta-conversions';
import { customerSession } from '../../../lib/customer';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    const { env, ctx } = await getCloudflareContext({ async: true });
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
    const result = await placeOrder(
      env.DB,
      body,
      'web',
      customer?.id,
      null,
      allowCreate,
    );
    if (result.status === 201 && env.META_CAPI_ENABLED === '1' && ctx) {
      ctx.waitUntil(
        result
          .clone()
          .json()
          .then((order) =>
            sendMetaPurchase(env, req, order, String(body.phone).trim()),
          )
          .catch(() => console.warn('Meta purchase delivery unavailable')),
      );
    }
    return result;
  } catch (error) {
    if (error instanceof SyntaxError)
      return problem('Invalid checkout details');
    return problem('Checkout is temporarily unavailable', 503);
  }
}
