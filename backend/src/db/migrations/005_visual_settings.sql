CREATE TABLE theme_settings (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  primary_background_color CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#35151F',
  secondary_background_color CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#142238',
  primary_text_color CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#F4EDE4',
  secondary_text_color CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#B8B5B0',
  muted_text_color CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#898780',
  accent_color CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#D9B77E',
  highlight_color CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#50D6E8',
  border_color CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#C77B52',
  card_background_color CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#102F32',
  button_background_color CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#572532',
  heading_font ENUM('Space Grotesk', 'Inter', 'JetBrains Mono') NOT NULL DEFAULT 'Space Grotesk',
  body_font ENUM('Space Grotesk', 'Inter', 'JetBrains Mono') NOT NULL DEFAULT 'Inter',
  accent_font ENUM('Space Grotesk', 'Inter', 'JetBrains Mono') NOT NULL DEFAULT 'JetBrains Mono',
  card_radius_px DECIMAL(4,1) NOT NULL DEFAULT 20.0,
  border_intensity DECIMAL(3,2) NOT NULL DEFAULT 0.25,
  card_surface ENUM('solid', 'translucent') NOT NULL DEFAULT 'translucent',
  section_spacing_px SMALLINT UNSIGNED NOT NULL DEFAULT 64,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  CONSTRAINT fk_theme_settings_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_theme_colors CHECK (
    primary_background_color REGEXP '^#[0-9A-Fa-f]{6}$'
    AND secondary_background_color REGEXP '^#[0-9A-Fa-f]{6}$'
    AND primary_text_color REGEXP '^#[0-9A-Fa-f]{6}$'
    AND secondary_text_color REGEXP '^#[0-9A-Fa-f]{6}$'
    AND muted_text_color REGEXP '^#[0-9A-Fa-f]{6}$'
    AND accent_color REGEXP '^#[0-9A-Fa-f]{6}$'
    AND highlight_color REGEXP '^#[0-9A-Fa-f]{6}$'
    AND border_color REGEXP '^#[0-9A-Fa-f]{6}$'
    AND card_background_color REGEXP '^#[0-9A-Fa-f]{6}$'
    AND button_background_color REGEXP '^#[0-9A-Fa-f]{6}$'
  ),
  CONSTRAINT chk_theme_card_radius CHECK (card_radius_px BETWEEN 0 AND 40),
  CONSTRAINT chk_theme_border_intensity CHECK (border_intensity BETWEEN 0 AND 1),
  CONSTRAINT chk_theme_section_spacing CHECK (section_spacing_px BETWEEN 16 AND 160)
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE background_settings (
  release_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  particle_count_desktop SMALLINT UNSIGNED NOT NULL DEFAULT 520,
  particle_count_mobile SMALLINT UNSIGNED NOT NULL DEFAULT 180,
  particle_speed_multiplier DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  connection_distance_multiplier DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  glow_intensity DECIMAL(3,2) NOT NULL DEFAULT 0.70,
  parallax_strength DECIMAL(3,2) NOT NULL DEFAULT 0.50,
  background_opacity DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  palette_key VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'chromatic-dimension',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  CONSTRAINT fk_background_settings_release FOREIGN KEY (release_id) REFERENCES content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_background_particle_desktop CHECK (particle_count_desktop BETWEEN 120 AND 520),
  CONSTRAINT chk_background_particle_mobile CHECK (particle_count_mobile BETWEEN 40 AND 180),
  CONSTRAINT chk_background_speed CHECK (particle_speed_multiplier BETWEEN 0.25 AND 2.00),
  CONSTRAINT chk_background_connection CHECK (connection_distance_multiplier BETWEEN 0.50 AND 1.50),
  CONSTRAINT chk_background_glow CHECK (glow_intensity BETWEEN 0 AND 1),
  CONSTRAINT chk_background_parallax CHECK (parallax_strength BETWEEN 0 AND 1),
  CONSTRAINT chk_background_opacity CHECK (background_opacity BETWEEN 0 AND 1),
  CONSTRAINT chk_background_palette CHECK (palette_key IN ('chromatic-dimension'))
) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
