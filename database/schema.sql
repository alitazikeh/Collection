SET NAMES utf8mb4;
CREATE TABLE collections (
 category VARCHAR(12) PRIMARY KEY,
 route VARCHAR(24) NOT NULL UNIQUE,
 available TINYINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE users (
 id VARCHAR(64) PRIMARY KEY,
 email VARCHAR(254) COLLATE utf8mb4_unicode_ci NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL,
 role_name VARCHAR(16) NOT NULL DEFAULT 'visitor',
 active TINYINT NOT NULL DEFAULT 0,
 CHECK (role_name IN ('visitor','contributor','admin'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE catalog_items (
 category VARCHAR(12) NOT NULL,
 catalog_id VARCHAR(191) NOT NULL,
 country VARCHAR(64) NOT NULL DEFAULT 'Canada',
 name VARCHAR(255) NOT NULL,
 year_label VARCHAR(64) NOT NULL,
 collection_set VARCHAR(255),
 currency VARCHAR(64),
 denomination VARCHAR(64),
 denomination_cents INT,
 display_value VARCHAR(128),
 design VARCHAR(255),
 variant VARCHAR(255),
 issuer VARCHAR(255),
 first_issue_year VARCHAR(32),
 language_label VARCHAR(64),
 commemorative TINYINT,
 material VARCHAR(255),
 source_url TEXT,
 additional_source_url TEXT,
 internal_notes TEXT,
 evidence TEXT,
 missing_id VARCHAR(191) UNIQUE,
 PRIMARY KEY(category,catalog_id),
 FOREIGN KEY(category) REFERENCES collections(category),
 CHECK(country='Canada' AND category IN ('coin','banknote'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE inventory_items (
 category VARCHAR(12) NOT NULL,
 item_id VARCHAR(191) NOT NULL,
 catalog_id VARCHAR(191),
 country VARCHAR(64) NOT NULL,
 name VARCHAR(255) NOT NULL,
 year_label VARCHAR(64) NOT NULL,
 collection_set VARCHAR(255),
 currency VARCHAR(64),
 denomination VARCHAR(64),
 denomination_cents INT,
 display_value VARCHAR(128),
 material VARCHAR(255),
 item_condition VARCHAR(128),
 quantity INT NOT NULL,
 extra_copies INT,
 notes TEXT,
 created_by VARCHAR(64),
 original_metadata JSON,
 PRIMARY KEY(category,item_id),
 FOREIGN KEY(category) REFERENCES collections(category),
 FOREIGN KEY(category,catalog_id) REFERENCES catalog_items(category,catalog_id),
 FOREIGN KEY(created_by) REFERENCES users(id),
 CHECK(quantity>0 AND category IN ('coin','banknote')),
 CHECK((country='Canada' AND catalog_id IS NOT NULL) OR (country<>'Canada' AND catalog_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE item_images (
 category VARCHAR(12) NOT NULL,
 item_id VARCHAR(191) NOT NULL,
 side VARCHAR(5) NOT NULL,
 file_path VARCHAR(512) NOT NULL,
 description TEXT,
 source_type VARCHAR(64),
 source_reference TEXT,
 source_credit TEXT,
 is_generated TINYINT,
 generator VARCHAR(128),
 PRIMARY KEY(category,item_id,side),
 FOREIGN KEY(category,item_id) REFERENCES inventory_items(category,item_id) ON DELETE CASCADE,
 CHECK(side IN ('front','back')),
 CHECK(is_generated IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE favorites (
 user_id VARCHAR(64) NOT NULL,
 category VARCHAR(12) NOT NULL,
 item_id VARCHAR(191) NOT NULL,
 PRIMARY KEY(user_id,category,item_id),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(category,item_id) REFERENCES inventory_items(category,item_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE VIEW canadian_missing AS
SELECT c.* FROM catalog_items c
WHERE c.country='Canada' AND NOT EXISTS (
 SELECT 1 FROM inventory_items i WHERE i.category=c.category AND i.catalog_id=c.catalog_id
);