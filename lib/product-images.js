export const minimumProductSide = 500;

function jpegDimensions(bytes, view) {
  if (bytes[0] !== 255 || bytes[1] !== 216) return null;
  for (let offset = 2; offset + 8 < bytes.length;) {
    if (bytes[offset++] !== 255) return null;
    while (bytes[offset] === 255) offset++;
    const marker = bytes[offset++];
    if (marker === 217 || marker === 218) return null;
    if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
    if (offset + 2 > bytes.length) return null;
    const length = view.getUint16(offset);
    if (length < 2 || offset + length > bytes.length) return null;
    if (
      length >= 8 &&
      [
        192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207,
      ].includes(marker)
    ) {
      return [view.getUint16(offset + 5), view.getUint16(offset + 3)];
    }
    offset += length;
  }
  return null;
}

export function meetsProductImageMinimum(image) {
  const match =
    /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(image);
  if (!match) return false;
  try {
    const bytes = Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const text = (start, end) =>
      String.fromCharCode(...bytes.subarray(start, end));
    let dimensions;
    if (
      match[1] === 'png' &&
      bytes.length >= 33 &&
      view.getUint32(0) === 0x89504e47 &&
      view.getUint32(4) === 0x0d0a1a0a &&
      text(12, 16) === 'IHDR'
    ) {
      dimensions = [view.getUint32(16), view.getUint32(20)];
    } else if (match[1] === 'jpeg') {
      dimensions = jpegDimensions(bytes, view);
    } else if (
      match[1] === 'webp' &&
      bytes.length >= 30 &&
      text(0, 4) === 'RIFF' &&
      text(8, 12) === 'WEBP'
    ) {
      const kind = text(12, 16);
      if (kind === 'VP8X')
        dimensions = [
          1 + (view.getUint32(24, true) & 0xffffff),
          1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16),
        ];
      if (kind === 'VP8L' && bytes[20] === 47) {
        const shape = view.getUint32(21, true);
        dimensions = [1 + (shape & 0x3fff), 1 + ((shape >>> 14) & 0x3fff)];
      }
      if (kind === 'VP8 ' && text(23, 26) === '\x9d\x01\x2a') {
        dimensions = [
          view.getUint16(26, true) & 0x3fff,
          view.getUint16(28, true) & 0x3fff,
        ];
      }
    }
    return (
      !!dimensions && dimensions.every((value) => value >= minimumProductSide)
    );
  } catch {
    return false;
  }
}
