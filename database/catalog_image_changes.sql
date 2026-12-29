-- Image revisions for catalog entries without physical inventory.
CREATE TABLE IF NOT EXISTS catalog_image_changes (
 change_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 category VARCHAR(12) NOT NULL,
 catalog_id VARCHAR(191) NOT NULL,
 side ENUM('front','back') NOT NULL,
 mime VARCHAR(32) NOT NULL,
 content MEDIUMBLOB NOT NULL,
 changed_by VARCHAR(64) NOT NULL,
 changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX latest(category,catalog_id,side,change_id),
 FOREIGN KEY(category,catalog_id) REFERENCES catalog_items(category,catalog_id),
 FOREIGN KEY(changed_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
