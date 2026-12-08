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

The public pages now contain an optional, read-only client for `GET /api/v1/public/content`. It is disabled by default: `portfolio-api-config.js` has an empty `window.PORTFOLIO_CMS_API_ORIGIN`, so the bundled portfolio content remains active and no API request is made. The client never sends administrator credentials and accepts only HTTPS API origins (loopback HTTP is allowed for local development). A missing publication or API failure keeps the bundled content active.

After deploying the backend on a public HTTPS origin and reviewing/publishing a complete release:

1. Set `window.PORTFOLIO_CMS_API_ORIGIN` in `portfolio-api-config.js` to the backend's origin only (scheme and host; no path or credentials). This value is public configuration, not a secret.
2. Add the exact portfolio Worker origin to the backend's `PUBLIC_CONTENT_ORIGINS`. Keep `CORS_ORIGINS` limited to the admin interface; the two origin lists must not overlap.
3. Add the exact backend origin to `connect-src` in the root `_headers` Content Security Policy. Do not broaden it to arbitrary HTTPS hosts.
4. Deploy the static assets once with that origin configuration. Subsequent content/theme publications do not require a GitHub commit or Cloudflare deployment; the public API response is cached for up to 60 seconds by the browser/CDN policy.

The API host is not configured in this repository, so the public-site client remains disabled. Project images continue using existing static assets where slugs match; new media upload and publication are not supported yet.
