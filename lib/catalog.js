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
