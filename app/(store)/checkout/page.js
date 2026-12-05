import { getCloudflareContext } from '@opennextjs/cloudflare';
import { deliveryRates } from '../../../lib/delivery';
import { publicStore } from '../../../lib/store-settings';
import Checkout from './checkout';
import './checkout.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Checkout',
  robots: { index: false, follow: false },
};

export default async function CheckoutPage() {
  const { env } = await getCloudflareContext({ async: true });
  const [rates, { settings }] = await Promise.all([
    deliveryRates(env.DB),
    publicStore(env.DB),
  ]);
  return <Checkout initialRates={rates} settings={settings} />;
}
