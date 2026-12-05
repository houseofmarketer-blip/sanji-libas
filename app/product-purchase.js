'use client';
import { useEffect, useState } from 'react';
import {
  measurements,
  productColors,
  productSizes,
  variantStock,
} from '../lib/catalog';
import { useViewItem } from './tracking-events';
import { commerceEvent, commerceItem } from '../lib/conversions';
import {
  addBagLine,
  BagContents,
  Drawer,
  readBag,
  saveBag,
} from './shopping-drawer';
import ShopIcon from './shop-icon';

export default function ProductPurchase({ product }) {
  useViewItem(product);
  const sizes = productSizes(product);
  const colors = productColors(product);
  const available = sizes
    .flatMap((size) =>
      (colors.length ? colors : ['']).map((color) => ({ size, color })),
    )
    .find((row) => variantStock(product, row.size, row.color) > 0);
  const [size, setSize] = useState(available?.size || sizes[0]);
  const [color, setColor] = useState(available?.color || colors[0] || '');
  const [bag, setBag] = useState([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const stock = variantStock(product, size, color);
  useEffect(() => setBag(readBag()), []);
  function update(callback) {
    const next = callback(readBag());
    saveBag(next);
    setBag(next);
  }
  function add(event) {
    event.preventDefault();
    setError('');
    try {
      const custom = Object.fromEntries(
        measurements.map((field) => [
          field,
          new FormData(event.currentTarget).get(field),
        ]),
      );
      update((lines) => addBagLine(lines, product, size, color, custom));
      commerceEvent('add_to_cart', {
        value: product.price,
        items: [commerceItem(product, { size, color })],
      });
      setOpen(true);
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <>
      <form className="fashion-buy-form" onSubmit={add}>
        <label>
          Size
          <select value={size} onChange={(e) => setSize(e.target.value)}>
            {sizes.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        {colors.length > 0 && (
          <label>
            Color
            <select value={color} onChange={(e) => setColor(e.target.value)}>
              {colors.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        )}
        {size === 'Custom' &&
          measurements.map((field) => (
            <label key={field}>
              {field} (inches)
              <input
                name={field}
                type="number"
                min="5"
                max="120"
                step=".1"
                required
              />
            </label>
          ))}
        <p role="status">
          {stock > 0 ? 'In stock' : 'Out of stock for this selection'}
        </p>
        <div className="fashion-pdp-buybar">
          <button className="fashion-primary" disabled={!stock}>
            Add to bag <ShopIcon name="bag" />
          </button>
          {bag.length > 0 && (
            <button
              type="button"
              className="shop-icon"
              aria-label="Open your bag"
              onClick={() => {
                setBag(readBag());
                setOpen(true);
              }}
            >
              <ShopIcon name="bag" />
              <span className="shop-count">
                {bag.reduce((sum, line) => sum + (line.quantity || 1), 0)}
              </span>
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
      {open && (
        <Drawer label="bag" title="Your bag" close={() => setOpen(false)}>
          <BagContents
            cart={bag}
            update={update}
            close={() => setOpen(false)}
          />
        </Drawer>
      )}
    </>
  );
}
