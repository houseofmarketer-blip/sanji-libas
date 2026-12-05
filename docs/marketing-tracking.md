# Marketing and tracking

## Enable the storefront container

1. In **Admin → Customers & Growth → Marketing & Tracking**, enter the Web container ID from Google Tag Manager, enable storefront tracking and save. An owner account is required. The setting lives in D1 and takes effect on the next full storefront load. Each fresh installation starts disabled. Existing legacy GTM IDs remain available in the settings form and require explicit activation.
2. Set up the vendor tags and publish the container in GTM. The storefront uses only that container. Direct GA4 and Meta Pixel integrations no longer run. Remove duplicate tags, automatically generated ecommerce events and duplicate click triggers inside GTM.
3. In Tag Assistant Preview, verify consent is off in a fresh browser and the storefront sends no GTM requests. Choose **Allow analytics and marketing cookies**, then verify storefront page views and the commerce events below. Revoke consent and verify the next page does not load the container. Open the admin in the same browser and confirm it sends no GTM requests.
4. Configure one GA4 Event tag for the storefront's explicit `page_view` event. Disable automatic page views on the Google tag and history-based page views in GA4 Enhanced Measurement. Use `page_location` and `page_title` from the event. The app sends the path without query strings or hashes. SPA path changes generate one event while retaining the same container.

The script runs only after consent is granted. The GTM noscript iframe is rendered in the customer document only when its consent cookie was already granted. Visitors with JavaScript disabled can only use a consent decision previously saved in that browser. Existing browser consent for the older analytics-only control is not promoted to marketing consent.

## GA4 and other tag mappings

Use Custom Event triggers, optionally grouped with a regular expression. For GA4 ecommerce events, enable **Send ecommerce data** with **Data Layer** as the source. Read `search_term` from the top-level data layer for `search`. Configure `variant_id` as an item-scoped custom dimension if you want to report on the stock-record ID. Pooled inventory has no stock-record ID, so use the standard `item_variant` size/color label.

| Event | Trigger |
| --- | --- |
| `view_item_list` | An on-screen catalog or related-products list |
| `select_item` | Product link or quick-buy selection from a list |
| `view_item` | Product page or opened quick view |
| `search` | Settled product search. Only terms found in public catalog metadata are sent verbatim. |
| `add_to_cart`, `remove_from_cart` | Successful bag changes with the changed quantity |
| `view_cart` | Opening a nonempty bag |
| `begin_checkout` | First successful checkout quote |
| `add_shipping_info`, `add_payment_info` | Submission with confirmed delivery tier and COD choice |
| `purchase` | Successful response for a committed web order, including recovery of an interrupted response |

Order events use BDT. GA4 `ecommerce.value` is discounted merchandise excluding shipping. `ecommerce.shipping` is the delivery charge. `order_value` is the full amount due, including shipping. The purchase payload is a snapshot saved alongside the order. Its `transaction_id` is the order reference and `event_id` is `purchase:<transaction_id>`. No name, phone, street address, tracking parameter or custom measurements are included in the data layer. COD purchase means an order was placed.

For Meta Pixel, Google Ads, TikTok Pixel, Pinterest or another provider, map these same events and item fields within GTM. For Google Ads, set order total, BDT and the transaction ID from the store events. Use the same catalog ID convention in vendor catalogs and tags. The standard item ID is the product ID, and the separate variant ID is available where present.

## Optional Meta Conversions API

The Worker supports a consented server-side `Purchase` after a successful D1 commit. Keep this off until you validate in Meta Events Manager and configure the matching browser Purchase tag. Add the following as Worker secrets in the approved environment. Choose a Meta Graph API version that your account supports.

```bash
npx wrangler secret put META_PIXEL_ID --config "$PROD_CONFIG"
npx wrangler secret put META_CAPI_ACCESS_TOKEN --config "$PROD_CONFIG"
npx wrangler secret put META_GRAPH_API_VERSION --config "$PROD_CONFIG"
npx wrangler secret put META_CAPI_ENABLED --config "$PROD_CONFIG"
```

Set `META_CAPI_ENABLED` to `1` to activate. In the GTM Meta Pixel tag, pass the data-layer `event_id` as Meta's browser `eventID`. The Worker uses the same ID and `Purchase` name, full order value and a SHA-256 normalized phone hash. Use the same Meta pixel ID in both paths. Checkout replays do not trigger another server dispatch. Server delivery is best-effort with a timeout and does not delay checkout. There is no retry queue. Disable the secret flag to stop sending. For server-side GTM, forward the same event IDs and consent from your web container, and use just one server destination per provider.

## Local verification

Apply D1 migrations through `0010_order_tracking_snapshot.sql`. Run `npm test`, `npm run test:browser` and `npm run test:admin` with the isolated Worker test credentials. The Chromium buyer test intercepts GTM script requests and inspects the real dataLayer on desktop and mobile. Verify vendor delivery using your published container and Tag Assistant before relying on reports.
