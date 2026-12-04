'use client';
import { useEffect, useState } from 'react';
import Script from 'next/script';

export default function MeasurementConsent({ settings, showControls = true }) {
  const [enabled, setEnabled] = useState(false);
  const [changed, setChanged] = useState(false);
  const { facebook_pixel: pixel, ga4_id: ga, gtm_id: gtm } = settings;
  useEffect(() => {
    try {
      setEnabled(localStorage.getItem('sl-measurement') === 'allow');
    } catch {}
  }, []);
  if (!pixel && !ga && !gtm) return null;
  function toggle() {
    try {
      localStorage.setItem('sl-measurement', enabled ? 'deny' : 'allow');
      if (enabled) {
        location.reload();
        return;
      }
    } catch {}
    setEnabled(!enabled);
    setChanged(true);
  }
  return (
    <div className="store-consent">
      {showControls && (
        <button type="button" onClick={toggle}>
          {enabled ? 'Disable analytics cookies' : 'Allow analytics cookies'}
        </button>
      )}
      {showControls && changed && (
        <small role="status">
          {enabled ? 'Analytics cookies enabled' : 'Analytics cookies disabled'}
        </small>
      )}
      {enabled && ga && (
        <>
          <Script
            src={
              'https://www.googletagmanager.com/gtag/js?id=' +
              encodeURIComponent(ga)
            }
          />
          <Script id="sanji-ga4">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config',${JSON.stringify(ga)});for(var args of (window.slGaQueue||[])){gtag('event',...args)}window.slGaQueue=[];`}</Script>
        </>
      )}
      {enabled && gtm && (
        <Script id="sanji-gtm">{`window.dataLayer=window.dataLayer||[];window.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});var tag=document.createElement('script');tag.async=true;tag.src='https://www.googletagmanager.com/gtm.js?id='+${JSON.stringify(gtm)};document.head.appendChild(tag);`}</Script>
      )}
      {enabled && pixel && (
        <Script id="sanji-meta-pixel">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(pixel)});fbq('track','PageView');for(var args of (window.slMetaQueue||[])){fbq('track',...args)}window.slMetaQueue=[];`}</Script>
      )}
    </div>
  );
}
