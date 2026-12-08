CREATE TABLE public.projects (
  release_id UUID NOT NULL,
  id UUID NOT NULL,
  slug VARCHAR(100) COLLATE "C" NOT NULL,
  title VARCHAR(240) NOT NULL,
  category_label VARCHAR(160) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  problem_statement TEXT NOT NULL,
  context TEXT NOT NULL,
  status_label VARCHAR(80) NOT NULL DEFAULT '',
  github_url VARCHAR(2048),
  demo_url VARCHAR(2048),
  visual_key VARCHAR(60) COLLATE "C" NOT NULL DEFAULT 'default',
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  show_in_resume BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  CONSTRAINT uq_projects_slug UNIQUE (release_id, slug),
  CONSTRAINT fk_projects_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_projects_slug CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT chk_projects_title CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  CONSTRAINT chk_projects_github CHECK (
    github_url IS NULL OR github_url COLLATE "C" ~* '^https://[^[:space:]]+$'
  ),
  CONSTRAINT chk_projects_demo CHECK (
    demo_url IS NULL OR demo_url COLLATE "C" ~* '^https://[^[:space:]]+$'
  ),
  CONSTRAINT chk_projects_visual_key CHECK (visual_key ~ '^[a-z0-9-]{1,60}$'),
  CONSTRAINT chk_projects_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_projects_order ON public.projects (release_id, sort_order, id);
CREATE INDEX idx_projects_featured ON public.projects (release_id, is_featured, sort_order);

CREATE TRIGGER trg_projects_updated_at
BEFORE UPDATE ON public.projects
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.project_categories (
  release_id UUID NOT NULL,
  id UUID NOT NULL,
  slug VARCHAR(80) COLLATE "C" NOT NULL,
  label VARCHAR(120) NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  CONSTRAINT uq_project_categories_slug UNIQUE (release_id, slug),
  CONSTRAINT fk_project_categories_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_project_categories_slug CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT chk_project_categories_label CHECK (char_length(trim(label)) BETWEEN 1 AND 120),
  CONSTRAINT chk_project_categories_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_project_categories_order
  ON public.project_categories (release_id, sort_order, id);

CREATE TRIGGER trg_project_categories_updated_at
BEFORE UPDATE ON public.project_categories
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.project_category_assignments (
  release_id UUID NOT NULL,
  project_id UUID NOT NULL,
  category_id UUID NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, project_id, category_id),
  CONSTRAINT fk_project_category_assignments_project
    FOREIGN KEY (release_id, project_id)
    REFERENCES public.projects (release_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_project_category_assignments_category
    FOREIGN KEY (release_id, category_id)
    REFERENCES public.project_categories (release_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_project_category_assignments_category
  ON public.project_category_assignments (release_id, category_id, project_id);

CREATE TABLE public.technologies (
  release_id UUID NOT NULL,
  id UUID NOT NULL,
  name VARCHAR(100) COLLATE public.cms_unicode_ci NOT NULL,
  normalized_name VARCHAR(100) COLLATE public.cms_unicode_ci NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  CONSTRAINT uq_technologies_name UNIQUE (release_id, normalized_name),
  CONSTRAINT fk_technologies_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_technologies_name CHECK (char_length(trim(name)) BETWEEN 1 AND 100)
);

CREATE TABLE public.project_technologies (
  release_id UUID NOT NULL,
  project_id UUID NOT NULL,
  technology_id UUID NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, project_id, technology_id),
  CONSTRAINT fk_project_technologies_project
    FOREIGN KEY (release_id, project_id)
    REFERENCES public.projects (release_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_project_technologies_technology
    FOREIGN KEY (release_id, technology_id)
    REFERENCES public.technologies (release_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_project_technologies_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_project_technologies_order
  ON public.project_technologies (release_id, project_id, sort_order);

CREATE TABLE public.project_content_items (
  release_id UUID NOT NULL,
  project_id UUID NOT NULL,
  item_type VARCHAR(16) NOT NULL,
  sort_order INTEGER NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, project_id, item_type, sort_order),
  CONSTRAINT fk_project_content_items_project
    FOREIGN KEY (release_id, project_id)
    REFERENCES public.projects (release_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_project_content_items_type CHECK (item_type IN ('feature', 'contribution')),
  CONSTRAINT chk_project_content_items_sort_order CHECK (sort_order BETWEEN 0 AND 65535),
  CONSTRAINT chk_project_content_items_content CHECK (char_length(trim(content)) BETWEEN 1 AND 4000)
);

CREATE TRIGGER trg_project_content_items_updated_at
BEFORE UPDATE ON public.project_content_items
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.media_assets (
  release_id UUID NOT NULL,
  id UUID NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  draft_object_key VARCHAR(512) COLLATE "C" NOT NULL,
  published_object_key VARCHAR(512) COLLATE "C",
  mime_type VARCHAR(32) NOT NULL,
  byte_size BIGINT NOT NULL,
  width_px BIGINT,
  height_px BIGINT,
  checksum_sha256 CHAR(64) COLLATE "C",
  alt_text VARCHAR(500) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  CONSTRAINT uq_media_draft_key UNIQUE (release_id, draft_object_key),
  CONSTRAINT uq_media_published_key UNIQUE (release_id, published_object_key),
  CONSTRAINT fk_media_assets_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_media_mime_type CHECK (
    mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/avif')
  ),
  CONSTRAINT chk_media_object_keys_ascii CHECK (
    octet_length(draft_object_key) = char_length(draft_object_key)
    AND (
      published_object_key IS NULL
      OR octet_length(published_object_key) = char_length(published_object_key)
    )
  ),
  CONSTRAINT chk_media_size CHECK (byte_size BETWEEN 1 AND 10485760),
  CONSTRAINT chk_media_dimensions CHECK (
    (width_px IS NULL AND height_px IS NULL)
    OR (width_px BETWEEN 1 AND 4294967295 AND height_px BETWEEN 1 AND 4294967295)
  ),
  CONSTRAINT chk_media_checksum CHECK (
    checksum_sha256 IS NULL OR checksum_sha256 ~ '^[a-f0-9]{64}$'
  ),
  CONSTRAINT chk_media_alt_text CHECK (char_length(trim(alt_text)) BETWEEN 1 AND 500)
);

CREATE INDEX idx_media_release_created ON public.media_assets (release_id, created_at);

CREATE TRIGGER trg_media_assets_updated_at
BEFORE UPDATE ON public.media_assets
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.project_media (
  release_id UUID NOT NULL,
  project_id UUID NOT NULL,
  media_id UUID NOT NULL,
  caption VARCHAR(500) NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, project_id, media_id),
  CONSTRAINT fk_project_media_project FOREIGN KEY (release_id, project_id)
    REFERENCES public.projects (release_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_project_media_asset FOREIGN KEY (release_id, media_id)
    REFERENCES public.media_assets (release_id, id) ON DELETE RESTRICT,
  CONSTRAINT chk_project_media_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_project_media_order
  ON public.project_media (release_id, project_id, sort_order);

CREATE TABLE public.profile_media (
  release_id UUID NOT NULL,
  media_id UUID NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  CONSTRAINT uq_profile_media_release_asset UNIQUE (release_id, media_id),
  CONSTRAINT fk_profile_media_release FOREIGN KEY (release_id)
    REFERENCES public.profiles (release_id) ON DELETE CASCADE,
  CONSTRAINT fk_profile_media_asset FOREIGN KEY (release_id, media_id)
    REFERENCES public.media_assets (release_id, id) ON DELETE CASCADE
);

CREATE TABLE public.homepage_featured_projects (
  release_id UUID NOT NULL,
  project_id UUID NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, project_id),
  CONSTRAINT fk_homepage_featured_project FOREIGN KEY (release_id, project_id)
    REFERENCES public.projects (release_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_homepage_featured_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_homepage_featured_projects_order
  ON public.homepage_featured_projects (release_id, sort_order, project_id);
