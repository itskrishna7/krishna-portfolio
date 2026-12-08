CREATE TABLE skill_categories (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  slug VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(120) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  UNIQUE KEY uq_skill_categories_slug (release_id, slug),
  KEY idx_skill_categories_order (release_id, sort_order, id),
  CONSTRAINT fk_skill_categories_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_skill_categories_slug CHECK (slug REGEXP '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT chk_skill_categories_name CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 120)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE skills (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  category_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(140) NOT NULL,
  description TEXT NOT NULL,
  status_label VARCHAR(80) NOT NULL DEFAULT '',
  proficiency TINYINT UNSIGNED NULL,
  icon_text VARCHAR(32) NOT NULL DEFAULT '',
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  UNIQUE KEY uq_skills_name (release_id, category_id, name),
  KEY idx_skills_order (release_id, category_id, sort_order, id),
  CONSTRAINT fk_skills_category FOREIGN KEY (release_id, category_id) REFERENCES skill_categories (release_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_skills_name CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 140),
  CONSTRAINT chk_skills_proficiency CHECK (proficiency IS NULL OR proficiency BETWEEN 0 AND 100),
  CONSTRAINT chk_skills_icon CHECK (CHAR_LENGTH(icon_text) <= 32)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE education_entries (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  institution VARCHAR(200) NOT NULL,
  degree VARCHAR(160) NOT NULL DEFAULT '',
  field_of_study VARCHAR(160) NOT NULL DEFAULT '',
  location VARCHAR(160) NOT NULL DEFAULT '',
  start_date DATE NULL,
  end_date DATE NULL,
  graduation_label VARCHAR(100) NOT NULL DEFAULT '',
  grade_label VARCHAR(80) NOT NULL DEFAULT '',
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  KEY idx_education_entries_order (release_id, sort_order, id),
  CONSTRAINT fk_education_entries_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_education_institution CHECK (CHAR_LENGTH(TRIM(institution)) BETWEEN 1 AND 200),
  CONSTRAINT chk_education_dates CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE experience_entries (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title VARCHAR(180) NOT NULL,
  organization VARCHAR(200) NOT NULL,
  location VARCHAR(160) NOT NULL DEFAULT '',
  start_date DATE NULL,
  end_date DATE NULL,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  KEY idx_experience_entries_order (release_id, sort_order, id),
  CONSTRAINT fk_experience_entries_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_experience_title CHECK (CHAR_LENGTH(TRIM(title)) BETWEEN 1 AND 180),
  CONSTRAINT chk_experience_organization CHECK (CHAR_LENGTH(TRIM(organization)) BETWEEN 1 AND 200),
  CONSTRAINT chk_experience_dates CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date),
  CONSTRAINT chk_experience_current_end CHECK (NOT is_current OR end_date IS NULL)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE certifications (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(200) NOT NULL,
  issuer VARCHAR(200) NOT NULL,
  issue_date DATE NULL,
  expiry_date DATE NULL,
  credential_url VARCHAR(2048) NULL,
  description TEXT NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  KEY idx_certifications_order (release_id, sort_order, id),
  CONSTRAINT fk_certifications_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_certifications_name CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 200),
  CONSTRAINT chk_certifications_issuer CHECK (CHAR_LENGTH(TRIM(issuer)) BETWEEN 1 AND 200),
  CONSTRAINT chk_certifications_dates CHECK (issue_date IS NULL OR expiry_date IS NULL OR expiry_date >= issue_date),
  CONSTRAINT chk_certifications_url CHECK (credential_url IS NULL OR credential_url REGEXP '^https://[^[:space:]]+$')
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE learning_milestones (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  label VARCHAR(120) NOT NULL DEFAULT '',
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  achieved_at DATE NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  KEY idx_learning_milestones_order (release_id, sort_order, id),
  CONSTRAINT fk_learning_milestones_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_learning_milestones_title CHECK (CHAR_LENGTH(TRIM(title)) BETWEEN 1 AND 200)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE social_links (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  label VARCHAR(80) NOT NULL,
  url VARCHAR(2048) NOT NULL,
  accessible_label VARCHAR(160) NOT NULL DEFAULT '',
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  UNIQUE KEY uq_social_links_label (release_id, label),
  KEY idx_social_links_order (release_id, sort_order, id),
  CONSTRAINT fk_social_links_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_social_links_label CHECK (CHAR_LENGTH(TRIM(label)) BETWEEN 1 AND 80),
  CONSTRAINT chk_social_links_url CHECK (url REGEXP '^https://[^[:space:]]+$')
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
