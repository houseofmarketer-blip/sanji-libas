'use client';

import { useEffect, useRef, useState } from 'react';
import {
  commerceEvent,
  measurementChange,
  pricedItems,
  purchaseEventId,
} from '../../../lib/conversions';
import { checkoutRequestKey } from '../../../lib/cart-request';
import { bangla } from './language';
import { deliveryOptions } from '../../../lib/delivery';

const cartKey = 'sl-cart';
const pendingKey = 'sl-checkout-pending';
const receiptKey = 'sl-checkout-receipt';
const money = (amount) => '৳' + Number(amount).toLocaleString('en-BD');
const orderItems = (cart) =>
  cart.map(({ id, size, color, quantity, measurements }) => ({
    id,
    size,
    color,
    quantity: quantity ?? 1,
    measurements,
  }));

async function post(path, body, signal) {
  const result = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  const data = await result.json();
  if (!result.ok)
    throw Object.assign(Error(data.error || 'Please try again.'), {
      status: result.status,
    });
  return data;
}

export default function Checkout({ initialRates, settings }) {
  const [language, setLanguage] = useState('en');
  const t = (text) => (language === 'bn' ? bangla[text] || text : text);
  const [cart, setCart] = useState(null);
  const [zone, setZone] = useState('inside_dhaka');
  const [quote, setQuote] = useState(null);
  const [coupon, setCoupon] = useState('');
  const [applied, setApplied] = useState('');
  const [pending, setPending] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const [couponMessage, setCouponMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [revision, setRevision] = useState(0);
  const [district, setDistrict] = useState('Dhaka');
  const [contactName, setContactName] = useState('');
  const submitting = useRef(false);
  const bagEvent = useRef(false);
  const checkoutSteps = useRef(null);
  useEffect(() => {
    let savedCart = [];
    try {
      setLanguage(
        localStorage.getItem('sl-checkout-language') === 'bn' ? 'bn' : 'en',
      );
      const stored = JSON.parse(localStorage.getItem(cartKey) || '[]');
      if (Array.isArray(stored)) savedCart = stored;
      const existing = JSON.parse(sessionStorage.getItem(pendingKey) || 'null');
      if (existing) setPending(existing);
      else if (!savedCart.length)
        setReceipt(JSON.parse(sessionStorage.getItem(receiptKey) || 'null'));
    } catch {}
    setCart(savedCart);
    const controller = new AbortController();
    fetch('/api/account', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.account?.name)
          setContactName((name) => name || data.account.name);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!cart?.length || pending || receipt) return;
    const controller = new AbortController();
    setChecking(true);
    setQuote(null);
    post(
      '/api/orders/quote',
      { items: orderItems(cart), zone, coupon: applied },
      controller.signal,
    )
      .then(setQuote)
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, [cart, zone, applied, pending, receipt, revision]);

  function checkoutFields() {
    return {
      value: quote.subtotal - quote.discount,
      shipping: quote.shipping,
      order_value: quote.total,
      coupon: applied || undefined,
      items: pricedItems(quote.lines, quote.discount),
    };
  }

  useEffect(() => {
    if (!quote || bagEvent.current) return;
    const report = () => {
      if (
        !bagEvent.current &&
        commerceEvent('begin_checkout', checkoutFields())
      )
        bagEvent.current = true;
    };
    report();
    window.addEventListener(measurementChange, report);
    return () => window.removeEventListener(measurementChange, report);
  }, [quote, applied]);

  async function applyCoupon(event) {
    event.preventDefault();
    const code = coupon.trim().toUpperCase();
    if (!code || checking || busy) return;
    setChecking(true);
    setCouponMessage('');
    try {
      await post('/api/orders/quote', {
        items: orderItems(cart),
        zone,
        coupon: code,
      });
      setApplied(code);
      setCouponMessage('Coupon applied');
      setError('');
    } catch (err) {
      setCouponMessage(err.message);
    } finally {
      setChecking(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting.current || (!pending && (!quote || checking))) return;
    const body = pending || {
      ...Object.fromEntries(new FormData(event.currentTarget)),
      zone,
      coupon: applied,
      paymentMethod: 'cod',
      items: orderItems(cart),
      expectedTotal: quote.total,
    };
    const cartSnapshot = pending ? null : JSON.stringify(cart);
    submitting.current = true;
    setBusy(true);
    setError('');
    if (!pending) {
      try {
        body.requestKey = await checkoutRequestKey(cartSnapshot, body);
        if (checkoutSteps.current !== body.requestKey) {
          const fields = checkoutFields();
          commerceEvent('add_shipping_info', {
            ...fields,
            shipping_tier: zone,
          });
          if (
            commerceEvent('add_payment_info', {
              ...fields,
              payment_type: 'COD',
            })
          ) {
            checkoutSteps.current = body.requestKey;
          }
        }
      } catch (error) {
        setError(error.message);
        submitting.current = false;
        setBusy(false);
        return;
      }
    }
    try {
      sessionStorage.setItem(
        pendingKey,
        JSON.stringify({
          ...body,
          cartSnapshot: pending?.cartSnapshot ?? cartSnapshot,
        }),
      );
    } catch {}
    try {
      const result = await post('/api/orders', body);
      if (result.items)
        commerceEvent(
          'purchase',
          {
            transaction_id: result.id,
            value: result.total - result.shipping,
            order_value: result.total,
            shipping: result.shipping,
            coupon: result.coupon || undefined,
            items: result.items,
          },
          purchaseEventId(result.id),
        );
      setReceipt(result);
      setPending(null);
      setCart([]);
      try {
        const current = JSON.parse(localStorage.getItem(cartKey) || '[]');
        if (
          JSON.stringify(current) === (pending?.cartSnapshot ?? cartSnapshot)
        ) {
          localStorage.removeItem(cartKey);
          localStorage.removeItem('sl-cart-generation');
        }
        sessionStorage.setItem(receiptKey, JSON.stringify(result));
        sessionStorage.removeItem(pendingKey);
      } catch {}
    } catch (err) {
      if ([400, 409].includes(err.status)) {
        setPending(null);
        try {
          sessionStorage.removeItem(pendingKey);
        } catch {}
        setRevision((value) => value + 1);
      } else {
        setPending({
          ...body,
          cartSnapshot: pending?.cartSnapshot ?? cartSnapshot,
        });
      }
      setError(
        err.message ||
          'Connection interrupted. Retry to confirm the same order.',
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const rates = quote?.rates || initialRates;
  const lines = quote?.lines || cart || [];
  const subtotal =
    quote?.subtotal ??
    lines.reduce(
      (sum, line) => sum + (line.price || 0) * (line.quantity || 1),
      0,
    );
  const shipping = quote?.shipping ?? rates[zone];
  const total = quote?.total ?? subtotal + shipping;

  return (
    <div
      className="checkout-page"
      lang={language === 'bn' ? 'bn-BD' : 'en-BD'}
      style={{ '--accent': settings.brand_color || '#ff5000' }}
    >
      <header className="checkout-header">
        <div>
          <a className="brand" href="/">
            {settings.logo_url ? (
              <img
                className="store-logo"
                src={settings.logo_url}
                alt={settings.store_name || 'Sanji Libas'}
              />
            ) : (
              settings.store_name || (
                <>
                  <span>Sanji</span>Libas
                </>
              )
            )}
          </a>
          <div className="checkout-header-actions">
            <label>
              <span className="sr-only">Checkout language</span>
              <select
                value={language}
                onChange={(event) => {
                  setLanguage(event.target.value);
                  try {
                    localStorage.setItem(
                      'sl-checkout-language',
                      event.target.value,
                    );
                  } catch {}
                }}
              >
                <option value="en">English</option>
                <option value="bn">বাংলা</option>
              </select>
            </label>
            <a className="checkout-back" href="/">
              {t('Back to shop')}
            </a>
          </div>
        </div>
      </header>
      {receipt ? (
        <main className="checkout-result confirmed-receipt" role="status">
          <div className="checkout-check" aria-hidden="true">
            ✓
          </div>
          <h1>{t('Order confirmed')}</h1>
          <p>{t('Thank you for shopping with Sanji Libas.')}</p>
          <dl className="checkout-totals receipt-ledger">
            <div>
              <dt>{t('Order number')}</dt>
              <dd>#{receipt.id}</dd>
            </div>
            <div>
              <dt>{t('Delivery')}</dt>
              <dd>{money(receipt.shipping)}</dd>
            </div>
            <div>
              <dt>{t('Payment')}</dt>
              <dd>{t('Cash on Delivery')}</dd>
            </div>
            <div>
              <dt>{t('Total due on delivery')}</dt>
              <dd>{money(receipt.total)}</dd>
            </div>
          </dl>
          <a className="checkout-submit" href={'/track?order=' + receipt.id}>
            {t('Track your order')}
          </a>
          <a className="checkout-back" href="/">
            {t('Continue shopping')}
          </a>
        </main>
      ) : pending ? (
        <main className="checkout-result">
          <h1>{t('Confirm your order')}</h1>
          <p>
            Retry the same checkout to retrieve your confirmation or finish
            placing the order.
          </p>
          <form method="post" onSubmit={submit}>
            <button className="checkout-submit" disabled={busy}>
              {t(busy ? 'Confirming…' : 'Retry order confirmation')}
            </button>
          </form>
          {error && (
            <p role="alert" className="checkout-error">
              {error}
            </p>
          )}
        </main>
      ) : !cart || !cart.length ? (
        <main className="checkout-result">
          <h1>{t(cart ? 'Your bag is empty' : 'Loading checkout…')}</h1>
          {cart && (
            <a className="checkout-submit" href="/">
              {t('Continue shopping')}
            </a>
          )}
        </main>
      ) : (
        <main className="checkout-layout">
          <a className="checkout-mobile-summary" href="#summary-heading">
            <span>{t('Order summary')}</span>
            <strong>{money(total)}</strong>
          </a>
          <div className="checkout-main">
            <h1>{t('Checkout')}</h1>
            <form id="delivery-checkout" method="post" onSubmit={submit}>
              <section aria-labelledby="delivery-heading">
                <h2 id="delivery-heading">{t('Delivery')}</h2>
                <div className="checkout-fields">
                  <label>
                    {t('Full name')}
                    <input
                      name="name"
                      autoComplete="name"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      maxLength={120}
                      required
                    />
                  </label>
                  <label>
                    {t('Phone number')}
                    <input
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="01XXXXXXXXX"
                      pattern="01[0-9]{9}"
                      required
                    />
                  </label>
                  <label className="checkout-wide">
                    {t('Street address')}
                    <textarea
                      name="address"
                      autoComplete="street-address"
                      placeholder={t('House, road, building or village')}
                      minLength={8}
                      maxLength={270}
                      rows={2}
                      required
                    />
                  </label>
                  <label>
                    {t('Area or upazila')}
                    <input
                      name="area"
                      autoComplete="address-level3"
                      maxLength={120}
                      required
                    />
                  </label>
                  <label>
                    {t('District')}
                    <input
                      name="district"
                      autoComplete="address-level2"
                      maxLength={100}
                      value={district}
                      placeholder={
                        zone === 'inside_dhaka' ? 'Dhaka' : undefined
                      }
                      onChange={(e) => setDistrict(e.target.value)}
                      required
                    />
                  </label>
                </div>
                <fieldset className="checkout-options" disabled={checking}>
                  <legend>{t('Shipping method')}</legend>
                  {deliveryOptions.map((option) => (
                    <label
                      key={option.id}
                      className={zone === option.id ? 'current' : ''}
                    >
                      <input
                        type="radio"
                        name="shippingChoice"
                        value={option.id}
                        checked={zone === option.id}
                        onChange={() => {
                          setZone(option.id);
                          setError('');
                          if (option.id === 'inside_dhaka')
                            setDistrict('Dhaka');
                          else if (district === 'Dhaka') setDistrict('');
                        }}
                      />
                      <span>{t(option.name)}</span>
                      <strong>{money(rates[option.id])}</strong>
                    </label>
                  ))}
                </fieldset>
              </section>
              <fieldset className="checkout-options checkout-payment">
                <legend>{t('Payment')}</legend>
                <label className="current">
                  <input type="radio" name="payment" checked readOnly />
                  <span>
                    {t('Cash on Delivery')}
                    <small>{t('Pay when your order arrives')}</small>
                  </span>
                </label>
                <label className="unavailable">
                  <input type="radio" disabled />
                  <span>bKash</span>
                  <small>{t('Unavailable')}</small>
                </label>
                <label className="unavailable">
                  <input type="radio" disabled />
                  <span>{t('Online payment')}</span>
                  <small>{t('Unavailable')}</small>
                </label>
              </fieldset>
              {error && (
                <p className="checkout-error" role="alert">
                  {error}
                </p>
              )}
            </form>
          </div>
          <section
            className="checkout-summary"
            aria-labelledby="summary-heading"
          >
            <div className="checkout-summary-inner">
              <h2 id="summary-heading">{t('Order summary')}</h2>
              <ul className="checkout-items">
                {lines.map((line, index) => (
                  <li key={index}>
                    <div className="checkout-thumb">
                      {line.image && <img src={line.image} alt="" />}
                      <span aria-label={'Quantity ' + line.quantity}>
                        {line.quantity}
                      </span>
                    </div>
                    <div>
                      <strong>{line.name}</strong>
                      <small>
                        {[line.size, line.color].filter(Boolean).join(' / ')}
                      </small>
                    </div>
                    <strong>{money(line.price * line.quantity)}</strong>
                  </li>
                ))}
              </ul>
              <form className="checkout-coupon" onSubmit={applyCoupon}>
                <label>
                  <span>{t('Discount code')}</span>
                  <input
                    placeholder={t('Enter code')}
                    maxLength={24}
                    value={coupon}
                    onChange={(e) => setCoupon(e.target.value)}
                  />
                </label>
                <button disabled={checking || !coupon.trim()}>
                  {t('Apply')}
                </button>
              </form>
              {applied && (
                <button
                  className="checkout-remove"
                  type="button"
                  onClick={() => {
                    setApplied('');
                    setCoupon('');
                    setCouponMessage('');
                    setError('');
                  }}
                >
                  Remove {applied} ×
                </button>
              )}
              {couponMessage && (
                <p className="checkout-message" role="status">
                  {t(couponMessage)}
                </p>
              )}
              <dl className="checkout-totals" aria-live="polite">
                <div>
                  <dt>{t('Subtotal')}</dt>
                  <dd>{money(subtotal)}</dd>
                </div>
                <div>
                  <dt>{t('Shipping')}</dt>
                  <dd>{money(shipping)}</dd>
                </div>
                {!!quote?.discount && (
                  <div>
                    <dt>{t('Discount')}</dt>
                    <dd>−{money(quote.discount)}</dd>
                  </div>
                )}
                <div className="checkout-grand-total">
                  <dt>{t('Total')}</dt>
                  <dd>
                    <small>BDT</small> {money(total)}
                  </dd>
                </div>
              </dl>
              {!quote && !checking && (
                <button
                  type="button"
                  className="checkout-remove"
                  onClick={() => {
                    setError('');
                    setRevision((value) => value + 1);
                  }}
                >
                  {t('Refresh order summary')}
                </button>
              )}
              <button
                form="delivery-checkout"
                className="checkout-submit"
                disabled={busy || checking || !quote}
              >
                {t(
                  checking
                    ? 'Updating total…'
                    : busy
                      ? 'Placing order…'
                      : 'Complete order',
                )}
              </button>
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
