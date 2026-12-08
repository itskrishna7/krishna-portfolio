const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { readMigrations } = require("../src/db/migration-runner");

const backendRoot = path.resolve(__dirname, "..");

test("migration filenames are ordered, unique, and checksummed", async () => {
  const migrations = await readMigrations();
  assert.equal(migrations.length, 6);
  assert.deepEqual(
    migrations.map(({ name }) => name),
    [...migrations.map(({ name }) => name)].sort()
  );
  assert.equal(new Set(migrations.map(({ checksum }) => checksum)).size, migrations.length);
  assert.ok(migrations.every(({ checksum }) => /^[a-f0-9]{64}$/.test(checksum)));
});

test("schema migrations cover all requested CMS entity groups", async () => {
  const migrations = await readMigrations();
  const schema = migrations.map(({ sql }) => sql).join("\n");
  const expectedTables = [
    "admins", "roles", "admin_roles", "admin_sessions",
    "content_releases", "site_publication", "publication_history", "admin_audit_log",
    "content_revision_history",
    "profiles", "homepage_content", "resume_content", "sections",
    "projects", "project_categories", "project_category_assignments", "technologies",
    "project_technologies", "project_content_items", "media_assets", "project_media",
    "profile_media", "homepage_featured_projects", "skill_categories", "skills",
    "education_entries", "experience_entries", "certifications", "learning_milestones",
    "social_links", "theme_settings", "background_settings"
  ];
  for (const table of expectedTables) {
    assert.match(schema, new RegExp(`CREATE TABLE ${table} \\(`, "i"), `missing ${table}`);
  }
  assert.doesNotMatch(schema, /^\s*(DROP|TRUNCATE)\s+/im);
});

test("draft content is scoped to its release through foreign keys", async () => {
  const migrations = await readMigrations();
  const schema = migrations.map(({ sql }) => sql).join("\n");
  assert.match(schema, /PRIMARY KEY \(release_id, id\)/i);
  assert.match(schema, /FOREIGN KEY \(release_id, project_id\) REFERENCES projects \(release_id, id\)/i);
  assert.match(schema, /UNIQUE KEY uq_content_releases_active_slot \(active_slot\)/i);
  assert.match(schema, /CREATE TABLE site_publication[\s\S]*?current_release_id[\s\S]*?REFERENCES content_releases/i);
});

test("migration credentials are isolated from the runtime pool", () => {
  const migrationPool = fs.readFileSync(path.join(backendRoot, "src/db/migration-pool.js"), "utf8");
  const runtimePool = fs.readFileSync(path.join(backendRoot, "src/db/pool.js"), "utf8");
  assert.match(migrationPool, /config\.migrationDb/);
  assert.doesNotMatch(runtimePool, /migrationDb|DB_MIGRATION_/);
});

test("migration commands reject runtime-account reuse and database mismatch", () => {
  const script = `
    const { createMigrationPool } = require("./src/db/migration-pool");
    try { createMigrationPool(); process.exitCode = 2; }
    catch (error) {
      if (error.code !== process.env.EXPECT_ERROR) process.exitCode = 3;
    }
  `;
  const base = {
    ...process.env,
    NODE_ENV: "development",
    DB_HOST: "localhost",
    DB_USER: "portfolio_app",
    DB_PASSWORD: "runtime-test-only",
    DB_NAME: "portfolio_cms",
    DB_MIGRATION_HOST: "localhost",
    DB_MIGRATION_PORT: "3306",
    DB_MIGRATION_USER: "portfolio_app",
    DB_MIGRATION_PASSWORD: "migration-test-only",
    DB_MIGRATION_NAME: "portfolio_cms"
  };
  for (const [name, env] of [
    ["MIGRATION_ACCOUNT_NOT_SEPARATE", base],
    ["MIGRATION_DATABASE_MISMATCH", { ...base, DB_MIGRATION_USER: "portfolio_migrator", DB_MIGRATION_NAME: "unrelated_db" }]
  ]) {
    execFileSync(process.execPath, ["-e", script], {
      cwd: backendRoot,
      stdio: "pipe",
      env: { ...env, EXPECT_ERROR: name }
    });
  }
});

test("pool security settings vary by environment without opening a connection", () => {
  const script = `
    const assert = require("node:assert/strict");
    const { getPool, closePool } = require("./src/db/pool");
    const connection = getPool().pool.config.connectionConfig;
    assert.equal(connection.allowPublicKeyRetrieval, process.env.EXPECT_RETRIEVAL === "true");
    assert.equal(connection.connectTimeout, 60000);
    if (process.env.EXPECT_TLS === "true") assert.equal(connection.ssl.rejectUnauthorized, true);
    else assert.equal(Boolean(connection.ssl), false);
    closePool().catch(() => process.exit(1));
  `;
  const cases = [
    { NODE_ENV: "development", DB_HOST: "localhost", EXPECT_RETRIEVAL: "true", EXPECT_TLS: "false" },
    { NODE_ENV: "development", DB_HOST: "db.example.test", EXPECT_RETRIEVAL: "false", EXPECT_TLS: "true" },
    { NODE_ENV: "production", DB_HOST: "localhost", EXPECT_RETRIEVAL: "false", EXPECT_TLS: "true" }
  ];

  for (const entry of cases) {
    execFileSync(process.execPath, ["-e", script], {
      cwd: backendRoot,
      stdio: "pipe",
      env: {
        ...process.env,
        ...entry,
        DB_USER: "cms-test-user",
        DB_PASSWORD: "not-a-real-credential",
        DB_NAME: "cms_test",
        DB_MIGRATION_HOST: "",
        DB_MIGRATION_USER: "",
        DB_MIGRATION_PASSWORD: "",
        DB_MIGRATION_NAME: ""
      }
    });

    test("migration pool verifies TLS for remote development databases and allows cold starts", () => {
      const script = `
        const assert = require("node:assert/strict");
        const { createMigrationPool } = require("./src/db/migration-pool");
        const pool = createMigrationPool();
        const connection = pool.pool.config.connectionConfig;
        assert.equal(connection.connectTimeout, 60000);
        if (process.env.EXPECT_TLS === "true") assert.equal(connection.ssl.rejectUnauthorized, true);
        else assert.equal(Boolean(connection.ssl), false);
        pool.end().catch(() => process.exit(1));
      `;
      const cases = [
        { NODE_ENV: "development", DB_MIGRATION_HOST: "localhost", EXPECT_TLS: "false" },
        { NODE_ENV: "development", DB_MIGRATION_HOST: "db.example.test", EXPECT_TLS: "true" },
        { NODE_ENV: "production", DB_MIGRATION_HOST: "localhost", EXPECT_TLS: "true" }
      ];

      for (const entry of cases) {
        execFileSync(process.execPath, ["-e", script], {
          cwd: backendRoot,
          stdio: "pipe",
          env: {
            ...process.env,
            ...entry,
            DB_HOST: "localhost",
            DB_USER: "cms-test-user",
            DB_PASSWORD: "not-a-real-credential",
            DB_NAME: "cms_test",
            DB_MIGRATION_PORT: "3306",
            DB_MIGRATION_USER: "cms-migrator-test",
            DB_MIGRATION_PASSWORD: "not-a-real-credential",
            DB_MIGRATION_NAME: "cms_test"
          }
        });
      }
    });
  }
});
