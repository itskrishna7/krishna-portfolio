CREATE TABLE content_revision_history (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  changed_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  content_snapshot JSON NOT NULL,
  checksum_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_content_revision_release_time (release_id, created_at),
  KEY idx_content_revision_actor_time (changed_by, created_at),
  CONSTRAINT fk_content_revision_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT fk_content_revision_actor FOREIGN KEY (changed_by) REFERENCES admins (id) ON DELETE RESTRICT,
  CONSTRAINT chk_content_revision_checksum CHECK (checksum_sha256 REGEXP '^[a-f0-9]{64}$')
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
