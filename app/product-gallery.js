'use client';

import { useEffect, useRef, useState } from 'react';
import { productImages } from '../lib/catalog';

export default function ProductGallery({ product }) {
  const photos = productImages(product);
  const [index, setIndex] = useState(0);
  const zoom = useRef(null);
  const image = photos[index] || photos[0];
  useEffect(() => setIndex(0), [product.id]);
  if (!image) return null;
  return (
    <div className="product-gallery">
      <button
        type="button"
        className="gallery-main"
        aria-label="Zoom product photo"
        onClick={() => zoom.current.showModal()}
      >
        <img src={image} alt={product.name} />
      </button>
      {photos.length > 1 && (
        <div className="gallery-thumbs" aria-label="Product photos">
          {photos.map((photo, i) => (
            <button
              key={photo}
              type="button"
              aria-label={'Show photo ' + (i + 1)}
              aria-pressed={index === i}
              onClick={() => setIndex(i)}
            >
              <img src={photo} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <dialog
        ref={zoom}
        aria-label={product.name + ' enlarged photo'}
        className="gallery-zoom"
      >
        <button type="button" onClick={() => zoom.current.close()}>
          Close zoom
        </button>
        <img src={image} alt={product.name} />
      </dialog>
    </div>
  );
}
