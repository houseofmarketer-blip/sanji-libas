'use client';

import { commerceEvent, commerceItem } from '../lib/conversions';
import Link from 'next/link';
import { productPath } from '../lib/catalog';
import ShopIcon from './shop-icon';

export const money = (value) => '৳' + Number(value).toLocaleString('en-BD');

export function Price({ product }) {
  return (
    <span className="shop-price">
      <strong>{money(product.price)}</strong>
      {product.regular_price > product.price && (
        <del>{money(product.regular_price)}</del>
      )}
    </span>
  );
}

export function ProductMedia({ product, priority = false }) {
  return (
    <div className="fashion-image">
      {product.image ? (
        <img
          src={product.image}
          alt={product.name}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          width={500}
          height={625}
        />
      ) : (
        <span className="fashion-image-empty" aria-hidden="true">
          Sanji<span>Libas</span>
        </span>
      )}
    </div>
  );
}

export function ProductCard({
  product,
  onWish,
  saved,
  onQuick,
  listName,
  index,
}) {
  function select() {
    commerceEvent('select_item', {
      item_list_name: listName,
      items: [commerceItem(product, { index })],
    });
  }
  return (
    <article className="fashion-card">
      <div className="fashion-card-media">
        <Link
          prefetch={false}
          href={productPath(product)}
          onClick={select}
          tabIndex={-1}
          aria-hidden="true"
        >
          <ProductMedia product={product} />
        </Link>
        {product.regular_price > product.price && (
          <span className="fashion-sale">Sale</span>
        )}
        {onWish && (
          <button
            type="button"
            className={'shop-icon fashion-wish' + (saved ? ' saved' : '')}
            aria-label="Toggle wishlist"
            aria-pressed={!!saved}
            onClick={onWish}
          >
            <ShopIcon name="heart" />
          </button>
        )}
      </div>
      <div className="fashion-card-details">
        <h3>
          <Link prefetch={false} href={productPath(product)} onClick={select}>
            {product.name}
          </Link>
        </h3>
        <Price product={product} />
        {onQuick && (
          <button
            type="button"
            className="fashion-quick"
            onClick={() => {
              select();
              onQuick();
            }}
          >
            Choose size <ShopIcon name="right" />
          </button>
        )}
      </div>
    </article>
  );
}
