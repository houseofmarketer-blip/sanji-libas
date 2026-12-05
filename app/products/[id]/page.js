import { cache } from 'react';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import SiteHeader from '../../site-header';
import StoreFooter from '../../store-footer';
import ProductPurchase from '../../product-purchase';
import RelatedCarousel from '../../related-carousel';
import { Price, ProductMedia } from '../../product-card';
import { groups } from '../../../lib/collections';
import { publicStore } from '../../../lib/store-settings';
import MeasurementConsent from '../../measurement-consent';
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
  const { env } = await getCloudflareContext({ async: true });
  const [related, { settings }] = await Promise.all([
    relatedProducts(p),
    publicStore(env.DB),
  ]);
  const brand = p.brand?.trim() || 'Sanji Libas';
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
    <div
      className="fashion-pdp-shell"
      style={{ '--store-accent': settings.brand_color || '#ff5000' }}
    >
      <SiteHeader settings={settings} collections={groups} />
      <main className="fashion-pdp">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([schema, breadcrumbs]).replace(
              /</g,
              '\\u003c',
            ),
          }}
        />
        <nav className="fashion-crumbs" aria-label="Breadcrumb">
          <a href="/">Home</a>
          <span aria-hidden="true">/</span>
          <a
            href={
              '/?' +
              new URLSearchParams({
                collection: p.group,
                category: p.category,
              }) +
              '#shop'
            }
          >
            {p.category}
          </a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{p.name}</span>
        </nav>
        <div className="fashion-pdp-grid">
          {p.image || p.gallery_count ? (
            <ProductGallery product={p} />
          ) : (
            <ProductMedia product={p} />
          )}
          <div className="fashion-pdp-info">
            <span className="fashion-pdp-category">
              {brand} · {p.category}
            </span>
            <h1>{p.name}</h1>
            <Price product={p} />
            <ProductPurchase product={p} settings={settings} />
            {p.stock > 0 && (
              <p className="fashion-pdp-category">
                Cash on delivery across Bangladesh
              </p>
            )}
            {p.description && (
              <p className="product-description fashion-pdp-description">
                {p.description}
              </p>
            )}
            {(p.fabric || p.color) && (
              <dl className="fashion-pdp-spec">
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
              </dl>
            )}
            {p.size_guide && (
              <details>
                <summary>Size guide</summary>
                <p className="product-description">{p.size_guide}</p>
              </details>
            )}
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
          </div>
        </div>
        <RelatedCarousel products={related} brand={brand} />
        <ProductReviews id={p.id} />
        <RecentProducts product={p} />
      </main>
      <StoreFooter settings={settings}>
        <MeasurementConsent settings={settings} />
      </StoreFooter>
    </div>
  );
}
