const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const OUTPUT = path.join(ROOT, "dist");
const PAGES = [
  "index.html",
  "about.html",
  "skills.html",
  "projects.html",
  "education.html",
  "contact.html",
  "resume.html"
];
const STATIC_FILES = [
  ...PAGES,
  "google87880257bdb15065.html",
  "style.css",
  "script.js",
  "spatial-scene.js",
  "portfolio-api-config.js",
  "portfolio-content.js",
  "hero-atmosphere.webp",
  "profile-photo.webp",
  "_headers",
  "robots.txt",
  "sitemap.xml"
];

const fail = (message) => {
  throw new Error(`Static build failed: ${message}`);
};

const resolveOutputPath = (relativePath) => {
  const resolved = path.resolve(OUTPUT, relativePath);
  if (!resolved.startsWith(`${OUTPUT}${path.sep}`)) {
    fail(`refusing to write outside dist: ${relativePath}`);
  }
  return resolved;
};

const copyDirectory = (source, destination) => {
  const sourceStat = fs.lstatSync(source);
  if (sourceStat.isSymbolicLink() || !sourceStat.isDirectory()) {
    fail(`expected a regular asset directory: ${path.relative(ROOT, source)}`);
  }

  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);
    if (entry.isSymbolicLink()) {
      fail(`symbolic links are not allowed in static assets: ${path.relative(ROOT, sourcePath)}`);
    }
    if (entry.isDirectory()) {
      copyDirectory(sourcePath, destinationPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(sourcePath, destinationPath);
    }
  }
};

const copyStaticFiles = () => {
  fs.rmSync(OUTPUT, { recursive: true, force: true });
  fs.mkdirSync(OUTPUT, { recursive: true });

  for (const relativePath of STATIC_FILES) {
    const source = path.join(ROOT, relativePath);
    const sourceStat = fs.lstatSync(source);
    if (sourceStat.isSymbolicLink() || !sourceStat.isFile()) {
      fail(`required static file is missing: ${relativePath}`);
    }
    fs.copyFileSync(source, resolveOutputPath(relativePath));
  }

  copyDirectory(
    path.join(ROOT, "project-images"),
    resolveOutputPath("project-images")
  );
};

const validateLocalReferences = (htmlFile) => {
  const html = fs.readFileSync(path.join(OUTPUT, htmlFile), "utf8");
  const references = html.matchAll(/(?:^|[\s<])(?:src|href)\s*=\s*(["'])(.*?)\1/gi);

  for (const [, , reference] of references) {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(reference)) continue;
    const pathname = reference.split(/[?#]/, 1)[0];
    const localPath = decodeURIComponent(pathname.replace(/^\/+/, ""));
    if (!localPath) continue;
    if (pathname.startsWith("/") && !/\.[a-z\d]{1,8}$/i.test(localPath)) continue;

    const target = resolveOutputPath(path.join(path.dirname(htmlFile), localPath));
    if (!fs.existsSync(target)) {
      fail(`${htmlFile} references missing asset ${reference}`);
    }
  }
};

const validateCssReferences = () => {
  const css = fs.readFileSync(path.join(OUTPUT, "style.css"), "utf8")
    .replace(/url\(\s*(["'])data:[\s\S]*?\1\s*\)/gi, "");
  const urlPattern = /url\(\s*(?:"([^"()]+)"|'([^'()]+)'|([^"'()\s]+))\s*\)/gi;
  for (const match of css.matchAll(urlPattern)) {
    const reference = (match[1] || match[2] || match[3] || "").trim();
    if (!reference || /^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(reference)) continue;

    const localPath = decodeURIComponent(reference.split(/[?#]/, 1)[0]);
    if (localPath && !fs.existsSync(resolveOutputPath(localPath))) {
      fail(`style.css references missing asset ${reference}`);
    }
  }
};

const validateProjectScreenshots = () => {
  const script = fs.readFileSync(path.join(OUTPUT, "script.js"), "utf8");
  const references = new Set(
    [...script.matchAll(/["'](project-images\/[^"']+)["']/g)].map((match) => match[1])
  );

  for (const reference of references) {
    if (!fs.existsSync(resolveOutputPath(reference))) {
      fail(`script.js references missing project image ${reference}`);
    }
  }
};

const collectFiles = (directory, prefix = "") => {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const relativePath = path.posix.join(prefix, entry.name);
    if (entry.isSymbolicLink()) fail(`unexpected symbolic link in dist: ${relativePath}`);
    if (entry.isDirectory()) {
      files.push(...collectFiles(path.join(directory, entry.name), relativePath));
    } else if (entry.isFile()) {
      files.push(relativePath);
    }
  }
  return files;
};

const validateOutputBoundary = () => {
  const files = collectFiles(OUTPUT);
  const privatePath = files.find((file) => (
    /(^|\/)(?:backend|node_modules|\.git)(\/|$)/i.test(file) ||
    /(^|\/)\.env(?:\.|$)/i.test(file) ||
    /(^|\/)\.neon(?:\/|$)/i.test(file)
  ));
  if (privatePath) fail(`private file included in static output: ${privatePath}`);

  const missingPages = PAGES.filter((page) => !files.includes(page));
  if (missingPages.length) fail(`one or more portfolio pages are missing: ${missingPages.join(", ")}`);

  return files.length;
};

const build = () => {
  copyStaticFiles();
  for (const page of PAGES) validateLocalReferences(page);
  validateCssReferences();
  validateProjectScreenshots();
  const fileCount = validateOutputBoundary();
  console.log(`Built ${PAGES.length} portfolio pages and ${fileCount} static files in dist/.`);
};

build();
