CREATE TABLE IF NOT EXISTS coin_catalog_images (
 category VARCHAR(12) NOT NULL DEFAULT 'coin' CHECK(category='coin'),
 catalog_id VARCHAR(191) NOT NULL,
 side ENUM('front','back') NOT NULL,
 file_path VARCHAR(512) NOT NULL,
 PRIMARY KEY(category,catalog_id,side),
 FOREIGN KEY(category,catalog_id) REFERENCES catalog_items(category,catalog_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
