'use client';

import { useEffect, useState } from 'react';
import { granted, measurementChange } from '../lib/conversions';

export default function MeasurementConsent() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const sync = () => setEnabled(granted());
    sync();
    window.addEventListener(measurementChange, sync);
    return () => window.removeEventListener(measurementChange, sync);
  }, []);

  function toggle() {
    const choice = enabled ? 'deny' : 'allow';
    document.cookie =
      'sl-measurement=' +
      choice +
      '; Path=/; Max-Age=31536000; SameSite=Lax' +
      (location.protocol === 'https:' ? '; Secure' : '');
    try {
      localStorage.setItem(
        'sl-marketing-consent-change',
        choice + ':' + Date.now(),
      );
    } catch {}
    if (enabled) location.reload();
    else window.dispatchEvent(new Event(measurementChange));
  }

  return (
    <div className="store-consent">
      <button type="button" onClick={toggle} aria-pressed={enabled}>
        {enabled ? 'Disable' : 'Allow'} analytics and marketing cookies
      </button>
    </div>
  );
}
