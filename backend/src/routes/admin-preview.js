const fs = require("node:fs/promises");
const path = require("node:path");
const express = require("express");
const { authenticate, requireRole } = require("../middleware/authenticate");
const { getPool } = require("../db/cms-store");
const { HttpError } = require("../utils/http-error");

const router = express.Router();
const projectRoot = path.resolve(__dirname, "../../..");
const previewShellPath = path.resolve(__dirname, "../../admin-ui/preview.html");
const pages = new Map([
  ["index.html", "index.html"],
  ["about.html", "about.html"],
  ["skills.html", "skills.html"],
  ["projects.html", "projects.html"],
  ["education.html", "education.html"],
  ["contact.html", "contact.html"],
  ["resume.html", "resume.html"]
]);
const rootAssets = new Set([
  "style.css",
  "script.js",
  "spatial-scene.js",
  "portfolio-content.js",
  "profile-photo.webp",
  "hero-atmosphere.webp"
]);
const internalPages = new Map([
  ["", "index.html"],
  ["about", "about.html"],
  ["skills", "skills.html"],
  ["projects", "projects.html"],
  ["education", "education.html"],
  ["contact", "contact.html"],
  ["resume", "resume.html"]
]);
const imageExtensionPattern = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i;

router.use((_request, response, next) => {
  response.set({
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow"
  });
  next();
});

const requireDraftRelease = async (request, _response, next) => {
  try {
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
    next();
  } catch (error) {
    next(error);
  }
};

const mapInternalLinks = (html, releaseId) => {
  const previewBase = `/admin/preview/${releaseId}/site`;
  return html.replace(/(\bhref\s*=\s*)(["'])\/([^"']*)\2/gi, (match, prefix, quote, target) => {
    const queryOrHash = target.search(/[?#]/);
    const routePath = (queryOrHash < 0 ? target : target.slice(0, queryOrHash)).replace(/\/+$/, "");
    const page = internalPages.get(routePath);
    if (!page) return match;
    const suffix = queryOrHash < 0 ? "" : target.slice(queryOrHash);
    return `${prefix}${quote}${previewBase}/${page}${suffix}${quote}`;
  });
};

const resolvePublicAsset = (relativePath) => {
  if (
    !relativePath ||
    relativePath.includes("\\") ||
    relativePath.includes("\0") ||
    relativePath.split("/").some((segment) => segment === "." || segment === "..")
  ) return null;

  const segments = relativePath.split("/");
  const isProjectImage = segments[0] === "project-images" &&
    segments.length > 1 &&
    segments.slice(1).every((segment) => segment && segment !== "." && segment !== "..") &&
    imageExtensionPattern.test(segments.at(-1));
  if (!isProjectImage && (segments.length !== 1 || !rootAssets.has(relativePath))) return null;

  const resolvedPath = path.resolve(projectRoot, relativePath);
  return resolvedPath.startsWith(`${projectRoot}${path.sep}`) ? resolvedPath : null;
};

router.get(
  "/:releaseId",
  authenticate,
  requireRole("editor", "publisher"),
  requireDraftRelease,
  (_request, response, next) => {
    response.sendFile(previewShellPath, (error) => {
      if (error) next(error);
    });
  }
);

router.use(
  "/:releaseId/site",
  authenticate,
  requireRole("editor", "publisher"),
  requireDraftRelease,
  async (request, response, next) => {
    if (request.method !== "GET") {
      return next(new HttpError(405, "METHOD_NOT_ALLOWED", "Preview assets are read-only."));
    }

    let relativePath;
    try {
      relativePath = decodeURIComponent(request.path.replace(/^\/+/, "")) || "index.html";
    } catch {
      return next(new HttpError(400, "INVALID_PREVIEW_PATH", "The preview path is invalid."));
    }

    if (relativePath === "portfolio-api-config.js") {
      const apiPath = `/api/v1/admin/releases/${request.params.releaseId}/preview-content`;
      response.type("application/javascript");
      return response.send([
        'window.PORTFOLIO_CMS_API_ORIGIN = "";',
        `window.PORTFOLIO_CMS_PREVIEW_API_PATH = ${JSON.stringify(apiPath)};`,
        "window.PORTFOLIO_PREVIEW_MODE = true;"
      ].join("\n"));
    }

    const page = pages.get(relativePath);
    if (page) {
      try {
        const html = await fs.readFile(path.join(projectRoot, page), "utf8");
        return response.type("html").send(mapInternalLinks(html, request.params.releaseId));
      } catch (error) {
        return next(error);
      }
    }

    const assetPath = resolvePublicAsset(relativePath);
    if (!assetPath) {
      return next(new HttpError(404, "PREVIEW_ASSET_NOT_FOUND", "The requested preview asset was not found."));
    }
    return response.sendFile(assetPath, (error) => {
      if (error) next(error);
    });
  }
);

module.exports = router;
