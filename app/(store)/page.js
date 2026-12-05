import { catalogProducts } from '../../lib/products';
import Storefront from '../storefront';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { publicStore } from '../../lib/store-settings';

export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  const store = await readStore();
  return {
    alternates: { canonical: '/' },
    ...(store?.settings.favicon_url
      ? { icons: { icon: store.settings.favicon_url } }
      : {}),
  };
}
async function readStore() {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return await publicStore(env.DB);
  } catch {
    return null;
  }
}

export default async function Page() {
  const store = await readStore();
  let products = [];
  let catalogUnavailable = false;
  try {
    products = await catalogProducts({ withVariants: false });
  } catch {
    catalogUnavailable = true;
  }
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    name: store?.settings.store_name || 'Sanji Libas',
    ...(store?.settings.logo_url ? { logo: store.settings.logo_url } : {}),
    url: 'https://www.sanjilibas.com/',
    areaServed: { '@type': 'Country', name: 'Bangladesh' },
    currenciesAccepted: 'BDT',
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schema).replace(/</g, '\\u003c'),
        }}
      />
      <Storefront
        initialProducts={products}
        initialStore={store}
        catalogUnavailable={catalogUnavailable}
      />
    </>
  );
}
