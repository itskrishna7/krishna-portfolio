const crypto = require("node:crypto");
const express = require("express");
const { authenticate, requireRole } = require("../middleware/authenticate");
const { requireCsrf, requireTrustedOrigin } = require("../middleware/csrf");
const { getPool } = require("../db/cms-store");
const { HttpError } = require("../utils/http-error");
const { checksumContent } = require("../utils/content-checksum");
const {
  cloneReleaseContent,
  loadReleaseContent,
  replaceReleaseContent
} = require("../utils/release-content");
const { validateContentDocument } = require("../utils/content-validation");

const router = express.Router();
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const requireReleaseId = (value) => {
  if (!UUID_PATTERN.test(value)) {
    throw new HttpError(400, "INVALID_RELEASE_ID", "The release identifier is invalid.");
  }
};

const recordReleaseAudit = async (connection, adminId, releaseId, action) => {
  await connection.execute(
    `INSERT INTO admin_audit_log (actor_admin_id, action, entity_type, entity_id, release_id, request_id, metadata)
     VALUES (?, ?, 'content_release', ?, ?, ?, ?)`,
    [adminId, action, releaseId, releaseId, crypto.randomUUID(), JSON.stringify({ source: "cms_api" })]
  );
};

router.use(authenticate, requireRole("editor", "publisher"));

router.get("/", async (_request, response, next) => {
  try {
    const [releases] = await getPool().execute(
      `SELECT id, label, status, parent_release_id, schema_version, created_by, created_at, published_at, archived_at
       FROM content_releases
       ORDER BY CASE status WHEN 'draft' THEN 0 WHEN 'published' THEN 1 ELSE 2 END, created_at DESC`
    );
    return response.status(200).json({ releases });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/",
  requireTrustedOrigin,
  requireCsrf,
  requireRole("administrator", "editor", "publisher"),
  async (request, response, next) => {
  const label = typeof request.body?.label === "string" ? request.body.label.trim() : "";
  if (!label || label.length > 120) {
    return next(new HttpError(400, "INVALID_RELEASE_LABEL", "A release label of 1 to 120 characters is required."));
  }

  let connection;
  let transactionOpen = false;
  try {
    connection = await getPool().getConnection();
    await connection.beginTransaction();
    transactionOpen = true;
    const [existingDrafts] = await connection.execute(
      "SELECT id FROM content_releases WHERE status = 'draft' LIMIT 1 FOR UPDATE"
    );
    if (existingDrafts.length) {
      await connection.rollback();
      transactionOpen = false;
      return next(new HttpError(409, "DRAFT_ALREADY_EXISTS", "Finish or delete the current draft before creating another."));
      }

    const [publications] = await connection.execute(
      "SELECT current_release_id FROM site_publication WHERE singleton_id = 1 FOR UPDATE"
    );
    let parentReleaseId = null;
    if (publications[0]?.current_release_id) {
      const [parentRows] = await connection.execute(
        "SELECT status FROM content_releases WHERE id = ? FOR UPDATE",
        [publications[0].current_release_id]
      );
      if (parentRows[0]?.status === "published") {
        parentReleaseId = publications[0].current_release_id;
      }
    }
    const releaseId = crypto.randomUUID();
    await connection.execute(
      `INSERT INTO content_releases (id, label, status, parent_release_id, created_by)
       VALUES (?, ?, 'draft', ?, ?)`,
      [releaseId, label, parentReleaseId, request.admin.id]
    );
    if (parentReleaseId) {
      await cloneReleaseContent(connection, parentReleaseId, releaseId);
    } else {
      await connection.execute("INSERT INTO theme_settings (release_id) VALUES (?)", [releaseId]);
      await connection.execute("INSERT INTO background_settings (release_id) VALUES (?)", [releaseId]);
    }
    await recordReleaseAudit(connection, request.admin.id, releaseId, "cms.release_created");
    await connection.commit();
    transactionOpen = false;
    return response.status(201).json({
      release: { id: releaseId, label, status: "draft", parentReleaseId }
    });
  } catch (error) {
    if (connection && transactionOpen) {
      try {
        await connection.rollback();
      } catch {
        console.error("Release creation rollback failed.");
      }
    }
    if (error.code === "ER_DUP_ENTRY") {
      return next(new HttpError(409, "DRAFT_ALREADY_EXISTS", "Finish or delete the current draft before creating another."));
    }
    return next(error);
  } finally {
    connection?.release();
  }
});

router.get("/:releaseId/content", async (request, response, next) => {
  try {
    requireReleaseId(request.params.releaseId);
    const [releases] = await getPool().execute(
      "SELECT id, label, status, parent_release_id, schema_version, created_at, published_at, archived_at FROM content_releases WHERE id = ?",
      [request.params.releaseId]
    );
    if (!releases.length) {
      return next(new HttpError(404, "RELEASE_NOT_FOUND", "The requested release was not found."));
    }
    const content = await loadReleaseContent(getPool(), request.params.releaseId);
    return response.status(200).json({ release: releases[0], content });
  } catch (error) {
    return next(error);
  }
});

router.get("/:releaseId/preview-content", async (request, response, next) => {
  try {
    requireReleaseId(request.params.releaseId);
    const [releases] = await getPool().execute(
      "SELECT status FROM content_releases WHERE id = ?",
      [request.params.releaseId]
    );
    if (!releases.length) {
      return next(new HttpError(404, "RELEASE_NOT_FOUND", "The requested release was not found."));
    }
    if (releases[0].status !== "draft") {
      return next(new HttpError(409, "DRAFT_PREVIEW_REQUIRED", "Only draft releases can be previewed."));
    }

    const content = await loadReleaseContent(getPool(), request.params.releaseId);
    return response.status(200).json({ content });
  } catch (error) {
    return next(error);
  }
});

router.get("/:releaseId/revisions", async (request, response, next) => {
  try {
    requireReleaseId(request.params.releaseId);
    const [releases] = await getPool().execute(
      "SELECT id FROM content_releases WHERE id = ?",
      [request.params.releaseId]
    );
    if (!releases.length) {
      return next(new HttpError(404, "RELEASE_NOT_FOUND", "The requested release was not found."));
    }
    const [revisions] = await getPool().execute(
      `SELECT id, changed_by, checksum_sha256, created_at
       FROM content_revision_history
       WHERE release_id = ?
       ORDER BY created_at DESC, id DESC`,
      [request.params.releaseId]
    );
    return response.status(200).json({ revisions });
  } catch (error) {
    return next(error);
  }
});

router.delete(
  "/:releaseId",
  requireTrustedOrigin,
  requireCsrf,
  requireRole("administrator", "editor"),
  async (request, response, next) => {
    let connection;
    let transactionOpen = false;
    try {
      requireReleaseId(request.params.releaseId);
      connection = await getPool().getConnection();
      await connection.beginTransaction();
      transactionOpen = true;
      const [releaseRows] = await connection.execute(
        "SELECT id, status FROM content_releases WHERE id = ? FOR UPDATE",
        [request.params.releaseId]
      );
      if (!releaseRows.length) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(404, "RELEASE_NOT_FOUND", "The requested release was not found."));
      }
      if (releaseRows[0].status !== "draft") {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(409, "RELEASE_IMMUTABLE", "Only a draft release can be deleted."));
      }
      await recordReleaseAudit(connection, request.admin.id, request.params.releaseId, "cms.release_deleted");
      await connection.execute(
        "DELETE FROM content_releases WHERE id = ? AND status = 'draft'",
        [request.params.releaseId]
      );
      await connection.commit();
      transactionOpen = false;
      return response.status(204).end();
    } catch (error) {
      if (connection && transactionOpen) {
        try {
          await connection.rollback();
        } catch {
          console.error("Draft deletion rollback failed.");
        }
      }
      return next(error);
    } finally {
      connection?.release();
    }
  }
);

router.put(
  "/:releaseId/content",
  requireTrustedOrigin,
  requireCsrf,
  requireRole("administrator", "editor"),
  async (request, response, next) => {
    let content;
    try {
      requireReleaseId(request.params.releaseId);
      content = validateContentDocument(request.body?.content);
    } catch (error) {
      return next(error);
    }

    let connection;
    let transactionOpen = false;
    try {
      connection = await getPool().getConnection();
      await connection.beginTransaction();
      transactionOpen = true;
      const [releaseRows] = await connection.execute(
        "SELECT id, status FROM content_releases WHERE id = ? FOR UPDATE",
        [request.params.releaseId]
      );
      if (!releaseRows.length) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(404, "RELEASE_NOT_FOUND", "The requested release was not found."));
      }
      if (releaseRows[0].status !== "draft") {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(409, "RELEASE_IMMUTABLE", "Only draft release content can be changed."));
      }

      const previousContent = await loadReleaseContent(connection, request.params.releaseId);
      await connection.execute(
        `INSERT INTO content_revision_history
         (id, release_id, changed_by, content_snapshot, checksum_sha256)
         VALUES (?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          request.params.releaseId,
          request.admin.id,
          JSON.stringify(previousContent),
          checksumContent(previousContent)
        ]
      );
      await replaceReleaseContent(connection, request.params.releaseId, content);
      await recordReleaseAudit(connection, request.admin.id, request.params.releaseId, "cms.release_content_updated");
      await connection.commit();
      transactionOpen = false;
      return response.status(200).json({ saved: true });
    } catch (error) {
      if (connection && transactionOpen) {
        try {
          await connection.rollback();
        } catch {
          console.error("Release content update rollback failed.");
        }
      }
      if (["ER_DUP_ENTRY"].includes(error.code)) {
        return next(new HttpError(409, "CONTENT_CONFLICT", "The content contains a duplicate identifier, slug, or value."));
      }
      if ([
        "ER_NO_REFERENCED_ROW_2",
        "ER_CHECK_CONSTRAINT_VIOLATED",
        "ER_DATA_TOO_LONG",
        "ER_BAD_NULL_ERROR",
        "ER_TRUNCATED_WRONG_VALUE",
        "ER_WARN_DATA_OUT_OF_RANGE"
      ].includes(error.code)) {
        return next(new HttpError(400, "INVALID_CONTENT_RELATION", "The content contains an invalid value or relationship."));
      }
      return next(error);
    } finally {
      connection?.release();
    }
  }
);

router.post(
  "/:releaseId/revisions/:revisionId/restore",
  requireTrustedOrigin,
  requireCsrf,
  requireRole("administrator", "editor"),
  async (request, response, next) => {
    let connection;
    let transactionOpen = false;
    try {
      requireReleaseId(request.params.releaseId);
      requireReleaseId(request.params.revisionId);
      connection = await getPool().getConnection();
      await connection.beginTransaction();
      transactionOpen = true;
      const [releaseRows] = await connection.execute(
        "SELECT id, status FROM content_releases WHERE id = ? FOR UPDATE",
        [request.params.releaseId]
      );
      if (!releaseRows.length) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(404, "RELEASE_NOT_FOUND", "The requested release was not found."));
      }
      if (releaseRows[0].status !== "draft") {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(409, "RELEASE_IMMUTABLE", "Revision restore is only allowed on a draft."));
      }
      const [revisionRows] = await connection.execute(
        `SELECT content_snapshot, checksum_sha256
         FROM content_revision_history
         WHERE id = ? AND release_id = ?`,
        [request.params.revisionId, request.params.releaseId]
      );
      if (!revisionRows.length) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(404, "REVISION_NOT_FOUND", "The requested revision was not found."));
      }
      const savedContent = typeof revisionRows[0].content_snapshot === "string"
        ? JSON.parse(revisionRows[0].content_snapshot)
        : revisionRows[0].content_snapshot;
      if (checksumContent(savedContent) !== revisionRows[0].checksum_sha256) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(409, "REVISION_CHECKSUM_MISMATCH", "This saved revision failed its integrity check."));
      }
      const restoredContent = validateContentDocument(savedContent);
      const currentContent = await loadReleaseContent(connection, request.params.releaseId);
      await connection.execute(
        `INSERT INTO content_revision_history
         (id, release_id, changed_by, content_snapshot, checksum_sha256)
         VALUES (?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          request.params.releaseId,
          request.admin.id,
          JSON.stringify(currentContent),
          checksumContent(currentContent)
        ]
      );
      await replaceReleaseContent(connection, request.params.releaseId, restoredContent);
      await recordReleaseAudit(connection, request.admin.id, request.params.releaseId, "cms.release_revision_restored");
      await connection.commit();
      transactionOpen = false;
      return response.status(200).json({ restored: true });
    } catch (error) {
      if (connection && transactionOpen) {
        try {
          await connection.rollback();
        } catch {
          console.error("Revision restore rollback failed.");
        }
      }
      return next(error);
    } finally {
      connection?.release();
    }
  }
);

router.post(
  "/:releaseId/publish",
  requireTrustedOrigin,
  requireCsrf,
  requireRole("administrator", "publisher"),
  async (request, response, next) => {
    let connection;
    let transactionOpen = false;
    try {
      requireReleaseId(request.params.releaseId);
      connection = await getPool().getConnection();
      await connection.beginTransaction();
      transactionOpen = true;

      const [releaseRows] = await connection.execute(
        "SELECT id, status FROM content_releases WHERE id = ? FOR UPDATE",
        [request.params.releaseId]
      );
      if (!releaseRows.length) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(404, "RELEASE_NOT_FOUND", "The requested release was not found."));
      }
      if (releaseRows[0].status !== "draft") {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(409, "RELEASE_NOT_DRAFT", "Only a draft release can be published."));
      }

      const [requiredRows] = await connection.execute(
        `SELECT
           EXISTS(SELECT 1 FROM profiles WHERE release_id = ?) AS has_profile,
           EXISTS(SELECT 1 FROM homepage_content WHERE release_id = ?) AS has_homepage,
           EXISTS(SELECT 1 FROM theme_settings WHERE release_id = ?) AS has_theme,
           EXISTS(SELECT 1 FROM background_settings WHERE release_id = ?) AS has_background`,
        Array(4).fill(request.params.releaseId)
      );
      const missing = Object.entries({
        profile: requiredRows[0].has_profile,
        homepage: requiredRows[0].has_homepage,
        theme: requiredRows[0].has_theme,
        background: requiredRows[0].has_background
      }).filter(([, present]) => !present).map(([name]) => name);
      if (missing.length) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(
          422,
          "RELEASE_INCOMPLETE",
          `Complete the required release content before publishing: ${missing.join(", ")}.`
        ));
      }

      const [unpublishedMedia] = await connection.execute(
        "SELECT COUNT(*) AS count FROM media_assets WHERE release_id = ? AND published_object_key IS NULL",
        [request.params.releaseId]
      );
      if (Number(unpublishedMedia[0].count) > 0) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(
          422,
          "MEDIA_NOT_PUBLISHED",
          "This release contains media that has not been copied to public storage."
        ));
      }

      const [publicationRows] = await connection.execute(
        `SELECT current_release_id FROM site_publication WHERE singleton_id = 1 FOR UPDATE`
      );
      if (!publicationRows.length) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(503, "PUBLICATION_CONFIGURATION_MISSING", "The publication pointer is unavailable."));
      }
      const previousReleaseId = publicationRows[0]?.current_release_id || null;
      if (previousReleaseId === request.params.releaseId) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(409, "RELEASE_ALREADY_CURRENT", "This release is already published."));
      }
      if (previousReleaseId) {
        const [currentRows] = await connection.execute(
          "SELECT status FROM content_releases WHERE id = ? FOR UPDATE",
          [previousReleaseId]
        );
        if (currentRows[0]?.status !== "published") {
          await connection.rollback();
          transactionOpen = false;
          return next(new HttpError(409, "PUBLICATION_STATE_INVALID", "The current publication is not in a valid state."));
        }
        const [archiveResult] = await connection.execute(
          `UPDATE content_releases
           SET status = 'archived', archived_at = CURRENT_TIMESTAMP(3)
           WHERE id = ? AND status = 'published'`,
          [previousReleaseId]
        );
        if (archiveResult.affectedRows !== 1) {
          await connection.rollback();
          transactionOpen = false;
          return next(new HttpError(409, "PUBLICATION_STATE_INVALID", "The current publication changed during publishing."));
        }
      }
      await connection.execute(
        `UPDATE content_releases
         SET status = 'published', published_at = CURRENT_TIMESTAMP(3), archived_at = NULL
         WHERE id = ? AND status = 'draft'`,
        [request.params.releaseId]
      );
      await connection.execute(
        "UPDATE site_publication SET current_release_id = ? WHERE singleton_id = 1",
        [request.params.releaseId]
      );
      await connection.execute(
        `INSERT INTO publication_history
         (id, action, previous_release_id, target_release_id, actor_admin_id, note)
         VALUES (?, 'publish', ?, ?, ?, ?)`,
        [crypto.randomUUID(), previousReleaseId, request.params.releaseId, request.admin.id, ""]
      );
      await recordReleaseAudit(connection, request.admin.id, request.params.releaseId, "cms.release_published");
      await connection.commit();
      transactionOpen = false;
      return response.status(200).json({
        publication: { currentReleaseId: request.params.releaseId, previousReleaseId }
      });
    } catch (error) {
      if (connection && transactionOpen) {
        try {
          await connection.rollback();
        } catch {
          console.error("Release publishing rollback failed.");
        }
      }
      return next(error);
    } finally {
      connection?.release();
    }
  }
);

router.post(
  "/rollback/:targetReleaseId",
  requireTrustedOrigin,
  requireCsrf,
  requireRole("administrator", "publisher"),
  async (request, response, next) => {
    let connection;
    let transactionOpen = false;
    try {
      requireReleaseId(request.params.targetReleaseId);
      const note = typeof request.body?.note === "string" ? request.body.note.trim() : "";
      if (note.length > 500) {
        return next(new HttpError(400, "INVALID_ROLLBACK_NOTE", "Rollback notes must not exceed 500 characters."));
      }

      connection = await getPool().getConnection();
      await connection.beginTransaction();
      transactionOpen = true;
      const [publicationRows] = await connection.execute(
        "SELECT current_release_id FROM site_publication WHERE singleton_id = 1 FOR UPDATE"
      );
      if (!publicationRows.length) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(503, "PUBLICATION_CONFIGURATION_MISSING", "The publication pointer is unavailable."));
      }
      const previousReleaseId = publicationRows[0]?.current_release_id || null;
      if (!previousReleaseId) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(409, "NO_CURRENT_PUBLICATION", "There is no current publication to roll back."));
      }
      const [currentRows] = await connection.execute(
        "SELECT status FROM content_releases WHERE id = ? FOR UPDATE",
        [previousReleaseId]
      );
      if (currentRows[0]?.status !== "published") {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(409, "PUBLICATION_STATE_INVALID", "The current publication is not in a valid state."));
      }
      if (previousReleaseId === request.params.targetReleaseId) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(409, "RELEASE_ALREADY_CURRENT", "This release is already published."));
      }
      const [targetRows] = await connection.execute(
        "SELECT id, status FROM content_releases WHERE id = ? FOR UPDATE",
        [request.params.targetReleaseId]
      );
      if (!targetRows.length) {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(404, "RELEASE_NOT_FOUND", "The requested release was not found."));
      }
      if (targetRows[0].status !== "archived") {
        await connection.rollback();
        transactionOpen = false;
        return next(new HttpError(409, "ROLLBACK_TARGET_NOT_ARCHIVED", "Rollback targets must be archived releases."));
      }

      await connection.execute(
        `UPDATE content_releases
         SET status = 'archived', archived_at = CURRENT_TIMESTAMP(3)
         WHERE id = ? AND status = 'published'`,
        [previousReleaseId]
      );
      await connection.execute(
        `UPDATE content_releases
         SET status = 'published', archived_at = NULL
         WHERE id = ? AND status = 'archived'`,
        [request.params.targetReleaseId]
      );
      await connection.execute(
        "UPDATE site_publication SET current_release_id = ? WHERE singleton_id = 1",
        [request.params.targetReleaseId]
      );
      await connection.execute(
        `INSERT INTO publication_history
         (id, action, previous_release_id, target_release_id, actor_admin_id, note)
         VALUES (?, 'rollback', ?, ?, ?, ?)`,
        [crypto.randomUUID(), previousReleaseId, request.params.targetReleaseId, request.admin.id, note]
      );
      await recordReleaseAudit(connection, request.admin.id, request.params.targetReleaseId, "cms.release_rolled_back");
      await connection.commit();
      transactionOpen = false;
      return response.status(200).json({
        publication: { currentReleaseId: request.params.targetReleaseId, previousReleaseId }
      });
    } catch (error) {
      if (connection && transactionOpen) {
        try {
          await connection.rollback();
        } catch {
          console.error("Release rollback transaction failed.");
        }
      }
      return next(error);
    } finally {
      connection?.release();
    }
  }
);

module.exports = router;
