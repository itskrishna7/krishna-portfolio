# Krishna Prasad Kurmi — Personal Portfolio

A responsive personal portfolio website for Krishna Prasad Kurmi, a Computer Science and Engineering student exploring backend development, C++, Data Structures and Algorithms, and MongoDB-backed project work.

The visual system uses a cinematic, dark editorial direction with Space Grotesk, Inter, and JetBrains Mono typography, warm accent details, and an immersive home experience called Beyond the Interface. The homepage uses a self-contained WebGL architectural environment, five spatial destinations, and a curated project exhibition, with a static SVG/CSS fallback when WebGL is unavailable. The renderer adds no third-party dependency and remains compatible with the site's self-only script policy. Inner pages retain their existing layouts, and the skills page includes a CSS technology marquee.

## Built With

- HTML
- CSS
- Vanilla JavaScript

The public portfolio remains a static Vanilla HTML/CSS/JavaScript site and can run without a backend. The separate `backend/` application is an optional MySQL-backed CMS and admin workspace; it does not replace the public site or participate in the Cloudflare static deployment.

Portfolio-facing photos and project screenshots use optimized WebP copies; the original PNG assets are retained in the repository.

## Website Pages

- `index.html` — Cinematic opening, interactive spatial destinations, project exhibition, and social links
- `about.html` — Background, interests, and development approach
- `skills.html` — Programming, web, database, and developer-tool skills
- `projects.html` — Project portfolio, category filters, and accessible project details
- `education.html` — College, degree, academic timeline, and learning milestones
- `contact.html` — Contact details, generated résumé link, and Formspree-powered contact form
- `resume.html` — Portfolio-backed résumé with print and Save as PDF support

Every page uses the shared responsive design system and navigation. On the homepage, the spatial destinations link directly to the existing About, Skills, Projects, Education, and Contact pages; the conventional header navigation remains available as a fallback.

## Keeping the Résumé Current

Update the `portfolioData` object near the top of `script.js` to change the profile, contact details, education, or skills. The About, Skills, Education, Contact, and printable résumé sections read those shared values. Update the `projects` collection in the same file to change project details; only projects marked `Live` appear on the résumé.

## Portfolio CMS

The separate MySQL CMS backend and its private admin interface are documented in [`backend/README.md`](./backend/README.md). The dashboard is served by the Node.js backend at `/admin/`; it is excluded from Cloudflare static assets together with the rest of `backend/`. Public pages include an optional read-only client for published CMS content, theme settings, and WebGL settings. It is disabled by default in [`portfolio-api-config.js`](./portfolio-api-config.js), so the current bundled content stays active until a public HTTPS API origin is configured. See the backend guide for the one-time CORS and Content Security Policy setup. Media uploads are not implemented.

Neon PostgreSQL is provisioned as the future CMS database target, but the live CMS routes and administrator authentication remain on MySQL until a separately validated migration and explicit cutover. The root `.env.local` created by Neon is Git-ignored and is not exposed to the static site; the backend continues to require the dedicated `PG_RUNTIME_URL` and `PG_MIGRATION_URL` settings. Read-only Neon permission checks and the staged migration requirements are documented in [`backend/src/db/postgres/README.md`](./backend/src/db/postgres/README.md).

## Run Locally

1. Open the project folder in VS Code.
2. Install the **Live Server** extension if needed.
3. Right-click `index.html`.
4. Select **Open with Live Server**.

The site can also be opened directly in a browser. Pages, styles, scripts, and images use relative paths.

## Build Static Assets

The site remains Vanilla HTML, CSS, and JavaScript. Build the production asset directory with:

```powershell
npm ci
npm run build
```

The build writes the seven portfolio pages, their required static files, the project screenshots, and Cloudflare `_headers` into `dist/`. It validates local page/style/image references and rejects private paths. The build uses an explicit allowlist, so backend source, `node_modules`, `.env` files, and Neon credentials are never copied. The Cloudflare Worker and deployment workflow use this build output.

## Cloudflare Workers Deployment

The workflow in `.github/workflows/deploy.yml` builds and deploys the static site to Cloudflare Workers whenever changes are pushed to `main`. Wrangler serves only `dist/`; the build output is generated from an allowlist and contains no backend files or environment secrets.

Before the first deployment:

1. Commit `wrangler.jsonc` and `.assetsignore` along with the site files.
2. In GitHub **Settings → Secrets and variables → Actions**, add `CLOUDFLARE_API_TOKEN` with permission to deploy Workers and `CLOUDFLARE_ACCOUNT_ID` for the Cloudflare account.
3. Push to `main`, or run **Deploy portfolio** manually from the repository's **Actions** tab.

The configured Worker URL is [krishna-portfolio.krishnaprasadkurmi99.workers.dev](https://krishna-portfolio.krishnaprasadkurmi99.workers.dev).

## Security Hardening

The root `_headers` file applies the site Content Security Policy, HSTS, clickjacking protection, and baseline browser security headers when deployed as static assets. The contact form uses a Formspree honeypot and bounded field lengths as client-side abuse controls; provider-side spam protection and rate limiting should also be configured in Formspree or Cloudflare. GitHub Actions in the deployment workflow are pinned to immutable commit SHAs and retain version comments for maintenance updates. The local `.wrangler/` cache is excluded from version control.

## Repository

[GitHub repository](https://github.com/itskrishna7/krishna-portfolio)

## Contact Form

The contact form validates the fields in the browser and submits messages to the configured Formspree endpoint. Formspree must remain active and configured to deliver messages to the intended email address. If a submission fails, visitors can use the optional **Open Email App** action to create a mailto draft in their own email application.
