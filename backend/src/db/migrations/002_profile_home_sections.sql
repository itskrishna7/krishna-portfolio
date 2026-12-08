CREATE TABLE profiles (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  professional_title VARCHAR(200) NOT NULL DEFAULT '',
  email VARCHAR(254) NULL,
  phone VARCHAR(50) NULL,
  location VARCHAR(160) NOT NULL DEFAULT '',
  biography TEXT NOT NULL,
  about_interest TEXT NOT NULL,
  project_experience TEXT NOT NULL,
  learning_approach TEXT NOT NULL,
  resume_url VARCHAR(2048) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  CONSTRAINT fk_profiles_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_profiles_name CHECK (CHAR_LENGTH(TRIM(full_name)) BETWEEN 1 AND 160),
  CONSTRAINT chk_profiles_email CHECK (email IS NULL OR email REGEXP '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  CONSTRAINT chk_profiles_resume CHECK (resume_url IS NULL OR resume_url REGEXP '^https://[^[:space:]]+$')
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE homepage_content (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  hero_eyebrow VARCHAR(160) NOT NULL DEFAULT '',
  hero_title VARCHAR(240) NOT NULL,
  hero_subtitle VARCHAR(300) NOT NULL DEFAULT '',
  hero_intro TEXT NOT NULL,
  primary_cta_label VARCHAR(100) NOT NULL DEFAULT '',
  secondary_cta_label VARCHAR(100) NOT NULL DEFAULT '',
  trajectory_title VARCHAR(240) NOT NULL DEFAULT '',
  trajectory_intro TEXT NOT NULL,
  projects_title VARCHAR(240) NOT NULL DEFAULT '',
  projects_intro TEXT NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  CONSTRAINT fk_homepage_content_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_homepage_hero_title CHECK (CHAR_LENGTH(TRIM(hero_title)) BETWEEN 1 AND 240)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE resume_content (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  summary TEXT NOT NULL,
  show_contact BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  CONSTRAINT fk_resume_content_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE sections (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  section_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  label VARCHAR(120) NOT NULL DEFAULT '',
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, section_key),
  KEY idx_sections_order (release_id, sort_order, section_key),
  CONSTRAINT fk_sections_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_sections_key CHECK (section_key IN ('home', 'about', 'skills', 'projects', 'education', 'contact', 'experience', 'resume', 'certifications')),
  CONSTRAINT chk_sections_label CHECK (CHAR_LENGTH(label) <= 120)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
