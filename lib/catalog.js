export const defaultSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export function productSizes(product) {
  const sizes = String(product.sizes || '')
    .split(/[,;\n]/)
    .map((size) => size.trim())
    .filter(Boolean);
  const options = sizes.length ? sizes : defaultSizes;
  return [
    ...new Set(
      product.group === 'Custom Made' ? [...options, 'Custom'] : options,
    ),
  ];
}

export const measurements = ['Bust', 'Waist', 'Hip', 'Length'];

export function mergeDetails(row) {
  const { details, variants_json, ...product } = row;
  let attributes = {};
  try {
    attributes = JSON.parse(details) || {};
  } catch {
    // Legacy records may have incomplete metadata.
  }
  return {
    ...attributes,
    ...product,
    color: attributes.color || product.color,
    variants: variants_json ? JSON.parse(variants_json) : [],
  };
}

export function productColors(product) {
  return [
    ...new Set(
      String(product.color || '')
        .split(/[,;\n]/)
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ];
}

export function productImages(product) {
  const gallery = Array.from(
    { length: Math.min(6, product.gallery_count || 0) },
    (_, index) => '/api/media/' + product.id + '?photo=' + index,
  );
  return [...new Set([product.image, ...gallery].filter(Boolean))];
}

export function productPath({ id, name }) {
  const slug = String(name || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72)
    .replace(/-$/, '');
  return '/products/' + id + (slug ? '-' + encodeURIComponent(slug) : '');
}

export function variantStock(product, size, color) {
  if (!product.variant_tracked) return product.stock;
  return (
    product.variants?.find(
      (row) => row.size === size && row.color === (color || ''),
    )?.stock ?? 0
  );
}

export function variantOptions(product) {
  return productSizes(product).flatMap((size) => {
    const colors = productColors(product);
    return (colors.length ? colors : ['']).map((color) => ({ size, color }));
  });
}

export function productVideoUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.port || url.username || url.password)
      return null;
    let id;
    if (url.hostname === 'youtu.be') id = url.pathname.slice(1);
    if (
      ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)
    ) {
      id =
        url.pathname === '/watch'
          ? url.searchParams.get('v')
          : /^\/(?:shorts|embed)\/([^/]+)$/.exec(url.pathname)?.[1];
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(id || '')
      ? 'https://www.youtube.com/watch?v=' + id
      : null;
  } catch {
    return null;
  }
}
