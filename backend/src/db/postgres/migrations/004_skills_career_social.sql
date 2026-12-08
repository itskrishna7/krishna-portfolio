CREATE TABLE public.skill_categories (
  release_id UUID NOT NULL,
  id UUID NOT NULL,
  slug VARCHAR(80) COLLATE "C" NOT NULL,
  name VARCHAR(120) NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  CONSTRAINT uq_skill_categories_slug UNIQUE (release_id, slug),
  CONSTRAINT fk_skill_categories_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_skill_categories_slug CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT chk_skill_categories_name CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  CONSTRAINT chk_skill_categories_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_skill_categories_order
  ON public.skill_categories (release_id, sort_order, id);

CREATE TRIGGER trg_skill_categories_updated_at
BEFORE UPDATE ON public.skill_categories
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.skills (
  release_id UUID NOT NULL,
  id UUID NOT NULL,
  category_id UUID NOT NULL,
  name VARCHAR(140) COLLATE public.cms_unicode_ci NOT NULL,
  description TEXT NOT NULL,
  status_label VARCHAR(80) NOT NULL DEFAULT '',
  proficiency SMALLINT,
  icon_text VARCHAR(32) NOT NULL DEFAULT '',
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  CONSTRAINT uq_skills_name UNIQUE (release_id, category_id, name),
  CONSTRAINT fk_skills_category FOREIGN KEY (release_id, category_id)
    REFERENCES public.skill_categories (release_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_skills_name CHECK (char_length(trim(name)) BETWEEN 1 AND 140),
  CONSTRAINT chk_skills_proficiency CHECK (proficiency IS NULL OR proficiency BETWEEN 0 AND 100),
  CONSTRAINT chk_skills_icon CHECK (char_length(icon_text) <= 32),
  CONSTRAINT chk_skills_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_skills_order ON public.skills (release_id, category_id, sort_order, id);

CREATE TRIGGER trg_skills_updated_at
BEFORE UPDATE ON public.skills
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.education_entries (
  release_id UUID NOT NULL,
  id UUID NOT NULL,
  institution VARCHAR(200) NOT NULL,
  degree VARCHAR(160) NOT NULL DEFAULT '',
  field_of_study VARCHAR(160) NOT NULL DEFAULT '',
  location VARCHAR(160) NOT NULL DEFAULT '',
  start_date DATE,
  end_date DATE,
  graduation_label VARCHAR(100) NOT NULL DEFAULT '',
  grade_label VARCHAR(80) NOT NULL DEFAULT '',
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  CONSTRAINT fk_education_entries_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_education_institution CHECK (char_length(trim(institution)) BETWEEN 1 AND 200),
  CONSTRAINT chk_education_dates CHECK (
    start_date IS NULL OR end_date IS NULL OR end_date >= start_date
  ),
  CONSTRAINT chk_education_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_education_entries_order
  ON public.education_entries (release_id, sort_order, id);

CREATE TRIGGER trg_education_entries_updated_at
BEFORE UPDATE ON public.education_entries
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.experience_entries (
  release_id UUID NOT NULL,
  id UUID NOT NULL,
  title VARCHAR(180) NOT NULL,
  organization VARCHAR(200) NOT NULL,
  location VARCHAR(160) NOT NULL DEFAULT '',
  start_date DATE,
  end_date DATE,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  CONSTRAINT fk_experience_entries_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_experience_title CHECK (char_length(trim(title)) BETWEEN 1 AND 180),
  CONSTRAINT chk_experience_organization CHECK (char_length(trim(organization)) BETWEEN 1 AND 200),
  CONSTRAINT chk_experience_dates CHECK (
    start_date IS NULL OR end_date IS NULL OR end_date >= start_date
  ),
  CONSTRAINT chk_experience_current_end CHECK (NOT is_current OR end_date IS NULL),
  CONSTRAINT chk_experience_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_experience_entries_order
  ON public.experience_entries (release_id, sort_order, id);

CREATE TRIGGER trg_experience_entries_updated_at
BEFORE UPDATE ON public.experience_entries
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.certifications (
  release_id UUID NOT NULL,
  id UUID NOT NULL,
  name VARCHAR(200) NOT NULL,
  issuer VARCHAR(200) NOT NULL,
  issue_date DATE,
  expiry_date DATE,
  credential_url VARCHAR(2048),
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  CONSTRAINT fk_certifications_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_certifications_name CHECK (char_length(trim(name)) BETWEEN 1 AND 200),
  CONSTRAINT chk_certifications_issuer CHECK (char_length(trim(issuer)) BETWEEN 1 AND 200),
  CONSTRAINT chk_certifications_dates CHECK (
    issue_date IS NULL OR expiry_date IS NULL OR expiry_date >= issue_date
  ),
  CONSTRAINT chk_certifications_url CHECK (
    credential_url IS NULL OR credential_url COLLATE "C" ~* '^https://[^[:space:]]+$'
  ),
  CONSTRAINT chk_certifications_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_certifications_order
  ON public.certifications (release_id, sort_order, id);

CREATE TRIGGER trg_certifications_updated_at
BEFORE UPDATE ON public.certifications
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.learning_milestones (
  release_id UUID NOT NULL,
  id UUID NOT NULL,
  label VARCHAR(120) NOT NULL DEFAULT '',
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  achieved_at DATE,
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  CONSTRAINT fk_learning_milestones_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_learning_milestones_title CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  CONSTRAINT chk_learning_milestones_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_learning_milestones_order
  ON public.learning_milestones (release_id, sort_order, id);

CREATE TRIGGER trg_learning_milestones_updated_at
BEFORE UPDATE ON public.learning_milestones
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.social_links (
  release_id UUID NOT NULL,
  id UUID NOT NULL,
  label VARCHAR(80) COLLATE public.cms_unicode_ci NOT NULL,
  url VARCHAR(2048) NOT NULL,
  accessible_label VARCHAR(160) NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, id),
  CONSTRAINT uq_social_links_label UNIQUE (release_id, label),
  CONSTRAINT fk_social_links_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_social_links_label CHECK (char_length(trim(label)) BETWEEN 1 AND 80),
  CONSTRAINT chk_social_links_url CHECK (url COLLATE "C" ~* '^https://[^[:space:]]+$'),
  CONSTRAINT chk_social_links_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_social_links_order ON public.social_links (release_id, sort_order, id);

CREATE TRIGGER trg_social_links_updated_at
BEFORE UPDATE ON public.social_links
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();
