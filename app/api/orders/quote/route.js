import { getCloudflareContext } from '@opennextjs/cloudflare';
import { problem } from '../../../../lib/admin';
import { quoteOrder } from '../../../../lib/checkout';

export async function POST(req) {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const ip = req.headers.get('CF-Connecting-IP');
    if (
      ip &&
      env.TRACKING_LIMIT &&
      !(await env.TRACKING_LIMIT.limit({ key: 'quote:' + ip })).success
    ) {
      return problem('Too many requests. Try again in a minute.', 429);
    }
    const body = await req.json();
    return body && typeof body === 'object'
      ? await quoteOrder(env.DB, body)
      : problem('Invalid checkout details');
  } catch (error) {
    if (error instanceof SyntaxError)
      return problem('Invalid checkout details');
    return problem('Order summary temporarily unavailable', 503);
  }
}
