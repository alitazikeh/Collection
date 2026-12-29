-- Existing records have no reliable creation time. Keep those dates unknown.
ALTER TABLE inventory_items ADD COLUMN created_at DATETIME(6) NULL DEFAULT NULL;
