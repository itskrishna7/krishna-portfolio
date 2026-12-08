CREATE TABLE projects (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  slug VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title VARCHAR(240) NOT NULL,
  category_label VARCHAR(160) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  problem_statement TEXT NOT NULL,
  context TEXT NOT NULL,
  status_label VARCHAR(80) NOT NULL DEFAULT '',
  github_url VARCHAR(2048) NULL,
  demo_url VARCHAR(2048) NULL,
  visual_key VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'default',
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  show_in_resume BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  UNIQUE KEY uq_projects_slug (release_id, slug),
  KEY idx_projects_order (release_id, sort_order, id),
  KEY idx_projects_featured (release_id, is_featured, sort_order),
  CONSTRAINT fk_projects_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_projects_slug CHECK (slug REGEXP '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT chk_projects_title CHECK (CHAR_LENGTH(TRIM(title)) BETWEEN 1 AND 240),
  CONSTRAINT chk_projects_github CHECK (github_url IS NULL OR github_url REGEXP '^https://[^[:space:]]+$'),
  CONSTRAINT chk_projects_demo CHECK (demo_url IS NULL OR demo_url REGEXP '^https://[^[:space:]]+$'),
  CONSTRAINT chk_projects_visual_key CHECK (visual_key REGEXP '^[a-z0-9-]{1,60}$')
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE project_categories (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  slug VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  label VARCHAR(120) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  UNIQUE KEY uq_project_categories_slug (release_id, slug),
  KEY idx_project_categories_order (release_id, sort_order, id),
  CONSTRAINT fk_project_categories_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_project_categories_slug CHECK (slug REGEXP '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT chk_project_categories_label CHECK (CHAR_LENGTH(TRIM(label)) BETWEEN 1 AND 120)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE project_category_assignments (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  project_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  category_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, project_id, category_id),
  KEY idx_project_category_assignments_category (release_id, category_id, project_id),
  CONSTRAINT fk_project_category_assignments_project FOREIGN KEY (release_id, project_id) REFERENCES projects (release_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_project_category_assignments_category FOREIGN KEY (release_id, category_id) REFERENCES project_categories (release_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE technologies (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(100) NOT NULL,
  normalized_name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  UNIQUE KEY uq_technologies_name (release_id, normalized_name),
  CONSTRAINT fk_technologies_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_technologies_name CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 100)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE project_technologies (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  project_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  technology_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, project_id, technology_id),
  KEY idx_project_technologies_order (release_id, project_id, sort_order),
  CONSTRAINT fk_project_technologies_project FOREIGN KEY (release_id, project_id) REFERENCES projects (release_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_project_technologies_technology FOREIGN KEY (release_id, technology_id) REFERENCES technologies (release_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE project_content_items (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  project_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  item_type ENUM('feature', 'contribution') NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, project_id, item_type, sort_order),
  CONSTRAINT fk_project_content_items_project FOREIGN KEY (release_id, project_id) REFERENCES projects (release_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_project_content_items_content CHECK (CHAR_LENGTH(TRIM(content)) BETWEEN 1 AND 4000)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE media_assets (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  draft_object_key VARCHAR(512) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  published_object_key VARCHAR(512) CHARACTER SET ascii COLLATE ascii_bin NULL,
  mime_type ENUM('image/jpeg', 'image/png', 'image/webp', 'image/avif') NOT NULL,
  byte_size BIGINT UNSIGNED NOT NULL,
  width_px INT UNSIGNED NULL,
  height_px INT UNSIGNED NULL,
  checksum_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  alt_text VARCHAR(500) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  UNIQUE KEY uq_media_draft_key (release_id, draft_object_key),
  UNIQUE KEY uq_media_published_key (release_id, published_object_key),
  KEY idx_media_release_created (release_id, created_at),
  CONSTRAINT fk_media_assets_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_media_size CHECK (byte_size BETWEEN 1 AND 10485760),
  CONSTRAINT chk_media_dimensions CHECK (
    (width_px IS NULL AND height_px IS NULL)
    OR (width_px > 0 AND height_px > 0)
  ),
  CONSTRAINT chk_media_alt_text CHECK (CHAR_LENGTH(TRIM(alt_text)) BETWEEN 1 AND 500)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE project_media (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  project_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  media_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  caption VARCHAR(500) NOT NULL DEFAULT '',
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, project_id, media_id),
  KEY idx_project_media_order (release_id, project_id, sort_order),
  CONSTRAINT fk_project_media_project FOREIGN KEY (release_id, project_id) REFERENCES projects (release_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_project_media_asset FOREIGN KEY (release_id, media_id) REFERENCES media_assets (release_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE profile_media (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  media_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  UNIQUE KEY uq_profile_media_release_asset (release_id, media_id),
  CONSTRAINT fk_profile_media_release FOREIGN KEY (release_id) REFERENCES profiles (release_id) ON DELETE CASCADE,
  CONSTRAINT fk_profile_media_asset FOREIGN KEY (release_id, media_id) REFERENCES media_assets (release_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE homepage_featured_projects (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  project_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, project_id),
  KEY idx_homepage_featured_projects_order (release_id, sort_order, project_id),
  CONSTRAINT fk_homepage_featured_project FOREIGN KEY (release_id, project_id) REFERENCES projects (release_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
