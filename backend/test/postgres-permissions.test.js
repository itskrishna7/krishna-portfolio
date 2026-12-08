const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const { readMigrations } = require("../src/db/postgres/migration-runner");

const backendRoot = path.resolve(__dirname, "..");
const runtimePrivilegesPath = path.join(
  backendRoot,
  "src",
  "db",
  "postgres",
  "provisioning",
  "04_runtime_privileges.sql"
);
const setupPath = path.resolve(backendRoot, "..", "database", "postgresql-setup.sql.txt");
const sorted = (values) => [...values].sort();

test("runtime table grants match the existing CMS operations and all 32 schema tables", async () => {
  const runtimeSql = await fs.readFile(runtimePrivilegesPath, "utf8");
  const migrations = await readMigrations();
  const schemaSql = migrations.map(({ sql }) => sql).join("\n");
  const expected = new Map([
    ["roles", ["SELECT"]],
    ["admins", ["SELECT", "INSERT", "UPDATE"]],
    ["admin_roles", ["SELECT", "INSERT"]],
    ["admin_sessions", ["SELECT", "INSERT", "UPDATE"]],
    ["content_releases", ["SELECT", "INSERT", "UPDATE", "DELETE"]],
    ["site_publication", ["SELECT", "UPDATE"]],
    ["publication_history", ["INSERT"]],
    ["admin_audit_log", ["INSERT"]],
    ["profiles", ["SELECT", "INSERT", "DELETE"]],
    ["homepage_content", ["SELECT", "INSERT", "DELETE"]],
    ["resume_content", ["SELECT", "INSERT", "DELETE"]],
    ["sections", ["SELECT", "INSERT", "DELETE"]],
    ["projects", ["SELECT", "INSERT", "DELETE"]],
    ["project_categories", ["SELECT", "INSERT", "DELETE"]],
    ["project_category_assignments", ["SELECT", "INSERT", "DELETE"]],
    ["technologies", ["SELECT", "INSERT", "DELETE"]],
    ["project_technologies", ["SELECT", "INSERT", "DELETE"]],
    ["project_content_items", ["SELECT", "INSERT", "DELETE"]],
    ["homepage_featured_projects", ["SELECT", "INSERT", "DELETE"]],
    ["skill_categories", ["SELECT", "INSERT", "DELETE"]],
    ["skills", ["SELECT", "INSERT", "DELETE"]],
    ["education_entries", ["SELECT", "INSERT", "DELETE"]],
    ["experience_entries", ["SELECT", "INSERT", "DELETE"]],
    ["certifications", ["SELECT", "INSERT", "DELETE"]],
    ["learning_milestones", ["SELECT", "INSERT", "DELETE"]],
    ["social_links", ["SELECT", "INSERT", "DELETE"]],
    ["theme_settings", ["SELECT", "INSERT", "DELETE"]],
    ["background_settings", ["SELECT", "INSERT", "DELETE"]],
    ["media_assets", ["SELECT"]],
    ["content_revision_history", ["SELECT", "INSERT"]]
  ]);
  const actual = new Map([...runtimeSql.matchAll(
    /GRANT\s+([A-Z,\s]+?)\s+ON TABLE public\.([a-z0-9_]+) TO portfolio_app;/gi
  )].map(([, privileges, table]) => [
    table.toLowerCase(),
    sorted(privileges.split(",").map((privilege) => privilege.trim().toUpperCase()))
  ]));
  const schemaTables = [...schemaSql.matchAll(/CREATE TABLE public\.([a-z0-9_]+)\s*\(/gi)]
    .map(([, table]) => table.toLowerCase());
  const ungrantedTables = new Set(["project_media", "profile_media"]);

  assert.equal(schemaTables.length, 32);
  assert.deepEqual([...actual].sort(), [...expected].map(([table, privileges]) => [
    table,
    sorted(privileges)
  ]).sort());
  assert.deepEqual(sorted([...expected.keys(), ...ungrantedTables]), sorted(schemaTables));
  assert.equal(actual.has("project_media"), false);
  assert.equal(actual.has("profile_media"), false);
  assert.doesNotMatch(runtimeSql, /GRANT\s+(?:SELECT|INSERT|UPDATE|DELETE).*ON ALL TABLES/i);
  assert.doesNotMatch(runtimeSql, /GRANT CREATE[\s\S]*?TO portfolio_app/i);
});

test("append-only history and migration metadata have no runtime update or delete grants", async () => {
  const runtimeSql = await fs.readFile(runtimePrivilegesPath, "utf8");
  const grants = new Map([...runtimeSql.matchAll(
    /GRANT\s+([A-Z,\s]+?)\s+ON TABLE public\.([a-z0-9_]+) TO portfolio_app;/gi
  )].map(([, privileges, table]) => [
    table.toLowerCase(),
    new Set(privileges.split(",").map((privilege) => privilege.trim().toUpperCase()))
  ]));

  for (const table of ["admin_audit_log", "publication_history", "content_revision_history"]) {
    assert.equal(grants.get(table).has("UPDATE"), false, `${table} must be append-only`);
    assert.equal(grants.get(table).has("DELETE"), false, `${table} must be append-only`);
  }
  assert.deepEqual(sorted(grants.get("admin_audit_log")), ["INSERT"]);
  assert.deepEqual(sorted(grants.get("publication_history")), ["INSERT"]);
  assert.deepEqual(sorted(grants.get("content_revision_history")), ["INSERT", "SELECT"]);

  assert.match(runtimeSql, /REVOKE ALL PRIVILEGES ON TABLE public\.cms_schema_migrations\s+FROM PUBLIC, portfolio_app;/i);
  assert.match(runtimeSql, /REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public\s+FROM PUBLIC, portfolio_app;/i);
  assert.doesNotMatch(runtimeSql, /GRANT\s+(?:SELECT|INSERT|UPDATE|DELETE)[^;]*cms_schema_migrations/i);
});

test("runtime sequence access is USAGE-only and default table grants stay closed", async () => {
  const runtimeSql = await fs.readFile(runtimePrivilegesPath, "utf8");
  assert.match(runtimeSql, /GRANT USAGE ON SEQUENCE public\.admin_audit_log_id_seq TO portfolio_app;/i);
  assert.match(runtimeSql, /GRANT USAGE ON SEQUENCES TO portfolio_app;/i);
  assert.doesNotMatch(runtimeSql, /GRANT[^;]*\b(?:SELECT|UPDATE)\b[^;]*ON (?:ALL )?SEQUENCES/i);
  assert.match(runtimeSql, /ALTER DEFAULT PRIVILEGES[\s\S]*?REVOKE ALL ON TABLES FROM PUBLIC, portfolio_app;/i);
  assert.match(runtimeSql, /ALTER DEFAULT PRIVILEGES[\s\S]*?REVOKE ALL ON SEQUENCES FROM PUBLIC, portfolio_app;/i);
});

test("legacy PostgreSQL setup contains no passwords or broad runtime table grants", async () => {
  const setupSql = await fs.readFile(setupPath, "utf8");
  assert.doesNotMatch(setupSql, /\bPASSWORD\s+'/i);
  assert.match(setupSql, /REVOKE ALL ON TABLES FROM PUBLIC, portfolio_app/i);
  assert.match(setupSql, /GRANT USAGE ON SEQUENCES TO portfolio_app/i);
  assert.match(setupSql, /04_runtime_privileges\.sql/i);
  assert.doesNotMatch(setupSql, /GRANT\s+(?:SELECT|INSERT|UPDATE|DELETE)[^;]*ON TABLES TO portfolio_app/i);
});
