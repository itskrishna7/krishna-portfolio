CREATE COLLATION public.cms_unicode_ci (
  provider = icu,
  locale = 'und-u-ks-level1',
  deterministic = false
);

CREATE FUNCTION public.cms_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF (to_jsonb(NEW) - 'updated_at') IS DISTINCT FROM
     (to_jsonb(OLD) - 'updated_at') THEN
    NEW.updated_at := statement_timestamp();
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TABLE public.roles (
  role_code VARCHAR(32) COLLATE "C" NOT NULL,
  role_name VARCHAR(80) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (role_code),
  CONSTRAINT chk_roles_code CHECK (
    octet_length(role_code) = char_length(role_code)
    AND role_code ~ '^[a-z][a-z0-9_]{1,31}$'
  )
);

INSERT INTO public.roles (role_code, role_name) VALUES
  ('owner', 'Owner'),
  ('administrator', 'Administrator'),
  ('editor', 'Editor'),
  ('publisher', 'Publisher');

CREATE TABLE public.admins (
  id UUID NOT NULL,
  email VARCHAR(254) COLLATE public.cms_unicode_ci NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active',
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ(3),
  last_login_at TIMESTAMPTZ(3),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT uq_admins_email UNIQUE (email),
  CONSTRAINT chk_admins_email CHECK (
    email COLLATE "C" ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  ),
  CONSTRAINT chk_admins_password_hash CHECK (char_length(password_hash) >= 20),
  CONSTRAINT chk_admins_status CHECK (status IN ('active', 'disabled')),
  CONSTRAINT chk_admins_failed_login_count CHECK (failed_login_count BETWEEN 0 AND 65535)
);

CREATE TRIGGER trg_admins_updated_at
BEFORE UPDATE ON public.admins
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

CREATE TABLE public.admin_roles (
  admin_id UUID NOT NULL,
  role_code VARCHAR(32) COLLATE "C" NOT NULL,
  assigned_by UUID,
  assigned_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (admin_id, role_code),
  CONSTRAINT fk_admin_roles_admin FOREIGN KEY (admin_id)
    REFERENCES public.admins (id) ON DELETE CASCADE,
  CONSTRAINT fk_admin_roles_role FOREIGN KEY (role_code)
    REFERENCES public.roles (role_code) ON DELETE RESTRICT,
  CONSTRAINT fk_admin_roles_assigner FOREIGN KEY (assigned_by)
    REFERENCES public.admins (id) ON DELETE SET NULL
);

CREATE INDEX idx_admin_roles_role ON public.admin_roles (role_code, admin_id);

CREATE TABLE public.admin_sessions (
  token_hash CHAR(64) COLLATE "C" NOT NULL,
  admin_id UUID NOT NULL,
  expires_at TIMESTAMPTZ(3) NOT NULL,
  last_seen_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  revoked_at TIMESTAMPTZ(3),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token_hash),
  CONSTRAINT fk_admin_sessions_admin FOREIGN KEY (admin_id)
    REFERENCES public.admins (id) ON DELETE CASCADE,
  CONSTRAINT chk_admin_sessions_token_hash CHECK (token_hash ~ '^[a-f0-9]{64}$')
);

CREATE INDEX idx_admin_sessions_admin_expiry ON public.admin_sessions (admin_id, expires_at);
CREATE INDEX idx_admin_sessions_expiry ON public.admin_sessions (expires_at);

CREATE TABLE public.content_releases (
  id UUID NOT NULL,
  label VARCHAR(120) NOT NULL,
  status VARCHAR(9) NOT NULL DEFAULT 'draft',
  parent_release_id UUID,
  schema_version INTEGER NOT NULL DEFAULT 1,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  published_at TIMESTAMPTZ(3),
  archived_at TIMESTAMPTZ(3),
  PRIMARY KEY (id),
  CONSTRAINT fk_content_releases_parent FOREIGN KEY (parent_release_id)
    REFERENCES public.content_releases (id) ON DELETE RESTRICT,
  CONSTRAINT fk_content_releases_creator FOREIGN KEY (created_by)
    REFERENCES public.admins (id) ON DELETE RESTRICT,
  CONSTRAINT chk_content_releases_status CHECK (status IN ('draft', 'published', 'archived')),
  CONSTRAINT chk_content_releases_label CHECK (char_length(trim(label)) BETWEEN 1 AND 120),
  CONSTRAINT chk_content_releases_version CHECK (schema_version BETWEEN 1 AND 65535),
  CONSTRAINT chk_content_releases_timestamps CHECK (
    (status = 'draft' AND published_at IS NULL AND archived_at IS NULL)
    OR (status = 'published' AND published_at IS NOT NULL AND archived_at IS NULL)
    OR (status = 'archived' AND published_at IS NOT NULL AND archived_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX uq_content_releases_active_slot
  ON public.content_releases (status)
  WHERE status IN ('draft', 'published');
CREATE INDEX idx_content_releases_status_created
  ON public.content_releases (status, created_at);
CREATE INDEX idx_content_releases_parent
  ON public.content_releases (parent_release_id);

CREATE TABLE public.site_publication (
  singleton_id SMALLINT NOT NULL DEFAULT 1,
  current_release_id UUID,
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (singleton_id),
  CONSTRAINT chk_site_publication_singleton CHECK (singleton_id = 1),
  CONSTRAINT fk_site_publication_release FOREIGN KEY (current_release_id)
    REFERENCES public.content_releases (id) ON DELETE RESTRICT
);

CREATE TRIGGER trg_site_publication_updated_at
BEFORE UPDATE ON public.site_publication
FOR EACH ROW EXECUTE FUNCTION public.cms_set_updated_at();

INSERT INTO public.site_publication (singleton_id, current_release_id) VALUES (1, NULL);

CREATE TABLE public.publication_history (
  id UUID NOT NULL,
  action VARCHAR(16) NOT NULL,
  previous_release_id UUID,
  target_release_id UUID NOT NULL,
  actor_admin_id UUID,
  note VARCHAR(500) NOT NULL DEFAULT '',
  idempotency_key VARCHAR(128) COLLATE "C",
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT uq_publication_history_idempotency UNIQUE (idempotency_key),
  CONSTRAINT fk_publication_history_previous FOREIGN KEY (previous_release_id)
    REFERENCES public.content_releases (id) ON DELETE RESTRICT,
  CONSTRAINT fk_publication_history_target FOREIGN KEY (target_release_id)
    REFERENCES public.content_releases (id) ON DELETE RESTRICT,
  CONSTRAINT fk_publication_history_actor FOREIGN KEY (actor_admin_id)
    REFERENCES public.admins (id) ON DELETE SET NULL,
  CONSTRAINT chk_publication_history_action CHECK (action IN ('publish', 'rollback')),
  CONSTRAINT chk_publication_history_idempotency_key CHECK (
    idempotency_key IS NULL OR octet_length(idempotency_key) = char_length(idempotency_key)
  ),
  CONSTRAINT chk_publication_history_distinct CHECK (
    previous_release_id IS NULL OR previous_release_id <> target_release_id
  )
);

CREATE INDEX idx_publication_history_created ON public.publication_history (created_at);
CREATE INDEX idx_publication_history_target
  ON public.publication_history (target_release_id, created_at);

CREATE TABLE public.admin_audit_log (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY,
  actor_admin_id UUID,
  action VARCHAR(80) COLLATE "C" NOT NULL,
  entity_type VARCHAR(80) COLLATE "C",
  entity_id VARCHAR(100) COLLATE "C",
  release_id UUID,
  request_id UUID,
  metadata JSONB,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT fk_admin_audit_actor FOREIGN KEY (actor_admin_id)
    REFERENCES public.admins (id) ON DELETE SET NULL,
  CONSTRAINT fk_admin_audit_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE SET NULL,
  CONSTRAINT chk_admin_audit_log_id CHECK (id > 0),
  CONSTRAINT chk_admin_audit_action_ascii CHECK (octet_length(action) = char_length(action)),
  CONSTRAINT chk_admin_audit_entity_type_ascii CHECK (
    entity_type IS NULL OR octet_length(entity_type) = char_length(entity_type)
  ),
  CONSTRAINT chk_admin_audit_entity_id_ascii CHECK (
    entity_id IS NULL OR octet_length(entity_id) = char_length(entity_id)
  )
);

CREATE INDEX idx_admin_audit_actor_time
  ON public.admin_audit_log (actor_admin_id, created_at);
CREATE INDEX idx_admin_audit_release_time
  ON public.admin_audit_log (release_id, created_at);
CREATE INDEX idx_admin_audit_action_time
  ON public.admin_audit_log (action, created_at);
