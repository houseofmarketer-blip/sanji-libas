import { cache } from 'react';
import { notFound } from 'next/navigation';
import { catalogProduct } from '../../../lib/products';
import { productSizes } from '../../../lib/catalog';

export const dynamic = 'force-dynamic';
const load = cache(catalogProduct);
const description = (p) =>
  p.description ||
  p.name +
    ' · ' +
    p.category +
    ' from Sanji Libas in Bangladesh. Price BDT ' +
    p.price +
    '.';
function imageUrl(p) {
  const image = [p.meta_image, p.image].find((value) =>
    /^(https:\/\/|\/api\/media\/)/i.test(value || ''),
  );
  return image ? new URL(image, 'https://www.sanjilibas.com').href : undefined;
}

export async function generateMetadata({ params }) {
  const p = await load((await params).id);
  if (!p) return { title: 'Product not found', robots: { index: false } };
  const title = p.meta_title || p.name;
  const summary = p.meta_description || description(p).slice(0, 160);
  const image = imageUrl(p);
  return {
    title,
    description: summary,
    alternates: { canonical: '/products/' + p.id },
    openGraph: {
      title,
      description: summary,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function Page({ params }) {
  const p = await load((await params).id);
  if (!p) notFound();
  const image = imageUrl(p);
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: description(p),
    category: p.category,
    sku: String(p.id),
    brand: { '@type': 'Brand', name: p.brand || 'Sanji Libas' },
    ...(image ? { image } : {}),
    ...(p.fabric ? { material: p.fabric } : {}),
    ...(p.color ? { color: p.color } : {}),
    offers: {
      '@type': 'Offer',
      price: p.price,
      priceCurrency: 'BDT',
      availability:
        'https://schema.org/' + (p.stock > 0 ? 'InStock' : 'OutOfStock'),
      url: 'https://www.sanjilibas.com/products/' + p.id,
    },
  };
  return (
    <main className="section product-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schema).replace(/</g, '\\u003c'),
        }}
      />
      <a href="/">Sanji Libas / Shop</a>
      <h1>{p.name}</h1>
      {p.image && <img src={p.image} alt={p.name} />}
      <p>
        {p.group} · {p.category}
      </p>
      <h2>৳{p.price}</h2>
      <p className="product-description">{description(p)}</p>
      <dl>
        <dt>Sizes</dt>
        <dd>{productSizes(p).join(', ')}</dd>
        {p.fabric && (
          <>
            <dt>Fabric</dt>
            <dd>{p.fabric}</dd>
          </>
        )}
        {p.color && (
          <>
            <dt>Color</dt>
            <dd>{p.color}</dd>
          </>
        )}
        {p.brand && (
          <>
            <dt>Brand</dt>
            <dd>{p.brand}</dd>
          </>
        )}
      </dl>
      <p>
        {p.stock > 0 ? 'In stock' : 'Out of stock'} · Cash on delivery in
        Bangladesh
      </p>
      {p.stock > 0 && (
        <a className="cta" href={'/?product=' + p.id}>
          Choose size and shop
        </a>
      )}
    </main>
  );
}
