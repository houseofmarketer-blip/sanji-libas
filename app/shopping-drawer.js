'use client';
import { useEffect, useRef } from 'react';
import ShopIcon from './shop-icon';
import { money } from './product-card';
import {
  commerceEvent,
  commerceItem,
  itemsValue,
  measurementChange,
} from '../lib/conversions';
import { variantStock } from '../lib/catalog';

export function addBagLine(cart, product, size, color, measurements) {
  const stock = variantStock(product, size, color);
  const used = cart
    .filter(
      (line) =>
        line.id === product.id &&
        (!product.variant_tracked ||
          (line.size === size && line.color === color)),
    )
    .reduce((total, line) => total + (line.quantity || 1), 0);
  if (used >= stock)
    throw Error('This selection has reached the available stock.');
  if (cart.length >= 20) throw Error('Your bag can have up to 20 lines.');
  return [
    ...cart,
    {
      id: product.id,
      name: product.name,
      price: product.price,
      regular_price: product.regular_price,
      category: product.category,
      group: product.group,
      brand: product.brand,
      variant_id: commerceItem(product, { size, color }).variant_id,
      image: product.image,
      stock,
      variantTracked: !!product.variant_tracked,
      size,
      color,
      measurements: size === 'Custom' ? measurements : undefined,
      quantity: 1,
    },
  ];
}

export function readBag() {
  try {
    const value = JSON.parse(localStorage.getItem('sl-cart') || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function saveBag(cart) {
  try {
    const snapshot = JSON.stringify(cart);
    if (localStorage.getItem('sl-cart') !== snapshot) {
      localStorage.setItem('sl-cart', snapshot);
      localStorage.setItem('sl-cart-generation', crypto.randomUUID());
    }
  } catch {}
}

export function Drawer({ label, title, close, children }) {
  const dialog = useRef(null);
  const onClose = useRef(close);
  onClose.current = close;
  useEffect(() => {
    const el = dialog.current,
      body = document.body,
      active = document.activeElement,
      overflow = body.style.overflow;
    body.style.overflow = 'hidden';
    el.showModal();
    return () => {
      el.close();
      body.style.overflow = overflow;
      active?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="fashion-drawer"
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose.current();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const rect = e.currentTarget.getBoundingClientRect();
          if (e.clientX < rect.left) onClose.current();
        }
      }}
    >
      <div className="fashion-drawer-header">
        <h2>{title}</h2>
        <button
          className="shop-icon"
          type="button"
          aria-label="Close"
          onClick={close}
        >
          <ShopIcon name="close" />
        </button>
      </div>
      <div className="fashion-drawer-body">{children}</div>
    </dialog>
  );
}

export function BagContents({ cart, update, close }) {
  const viewed = useRef(false);
  useEffect(() => {
    const report = () => {
      const items = cart.map((line) => commerceItem(line));
      if (
        items.length &&
        !viewed.current &&
        commerceEvent('view_cart', { value: itemsValue(items), items })
      )
        viewed.current = true;
    };
    report();
    window.addEventListener(measurementChange, report);
    return () => window.removeEventListener(measurementChange, report);
  }, [cart]);
  function change(index, offset) {
    const line = cart[index];
    const current = line.quantity || 1;
    const remaining = cart
      .filter(
        (other, j) =>
          j !== index &&
          other.id === line.id &&
          (!line.variantTracked ||
            (other.color === line.color && other.size === line.size)),
      )
      .reduce((sum, row) => sum + (row.quantity || 1), 0);
    const quantity =
      offset == null
        ? 0
        : Math.max(
            1,
            Math.min(20, (line.stock || 20) - remaining, current + offset),
          );
    if (quantity === current) return;
    update((old) =>
      quantity
        ? old.map((row, i) => (i === index ? { ...row, quantity } : row))
        : old.filter((_, i) => i !== index),
    );
    const item = commerceItem(line, { quantity: Math.abs(quantity - current) });
    commerceEvent(quantity > current ? 'add_to_cart' : 'remove_from_cart', {
      value: itemsValue([item]),
      items: [item],
    });
  }
  const sum = cart.reduce(
    (total, line) => total + line.price * (line.quantity || 1),
    0,
  );
  return cart.length ? (
    <div className="fashion-bag">
      <div className="fashion-bag-lines">
        {cart.map((line, i) => (
          <article className="fashion-bag-line" key={i}>
            <div className="fashion-bag-photo">
              {line.image && (
                <img src={line.image} alt="" width="80" height="100" />
              )}
            </div>
            <div>
              <h3>{line.name}</h3>
              <p>{[line.size, line.color].filter(Boolean).join(' / ')}</p>
              <div className="fashion-quantity">
                <button
                  type="button"
                  aria-label={'Decrease quantity of ' + line.name}
                  disabled={line.quantity <= 1}
                  onClick={() => change(i, -1)}
                >
                  −
                </button>
                <span aria-live="polite">{line.quantity || 1}</span>
                <button
                  type="button"
                  aria-label={'Increase quantity of ' + line.name}
                  disabled={line.quantity >= Math.min(20, line.stock || 20)}
                  onClick={() => change(i, 1)}
                >
                  +
                </button>
              </div>
            </div>
            <div className="fashion-bag-line-price">
              <strong>{money(line.price * (line.quantity || 1))}</strong>
              <button type="button" onClick={() => change(i)}>
                Remove
              </button>
            </div>
          </article>
        ))}
      </div>
      <div className="fashion-bag-total">
        <p>
          <strong>Subtotal</strong>
          <strong>{money(sum)}</strong>
        </p>
        <small>Delivery calculated at checkout</small>
        <a className="fashion-primary" href="/checkout">
          Checkout <ShopIcon name="right" />
        </a>
      </div>
    </div>
  ) : (
    <div className="fashion-bag-empty">
      <ShopIcon name="bag" />
      <p>Your bag is empty.</p>
      <button type="button" className="fashion-primary" onClick={close}>
        Continue shopping
      </button>
    </div>
  );
}
