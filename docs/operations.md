# Sanji Libas admin guide

## Start of day

Sign in at `/admin` with your owner or staff credentials. The owner grants catalog, operations and finance access in Organization. Copy a staff key when you issue it and share it privately. Reissuing or revoking a key ends that staff member's existing access. Use your own account for audit history.

The dashboard reads D1 records for the chosen dates in Bangladesh time. Delivered sales use orders created in that period that are currently delivered. Cash income and expenses use ledger posting dates. Gross merchandise profit deducts discounts and recorded item costs from delivered merchandise revenue and includes only orders with complete cost snapshots. Pending orders and stock notifications show current counts. Use the header search for orders, customers, product names, SKUs and barcodes within your role.

## Catalog and stock

Use Products to create a draft. Set the collection, category, brand, regular price, optional sale price and purchase cost. Add a unique SKU or barcode where applicable. Upload a cover image and up to six gallery images. A draft can be previewed from the editor. Publish to make it visible to customers. Archive removes the product from sale without deleting it. Restore returns it to draft. Stock remains pooled for existing products until staff allocate it under Inventory. Assign all available units to real size/color combinations and close open pooled purchase orders first. Tracked products use variant-level sales, purchasing and stock adjustment. A legacy return with no recorded color restores to the blank-color row under that size so no color is invented. A custom garment can record measurements in inches.

Create suppliers and purchase orders, then mark a purchase received when the goods arrive. D1 increases stock and records the expense on receipt. Use stock adjustments for stock counts and record a reason. A customer order reserves stock automatically. An eligible cancellation or received return restores it once.

## Sales, returns and payment

- Use Orders to search by order number, customer or phone. Filter by status or sales channel, export matching orders (up to 5,000 per file) or open an order and print the invoice.
- Use Manual Orders to enter a COD sale with the customer's consent and record the full delivery address. Manual orders use the fallback delivery fee. Use Point of Sale for in-store cash sales.
- Confirm and process orders before booking or recording a shipment. Keep order and shipment status up to date. Send tracking references to the customer through your existing communication channel.
- Record COD collection after funds are received. Courier Receivables lists delivered COD shipments for which payment is still unrecorded.
- For item returns, look up the delivered order, choose the line and quantity, then enter the number of sellable units at receipt. Confirm the refund amount and record it after returning the funds. The item refund includes its proportional merchandise discount and excludes original shipping. Whole-order returns are kept for legacy workflows and are incompatible with active item returns on the same order. If a refund is due, return the money through the original business process and then record the refund in the order.
- Use Finance to record other expenses or income. Money Accounts and Transfers track assigned money movements. Amounts remain in the finance ledger whether assigned to a money account or unassigned. Avoid adding a second income entry for a sale already recorded.

## Customers, marketing and configuration

Use Customers to view recorded order history. Customer Groups can segment existing buyers by phone. Customers with a delivered purchase linked to a signed-in account can submit a review. Publish or hide it in Reviews.

Set a fixed or percentage coupon, minimum basket value, inclusive expiry date, enabled status and optional maximum uses. Successful redemptions count toward the limit, including subsequent returns. Put current campaign text in Marketing. Store Setup controls branding, homepage banner, contact details, links, delivery charges, policies, analytics IDs and the low-stock threshold. Use digits beginning with `8801` for WhatsApp. Leave tracking IDs empty until the necessary disclosures and consent behavior have been reviewed. Visitors can opt in to analytics on the storefront.

The product feeds are available at `/feeds/google.xml` and `/feeds/meta.xml`. Submit the desired feed with the merchant's own catalog configuration and verify rejected products in the provider's diagnostics.

## Limitations to account for

Customer checkout shows the order number and online confirmation as soon as D1 commits the order. Transactional SMS and emails require a provider. The account page lists purchases made while signed in and guest tracking remains available through the order ID and phone. Abandoned checkout contact details are not collected. Track each documented size and color by allocating pooled stock, and record returns against individual purchased lines.

## Storefront imagery and campaigns

Use Store Setup to set the desktop homepage image and an optional mobile crop alongside the banner title and copy. Use Marketing to publish an offer with a collection and optional HTTPS campaign image. Offers with images appear in the homepage carousel and offers without images remain reachable as text banners. Disabling a campaign hides it publicly. The checkout continues to use separately configured and validated coupon rules.

Upload cover and gallery photos at least 500 × 500 pixels. Use portrait images for consistent catalog framing and an editorial landscape image for the homepage. The gallery preserves the original aspect ratio at zoom. New external cover URLs are checked by the admin browser. Review imported or legacy images separately, since existing photos are retained. Set a product brand to control its related products carousel.
