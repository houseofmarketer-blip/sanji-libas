import { productPath } from '../../../lib/catalog';
import { catalogProducts } from '../../../lib/products';

const base = 'https://www.sanjilibas.com';
const xml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&apos;',
      })[ch],
  );

export async function GET(_req, { params }) {
  const { channel } = await params;
  if (!['google.xml', 'meta.xml'].includes(channel))
    return new Response('Feed not found', { status: 404 });
  const products = await catalogProducts();
  const entries = products
    .filter((row) => /^https:\/\/|^\/api\/media\//.test(row.image || ''))
    .map((row) => {
      const image = new URL(row.image, base).href;
      const name = row.name.trim();
      const fields = {
        id: row.sku || row.id,
        title: name,
        description: (row.description || name).slice(0, 5000),
        link: base + productPath(row),
        image_link: image,
        availability: row.stock > 0 ? 'in stock' : 'out of stock',
        condition: 'new',
        price: row.regular_price.toFixed(2) + ' BDT',
        brand: row.brand || 'Sanji Libas',
        product_type: row.group + ' > ' + row.category,
        ...(row.price < row.regular_price
          ? { sale_price: row.price.toFixed(2) + ' BDT' }
          : {}),
      };
      return (
        '<item>' +
        Object.entries(fields)
          .map(
            ([key, value]) =>
              '<g:' + key + '>' + xml(value) + '</g:' + key + '>',
          )
          .join('') +
        '</item>'
      );
    });
  return new Response(
    '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Sanji Libas</title><link>' +
      base +
      '</link><description>Sanji Libas product catalog</description>' +
      entries.join('') +
      '</channel></rss>',
    {
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'public,max-age=300',
      },
    },
  );
}
