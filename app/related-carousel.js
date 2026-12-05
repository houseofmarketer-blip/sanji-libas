'use client';
import { useEffect, useRef, useState } from 'react';
import ShopIcon from './shop-icon';
import { ListImpression } from './tracking-events';
import { ProductCard } from './product-card';

export default function RelatedCarousel({ products, brand }) {
  const track = useRef(null);
  const [paused, setPaused] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const [stopped, setStopped] = useState(false);
  useEffect(() => {
    const node = track.current;
    if (!node) return;
    const measure = () => setOverflow(node.scrollWidth > node.clientWidth + 4);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [products.length]);
  function move(direction) {
    const node = track.current;
    const card = node?.querySelector('.fashion-card');
    if (!card) return;
    const step = card.getBoundingClientRect().width + 16;
    const max = node.scrollWidth - node.clientWidth;
    const target =
      direction > 0 && node.scrollLeft >= max - 4
        ? 0
        : direction < 0 && node.scrollLeft < 4
          ? max
          : node.scrollLeft + direction * step;
    node.scrollTo({
      left: target,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }
  useEffect(() => {
    if (
      paused ||
      stopped ||
      !overflow ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const node = track.current;
    const timer = setInterval(() => {
      const rect = node.getBoundingClientRect();
      if (
        !document.hidden &&
        rect.bottom > 0 &&
        rect.top < window.innerHeight &&
        node.scrollWidth > node.clientWidth + 4
      )
        move(1);
    }, 5000);
    return () => clearInterval(timer);
  }, [paused, stopped, overflow]);
  if (!products.length) return null;
  return (
    <section
      className="fashion-related"
      aria-label={'More from ' + brand}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setPaused(false);
      }}
    >
      <div className="fashion-related-heading">
        <h2>More from {brand}</h2>
        {overflow && (
          <div>
            <button
              type="button"
              className="shop-icon"
              aria-label="Previous related products"
              onClick={() => {
                setStopped(true);
                move(-1);
              }}
            >
              <ShopIcon name="left" />
            </button>
            <button
              type="button"
              className="shop-icon"
              aria-label="Next related products"
              onClick={() => {
                setStopped(true);
                move(1);
              }}
            >
              <ShopIcon name="right" />
            </button>
            <button
              type="button"
              className="related-pause"
              onClick={() => {
                setStopped(!stopped);
                setPaused(false);
              }}
            >
              {stopped ? 'Play' : 'Pause'}
            </button>
          </div>
        )}
      </div>
      <div
        className="fashion-related-list"
        ref={track}
        onTouchStart={() => setStopped(true)}
      >
        <ListImpression products={products} name="Related products" />
        {products.map((product, index) => (
          <ProductCard
            product={product}
            key={product.id}
            listName="Related products"
            index={index}
          />
        ))}
      </div>
    </section>
  );
}
