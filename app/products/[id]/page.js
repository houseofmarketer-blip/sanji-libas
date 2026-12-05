import { cache } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import ProductReviews from '../../product-reviews';
import ProductGallery from '../../product-gallery';
import RecentProducts from '../../recent-products';
import { catalogProduct, relatedProducts } from '../../../lib/products';
import {
  productSizes,
  productPath,
  productColors,
  productVideoUrl,
  variantStock,
} from '../../../lib/catalog';

export const dynamic = 'force-dynamic';
const load = cache(catalogProduct);
const catalogId = (value) => /^([1-9]\d*)(?:-.+)?$/u.exec(value)?.[1] || '';

const description = (p) =>
  p.description ||
  p.name +
    ' · ' +
    p.category +
    ' from Sanji Libas in Bangladesh. Price BDT ' +
    p.price +
    '.';
function imageUrl(p) {
  for (const candidate of [p.meta_image, p.image]) {
    if (!/^(https:\/\/|\/api\/media\/)/i.test(candidate || '')) continue;
    try {
      return new URL(candidate, 'https://www.sanjilibas.com').href;
    } catch {}
  }
  return undefined;
}

export async function generateMetadata({ params }) {
  const p = await load(catalogId((await params).id));
  if (!p) return { title: 'Product not found', robots: { index: false } };
  const title = p.meta_title || p.name;
  const summary = p.meta_description || description(p).slice(0, 160);
  const image = imageUrl(p);
  return {
    title,
    description: summary,
    alternates: { canonical: productPath(p) },
    openGraph: {
      title,
      description: summary,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function Page({ params }) {
  const { id } = await params;
  const p = await load(catalogId(id));
  if (!p) notFound();
  if (id !== decodeURIComponent(productPath(p).split('/').at(-1)))
    permanentRedirect(productPath(p));
  const image = imageUrl(p);
  const colors = productColors(p);
  const video = productVideoUrl(p.video);
  const sellable = productSizes(p).some((size) =>
    (colors.length ? colors : ['']).some(
      (color) => variantStock(p, size, color) > 0,
    ),
  );
  const related = await relatedProducts(p);
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: description(p),
    category: p.category,
    sku: p.sku || String(p.id),
    brand: { '@type': 'Brand', name: p.brand || 'Sanji Libas' },
    ...(image ? { image } : {}),
    ...(p.fabric ? { material: p.fabric } : {}),
    ...(p.color ? { color: p.color } : {}),
    offers: {
      '@type': 'Offer',
      price: p.price,
      priceCurrency: 'BDT',
      availability:
        'https://schema.org/' + (sellable ? 'InStock' : 'OutOfStock'),
      url: 'https://www.sanjilibas.com' + productPath(p),
    },
  };
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Sanji Libas',
        item: 'https://www.sanjilibas.com/',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: p.name,
        item: 'https://www.sanjilibas.com' + productPath(p),
      },
    ],
  };
  return (
    <main className="section product-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([schema, breadcrumbs]).replace(
            /</g,
            '\\u003c',
          ),
        }}
      />
      <a href="/">Sanji Libas / Shop</a>
      <h1>{p.name}</h1>
      <ProductGallery product={p} />
      {video && (
        <p>
          <a
            className="product-video"
            href={video}
            target="_blank"
            rel="noopener noreferrer"
          >
            Watch product video on YouTube
          </a>
        </p>
      )}
      <p>
        {p.group} · {p.category}
      </p>
      <h2>
        {p.regular_price > p.price && <del>৳{p.regular_price}</del>} ৳{p.price}
      </h2>
      <p className="product-description">{description(p)}</p>
      {p.size_guide && (
        <details>
          <summary>Size guide</summary>
          <p className="product-description">{p.size_guide}</p>
        </details>
      )}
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
        {sellable ? 'In stock' : 'Out of stock'} · Cash on delivery in
        Bangladesh
      </p>
      {sellable && (
        <a className="cta" href={'/?product=' + p.id}>
          Choose size and shop
        </a>
      )}
      {!!related.length && (
        <section className="product-recent">
          <h2>Related products</h2>
          <div className="product-links">
            {related.map((row) => (
              <a key={row.id} href={productPath(row)}>
                {row.name} · ৳{row.price}
              </a>
            ))}
          </div>
        </section>
      )}
      <ProductReviews id={p.id} />
      <RecentProducts product={p} />
    </main>
  );
}
