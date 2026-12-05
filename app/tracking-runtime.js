'use client';

import { useLayoutEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { granted, measurementChange } from '../lib/conversions';
import { validContainer } from '../lib/tracking-settings';

export default function TrackingRuntime({ id }) {
  const pathname = usePathname();
  const lastPath = useRef(null);

  useLayoutEffect(() => {
    if (!validContainer(id)) return;
    function track() {
      if (!granted() || !pathname) return;
      const layer = (window.dataLayer ||= []);
      if (!window.slGtmStarted) {
        window.slGtmStarted = id;
        layer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
        const script = document.createElement('script');
        script.async = true;
        script.src = 'https://www.googletagmanager.com/gtm.js?id=' + id;
        document.head.appendChild(script);
      }
      if (lastPath.current !== pathname) {
        lastPath.current = pathname;
        layer.push({
          event: 'page_view',
          page_location: location.origin + pathname,
          page_title: document.title,
        });
      }
    }
    window.slTrackingEnabled = true;
    track();
    function syncConsent(event) {
      if (event.key !== 'sl-marketing-consent-change') return;
      if (!granted() && window.slGtmStarted) location.reload();
      else window.dispatchEvent(new Event(measurementChange));
    }
    window.addEventListener(measurementChange, track);
    window.addEventListener('storage', syncConsent);
    return () => {
      window.removeEventListener(measurementChange, track);
      window.removeEventListener('storage', syncConsent);
    };
  }, [id, pathname]);

  return null;
}
