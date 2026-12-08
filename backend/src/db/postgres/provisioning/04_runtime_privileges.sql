-- Run as portfolio_migrator after all six schema migrations.
-- Runtime privileges are scoped to operations used by the current CMS.
BEGIN;

REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public
  FROM PUBLIC, portfolio_app;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public
  FROM PUBLIC, portfolio_app;
REVOKE ALL PRIVILEGES ON TABLE public.cms_schema_migrations
  FROM PUBLIC, portfolio_app;

ALTER DEFAULT PRIVILEGES FOR ROLE portfolio_migrator IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, portfolio_app;
ALTER DEFAULT PRIVILEGES FOR ROLE portfolio_migrator IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC, portfolio_app;
ALTER DEFAULT PRIVILEGES FOR ROLE portfolio_migrator IN SCHEMA public
  GRANT USAGE ON SEQUENCES TO portfolio_app;

-- Authentication and one-time owner bootstrap.
GRANT SELECT ON TABLE public.roles TO portfolio_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.admins TO portfolio_app;
GRANT SELECT, INSERT ON TABLE public.admin_roles TO portfolio_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.admin_sessions TO portfolio_app;

-- Mutable release state and the publication pointer.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.content_releases TO portfolio_app;
GRANT SELECT, UPDATE ON TABLE public.site_publication TO portfolio_app;

-- Release content is replaced atomically by DELETE plus INSERT; it is not updated in place.
GRANT SELECT, INSERT, DELETE ON TABLE public.profiles TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.homepage_content TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.resume_content TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.sections TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.projects TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.project_categories TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.project_category_assignments TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.technologies TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.project_technologies TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.project_content_items TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.homepage_featured_projects TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.skill_categories TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.skills TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.education_entries TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.experience_entries TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.certifications TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.learning_milestones TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.social_links TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.theme_settings TO portfolio_app;
GRANT SELECT, INSERT, DELETE ON TABLE public.background_settings TO portfolio_app;

-- Media publishing currently checks these rows but has no media management route.
GRANT SELECT ON TABLE public.media_assets TO portfolio_app;

-- Audit and history are append-only for the runtime role.
GRANT INSERT ON TABLE public.admin_audit_log TO portfolio_app;
GRANT INSERT ON TABLE public.publication_history TO portfolio_app;
GRANT SELECT, INSERT ON TABLE public.content_revision_history TO portfolio_app;

-- The audit-log identity needs nextval(), but runtime does not need sequence mutation.
GRANT USAGE ON SEQUENCE public.admin_audit_log_id_seq TO portfolio_app;

COMMIT;
