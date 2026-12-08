CREATE TABLE roles (
  role_code VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  role_name VARCHAR(80) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (role_code),
  CONSTRAINT chk_roles_code CHECK (role_code REGEXP '^[a-z][a-z0-9_]{1,31}$')
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO roles (role_code, role_name) VALUES
  ('owner', 'Owner'),
  ('administrator', 'Administrator'),
  ('editor', 'Editor'),
  ('publisher', 'Publisher');

CREATE TABLE admins (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  email VARCHAR(254) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  status ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
  failed_login_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME(3) NULL,
  last_login_at DATETIME(3) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_admins_email (email),
  CONSTRAINT chk_admins_email CHECK (email REGEXP '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  CONSTRAINT chk_admins_password_hash CHECK (CHAR_LENGTH(password_hash) >= 20)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE admin_roles (
  admin_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  role_code VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  assigned_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  assigned_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (admin_id, role_code),
  KEY idx_admin_roles_role (role_code, admin_id),
  CONSTRAINT fk_admin_roles_admin FOREIGN KEY (admin_id) REFERENCES admins (id) ON DELETE CASCADE,
  CONSTRAINT fk_admin_roles_role FOREIGN KEY (role_code) REFERENCES roles (role_code) ON DELETE RESTRICT,
  CONSTRAINT fk_admin_roles_assigner FOREIGN KEY (assigned_by) REFERENCES admins (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE admin_sessions (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  admin_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  last_seen_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  revoked_at DATETIME(3) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token_hash),
  KEY idx_admin_sessions_admin_expiry (admin_id, expires_at),
  KEY idx_admin_sessions_expiry (expires_at),
  CONSTRAINT fk_admin_sessions_admin FOREIGN KEY (admin_id) REFERENCES admins (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE content_releases (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  label VARCHAR(120) NOT NULL,
  status ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'draft',
  parent_release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  schema_version SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  active_slot VARCHAR(9) GENERATED ALWAYS AS (
    CASE WHEN status IN ('draft', 'published') THEN status ELSE NULL END
  ) STORED,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  published_at DATETIME(3) NULL,
  archived_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_content_releases_active_slot (active_slot),
  KEY idx_content_releases_status_created (status, created_at),
  KEY idx_content_releases_parent (parent_release_id),
  CONSTRAINT fk_content_releases_parent FOREIGN KEY (parent_release_id) REFERENCES content_releases (id) ON DELETE RESTRICT,
  CONSTRAINT fk_content_releases_creator FOREIGN KEY (created_by) REFERENCES admins (id) ON DELETE RESTRICT,
  CONSTRAINT chk_content_releases_label CHECK (CHAR_LENGTH(TRIM(label)) BETWEEN 1 AND 120),
  CONSTRAINT chk_content_releases_version CHECK (schema_version > 0),
  CONSTRAINT chk_content_releases_timestamps CHECK (
    (status = 'draft' AND published_at IS NULL AND archived_at IS NULL)
    OR (status = 'published' AND published_at IS NOT NULL AND archived_at IS NULL)
    OR (status = 'archived' AND published_at IS NOT NULL AND archived_at IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE site_publication (
  singleton_id TINYINT UNSIGNED NOT NULL DEFAULT 1,
  current_release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (singleton_id),
  CONSTRAINT chk_site_publication_singleton CHECK (singleton_id = 1),
  CONSTRAINT fk_site_publication_release FOREIGN KEY (current_release_id) REFERENCES content_releases (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO site_publication (singleton_id, current_release_id) VALUES (1, NULL);

CREATE TABLE publication_history (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  action ENUM('publish', 'rollback') NOT NULL,
  previous_release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  target_release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  actor_admin_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  note VARCHAR(500) NOT NULL DEFAULT '',
  idempotency_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_publication_history_idempotency (idempotency_key),
  KEY idx_publication_history_created (created_at),
  KEY idx_publication_history_target (target_release_id, created_at),
  CONSTRAINT fk_publication_history_previous FOREIGN KEY (previous_release_id) REFERENCES content_releases (id) ON DELETE RESTRICT,
  CONSTRAINT fk_publication_history_target FOREIGN KEY (target_release_id) REFERENCES content_releases (id) ON DELETE RESTRICT,
  CONSTRAINT fk_publication_history_actor FOREIGN KEY (actor_admin_id) REFERENCES admins (id) ON DELETE SET NULL,
  CONSTRAINT chk_publication_history_distinct CHECK (previous_release_id IS NULL OR previous_release_id <> target_release_id)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE admin_audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_admin_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  action VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  entity_type VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NULL,
  entity_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  metadata JSON NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_admin_audit_actor_time (actor_admin_id, created_at),
  KEY idx_admin_audit_release_time (release_id, created_at),
  KEY idx_admin_audit_action_time (action, created_at),
  CONSTRAINT fk_admin_audit_actor FOREIGN KEY (actor_admin_id) REFERENCES admins (id) ON DELETE SET NULL,
  CONSTRAINT fk_admin_audit_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
