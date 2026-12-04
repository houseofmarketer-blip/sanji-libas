import { catalogProducts } from '../lib/products';
import Storefront from './storefront';

export const dynamic = 'force-dynamic';
export const metadata = { alternates: { canonical: '/' } };

export default async function Page() {
  let products = [];
  let catalogUnavailable = false;
  try {
    products = await catalogProducts();
  } catch {
    catalogUnavailable = true;
  }
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    name: 'Sanji Libas',
    url: 'https://www.sanjilibas.com/',
    areaServed: { '@type': 'Country', name: 'Bangladesh' },
    currenciesAccepted: 'BDT',
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
      <Storefront
        initialProducts={products}
        catalogUnavailable={catalogUnavailable}
      />
    </>
  );
}
