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
  const { details, ...product } = row;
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
