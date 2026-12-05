import { digest } from './admin';
import { purchaseEventId } from './conversions';
import { readTracking } from './tracking-settings';

export async function sendMetaPurchase(env, request, order, phone) {
  const pixel = env.META_PIXEL_ID;
  const token = env.META_CAPI_ACCESS_TOKEN;
  const version = env.META_GRAPH_API_VERSION;
  if (
    env.META_CAPI_ENABLED !== '1' ||
    !/^\d{5,24}$/.test(pixel || '') ||
    !/^v\d{1,2}\.0$/.test(version || '') ||
    !token ||
    !/^[0-9]{11}$/.test(phone) ||
    !/(?:^|;\s*)sl-measurement=allow(?:;|$)/.test(
      request.headers.get('cookie') || '',
    ) ||
    !(await readTracking(env.DB)).enabled
  )
    return;

  const result = await fetch(
    'https://graph.facebook.com/' + version + '/' + pixel + '/events',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
      },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        data: [
          {
            event_name: 'Purchase',
            event_time: Math.floor(Date.now() / 1000),
            event_id: purchaseEventId(order.id),
            action_source: 'website',
            event_source_url: 'https://www.sanjilibas.com/checkout',
            user_data: { ph: [await digest('88' + phone)] },
            custom_data: {
              currency: 'BDT',
              value: order.total,
              order_id: order.id,
              content_type: 'product',
              contents: order.items.map((item) => ({
                id: item.variant_id || item.item_id,
                quantity: item.quantity,
                item_price: item.price,
              })),
            },
          },
        ],
      }),
    },
  );
  if (!result.ok) console.warn('Meta purchase delivery failed', result.status);
}
