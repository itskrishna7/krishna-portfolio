# Portfolio CMS Backend

Standalone Express API for the portfolio CMS. The public portfolio remains static and is not connected to this backend.

## Requirements

- Node.js 20 or newer (the project environment uses Node.js 26)
- npm
- MySQL Server 8.0 (the default provider) or PostgreSQL 18 with a dedicated `portfolio_cms` database

## Install

From this directory:

```powershell
npm install
Copy-Item .env.example .env
```

Edit `.env` locally. Never commit it. The sample `portfolio_cms` database name is a suggested separate schema name, not a database created by this application. Configure credentials for a dedicated database and a least-privilege MySQL account; do not reuse another project's database or user.

To create a separate database, connect as a trusted MySQL administrator in MySQL Workbench and run this manually after reviewing the name:

```sql
CREATE DATABASE portfolio_cms
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
```

Do not run this if that database already exists. The migration runner creates CMS tables only inside the configured dedicated database; it never creates or deletes databases or changes other schemas. Create dedicated runtime and migration users separately, grant only the access each needs, and do not point them at another project's database. Do not expose MySQL port 3306 to the public internet; keep it bound to localhost or restrict network access to the backend host.

Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and optionally `DB_CONNECTION_LIMIT` in `.env`. The API can start without database credentials; its database health endpoint will return `503` until valid configuration is supplied.

## Run

```powershell
npm start
```

For local development with Node's watch mode:

```powershell
npm run dev
```

By default the API binds to `127.0.0.1:3000` and serves the private dashboard at `http://127.0.0.1:3000/admin/`. For same-site local cookie behavior, use the same hostname for the dashboard and API. Add the exact dashboard origin to `CORS_ORIGINS`; the example lists both local port-3000 origins. To make a remote deployment reachable, configure `HOST` and the hosting platform's network controls deliberately. Use HTTPS at the production edge and a securely managed environment for secrets.

## Health checks

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/v1/health
Invoke-RestMethod http://127.0.0.1:3000/api/v1/health/database
```

The database route runs `SELECT 1` when configured. It reports only whether the database is configured and reachable; connection errors and credentials are not returned.

Test MySQL connectivity independently:

```powershell
npm run test:connection
```

The test never prints a password or connection string. A successful result means a real pooled connection and test query succeeded.

## Configuration

- `CMS_DATABASE_DRIVER`: `mysql` (default) or `postgres`; invalid values fail startup
- `NODE_ENV`: `development`, `test`, or `production`
- `HOST`, `PORT`: bind address and HTTP port
- `CORS_ORIGINS`: exact admin UI origins permitted to use credentialed CORS; no wildcard is allowed
- `PUBLIC_CONTENT_ORIGINS`: exact origins allowed to read the public content endpoint; responses never allow credentials
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`: database connection
- `DB_CONNECTION_LIMIT`: bounded pool size

With `CMS_DATABASE_DRIVER=mysql`, the API uses the existing MySQL settings unchanged. With `CMS_DATABASE_DRIVER=postgres`, configure `PG_RUNTIME_URL` and optionally `PG_POOL_MAX`; only the PostgreSQL runtime pool is used for application requests. `PG_MIGRATION_URL` is dedicated to explicit migration commands and is never used by the API. MySQL uses `mysql2/promise`, `utf8mb4`, and UTC. MySQL public-key retrieval is enabled only in development on loopback; production connections require verified TLS. PostgreSQL remote connections require strict TLS certificate and hostname verification. Never put database credentials in frontend files, public assets, or API responses.

To enable PostgreSQL locally, provision its schema, roles, and least-privilege runtime grants using [the PostgreSQL setup guide](src/db/postgres/README.md). Set `CMS_DATABASE_DRIVER=postgres` and configure `PG_RUNTIME_URL` as `portfolio_app` for `portfolio_cms`. Use a pooled Neon endpoint for runtime. Keep `PG_MIGRATION_URL` as the direct `portfolio_migrator` endpoint, but the API does not require or use it at runtime. Restart the backend after changing provider. To return to MySQL, set `CMS_DATABASE_DRIVER=mysql`; no data is synchronized between providers.

## Database migrations

Schema migrations use a separate pool that is created only by migration commands. The Express runtime never reads or uses `DB_MIGRATION_*` credentials. Configure `DB_MIGRATION_HOST`, `DB_MIGRATION_PORT`, `DB_MIGRATION_USER`, `DB_MIGRATION_PASSWORD`, and `DB_MIGRATION_NAME` in the ignored local `.env` only after a dedicated migration account has been provisioned with schema-management permissions scoped to `portfolio_cms`. The migration database name must match `DB_NAME`. Do not grant DDL privileges to `portfolio_app` or use a global grant.

```powershell
npm run migrate:status
npm run migrate
```

Migrations are ordered SQL files under `src/db/migrations/`; their SHA-256 checksums are recorded in `cms_schema_migrations`. The runner takes a MySQL advisory lock to prevent concurrent runs, refuses changed/missing applied files, and records a migration only after its SQL finishes successfully. MySQL DDL implicitly commits, so a failed multi-statement migration can leave earlier statements in that file applied. The runner stops and does not mark that migration complete; inspect the schema with a privileged operator and repair it before retrying. It never drops a database or table. `migrate:status` is read-only and reports pending files without creating the tracking table.

## PostgreSQL CMS provider

PostgreSQL is selectable for all CMS routes, while MySQL remains the default. The PostgreSQL migration runner is separate and is never used by the API. See [PostgreSQL schema and migration infrastructure](src/db/postgres/README.md) for role separation, URL/TLS rules, migration tracking, advisory locks, and Neon connection guidance.

Configure `PG_RUNTIME_URL`, `PG_POOL_MAX`, and `PG_MIGRATION_URL` in the ignored local `.env` only after the dedicated database and roles have been provisioned. The example uses local PostgreSQL on `127.0.0.1:5432`. The runtime URL must use `portfolio_app`; the migration URL must use `portfolio_migrator`, target the same `portfolio_cms` database, and use a direct non-pooled endpoint. Remote URLs require `sslmode=verify-full`. Passwords in URLs must be percent-encoded when they contain reserved URL characters. These variables are separate from the MySQL `DB_*` settings.

```powershell
npm run pg:test:connection
npm run pg:migrate:status
npm run pg:migrate
```

The connection test is read-only. `pg:migrate:status` is read-only and does not create its tracking table. `pg:migrate` applies transactional PostgreSQL DDL as a separate operator action; it is not run at application startup. MySQL database contents, schema, credentials, migration files, and commands remain separate and unchanged.

The opt-in PostgreSQL integration test requires an empty, disposable local PostgreSQL 18 database named `portfolio_cms_test`, with the six migrations and runtime grants already applied. Supply `PG_CMS_TEST_URL` for `portfolio_app` and `PG_CMS_TEST_ADMIN_URL` for `portfolio_migrator`; both URLs must use loopback, `sslmode=disable`, and that exact test database. The test refuses Neon and all other database names, checks PostgreSQL 18 and effective runtime permissions, and cleans up its own fixtures. Without both variables it is skipped. Never point it at `portfolio_cms` or another existing database.

## MySQL-to-PostgreSQL data transfer

The optional transfer utility reads the configured MySQL CMS through its existing runtime pool and writes to the PostgreSQL migration pool. It does not change `CMS_DATABASE_DRIVER`; MySQL remains the active provider. The source must match the reviewed database identity, administrator/release state, and exact row-count inventory. The PostgreSQL destination must be `portfolio_cms` as `portfolio_migrator`, with only the four seeded roles, one NULL publication pointer, and no other application data. Any mismatch blocks the transfer.

Run the plan first, from `backend/`:

```powershell
npm run data:migrate:plan
```

This command performs read-only database transactions and prints row counts and planned table actions; it does not print row contents, hashes, or credentials. Review the plan and resolve any blocker before explicitly applying:

```powershell
npm run data:migrate:apply
```

The apply operation imports the reviewed application rows in foreign-key order in one PostgreSQL transaction, verifies row counts, resets the audit identity sequence, and rolls back on failure. It preserves the existing release as a draft and leaves the publication pointer NULL. Seeded roles and the pointer are retained rather than copied; `admin_sessions` and migration tracking are not transferred. Audit and revision history are included. No database migration, provider switch, publication, MySQL write, commit, or deployment is performed by the utility. Do not run `data:migrate:apply` until the dry-run is reviewed and a separate restorable source backup is available.

After an authorized transfer, `npm run data:migrate:verify` performs a read-only, repeatable-read comparison of all 29 transferable tables, matching rows by primary key and normalizing database-specific value types. It verifies database identities before reading table data, excludes seeded roles, sessions, the publication pointer, migration tracking, and MySQL's generated `active_slot`, and reports row positions and differing column names without printing row values or credentials. It does not write to either database.

## Production architecture and MySQL → Neon PostgreSQL migration status

Production runs on **Cloudflare Workers** (`krishna-portfolio`) → **Render Node.js Backend** (`krishna-portfolio-cms-api`, `https://krishna-portfolio-cms-api.onrender.com`) → **Neon PostgreSQL** (`portfolio_cms`).

### Milestone status summary

| Milestone | Status | Details |
|---|---|---|
| Schema migration | **Completed** | All 6 PostgreSQL migrations (`001`–`006`) applied to Neon `portfolio_cms` on `2026-12-08T17:56:11.864Z`–`17:56:12.854Z`; 32 application tables + `cms_schema_migrations` (33 total); least-privilege `portfolio_app` grants verified. |
| Data transfer | **Already present** | All 287 MySQL application rows across all 29 transferable tables are present in Neon; `data:migrate:apply` is intentionally blocked to prevent duplicate imports. |
| Data equivalence | **Verified** | Read-only audit (`2026-12-09`) confirmed 0 missing rows, 0 schema differences, 0 FK orphans (41 FKs), 7/7 valid revision SHA-256 checksums, and 1,917/1,919 identical cells. The only differences are legitimate post-cutover Neon login metadata (`2026-12-08T21:02:20.145Z`). |
| Historical transfer provenance | **Corroborated, exact invocation unconfirmed** | PostgreSQL `xmin` metadata shows all 286 unmodified transferred rows were inserted in a single atomic transaction (`xmin = 7169`) matching `data:migrate:apply` semantics, while seeded `roles` and `site_publication` retain the earlier migration transaction (`xmin = 4208`). Exact wall-clock timestamp and operator/host for `xid = 7169` cannot be confirmed because `track_commit_timestamp = off` and no transfer log exists. |
| Production cutover | **Completed** | Render runs `CMS_DATABASE_DRIVER=postgres` against Neon `portfolio_cms`. Existing draft release (`40585168-249e-495d-bddd-49fa5a172791`) remains unpublished with `site_publication.current_release_id = NULL`. |

### Databases

- **MySQL source database (preserved read-only reference):** Local MySQL Community Server `8.0.46`, database `portfolio_cms` (33 tables: 32 InnoDB application tables + `cms_schema_migrations`). Kept intact as a cold reference/backup until formal retirement is approved.
- **Neon PostgreSQL target database (active production):** Neon PostgreSQL `18.7`, database `portfolio_cms` (33 tables: 32 application tables + `cms_schema_migrations`). Runtime connects via the pooled `-pooler` endpoint as least-privilege role `portfolio_app`; schema migrations connect via the direct endpoint as `portfolio_migrator`.

### Data verification results (2026-12-09)

- **Transferable tables verified:** 29 of 29 (`roles`, `admin_sessions`, `site_publication`, and `cms_schema_migrations` are intentionally excluded per transfer policy).
- **Missing rows:** `0`
- **Schema differences:** `0`
- **Foreign-key orphans:** `0` across all 41 foreign keys
- **Revision checksum integrity:** `7 / 7` snapshots valid in both MySQL and Neon
- **Post-cutover Neon deltas (expected, non-content):**
  - `admins` (1 row): `last_login_at` (`2026-12-08T21:02:20.145Z`) and `updated_at` (`2026-12-08T21:02:20.352Z`) updated by a post-cutover Neon admin login (vs. MySQL `2026-12-08T10:57:56.222Z`).
  - `admin_audit_log` (14 MySQL / 15 Neon): 1 extra row (`id = 15`, `auth.login_succeeded` at `2026-12-08T21:02:20.145Z`), confirming the identity sequence was properly reset to `15`.
  - `admin_sessions` (excluded from transfer): 1 Neon session created at `2026-12-08T21:02:20.145Z` and touched at `2026-12-08T21:05:59.716Z`.
- **Publication safety:** `site_publication.current_release_id` remains `NULL` in both databases; `GET /api/v1/public/content` returns `404 CONTENT_NOT_PUBLISHED`.

### Render production configuration requirements

Configure the Render service (`krishna-portfolio-cms-api`) with:

- `NODE_ENV=production`
- `CMS_DATABASE_DRIVER=postgres`
- `PG_RUNTIME_URL`: pooled Neon PostgreSQL endpoint (`-pooler`) authenticating as `portfolio_app` against `portfolio_cms` with `sslmode=require&channel_binding=require`
- `PG_POOL_MAX`: bounded integer `1`–`100` (default `10`)
- `CORS_ORIGINS`: exact HTTPS origin(s) for the admin UI (no wildcards; must not overlap `PUBLIC_CONTENT_ORIGINS`)
- `PUBLIC_CONTENT_ORIGINS`: exact HTTPS origin(s) for the public Cloudflare Worker (`https://krishna-portfolio.krishnaprasadkurmi99.workers.dev`)

Do **not** configure `PG_MIGRATION_URL`, `neondb_owner`, or MySQL `DB_*` credentials in the Render runtime environment.

### Backup, recovery, and rollback procedures

- **Backup and recovery (Neon PostgreSQL):**
  1. Use Neon's built-in Point-in-Time Restore (branching from a timestamp/LSN) for rapid isolated recovery and verification before promoting changes.
  2. Before any future schema migration or bulk operational change, take an encrypted logical backup using `pg_dump` over the direct endpoint, store it outside this repository, and test restoration into a disposable database or child Neon branch.
- **Rollback procedure:**
  - Dual-writes are not used; Neon already contains post-cutover operational writes (admin login/session/audit records and any future CMS edits).
  - For database-level regressions, prefer **Neon Point-in-Time Restore** to a pre-change timestamp/branch rather than reverting to MySQL.
  - Reverting production back to MySQL (`CMS_DATABASE_DRIVER=mysql`) is **not lossless**, requires explicit project-owner approval, and requires reconciling any post-cutover Neon changes first.

### Remaining MySQL dependencies

MySQL support has been **retired from the backend codebase**:

- `mysql2`, legacy MySQL pools/migrations/transfer/verification scripts, and MySQL-only unit tests have been removed.
- `CMS_DATABASE_DRIVER` now defaults to `postgres` and rejects any other value.
- The local MySQL `portfolio_cms` database remains untouched outside this repository as a cold read-only reference backup.

## Cloudflare static asset isolation

The Cloudflare Worker serves only the allowlisted `dist/` output produced by `npm run build`. The build validates the seven portfolio pages and their local assets, and it never copies the `backend/` tree, dependencies, or environment files. `_headers` is included in `dist/` for Cloudflare's static asset security headers. The backend must be deployed separately to a Node.js host; it is not run by the static asset Worker.

## Administrator bootstrap and authentication

The schema migrations create the administrator, role, session, and audit tables. There is no public registration or default account. After migrations have completed, create the initial owner once from an interactive terminal:

```powershell
npm run admin:create
```

The command prompts for an email and display name, then reads the password twice without echoing it. Use a unique password of 12 to 128 characters. Bootstrap is guarded by the selected database's advisory lock and refuses to create another owner after one exists. The password is stored as an Argon2id hash; no password is supplied as a command-line argument or saved to a file.

Authentication endpoints:

- `POST /api/v1/auth/login` — exact allowlisted browser Origin, rate limited, Argon2id verification, generic failures, and temporary lockout after repeated bad attempts. On success sets an HttpOnly, SameSite=Strict cookie and returns a CSRF token.
- `GET /api/v1/auth/session` — returns the active administrator and a CSRF token when the session is valid.
- `POST /api/v1/auth/logout` — requires the allowlisted Origin and matching `X-CSRF-Token`; revokes the server-side session and clears the cookie.

Session tokens are random, held only in the HttpOnly cookie, and stored in the selected database as SHA-256 hashes. Cookies use the `Secure` attribute in production; production deployments must use HTTPS. Configure `CORS_ORIGINS` only with exact admin interface origins. Configure public-site origins separately in `PUBLIC_CONTENT_ORIGINS`; this read-only CORS policy does not allow credentials, and its origins cannot also appear in `CORS_ORIGINS`. Avoid a cross-site admin/API deployment unless the cookie and CSRF design is deliberately reviewed; the current cookie uses `SameSite=Strict`.

## Releases and content API

Authenticated release endpoints live under `/api/v1/admin/releases`. Mutations require an exact configured `Origin`, a valid session, the `X-CSRF-Token` returned by login/session, and an appropriate administrator role.

- `GET /api/v1/admin/releases` lists versions.
- `POST /api/v1/admin/releases` creates the single draft, forking the current published content when one exists.
- `GET /api/v1/admin/releases/:id/content` loads the editor document.
- `GET /api/v1/admin/releases/:id/preview-content` returns content only for an existing draft and requires administrator authentication.
- `PUT /api/v1/admin/releases/:id/content` replaces the draft document transactionally. Send the full `content` object returned by the GET endpoint; unsupported fields, invalid URLs, invalid theme values, and invalid relationships are rejected.
- `GET /api/v1/admin/releases/:id/revisions` lists saved draft snapshots.
- `POST /api/v1/admin/releases/:id/revisions/:revisionId/restore` restores a checksummed snapshot to the draft while preserving the state being replaced as another revision.
- `DELETE /api/v1/admin/releases/:id` removes only a draft.
- `POST /api/v1/admin/releases/:id/publish` validates required profile/homepage/theme/background content and atomically archives the previous publication and switches the current pointer.
- `POST /api/v1/admin/releases/rollback/:targetReleaseId` restores an archived release atomically.

Published and archived release content cannot be changed through the API. Each successful draft save stores the prior state as a checksummed JSON snapshot in `content_revision_history`. Failed replacement or publication transactions roll back without changing the current publication. Administrator responses are marked `Cache-Control: no-store`.

The anonymous read endpoint is `GET /api/v1/public/content`. It selects only the current release whose status is `published`; when none exists it returns `404`. The result excludes administrator data, release identifiers, and storage object keys. The public pages include an optional client for this endpoint, but it remains disabled until an API origin is configured.

The dashboard offers a structured JSON document editor and bounded theme/WebGL controls. `GET /admin/preview/:id` opens a full preview of the selected draft using the existing portfolio pages, styles, and scripts. Every preview page and asset requires an authenticated administrator session; the preview reads through the draft-only admin endpoint and never changes the publication pointer or public endpoint. Contact form submission is disabled in preview. The public-site visual layouts and Cloudflare deployment configuration remain unchanged.

Media upload, object storage, published image delivery, and media copying during release forks are not implemented. Releases containing draft media are blocked from publishing until a storage promotion workflow is available.

## Enabling public-site integration

The public pages include a read-only client for `GET /api/v1/public/content`. `portfolio-api-config.js` is configured with `window.PORTFOLIO_CMS_API_ORIGIN = "https://krishna-portfolio-cms-api.onrender.com"`, and `_headers` allows that exact origin in `connect-src`. The client never sends administrator credentials. While `site_publication.current_release_id` is `NULL` (returning `404`), or on any API failure, the public pages keep the bundled static portfolio content active with no visual change.

After reviewing and manually publishing a complete release in `/admin/`, subsequent content/theme publications do not require a GitHub commit or Cloudflare deployment; the public API response is cached for up to 60 seconds by the browser/CDN policy. Project images continue using existing static assets where slugs match; new media upload and publication are not supported yet.
