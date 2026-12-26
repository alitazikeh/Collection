ALTER TABLE users
 ADD display_name VARCHAR(100),
 ADD edit_category VARCHAR(12),
 ADD session_version INT NOT NULL DEFAULT 1,
 ADD CONSTRAINT fk_edit_category FOREIGN KEY(edit_category) REFERENCES collections(category);

ALTER TABLE inventory_items
 ADD visibility ENUM('active','pending','deleted') NOT NULL DEFAULT 'active';

CREATE TABLE deletion_requests (
 request_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 category VARCHAR(12) NOT NULL,
 item_id VARCHAR(191) NOT NULL,
 requested_by VARCHAR(64) NOT NULL,
 requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 decision ENUM('pending','approved','rejected','restored') NOT NULL DEFAULT 'pending',
 reviewed_by VARCHAR(64),
 reviewed_at DATETIME,
 FOREIGN KEY(category,item_id) REFERENCES inventory_items(category,item_id),
 FOREIGN KEY(requested_by) REFERENCES users(id),
 FOREIGN KEY(reviewed_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Append-only overrides retain all previous uploads and original file mappings.
CREATE TABLE image_changes (
 change_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 category VARCHAR(12) NOT NULL,
 item_id VARCHAR(191) NOT NULL,
 side ENUM('front','back') NOT NULL,
 change_type ENUM('upload','remove','original') NOT NULL,
 mime VARCHAR(32),
 content MEDIUMBLOB,
 source_credit VARCHAR(255),
 is_generated TINYINT,
 changed_by VARCHAR(64) NOT NULL,
 changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX latest(category,item_id,side,change_id),
 FOREIGN KEY(category,item_id) REFERENCES inventory_items(category,item_id),
 FOREIGN KEY(changed_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE OR REPLACE VIEW canadian_missing AS
SELECT c.* FROM catalog_items c
WHERE c.country='Canada' AND NOT EXISTS (
 SELECT 1 FROM inventory_items i WHERE i.category=c.category
 AND i.catalog_id=c.catalog_id AND i.visibility<>'deleted'
);
