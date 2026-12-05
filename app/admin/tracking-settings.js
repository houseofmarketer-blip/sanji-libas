'use client';

import { useEffect, useState } from 'react';
import { validContainer } from '../../lib/tracking-settings';
import './tracking-settings.css';

const platforms = [
  ['Google Analytics 4', 'Map the store events to GA4 ecommerce tags.'],
  [
    'Meta Pixel',
    'Use the purchase event ID for browser and server deduplication.',
  ],
  ['Google Ads', 'Use the confirmed order value, currency and transaction ID.'],
  ['TikTok Pixel', 'Map the store events to TikTok standard commerce events.'],
  [
    'Pinterest Tag',
    'Map checkout and purchase to your Pinterest conversion events.',
  ],
];

export default function TrackingSettings({ request }) {
  const [settings, setSettings] = useState(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    request('/api/admin/tracking')
      .then((value) => {
        if (active) setSettings(value);
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      });
    return () => {
      active = false;
    };
  }, []);

  async function save(event) {
    event.preventDefault();
    const id = settings.id.trim().toUpperCase();
    if ((settings.enabled || id) && !validContainer(id)) {
      setMessage('Enter a valid GTM container ID, such as GTM-ABC1234.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      setSettings(
        await request('/api/admin/tracking', 'POST', { ...settings, id }),
      );
      setMessage('Tracking settings saved.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="sl-tracking" aria-labelledby="sl-tracking-title">
      <header>
        <h2 id="sl-tracking-title">Marketing &amp; Tracking</h2>
        <p>
          Manage storefront tracking from one Google Tag Manager container.
          Customers must allow analytics and marketing cookies before tags load.
        </p>
      </header>
      <div className="sl-tracking-grid">
        <article className="sl-form-card sl-tracking-primary">
          <h3>Google Tag Manager</h3>
          {settings ? (
            <form onSubmit={save}>
              <label className="sl-tracking-switch">
                <input
                  type="checkbox"
                  role="switch"
                  checked={settings.enabled}
                  onChange={(event) =>
                    setSettings({ ...settings, enabled: event.target.checked })
                  }
                />
                Enable storefront tracking
              </label>
              <label>
                GTM Container ID
                <input
                  value={settings.id}
                  placeholder="GTM-ABC1234"
                  maxLength={24}
                  autoCapitalize="characters"
                  spellCheck={false}
                  onChange={(event) =>
                    setSettings({ ...settings, id: event.target.value })
                  }
                />
              </label>
              <button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save tracking settings'}
              </button>
            </form>
          ) : (
            !message && <p>Loading settings…</p>
          )}
          {message && <p role="status">{message}</p>}
        </article>
        {platforms.map(([name, description]) => (
          <article className="sl-form-card sl-tracking-platform" key={name}>
            <h3>{name}</h3>
            <p>{description}</p>
            <small>Configured in GTM</small>
          </article>
        ))}
      </div>
    </section>
  );
}
