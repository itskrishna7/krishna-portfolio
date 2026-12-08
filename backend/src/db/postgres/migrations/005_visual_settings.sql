CREATE TABLE public.theme_settings (
  release_id UUID NOT NULL,
  primary_background_color CHAR(7) COLLATE "C" NOT NULL DEFAULT '#35151F',
  secondary_background_color CHAR(7) COLLATE "C" NOT NULL DEFAULT '#142238',
  primary_text_color CHAR(7) COLLATE "C" NOT NULL DEFAULT '#F4EDE4',
  secondary_text_color CHAR(7) COLLATE "C" NOT NULL DEFAULT '#B8B5B0',
  muted_text_color CHAR(7) COLLATE "C" NOT NULL DEFAULT '#898780',
  accent_color CHAR(7) COLLATE "C" NOT NULL DEFAULT '#D9B77E',
  highlight_color CHAR(7) COLLATE "C" NOT NULL DEFAULT '#50D6E8',
  border_color CHAR(7) COLLATE "C" NOT NULL DEFAULT '#C77B52',
  card_background_color CHAR(7) COLLATE "C" NOT NULL DEFAULT '#102F32',
  button_background_color CHAR(7) COLLATE "C" NOT NULL DEFAULT '#572532',
  heading_font VARCHAR(32) NOT NULL DEFAULT 'Space Grotesk',
  body_font VARCHAR(32) NOT NULL DEFAULT 'Inter',
  accent_font VARCHAR(32) NOT NULL DEFAULT 'JetBrains Mono',
  card_radius_px NUMERIC(4,1) NOT NULL DEFAULT 20.0,
  border_intensity NUMERIC(3,2) NOT NULL DEFAULT 0.25,
  card_surface VARCHAR(16) NOT NULL DEFAULT 'translucent',
  section_spacing_px INTEGER NOT NULL DEFAULT 64,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  CONSTRAINT fk_theme_settings_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_theme_heading_font CHECK (
    heading_font IN ('Space Grotesk', 'Inter', 'JetBrains Mono')
  ),
  CONSTRAINT chk_theme_body_font CHECK (
    body_font IN ('Space Grotesk', 'Inter', 'JetBrains Mono')
  ),
  CONSTRAINT chk_theme_accent_font CHECK (
    accent_font IN ('Space Grotesk', 'Inter', 'JetBrains Mono')
  ),
  CONSTRAINT chk_theme_card_surface CHECK (card_surface IN ('solid', 'translucent')),
  CONSTRAINT chk_theme_colors CHECK (
    primary_background_color ~ '^#[0-9A-Fa-f]{6}$'
    AND secondary_background_color ~ '^#[0-9A-Fa-f]{6}$'
    AND primary_text_color ~ '^#[0-9A-Fa-f]{6}$'
    AND secondary_text_color ~ '^#[0-9A-Fa-f]{6}$'
    AND muted_text_color ~ '^#[0-9A-Fa-f]{6}$'
    AND accent_color ~ '^#[0-9A-Fa-f]{6}$'
    AND highlight_color ~ '^#[0-9A-Fa-f]{6}$'
    AND border_color ~ '^#[0-9A-Fa-f]{6}$'
    AND card_background_color ~ '^#[0-9A-Fa-f]{6}$'
    AND button_background_color ~ '^#[0-9A-Fa-f]{6}$'
  ),
  CONSTRAINT chk_theme_card_radius CHECK (card_radius_px BETWEEN 0 AND 40),
  CONSTRAINT chk_theme_border_intensity CHECK (border_intensity BETWEEN 0 AND 1),
  CONSTRAINT chk_theme_section_spacing CHECK (section_spacing_px BETWEEN 16 AND 160)
);

CREATE TRIGGER trg_theme_settings_updated_at
BEFORE UPDATE ON public.theme_settings
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.background_settings (
  release_id UUID NOT NULL,
  particle_count_desktop INTEGER NOT NULL DEFAULT 520,
  particle_count_mobile INTEGER NOT NULL DEFAULT 180,
  particle_speed_multiplier NUMERIC(3,2) NOT NULL DEFAULT 1.00,
  connection_distance_multiplier NUMERIC(3,2) NOT NULL DEFAULT 1.00,
  glow_intensity NUMERIC(3,2) NOT NULL DEFAULT 0.70,
  parallax_strength NUMERIC(3,2) NOT NULL DEFAULT 0.50,
  background_opacity NUMERIC(3,2) NOT NULL DEFAULT 1.00,
  palette_key VARCHAR(40) COLLATE "C" NOT NULL DEFAULT 'chromatic-dimension',
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  CONSTRAINT fk_background_settings_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_background_particle_desktop CHECK (particle_count_desktop BETWEEN 120 AND 520),
  CONSTRAINT chk_background_particle_mobile CHECK (particle_count_mobile BETWEEN 40 AND 180),
  CONSTRAINT chk_background_speed CHECK (particle_speed_multiplier BETWEEN 0.25 AND 2.00),
  CONSTRAINT chk_background_connection CHECK (connection_distance_multiplier BETWEEN 0.50 AND 1.50),
  CONSTRAINT chk_background_glow CHECK (glow_intensity BETWEEN 0 AND 1),
  CONSTRAINT chk_background_parallax CHECK (parallax_strength BETWEEN 0 AND 1),
  CONSTRAINT chk_background_opacity CHECK (background_opacity BETWEEN 0 AND 1),
  CONSTRAINT chk_background_palette CHECK (palette_key IN ('chromatic-dimension'))
);

CREATE TRIGGER trg_background_settings_updated_at
BEFORE UPDATE ON public.background_settings
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();
