PRAGMA foreign_key_check;
SELECT 'missing_order_line_key' AS check_name,COUNT(*) AS violations
  FROM order_items WHERE line_key IS NULL;
SELECT 'variant_stock_mismatch' AS check_name,COUNT(*) AS violations FROM (
  SELECT p.id FROM products p LEFT JOIN product_variants v ON v.product_id=p.id
  WHERE p.variant_tracked=1 GROUP BY p.id,p.stock HAVING p.stock<>COALESCE(SUM(v.stock),0)
);
SELECT 'order_variant_mismatch' AS check_name,COUNT(*) AS violations
  FROM order_items i JOIN product_variants v ON v.id=i.variant_id
  WHERE i.product_id<>v.product_id OR i.size<>v.size OR COALESCE(i.color,'')<>v.color;
SELECT 'item_return_quantity_mismatch' AS check_name,COUNT(*) AS violations FROM (
  SELECT i.line_key FROM order_items i JOIN item_returns r ON r.line_key=i.line_key AND r.status<>'rejected'
  GROUP BY i.line_key,i.quantity HAVING SUM(r.quantity)>i.quantity
);
SELECT 'item_refund_ledger_mismatch' AS check_name,COUNT(*) AS violations FROM (
  SELECT r.id FROM item_returns r LEFT JOIN ledger l ON l.description='Item refund #'||r.id AND l.kind='expense'
  WHERE r.status='refunded' GROUP BY r.id,r.refund_amount
  HAVING COALESCE(SUM(l.amount),0)<>r.refund_amount OR COUNT(l.id)<>CASE WHEN r.refund_amount>0 THEN 1 ELSE 0 END
);
