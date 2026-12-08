const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const config = require("../config/env");
const { createMigrationPool } = require("./migration-pool");

const MIGRATIONS_DIRECTORY = path.join(__dirname, "migrations");
const MIGRATION_LOCK = "portfolio_cms_schema_migrations";
const MIGRATION_TABLE = "cms_schema_migrations";
const MIGRATION_PATTERN = /^\d{3}_[a-z0-9_]+\.sql$/;

const readMigrations = async () => {
  const names = (await fs.readdir(MIGRATIONS_DIRECTORY))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const seenPrefixes = new Set();
  const migrations = [];

  for (const name of names) {
    if (!MIGRATION_PATTERN.test(name)) {
      throw new Error(`Invalid migration filename: ${name}`);
    }
    const prefix = name.slice(0, 3);
    if (seenPrefixes.has(prefix)) {
      throw new Error(`Duplicate migration sequence: ${prefix}`);
    }
    seenPrefixes.add(prefix);
    const sql = await fs.readFile(path.join(MIGRATIONS_DIRECTORY, name), "utf8");
    migrations.push({
      name,
      sql,
      checksum: crypto.createHash("sha256").update(sql).digest("hex")
    });
  }
  return migrations;
};

const ensureTrackingTable = async (connection) => {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS ${MIGRATION_TABLE} (
      migration_name VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      checksum CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      applied_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (migration_name)
    ) ENGINE=InnoDB DEFAULT CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  `);
};

const readAppliedMigrations = async (connection) => {
  try {
    const [rows] = await connection.query(
      `SELECT migration_name, checksum, applied_at FROM ${MIGRATION_TABLE} ORDER BY migration_name`
    );
    return new Map(rows.map((row) => [row.migration_name, row]));
  } catch (error) {
    if (error.code === "ER_NO_SUCH_TABLE") return new Map();
    throw error;
  }
};

const verifyAppliedChecksums = (migrations, applied) => {
  for (const migration of migrations) {
    const record = applied.get(migration.name);
    if (record && record.checksum !== migration.checksum) {
      const error = new Error(`Applied migration was modified: ${migration.name}`);
      error.code = "MIGRATION_CHECKSUM_MISMATCH";
      throw error;
    }
  }
  for (const name of applied.keys()) {
    if (!migrations.some((migration) => migration.name === name)) {
      const error = new Error(`Applied migration is missing from this checkout: ${name}`);
      error.code = "MIGRATION_FILE_MISSING";
      throw error;
    }
  }
};

const printStatus = (migrations, applied) => {
  if (!migrations.length) {
    console.log("No migration files found.");
    return;
  }
  for (const migration of migrations) {
    const record = applied.get(migration.name);
    console.log(`${record ? "applied" : "pending"}  ${migration.name}${record ? `  ${record.applied_at.toISOString()}` : ""}`);
  }
};

const runMigrations = async (mode) => {
  if (!["up", "status"].includes(mode)) {
    throw new Error("Usage: npm run migrate | npm run migrate:status");
  }
  const migrations = await readMigrations();
  const pool = createMigrationPool();
  let connection;
  let acquiredLock = false;

  try {
    connection = await pool.getConnection();
    if (mode === "up") {
      const [lockRows] = await connection.execute("SELECT GET_LOCK(?, 30) AS acquired", [MIGRATION_LOCK]);
      if (lockRows[0]?.acquired !== 1) {
        const error = new Error("Could not acquire the database migration lock.");
        error.code = "MIGRATION_LOCK_UNAVAILABLE";
        throw error;
      }
      acquiredLock = true;
      await ensureTrackingTable(connection);
    }

    const applied = await readAppliedMigrations(connection);
    verifyAppliedChecksums(migrations, applied);
    if (mode === "status") {
      printStatus(migrations, applied);
      return;
    }

    for (const migration of migrations) {
      if (applied.has(migration.name)) continue;
      try {
        await connection.query(migration.sql);
        await connection.execute(
          `INSERT INTO ${MIGRATION_TABLE} (migration_name, checksum) VALUES (?, ?)`,
          [migration.name, migration.checksum]
        );
        console.log(`Applied migration: ${migration.name}`);
      } catch (cause) {
        const error = new Error(`Migration failed: ${migration.name}`);
        error.code = cause.code || "MIGRATION_FAILED";
        error.migrationName = migration.name;
        throw error;
      }
    }
    console.log("Database migrations are up to date.");
  } finally {
    if (connection && acquiredLock) {
      try {
        await connection.execute("SELECT RELEASE_LOCK(?)", [MIGRATION_LOCK]);
      } catch (error) {
        console.error("Could not release the migration lock:", error.code || "UNKNOWN");
      }
    }
    connection?.release();
    await pool.end();
  }
};

module.exports = { readMigrations, runMigrations };
