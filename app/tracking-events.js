'use client';

import { useEffect, useRef } from 'react';
import {
  commerceEvent,
  commerceItem,
  measurementChange,
} from '../lib/conversions';

export function useViewItem(product) {
  const seen = useRef(null);
  useEffect(() => {
    const report = () => {
      if (
        product &&
        seen.current !== product.id &&
        commerceEvent('view_item', {
          value: product.price,
          items: [commerceItem(product)],
        })
      ) {
        seen.current = product.id;
      }
    };
    report();
    window.addEventListener(measurementChange, report);
    return () => window.removeEventListener(measurementChange, report);
  }, [product]);
}

export function ListImpression({ products, name }) {
  const marker = useRef(null);
  const seen = useRef(null);
  const key = JSON.stringify([name, products.map((row) => row.id)]);
  useEffect(() => {
    if (!products.length) return;
    const node = marker.current.parentElement;
    let visible = false;
    const report = () => {
      if (
        visible &&
        seen.current !== key &&
        commerceEvent('view_item_list', {
          item_list_name: name,
          items: products
            .slice(0, 200)
            .map((row, index) => commerceItem(row, { index })),
        })
      )
        seen.current = key;
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      report();
    });
    observer.observe(node);
    window.addEventListener(measurementChange, report);
    return () => {
      observer.disconnect();
      window.removeEventListener(measurementChange, report);
    };
  }, [key, name, products]);
  return <span ref={marker} hidden />;
}
