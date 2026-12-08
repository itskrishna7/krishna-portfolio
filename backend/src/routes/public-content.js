const express = require("express");
const { getPool } = require("../db/cms-store");
const { HttpError } = require("../utils/http-error");
const { loadReleaseContent } = require("../utils/release-content");

const router = express.Router();

router.get("/", async (_request, response, next) => {
  try {
    const pool = getPool();
    const [publicationRows] = await pool.execute(
      `SELECT publication.current_release_id
       FROM site_publication AS publication
       JOIN content_releases AS releaseRow
         ON releaseRow.id = publication.current_release_id
        AND releaseRow.status = 'published'
       WHERE publication.singleton_id = 1`
    );
    if (!publicationRows.length) {
      return next(new HttpError(404, "CONTENT_NOT_PUBLISHED", "Portfolio content has not been published."));
    }

    const content = await loadReleaseContent(pool, publicationRows[0].current_release_id);
    response.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    return response.status(200).json({ content });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
