'use client';

import { useEffect, useState } from 'react';
import ShopIcon from './shop-icon';

export default function StoreHero({ settings, campaigns, products, choose }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const image =
    settings.banner_image ||
    products.find((row) => row.group === 'Matching' && row.image)?.image ||
    products.find((row) => row.image)?.image;
  const slides = [
    {
      title: settings.banner_title || 'Made for you. Better together.',
      copy: settings.banner_copy,
      image,
      mobileImage: settings.banner_image_mobile,
      collection: 'Matching',
      category: 'Mother & Daughter',
      action: 'Explore matching outfits',
    },
    ...campaigns
      .filter((row) => row.image_url)
      .map((row) => ({
        ...row,
        image: row.image_url,
        action: 'Shop ' + row.collection,
      })),
  ];
  useEffect(() => {
    if (
      slides.length < 2 ||
      paused ||
      stopped ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const timer = setInterval(
      () => setIndex((value) => (value + 1) % slides.length),
      6500,
    );
    return () => clearInterval(timer);
  }, [slides.length, paused, stopped]);
  const current = slides[index] || slides[0];
  const move = (offset) => {
    setIndex((value) => (value + offset + slides.length) % slides.length);
    setStopped(true);
  };
  return (
    <section
      className={'fashion-hero' + (current.image ? ' has-photo' : '')}
      aria-label="Featured collections"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setPaused(false);
      }}
    >
      {current.image && (
        <picture key={current.image}>
          {current.mobileImage && (
            <source media="(max-width:700px)" srcSet={current.mobileImage} />
          )}
          <img
            className="fashion-hero-photo"
            src={current.image}
            alt=""
            fetchPriority={index === 0 ? 'high' : 'auto'}
          />
        </picture>
      )}
      <div className="fashion-hero-shade" />
      <div className="fashion-hero-inner">
        {index === 0 ? <h1>{current.title}</h1> : <h2>{current.title}</h2>}
        {current.copy && <p>{current.copy}</p>}
        <button
          type="button"
          className="fashion-primary"
          onClick={() => choose(current.collection, current.category)}
        >
          {current.action}
          <ShopIcon name="right" />
        </button>
      </div>
      {slides.length > 1 && (
        <div className="fashion-hero-controls">
          <button
            className="shop-icon"
            type="button"
            aria-label="Previous promotion"
            onClick={() => move(-1)}
          >
            <ShopIcon name="left" />
          </button>
          {slides.map((slide, i) => (
            <button
              key={slide.slug || 'main'}
              className="fashion-slide-dot"
              type="button"
              aria-label={'Promotion ' + (i + 1)}
              aria-pressed={index === i}
              onClick={() => {
                setIndex(i);
                setStopped(true);
              }}
            />
          ))}
          <button
            className="shop-icon"
            type="button"
            aria-label="Next promotion"
            onClick={() => move(1)}
          >
            <ShopIcon name="right" />
          </button>
          <button
            type="button"
            className="fashion-pause"
            onClick={() => {
              setStopped(!stopped);
              setPaused(false);
            }}
          >
            {stopped ? 'Play' : 'Pause'}
          </button>
        </div>
      )}
    </section>
  );
}
