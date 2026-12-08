CREATE TABLE public.content_revision_history (
  id UUID NOT NULL,
  release_id UUID NOT NULL,
  changed_by UUID NOT NULL,
  content_snapshot JSONB NOT NULL,
  checksum_sha256 CHAR(64) COLLATE "C" NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT fk_content_revision_release FOREIGN KEY (release_id)
    REFERENCES public.content_releases (id) ON DELETE CASCADE,
  CONSTRAINT fk_content_revision_actor FOREIGN KEY (changed_by)
    REFERENCES public.admins (id) ON DELETE RESTRICT,
  CONSTRAINT chk_content_revision_checksum CHECK (checksum_sha256 ~ '^[a-f0-9]{64}$')
);

CREATE INDEX idx_content_revision_release_time
  ON public.content_revision_history (release_id, created_at);
CREATE INDEX idx_content_revision_actor_time
  ON public.content_revision_history (changed_by, created_at);
