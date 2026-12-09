const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const { readMigrations } = require("../src/db/postgres/migration-runner");

const backendRoot = path.resolve(__dirname, "..");
const postgresDirectory = path.join(backendRoot, "src", "db", "postgres", "migrations");
const provisioningDirectory = path.join(backendRoot, "src", "db", "postgres", "provisioning");

const EXPECTED_TABLES = [
  "admin_audit_log",
  "admin_roles",
  "admin_sessions",
  "admins",
  "background_settings",
  "certifications",
  "content_releases",
  "content_revision_history",
  "education_entries",
  "experience_entries",
  "homepage_content",
  "homepage_featured_projects",
  "learning_milestones",
  "media_assets",
  "profile_media",
  "profiles",
  "project_categories",
  "project_category_assignments",
  "project_content_items",
  "project_media",
  "project_technologies",
  "projects",
  "publication_history",
  "resume_content",
  "roles",
  "sections",
  "site_publication",
  "skill_categories",
  "skills",
  "social_links",
  "technologies",
  "theme_settings"
];

const EXPECTED_UPDATED_AT_TABLES = [
  "admins",
  "background_settings",
  "certifications",
  "education_entries",
  "experience_entries",
  "homepage_content",
  "learning_milestones",
  "media_assets",
  "profiles",
  "project_categories",
  "project_content_items",
  "projects",
  "resume_content",
  "sections",
  "site_publication",
  "skill_categories",
  "skills",
  "social_links",
  "theme_settings"
];

const EXPECTED_ENUM_CHECKS = {
  "admins.status": ["active", "disabled"],
  "content_releases.status": ["draft", "published", "archived"],
  "publication_history.action": ["publish", "rollback"],
  "project_content_items.item_type": ["feature", "contribution"],
  "media_assets.mime_type": ["image/jpeg", "image/png", "image/webp", "image/avif"],
  "theme_settings.heading_font": ["Space Grotesk", "Inter", "JetBrains Mono"],
  "theme_settings.body_font": ["Space Grotesk", "Inter", "JetBrains Mono"],
  "theme_settings.accent_font": ["Space Grotesk", "Inter", "JetBrains Mono"],
  "theme_settings.card_surface": ["solid", "translucent"]
};

const getTableNames = (sql) => [...sql.matchAll(/CREATE TABLE\s+(?:public\.)?([a-z_][a-z0-9_]*)\s*\(/gi)]
  .map((match) => match[1].toLowerCase());

const splitTableElements = (body) => {
  const elements = [];
  let depth = 0;
  let inString = false;
  let start = 0;
  for (let index = 0; index < body.length; index += 1) {
    const character = body[index];
    if (inString) {
      if (character === "'" && body[index + 1] === "'") {
        index += 1;
      } else if (character === "'") {
        inString = false;
      }
    } else if (character === "'") {
      inString = true;
    } else if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;
    } else if (character === "," && depth === 0) {
      elements.push(body.slice(start, index).trim());
      start = index + 1;
    }
  }
  const trailing = body.slice(start).trim();
  if (trailing) elements.push(trailing);
  return elements;
};

const getTableDefinitions = (sql) => {
  const tables = new Map();
  const tableStart = /CREATE TABLE\s+(?:public\.)?([a-z_][a-z0-9_]*)\s*\(/gi;
  for (const match of sql.matchAll(tableStart)) {
    const name = match[1].toLowerCase();
    let index = match.index + match[0].length;
    let depth = 1;
    let inString = false;
    while (index < sql.length && depth > 0) {
      const character = sql[index];
      if (inString) {
        if (character === "'" && sql[index + 1] === "'") index += 1;
        else if (character === "'") inString = false;
      } else if (character === "'") {
        inString = true;
      } else if (character === "(") {
        depth += 1;
      } else if (character === ")") {
        depth -= 1;
      }
      index += 1;
    }
    const body = sql.slice(match.index + match[0].length, index - 1);
    const elements = splitTableElements(body);
    const columns = [];
    const columnDefinitions = new Map();
    let primaryKey = null;

    for (const element of elements) {
      if (/^PRIMARY KEY\s*\(/i.test(element)) {
        primaryKey = element.replace(/^PRIMARY KEY\s*\(([^)]+)\)$/i, "$1").replace(/\s/g, "").toLowerCase();
      } else if (!/^(?:CONSTRAINT|UNIQUE|KEY|INDEX|FOREIGN|CHECK)\b/i.test(element)) {
        const columnName = element.split(/\s+/)[0].replaceAll('"', "").toLowerCase();
        columns.push(columnName);
        columnDefinitions.set(columnName, element);
      }
    }
    tables.set(name, { columns, columnDefinitions, elements, primaryKey });
  }
  return tables;
};

test("PostgreSQL migration inventory defines all six migrations and 32 application tables", async () => {
  const migrations = await readMigrations(postgresDirectory);
  const postgresSql = migrations.map(({ sql }) => sql).join("\n");
  const postgresTables = getTableNames(postgresSql).sort();

  assert.equal(migrations.length, 6);
  assert.deepEqual(migrations.map(({ migrationId }) => migrationId), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(postgresTables, EXPECTED_TABLES);
});

test("PostgreSQL tables define primary keys, foreign keys, and partial active-slot unique index", async () => {
  const postgresSql = (await readMigrations(postgresDirectory)).map(({ sql }) => sql).join("\n");
  const tables = getTableDefinitions(postgresSql);

  for (const tableName of EXPECTED_TABLES) {
    assert.ok(tables.get(tableName)?.primaryKey, `${tableName} must define a primary key`);
  }

  const foreignKeys = [...postgresSql.matchAll(
    /CONSTRAINT\s+(fk_[a-z0-9_]+)\s+FOREIGN KEY\s*\(/gi
  )];
  assert.equal(foreignKeys.length, 41);

  assert.equal(tables.get("content_releases").columnDefinitions.has("active_slot"), false);
  assert.match(
    postgresSql,
    /CREATE UNIQUE INDEX uq_content_releases_active_slot\s+ON public\.content_releases \(status\)\s+WHERE status IN \('draft', 'published'\)/i
  );
});

test("PostgreSQL updated-at triggers, ICU collation, JSONB, and pure PostgreSQL syntax are enforced", async () => {
  const postgresSql = (await readMigrations(postgresDirectory)).map(({ sql }) => sql).join("\n");
  const triggers = [...postgresSql.matchAll(
    /CREATE TRIGGER trg_([a-z0-9_]+)_updated_at/gi
  )].map((match) => match[1].toLowerCase()).sort();

  assert.deepEqual(triggers, EXPECTED_UPDATED_AT_TABLES);
  assert.match(postgresSql, /to_jsonb\(NEW\)\s*-\s*'updated_at'[\s\S]*?to_jsonb\(OLD\)\s*-\s*'updated_at'/i);
  assert.match(postgresSql, /NEW\.updated_at\s*:=\s*statement_timestamp\(\)/i);
  assert.match(postgresSql, /CREATE COLLATION public\.cms_unicode_ci[\s\S]*?deterministic = false/i);
  assert.match(postgresSql, /content_snapshot JSONB NOT NULL/i);
  assert.doesNotMatch(postgresSql, /AUTO_INCREMENT|ENGINE=InnoDB|CHARACTER SET|UNSIGNED|REGEXP|`|\?/i);
});

test("PostgreSQL CHECK constraints enforce enum values and bounded integer ranges", async () => {
  const postgresSql = (await readMigrations(postgresDirectory)).map(({ sql }) => sql).join("\n");
  const postgresTables = getTableDefinitions(postgresSql);

  for (const [key, expectedValues] of Object.entries(EXPECTED_ENUM_CHECKS)) {
    const [table, column] = key.split(".");
    const check = postgresTables.get(table).elements.find((element) => (
      /^CONSTRAINT\s+[a-z0-9_]+\s+CHECK/i.test(element) &&
      new RegExp(`\\b${column}\\s+IN\\s*\\(`, "i").test(element)
    ));
    assert.ok(check, `${key} check`);
    const values = new RegExp(`\\b${column}\\s+IN\\s*\\(([^)]*)\\)`, "i").exec(check)?.[1];
    assert.deepEqual(
      [...values.matchAll(/'((?:''|[^'])*)'/g)].map((match) => match[1].replace(/''/g, "'")),
      expectedValues,
      `${key} enum order and values`
    );
  }

  assert.match(postgresTables.get("sections").elements.join("\n"), /sort_order BETWEEN 0 AND 65535/i);
  assert.match(postgresTables.get("admins").elements.join("\n"), /failed_login_count BETWEEN 0 AND 65535/i);
  assert.match(postgresTables.get("media_assets").elements.join("\n"), /width_px BETWEEN 1 AND 4294967295/i);
  assert.match(postgresTables.get("media_assets").elements.join("\n"), /height_px BETWEEN 1 AND 4294967295/i);
});

test("Neon provisioning SQL creates only least-privilege roles and blocks runtime DDL", async () => {
  const preflight = await fs.readFile(path.join(provisioningDirectory, "00_preflight.sql"), "utf8");
  const database = await fs.readFile(path.join(provisioningDirectory, "01_create_database.sql"), "utf8");
  const roles = await fs.readFile(path.join(provisioningDirectory, "02_create_roles.sql"), "utf8");
  const grants = await fs.readFile(path.join(provisioningDirectory, "03_grant_database_privileges.sql"), "utf8");
  const runtime = await fs.readFile(path.join(provisioningDirectory, "04_runtime_privileges.sql"), "utf8");

  assert.match(preflight, /current_database\(\)/i);
  assert.match(preflight, /pg_database/i);
  assert.match(preflight, /pg_roles/i);
  assert.doesNotMatch(
    preflight,
    /^\s*(?:CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|TRUNCATE|GRANT|REVOKE)\s/im
  );
  assert.match(database, /^CREATE DATABASE portfolio_cms OWNER neondb_owner;\s*$/i);
  assert.match(roles, /CREATE ROLE portfolio_app[\s\S]*?NOSUPERUSER[\s\S]*?NOCREATEDB[\s\S]*?NOCREATEROLE[\s\S]*?NOINHERIT/i);
  assert.match(roles, /CREATE ROLE portfolio_migrator[\s\S]*?NOSUPERUSER[\s\S]*?NOCREATEDB[\s\S]*?NOCREATEROLE[\s\S]*?NOINHERIT/i);
  assert.doesNotMatch(roles, /\b(?:SUPERUSER|CREATEDB|CREATEROLE)\b/i);
  assert.doesNotMatch([database, roles, grants, runtime].join("\n"), /\b(?:DROP|TRUNCATE)\b/i);
  assert.match(grants, /REVOKE CREATE ON SCHEMA public FROM PUBLIC, portfolio_app/i);
  assert.match(grants, /GRANT CREATE ON SCHEMA public TO portfolio_migrator/i);
  assert.match(runtime, /ALTER DEFAULT PRIVILEGES(?: FOR ROLE portfolio_migrator)? IN SCHEMA public/i);
  assert.match(runtime, /REVOKE ALL PRIVILEGES ON TABLE public\.cms_schema_migrations\s+FROM PUBLIC, portfolio_app/i);
});

test("PostgreSQL HTTPS checks use case-insensitive matching without relaxing HTTPS-only validation", async () => {
  const postgresSql = (await readMigrations(postgresDirectory)).map(({ sql }) => sql).join("\n");
  const checks = [...postgresSql.matchAll(
    /COLLATE "C"\s+(~\*|~)\s+'([^']+)'/g
  )].filter(([, , pattern]) => pattern.startsWith("^https://"));

  assert.equal(checks.length, 5);
  assert.ok(checks.every(([, operator]) => operator === "~*"));
});
