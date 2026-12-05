'use client';

import { useState } from 'react';
import ShopIcon from './shop-icon';

export default function SiteHeader({
  settings,
  collections,
  onChoose,
  onSearch,
  onBag,
  onWishlist,
  bagCount = 0,
  wishlistCount = 0,
}) {
  const [active, setActive] = useState('');
  const [mobile, setMobile] = useState(false);
  const entries = Object.entries(collections);
  const title = settings.store_name || 'Sanji Libas';
  const close = () => {
    setActive('');
    setMobile(false);
  };
  function link(group, category) {
    return (
      '/?' +
      new URLSearchParams({
        collection: group,
        ...(category ? { category } : {}),
      }) +
      '#shop'
    );
  }
  function select(event, group, category) {
    close();
    if (onChoose) {
      event.preventDefault();
      onChoose(group, category);
    }
  }
  return (
    <>
      <div className="shop-service-bar">
        <span>Cash on delivery across Bangladesh</span>
        <a href="/track">Track order</a>
      </div>
      <header
        className="shop-header"
        onKeyDown={(event) => {
          if (event.key === 'Escape') close();
        }}
      >
        <div className="shop-header-inner">
          <button
            type="button"
            className="shop-icon shop-menu-toggle"
            aria-label="Shop menu"
            aria-expanded={mobile}
            aria-controls="shop-navigation"
            onClick={() => {
              setActive('');
              setMobile(!mobile);
            }}
          >
            <ShopIcon name={mobile ? 'close' : 'menu'} />
          </button>
          <a className="shop-wordmark" href="/" aria-label={title + ' home'}>
            {settings.logo_url ? (
              <img src={settings.logo_url} alt={title} />
            ) : (
              settings.store_name || (
                <>
                  Sanji<span>Libas</span>
                </>
              )
            )}
          </a>
          <nav
            id="shop-navigation"
            aria-label="Collections"
            className={mobile ? 'shop-nav open' : 'shop-nav'}
          >
            {entries.map(([group, categories]) => (
              <div key={group} className="shop-nav-group">
                <button
                  type="button"
                  aria-expanded={active === group}
                  onClick={() => setActive(active === group ? '' : group)}
                >
                  {group}
                  <ShopIcon name="down" />
                </button>
                {active === group && (
                  <div className="shop-mega">
                    <div className="shop-mega-inner">
                      <a
                        className="shop-mega-title"
                        href={link(group)}
                        onClick={(e) => select(e, group)}
                      >
                        {group}
                        <small>
                          Shop all <ShopIcon name="right" />
                        </small>
                      </a>
                      <ul>
                        {categories.map((category) => (
                          <li key={category}>
                            <a
                              href={link(group, category)}
                              onClick={(e) => select(e, group, category)}
                            >
                              {category}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            ))}
            <div className="shop-nav-mobile-links">
              <a href="/account">Account</a>
              <a href="/track">Track order</a>
            </div>
          </nav>
          <div className="shop-actions">
            {onSearch ? (
              <button
                type="button"
                className="shop-icon"
                aria-label="Search the store"
                onClick={() => {
                  close();
                  onSearch();
                }}
              >
                <ShopIcon name="search" />
              </button>
            ) : (
              <a
                className="shop-icon"
                href="/#shop"
                aria-label="Search the store"
              >
                <ShopIcon name="search" />
              </a>
            )}
            <a
              className="shop-icon shop-account"
              href="/account"
              aria-label="Account"
            >
              <ShopIcon name="account" />
            </a>
            {onWishlist && (
              <button
                type="button"
                className="shop-icon shop-wishlist"
                aria-label="Wishlist"
                onClick={() => {
                  close();
                  onWishlist();
                }}
              >
                <ShopIcon name="heart" />
                {wishlistCount > 0 && (
                  <span className="shop-count">{wishlistCount}</span>
                )}
              </button>
            )}
            {onBag ? (
              <button
                type="button"
                className="shop-icon"
                aria-label={'Bag (' + bagCount + ')'}
                onClick={() => {
                  close();
                  onBag();
                }}
              >
                <ShopIcon name="bag" />
                {bagCount > 0 && <span className="shop-count">{bagCount}</span>}
              </button>
            ) : (
              <a className="shop-icon" href="/?bag=1" aria-label="Shopping bag">
                <ShopIcon name="bag" />
              </a>
            )}
          </div>
        </div>
        {(active || mobile) && (
          <button
            className="shop-menu-backdrop"
            type="button"
            tabIndex={-1}
            aria-label="Close shop menu"
            onClick={close}
          />
        )}
      </header>
    </>
  );
}
