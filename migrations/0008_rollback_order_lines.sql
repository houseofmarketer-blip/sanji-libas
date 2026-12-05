-- Older checkout builds do not supply line_key. Keep their order lines
-- eligible for item returns if a compatible Worker rollback precedes activation.
UPDATE order_items SET line_key=lower(hex(randomblob(16))) WHERE line_key IS NULL;
CREATE TRIGGER order_line_assign_key AFTER INSERT ON order_items
WHEN NEW.line_key IS NULL
BEGIN
  UPDATE order_items SET line_key=lower(hex(randomblob(16))) WHERE rowid=NEW.rowid;
END;
