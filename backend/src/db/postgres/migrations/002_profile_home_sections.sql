CREATE TABLE public.profiles (
  release_id UUID NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  professional_title VARCHAR(200) NOT NULL DEFAULT '',
  email VARCHAR(254) COLLATE public.cms_unicode_ci,
  phone VARCHAR(50),
  location VARCHAR(160) NOT NULL DEFAULT '',
  biography TEXT NOT NULL,
  about_interest TEXT NOT NULL,
  project_experience TEXT NOT NULL,
  learning_approach TEXT NOT NULL,
  resume_url VARCHAR(2048),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  CONSTRAINT fk_profiles_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_profiles_name CHECK (char_length(trim(full_name)) BETWEEN 1 AND 160),
  CONSTRAINT chk_profiles_email CHECK (
    email IS NULL OR email COLLATE "C" ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  ),
  CONSTRAINT chk_profiles_resume CHECK (
    resume_url IS NULL OR resume_url COLLATE "C" ~* '^https://[^[:space:]]+$'
  )
);

CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.homepage_content (
  release_id UUID NOT NULL,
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
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  CONSTRAINT fk_homepage_content_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_homepage_hero_title CHECK (char_length(trim(hero_title)) BETWEEN 1 AND 240)
);

CREATE TRIGGER trg_homepage_content_updated_at
BEFORE UPDATE ON public.homepage_content
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.resume_content (
  release_id UUID NOT NULL,
  summary TEXT NOT NULL,
  show_contact BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id),
  CONSTRAINT fk_resume_content_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE
);

CREATE TRIGGER trg_resume_content_updated_at
BEFORE UPDATE ON public.resume_content
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.sections (
  release_id UUID NOT NULL,
  section_key VARCHAR(64) COLLATE "C" NOT NULL,
  label VARCHAR(120) NOT NULL DEFAULT '',
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (release_id, section_key),
  CONSTRAINT fk_sections_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT chk_sections_key CHECK (
    section_key IN ('home', 'about', 'skills', 'projects', 'education', 'contact',
                    'experience', 'resume', 'certifications')
  ),
  CONSTRAINT chk_sections_key_ascii CHECK (octet_length(section_key) = char_length(section_key)),
  CONSTRAINT chk_sections_label CHECK (char_length(label) <= 120),
  CONSTRAINT chk_sections_sort_order CHECK (sort_order BETWEEN 0 AND 65535)
);

CREATE INDEX idx_sections_order ON public.sections (release_id, sort_order, section_key);

CREATE TRIGGER trg_sections_updated_at
BEFORE UPDATE ON public.sections
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();
