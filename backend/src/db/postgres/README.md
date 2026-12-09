# PostgreSQL schema and migration infrastructure

The Express CMS can use PostgreSQL when `CMS_DATABASE_DRIVER=postgres` is explicitly selected. The default remains `mysql`; PostgreSQL does not become active just because its URLs are configured. The PostgreSQL migration pool is used only by the explicit `pg:*` commands and is never used for application requests.

## Local PostgreSQL development

The local development target is PostgreSQL 18 on loopback port `5432`, in the isolated `portfolio_cms` database. The example URLs in `backend/.env.example` are local-only examples; put actual local secrets in the Git-ignored `backend/.env`. Do not copy production credentials into that file or into browser code.

Provisioning the database and roles is an operator task, outside this repository. This project does not create databases or roles, reset passwords, change grants, or alter existing projects.

- `PG_RUNTIME_URL` must authenticate as `portfolio_app` and target `portfolio_cms`. Neon runtime URLs must use the pooled `-pooler` endpoint.
- `PG_POOL_MAX` bounds the PostgreSQL runtime pool (default 10, allowed 1–100).
- `PG_MIGRATION_URL` must authenticate as `portfolio_migrator`, target the same `portfolio_cms` database, and be a direct, non-pooled endpoint. Neon pooler endpoints are rejected for migrations.
- `CMS_DATABASE_DRIVER=mysql` keeps the existing MySQL provider active; set it to `postgres` to explicitly select this PostgreSQL runtime store. The API requires `PG_RUNTIME_URL` only when PostgreSQL is selected.
- `PG_RUNTIME_INSTANCE_ID` and `PG_MIGRATION_INSTANCE_ID` are optional operator attestations for endpoint pairs whose identity cannot be inferred. Set both to the same non-secret value only after independently verifying both endpoints.
- Both URLs must contain a password. URL-encode password characters such as `@`, `:`, `/`, `?`, `#`, or `%`.

Role responsibilities:

- `neondb_owner` (or the local database administrator) provisions the database and roles, grants database/schema access, and performs approved administrative operations. It is not a runtime account.
- `portfolio_migrator` owns schema objects and runs migrations. It needs `CONNECT`, `USAGE`, and `CREATE` on `public`, but not database `CREATE`, `SUPERUSER`, `CREATEDB`, or `CREATEROLE`.
- `portfolio_app` is the runtime account. It needs `CONNECT` and `USAGE` on `public`, no `CREATE`, and only the table/sequence privileges listed below. It must not inherit elevated privileges through role memberships.

Run [`04_runtime_privileges.sql`](./provisioning/04_runtime_privileges.sql) as `portfolio_migrator` after all six migrations. It revokes broad existing/default grants before applying the table-specific matrix; newly created tables do not receive blanket runtime DML. The intended runtime grants are:

| Tables | `portfolio_app` privileges | Basis in current CMS |
|---|---|---|
| `roles` | SELECT | Seeded role reference data |
| `admins` | SELECT, INSERT, UPDATE | Login state and one-time owner bootstrap |
| `admin_roles` | SELECT, INSERT | Role lookup and one-time owner bootstrap |
| `admin_sessions` | SELECT, INSERT, UPDATE | Session creation, validation, touch, and revocation |
| `content_releases` | SELECT, INSERT, UPDATE, DELETE | Draft creation/editing, publishing, rollback, and draft deletion |
| `site_publication` | SELECT, UPDATE | Publication pointer |
| `publication_history`, `admin_audit_log` | INSERT | Append-only operational history |
| `content_revision_history` | SELECT, INSERT | Read/restore revisions and append snapshots; no direct update/delete. Deleting a draft release can still cascade-delete its revisions, matching the existing schema behavior. |
| `profiles`, `homepage_content`, `resume_content`, `sections`, `projects`, `project_categories`, `project_category_assignments`, `technologies`, `project_technologies`, `project_content_items`, `homepage_featured_projects`, `skill_categories`, `skills`, `education_entries`, `experience_entries`, `certifications`, `learning_milestones`, `social_links`, `theme_settings`, `background_settings` | SELECT, INSERT, DELETE | Release content is loaded/cloned and replaced atomically by delete/insert, not updated in place |
| `media_assets` | SELECT | Current publish guard checks for unpublished media |
| `project_media`, `profile_media` | No runtime grant | No current CMS API code reads or writes these relationships |
| `cms_schema_migrations` | No runtime or PUBLIC access | Migration metadata belongs to the migration runner |

`portfolio_app` receives `USAGE` (not `UPDATE`) on the current audit-log identity sequence and default `USAGE` on future sequences created by `portfolio_migrator`. The provisioning SQL does not grant default table DML. Any inherited access through role memberships must still be reviewed by the database operator.

The migration runner creates `public.cms_schema_migrations` as the migration role and revokes all table privileges from `PUBLIC` and `portfolio_app` within the same transaction. The revoke is repeated even if the table already exists; a failure rolls back tracking-table setup and prevents schema migrations from running.

## Connection security and providers

- Loopback URLs on the same port are recognized as one local instance. Neon runtime URLs must use a pooled endpoint; migration URLs must use the matching direct endpoint. The two Neon hosts are recognized as one instance after removing the `-pooler` suffix.
- Different Neon endpoint identities are rejected; operator labels cannot override a known Neon mismatch.
- Unsupported or mixed endpoint pairs require matching instance labels; mismatched or missing labels are rejected.
- Local loopback connections may use `sslmode=disable`. Remote connections accept `sslmode=require` or `sslmode=verify-full`, but both are mapped to explicit TLS with `rejectUnauthorized: true` and Node's hostname check against the configured database host. `sslmode=require` never disables certificate or hostname validation in this application.
- `channel_binding=disable`, `prefer`, and `require` are supported. The installed `pg` 8.23.1 driver supports `SCRAM-SHA-256-PLUS`, but its built-in option alone can fall back to unbound SCRAM. The custom `PostgresClient` uses that driver support and rejects cleartext, MD5, or SCRAM without `SCRAM-SHA-256-PLUS` when `channel_binding=require`.
- `sslmode` and `channel_binding` are the only supported URL query parameters. Duplicate security parameters and alternate TLS options are rejected. URL fields are parsed and passed to `pg` explicitly; libpq-compatible URL parsing cannot reinterpret TLS settings.
- The installed `pg-connection-string` 2.14.1 parser is not given these raw URLs; the application maps the allowlisted parameters to explicit driver options.
- The runtime and migration pools are independent. Migration configuration never falls back to runtime credentials, and the CMS runtime never uses the migration pool. The migration pool has one connection so its session-level advisory lock and all migration commands use the same direct connection. Connection timeouts are 60 seconds to accommodate local startup or cold starts.

## Schema and compatibility notes

PostgreSQL migrations live in `migrations/` beside this document. The six files represent the six existing MySQL migrations and define 32 application tables. The migration runner creates the separate `public.cms_schema_migrations` tracking table on the first `up` command, for 33 tables total in a fresh PostgreSQL database. SHA-256 checksums normalize CRLF to LF before hashing, so Windows and Linux checkouts produce identical checksums while genuine content edits remain detectable. Previously recorded raw LF or CRLF checksums are accepted during verification for compatibility; new records use the normalized checksum.

The PostgreSQL schema uses `UUID`, `JSONB`, `TIMESTAMPTZ(3)`, boolean columns, checked integer ranges, and identity syntax. MySQL `ENUM` values are represented by `VARCHAR` columns with `CHECK` constraints. The one-draft/one-published invariant uses a partial unique index. A trigger function preserves automatic `updated_at` behavior. Foreign keys, delete actions, named unique constraints, and secondary index names are retained.

The MySQL `utf8mb4_0900_ai_ci` behavior for administrator email, skill names, social labels, and normalized technology names is approximated with a nondeterministic ICU collation at primary strength, which ignores case and accents. ICU collation versions can differ between PostgreSQL builds and Unicode releases, so equivalence is not guaranteed for every character. Check that the target PostgreSQL build supports ICU before applying migration 001. If it does not, stop and choose an explicit normalization strategy; do not silently substitute a case-sensitive unique index. A collation-version change may require rebuilding affected indexes.

`admin_audit_log.id` uses PostgreSQL's signed `BIGINT` identity. This preserves realistic sequence capacity but not the full theoretical range of MySQL `BIGINT UNSIGNED`; validate existing audit IDs before data transfer. The unsigned image dimension fields use checked `BIGINT` values. MySQL `DATETIME` values are treated as UTC instants and stored as `TIMESTAMPTZ`; review legacy values and their timezone interpretation during the later data migration. PostgreSQL UUID output is canonical lowercase.

## MySQL-to-PostgreSQL data transfer considerations

The repository includes a narrowly scoped, explicit-apply transfer utility at `src/db/mysql-to-postgres-data-migration.js`. It reads via the existing MySQL runtime pool and writes through the direct PostgreSQL migration pool. It is tailored to the reviewed source inventory and refuses a different source state or a destination containing application data beyond its four seeded roles and NULL publication pointer. It does not change the active CMS provider or execute schema migrations.

From `backend/`, first run `npm run data:migrate:plan` to read source and destination state and review the plan. Only a separate, deliberate `npm run data:migrate:apply` performs the transfer. Apply uses one PostgreSQL transaction, checks row counts, resets the explicit audit identity, and rolls back on failure. The utility copies the draft and compatible audit/revision history, but excludes sessions, seeded roles, the publication-pointer row, and migration tracking. It leaves `current_release_id` NULL and never publishes the draft. Take and verify a restorable source backup before an authorized apply. Compare rows, relationships, timestamps, JSONB snapshots, UUIDs, administrator hashes, and application behavior before any provider or traffic change.

After an authorized transfer, run `npm run data:migrate:verify` to compare all 29 transferable tables in read-only, repeatable-read transactions. The verifier checks database identities first, compares rows by primary key, normalizes provider-specific types, and reports missing/extra rows and differing column names without displaying row values, password hashes, or connection details. It excludes seeded roles, sessions, the publication pointer, migration tracking, and MySQL's generated `active_slot`; it performs no writes.

- Convert MySQL `CHAR(36)` UUID strings to PostgreSQL `UUID`; PostgreSQL returns canonical lowercase UUID text.
- Map `AUTO_INCREMENT` identifiers to identity columns and explicitly reset sequences after importing explicit IDs. PostgreSQL `BIGINT` is signed; validate unsigned source ranges.
- Convert MySQL JSON to JSONB only after confirming application code does not depend on original JSON whitespace or object-key order. Recompute canonical content checksums after conversion.
- Convert MySQL `DATETIME(3)` as UTC only after confirming the historical timezone convention. `TIMESTAMP(3)` is session-time-zone converted in MySQL; use UTC connections and verify boundary values.
- Compare MySQL case/accent-insensitive uniqueness against the PostgreSQL ICU collation with real data, especially for Unicode edge cases. Keep an explicit normalization/collision review in the transfer plan.
- Preserve native MySQL ENUM ordering where application queries depend on it; project content items explicitly order `feature` before `contribution`.
- MySQL and PostgreSQL differ in implicit casts, string comparison, JSON operators, identity behavior, and error codes. Provider selection does not copy data or switch production traffic; validate application behavior against a disposable PostgreSQL 18 database before any production decision.

## Migration tracking and locking

The PostgreSQL runner is separate from the MySQL runner and uses `public.cms_schema_migrations` with a numeric migration identifier, filename, SHA-256 checksum, applied timestamp, and duration. Files are sorted by their three-digit prefix. It refuses duplicate sequences, modified or missing applied files, and mismatched recorded identifiers.

`pg:migrate` acquires a deterministic PostgreSQL session-level advisory lock on its dedicated direct connection. Each migration and its tracking insert execute in one transaction. A failed migration is rolled back and not recorded; previously committed migrations remain applied. If the connection is lost while `COMMIT` is in progress, the final result may be unknown; run `pg:migrate:status` before retrying. The connection is discarded if rollback or lock release fails.

`pg:migrate:status` only reads migration state. If the tracking table does not yet exist, all local migration files are reported as pending; status does not create the table or acquire a lock.

## Commands

Run these commands from `backend/`:

```powershell
npm run pg:test:connection
npm run pg:migrate:status
npm run pg:migrate
```

The connection test uses only the `portfolio_app` runtime URL, prints the server version and database name, and closes its pool. The migration commands require both PostgreSQL URLs and use only `portfolio_migrator` for schema changes. Before applying migrations, create an encrypted backup using the provider's recommended tooling, store it outside the repository, and verify that it can be restored to an isolated database. These migrations use transactional DDL and do not use `CREATE INDEX CONCURRENTLY`.

Automated PostgreSQL coverage includes static schema/configuration tests, fake-client runner/store tests, and an opt-in live CMS integration suite. The live suite requires an empty, disposable local PostgreSQL 18 database named `portfolio_cms_test`, with the six migrations and runtime grants already applied. It accepts `PG_CMS_TEST_URL` for `portfolio_app` and `PG_CMS_TEST_ADMIN_URL` for `portfolio_migrator` only when both are loopback URLs using `sslmode=disable` and the exact test database name. It verifies the database is empty before inserting fixtures, checks runtime privileges, and removes its fixtures. It refuses Neon and all other database names. Without both test URLs, that suite is skipped. Production/runtime configuration still rejects any database name other than `portfolio_cms`, including `campusly` and `mediverse`.

## Neon production target and verified migration status

Independent read-only verification on `2026-12-09` confirmed the live Neon production target (`portfolio_cms`):

- **Database and version:** `portfolio_cms` on Neon PostgreSQL `18.7` (`UTF8`, `C.UTF-8`, ICU collation `public.cms_unicode_ci` present, `TimeZone=GMT`).
- **Roles and least-privilege grants:** `portfolio_app` (pooled runtime role) and `portfolio_migrator` (direct migration role) exist with `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOBYPASSRLS`, and no elevated role memberships. All 33 tables match the documented runtime privilege matrix (including zero `portfolio_app` access on `cms_schema_migrations`, `project_media`, and `profile_media`, and no `public` schema `CREATE` privilege).
- **Schema migrations:** All 6 PostgreSQL migrations (`001`–`006`) applied on `2026-12-08T17:56:11.864Z`–`17:56:12.854Z`. All 32 application tables, 41 foreign keys, 32 primary keys, 11 unique constraints + partial unique index `uq_content_releases_active_slot`, and 19 `updated_at` triggers are verified.
- **Data transfer & equivalence:** All 287 MySQL application rows across the 29 transferable tables are present in Neon with 0 missing rows, 0 schema differences, 0 FK orphans, and 7/7 valid revision SHA-256 checksums. The only differences reported by `npm run data:migrate:verify` are legitimate post-cutover Neon login metadata from `2026-12-08T21:02:20.145Z` (`admins.last_login_at`/`updated_at`, `admin_audit_log` row `id = 15`, and 1 excluded `admin_sessions` row). `data:migrate:apply` is intentionally blocked because Neon is already populated; never truncate or re-import.
- **Data provenance:** All 286 unmodified transferred rows share one atomic PostgreSQL transaction ID (`xmin = 7169`), while seeded `roles` and `site_publication` retain the earlier migration transaction (`xmin = 4208`), MySQL `admin_sessions` were not copied, and the `admin_audit_log` identity sequence continued cleanly at `15`. This strongly corroborates a single-transaction `data:migrate:apply` load between `2026-12-08T17:56:12.854Z` and `2026-12-08T21:02:20.145Z`; however, exact wall-clock execution time and operator/host identity remain unconfirmed because `track_commit_timestamp = off` and no transfer log exists.
- **Production cutover & publication state:** Render (`krishna-portfolio-cms-api`) runs `CMS_DATABASE_DRIVER=postgres` against Neon `portfolio_cms`. The existing draft release (`40585168-249e-495d-bddd-49fa5a172791`) remains a draft and `site_publication.current_release_id` remains `NULL`.

Neon's CLI environment is stored separately from the backend environment. The backend loads `backend/.env`; it does not implicitly consume another directory's connection strings. Keep owner URLs and Realtime secrets out of frontend code, logs, and public assets. Never reuse an owner credential for either application role.

### Dedicated database and role setup (only if absent; requires explicit production authorization)

The SQL in `provisioning/` is prepared for manual use; this permissions remediation did not connect to Neon or execute it. Recheck the selected project, branch, database, roles, ownership, and privileges before each manual step. Run [`00_preflight.sql`](./provisioning/00_preflight.sql) in the SQL Editor connected to `neondb`. If the intended database or roles already exist, do not run their creation scripts; verify their identity and inspect unexpected objects instead of modifying them.

1. In Neon SQL Editor, select the `neondb` database on the production branch. If `portfolio_cms` is absent and the preflight shows no conflict, run only [`01_create_database.sql`](./provisioning/01_create_database.sql). `CREATE DATABASE` cannot run in a transaction; execute this one statement by itself. If the intended database already exists, do not run the creation script; inspect its owner and public objects.
2. If both application roles are absent, confirm that fact before running [`02_create_roles.sql`](./provisioning/02_create_roles.sql). The script creates roles with `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, and `NOINHERIT`, and contains no passwords. SQL-created Neon roles do not join `neon_superuser`. Set passwords only through the provider's secure role controls; never put passwords into SQL Editor history. If only one role is absent, prepare a reviewed statement for that role instead of rerunning the two-role script. If roles already exist, verify them rather than recreating or changing them.
3. Switch SQL Editor to the verified `portfolio_cms` database and run [`03_grant_database_privileges.sql`](./provisioning/03_grant_database_privileges.sql) as `neondb_owner` only after confirming the exact target and required grants. This removes `PUBLIC` database connection/temp access, withholds database/schema `CREATE` from the runtime role, and gives schema `CREATE` only to the migrator.
4. Configure the local secrets only after setting both role passwords. Use the Neon **pooled** host for runtime and the **direct** host for migrations. The backend `.env` example shows the URL shape with placeholders. Keep `PG_POOL_MAX=10`; the two instance IDs may remain blank for this verified pooled/direct Neon endpoint pair.
5. Before any schema migration, verify both URLs with `npm run pg:test:connection` plus read-only checks for `current_user`, `current_database()`, PostgreSQL version, effective privileges, and TLS authorization. Then check that the target has no unexpected tables or data.
6. Only after the schema is migrated, connect the SQL Editor as `portfolio_migrator` and run [`04_runtime_privileges.sql`](./provisioning/04_runtime_privileges.sql). The migrator owns objects it creates. This resets broad table/sequence grants, applies the table-specific permissions documented above, grants only sequence `USAGE`, and explicitly withholds the migration tracking table from `PUBLIC` and `portfolio_app`.

The local environment template uses the following names and values only as a shape; do not copy credentials from the owner URL:

```dotenv
PG_RUNTIME_URL=postgresql://portfolio_app:<URL_ENCODED_PASSWORD>@<neon-pooled-host>:5432/portfolio_cms?sslmode=require&channel_binding=require
PG_MIGRATION_URL=postgresql://portfolio_migrator:<URL_ENCODED_PASSWORD>@<neon-direct-host>:5432/portfolio_cms?sslmode=require&channel_binding=require
PG_POOL_MAX=10
PG_RUNTIME_INSTANCE_ID=
PG_MIGRATION_INSTANCE_ID=
```

The PostgreSQL config independently enforces certificate and hostname validation even when Neon supplies `sslmode=require`; `channel_binding=require` is enforced by the custom `pg` client and cannot fall back to unbound authentication. Never use a pooled endpoint for migrations, which hold a session-level advisory lock.

### Migration rehearsal and cutover sequence

The CMS provider is selected explicitly with `CMS_DATABASE_DRIVER`; it defaults to MySQL. PostgreSQL selection does not migrate or synchronize data, and there is no automatic fallback or permanent dual-write. This implementation did not switch production traffic or verify cutover safety. Keep MySQL available until a separately authorized rehearsal, data validation, application test, rollback review, and production decision are complete.

Before any production cutover:

1. Create a child Neon branch for rehearsal and provision the same database/least-privilege roles there. Take and verify restorable backups of MySQL and the Neon parent state.
2. Set `PG_RUNTIME_URL` and `PG_MIGRATION_URL` for the rehearsal branch, then run `npm run pg:migrate:status` and review every pending migration.
3. Apply schema only on the rehearsal branch with `npm run pg:migrate`. This does not transfer CMS content. Implement and rehearse a separately reviewed one-time MySQL-to-PostgreSQL data export/import, including identity sequence resets, timestamps, JSON, collation-sensitive unique values, and row/relationship/checksum comparisons.
4. Convert and test every CMS route, authentication/session workflow, release publishing, preview, and rollback against PostgreSQL. Make database selection an explicit fail-closed deployment setting only after the PostgreSQL implementation is complete. Never fall back to MySQL after a PostgreSQL failure.
5. Schedule a write freeze for final export/import and validation. Change production traffic only after parity and restore tests pass. Keep MySQL intact during the agreed rollback window; because dual writes are not used, define how post-cutover writes are reconciled before any rollback.
6. Only after the migration is accepted should the operator apply the schema to production, import final data, deploy the explicit PostgreSQL backend, and later retire MySQL under a separate approved plan.

The commands below are the existing PostgreSQL tooling, not a production migration instruction. Run them from `backend/` and only after the target branch, database, roles, secrets, backup, and approval are confirmed:

```powershell
npm run pg:test:connection
npm run pg:migrate:status
npm run pg:migrate
```

`pg:migrate:status` is read-only. `pg:migrate` applies transactional DDL to the database named by `PG_MIGRATION_URL`; it is intentionally not run as part of Neon setup. The original MySQL database, schema, credentials, migration files, active routes, and commands remain unchanged.

## Retired MySQL codebase

MySQL runtime code, `mysql2`, legacy MySQL migration files, and one-time transfer utilities have been removed from the repository now that Neon PostgreSQL parity and production cutover are verified. The local MySQL `portfolio_cms` database itself remains untouched as a cold read-only reference backup. Production (`krishna-portfolio-cms-api` on Render) runs exclusively on Neon PostgreSQL (`CMS_DATABASE_DRIVER=postgres`, which is now the default and only supported driver).
