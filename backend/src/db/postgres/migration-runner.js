const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createPostgresMigrationPool } = require("./migration-pool");

const MIGRATIONS_DIRECTORY = path.join(__dirname, "migrations");
const MIGRATION_TABLE = "public.cms_schema_migrations";
const MIGRATION_PATTERN = /^(\d{3})_[a-z0-9_]+\.sql$/;
const LOCK_KEY = Object.freeze([0x504f5254, 0x434d5301]);
const LOCK_TIMEOUT_MS = 30000;
const LOCK_RETRY_MS = 250;

const makeError = (code, message, extra = {}) => Object.assign(new Error(message), { code, ...extra });

const normalizeMigrationContent = (sql) => sql.replace(/\r\n/g, "\n");
const hashMigrationContent = (sql) => crypto.createHash("sha256").update(sql, "utf8").digest("hex");
const checksumMigration = (sql) => hashMigrationContent(normalizeMigrationContent(sql));
const acceptedMigrationChecksums = (migration) => {
  if (typeof migration.sql !== "string") return new Set([migration.checksum]);
  const normalizedSql = normalizeMigrationContent(migration.sql);
  return new Set([
    migration.checksum,
    hashMigrationContent(migration.sql),
    hashMigrationContent(normalizedSql.replace(/\n/g, "\r\n"))
  ]);
};

const isConnectionFailure = (error) => (
  typeof error?.code === "string" &&
  (/^08[A-Z0-9]{3}$/.test(error.code) ||
    /^57P0[123]$/.test(error.code) ||
    [
      "ECONNABORTED",
      "ECONNREFUSED",
      "ECONNRESET",
      "EHOSTUNREACH",
      "EAI_AGAIN",
      "ENETUNREACH",
      "ENOTFOUND",
      "EPIPE",
      "ETIMEDOUT",
      "ERR_STREAM_DESTROYED",
      "PROTOCOL_CONNECTION_LOST"
    ].includes(error.code))
);

const safeCode = (error, fallback) => (
  typeof error?.code === "string" && /^[A-Z0-9_]+$/.test(error.code)
    ? error.code
    : fallback
);

const readMigrations = async (directory = MIGRATIONS_DIRECTORY) => {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => entry.name)
    .sort();
  const seenIds = new Set();
  const migrations = [];

  for (const name of names) {
    const match = MIGRATION_PATTERN.exec(name);
    if (!match) {
      throw makeError("PG_MIGRATION_FILENAME_INVALID", `Invalid PostgreSQL migration filename: ${name}`);
    }
    const migrationId = Number(match[1]);
    if (migrationId === 0) {
      throw makeError(
        "PG_MIGRATION_ID_INVALID",
        `PostgreSQL migration identifier must be positive: ${name}`
      );
    }
    if (seenIds.has(migrationId)) {
      throw makeError("PG_MIGRATION_SEQUENCE_DUPLICATE", `Duplicate PostgreSQL migration sequence: ${match[1]}`);
    }
    seenIds.add(migrationId);

    const sql = await fs.readFile(path.join(directory, name), "utf8");
    if (!sql.trim()) {
      throw makeError("PG_MIGRATION_EMPTY", `PostgreSQL migration is empty: ${name}`);
    }
    migrations.push({
      migrationId,
      filename: name,
      sql,
      checksum: checksumMigration(sql)
    });
  }
  return migrations;
};

const ensureTrackingTable = async (client) => {
  let transactionStarted = false;
  try {
    await client.query("BEGIN");
    transactionStarted = true;
    await client.query(`
      CREATE TABLE IF NOT EXISTS ${MIGRATION_TABLE} (
        migration_id INTEGER PRIMARY KEY CHECK (migration_id BETWEEN 1 AND 999),
        filename VARCHAR(255) COLLATE "C" NOT NULL UNIQUE,
        checksum_sha256 CHAR(64) COLLATE "C" NOT NULL
          CHECK (checksum_sha256 ~ '^[a-f0-9]{64}$'),
        applied_at TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
        duration_ms BIGINT NOT NULL CHECK (duration_ms >= 0)
      )
    `);
    await client.query(
      `REVOKE ALL PRIVILEGES ON TABLE ${MIGRATION_TABLE} FROM PUBLIC, portfolio_app`
    );
    await client.query("COMMIT");
    transactionStarted = false;
  } catch (cause) {
    let clientReleaseError;
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (error) {
        clientReleaseError = makeError(
          safeCode(error, "PG_ROLLBACK_FAILED"),
          "The migration tracking-table rollback failed; discard this connection."
        );
      }
    }
    throw makeError(
      safeCode(cause, "PG_TRACKING_TABLE_SETUP_FAILED"),
      "Could not securely initialize PostgreSQL migration tracking.",
      { clientReleaseError }
    );
  }
};

const readAppliedMigrations = async (client) => {
  try {
    const result = await client.query(`
      SELECT migration_id, filename, checksum_sha256, applied_at, duration_ms
      FROM ${MIGRATION_TABLE}
      ORDER BY migration_id
    `);
    return new Map(result.rows.map((row) => [row.filename, row]));
  } catch (error) {
    if (error.code === "42P01") return new Map();
    throw error;
  }
};

const verifyAppliedMigrations = (migrations, applied) => {
  const byId = new Map(migrations.map((migration) => [migration.migrationId, migration]));
  for (const migration of migrations) {
    const record = applied.get(migration.filename);
    if (!record) continue;
    if (Number(record.migration_id) !== migration.migrationId) {
      throw makeError(
        "PG_MIGRATION_ID_MISMATCH",
        `Applied migration identifier does not match its filename: ${migration.filename}`
      );
    }
    if (!acceptedMigrationChecksums(migration).has(record.checksum_sha256)) {
      throw makeError("PG_MIGRATION_CHECKSUM_MISMATCH", `Applied migration was modified: ${migration.filename}`);
    }
  }
  for (const [filename, record] of applied) {
    const migration = byId.get(Number(record.migration_id));
    if (!migration || migration.filename !== filename) {
      throw makeError("PG_MIGRATION_FILE_MISSING", `Applied migration is missing from this checkout: ${filename}`);
    }
  }
};

const formatAppliedAt = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
};

const printStatus = (migrations, applied, logger = console) => {
  if (!migrations.length) {
    logger.log("No PostgreSQL migration files found.");
    return;
  }
  for (const migration of migrations) {
    const record = applied.get(migration.filename);
    const state = record
      ? `applied  ${migration.filename}  ${formatAppliedAt(record.applied_at)}  ${record.duration_ms} ms`
      : `pending  ${migration.filename}`;
    logger.log(state);
  }
};

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const acquireMigrationLock = async (
  client,
  { timeoutMs = LOCK_TIMEOUT_MS, retryMs = LOCK_RETRY_MS, wait = delay } = {}
) => {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    const result = await client.query(
      "SELECT pg_try_advisory_lock($1, $2) AS acquired",
      LOCK_KEY
    );
    if (result.rows[0]?.acquired === true) return;
    if (Date.now() >= deadline) {
      throw makeError("PG_MIGRATION_LOCK_TIMEOUT", "Could not acquire the PostgreSQL migration lock before timeout.");
    }
    await wait(Math.min(retryMs, Math.max(1, deadline - Date.now())));
  }
};

const releaseMigrationLock = async (client) => {
  const result = await client.query(
    "SELECT pg_advisory_unlock($1, $2) AS released",
    LOCK_KEY
  );
  if (result.rows[0]?.released !== true) {
    throw makeError("PG_MIGRATION_LOCK_NOT_HELD", "The PostgreSQL migration lock was not held by this connection.");
  }
};

const applyMigration = async (client, migration) => {
  const startedAt = process.hrtime.bigint();
  let transactionStarted = false;
  let commitStarted = false;
  let rollbackError;

  try {
    await client.query("BEGIN");
    transactionStarted = true;
    await client.query(migration.sql);
    const durationMs = Number((process.hrtime.bigint() - startedAt) / 1000000n);
    await client.query(
      `INSERT INTO ${MIGRATION_TABLE}
        (migration_id, filename, checksum_sha256, duration_ms)
       VALUES ($1, $2, $3, $4)`,
      [migration.migrationId, migration.filename, migration.checksum, durationMs]
    );
    commitStarted = true;
    await client.query("COMMIT");
    transactionStarted = false;
    return durationMs;
  } catch (cause) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (error) {
        rollbackError = makeError(
          safeCode(error, "PG_ROLLBACK_FAILED"),
          "The PostgreSQL migration rollback failed; discard this connection."
        );
      }
    }
    throw makeError(
      safeCode(cause, "PG_MIGRATION_FAILED"),
      `PostgreSQL migration failed: ${migration.filename}`,
      {
        migrationName: migration.filename,
        commitOutcomeUnknown: commitStarted,
        clientReleaseError: rollbackError
      }
    );
  }
};

const knownConfigurationCodes = new Set([
  "PG_CONFIG_MISSING",
  "PG_CONFIG_INVALID",
  "PG_ROLE_INVALID",
  "PG_DATABASE_INVALID",
  "PG_SSL_MODE_INVALID",
  "PG_SSL_VERIFICATION_REQUIRED",
  "PG_SSL_PARAMETER_DUPLICATE",
  "PG_SSL_PARAMETER_UNSUPPORTED",
  "PG_CHANNEL_BINDING_DUPLICATE",
  "PG_CHANNEL_BINDING_INVALID",
  "PG_CHANNEL_BINDING_TLS_REQUIRED",
  "PG_CHANNEL_BINDING_REQUIRED",
  "PG_CONFIG_PARAMETER_DUPLICATE",
  "PG_CONFIG_PARAMETER_UNSUPPORTED",
  "PG_DATABASE_INSTANCE_ID_INVALID",
  "PG_DATABASE_INSTANCE_MISMATCH",
  "PG_DATABASE_INSTANCE_AMBIGUOUS",
  "PG_RUNTIME_POOLER_REQUIRED",
  "PG_MIGRATION_POOLER_FORBIDDEN",
  "PG_MIGRATION_ID_INVALID",
  "PG_POOL_MAX_INVALID"
]);

const sanitizeCommandError = (error) => {
  if (knownConfigurationCodes.has(error?.code)) return error;
  if (error?.migrationName) return error;
  if (error?.code?.startsWith("PG_MIGRATION_")) return error;
  return makeError(safeCode(error, "PG_MIGRATION_COMMAND_FAILED"), "PostgreSQL migration command failed.");
};

const runMigrations = async (mode, {
  createPool = createPostgresMigrationPool,
  logger = console,
  migrationsDirectory = MIGRATIONS_DIRECTORY,
  lockOptions
} = {}) => {
  if (!["up", "status"].includes(mode)) {
    throw makeError("PG_MIGRATION_USAGE", "Usage: npm run pg:migrate | npm run pg:migrate:status");
  }

  const migrations = await readMigrations(migrationsDirectory);
  let pool;
  let client;
  let lockAcquired = false;
  let failure;
  let cleanupFailure;
  let clientReleaseError;

  try {
    pool = createPool();
    client = await pool.connect();
    if (mode === "up") {
      await acquireMigrationLock(client, lockOptions);
      lockAcquired = true;
      await ensureTrackingTable(client);
    }

    const applied = await readAppliedMigrations(client);
    verifyAppliedMigrations(migrations, applied);
    if (mode === "status") {
      printStatus(migrations, applied, logger);
    } else {
      for (const migration of migrations) {
        if (applied.has(migration.filename)) continue;
        const durationMs = await applyMigration(client, migration);
        applied.set(migration.filename, {
          migration_id: migration.migrationId,
          filename: migration.filename,
          checksum_sha256: migration.checksum,
          duration_ms: durationMs
        });
        logger.log(`Applied PostgreSQL migration: ${migration.filename}`);
      }
      logger.log("PostgreSQL migrations are up to date.");
    }
  } catch (error) {
    failure = sanitizeCommandError(error);
    clientReleaseError = error.clientReleaseError || (isConnectionFailure(error) ? error : undefined);
  } finally {
    if (client && lockAcquired) {
      try {
        await releaseMigrationLock(client);
      } catch (error) {
        cleanupFailure = sanitizeCommandError(error);
        clientReleaseError = cleanupFailure;
        logger.error("Could not release the PostgreSQL migration lock.", error.code || "UNKNOWN");
      }
    }
    if (client) {
      try {
        client.release(clientReleaseError);
      } catch (error) {
        cleanupFailure ||= sanitizeCommandError(error);
        logger.error("Could not return the PostgreSQL migration connection safely.", error.code || "UNKNOWN");
      }
    }
    if (pool) {
      try {
        await pool.end();
      } catch (error) {
        cleanupFailure ||= sanitizeCommandError(error);
        logger.error("Could not close the PostgreSQL migration pool safely.", error.code || "UNKNOWN");
      }
    }
  }

  if (failure) throw failure;
  if (cleanupFailure) throw cleanupFailure;
};

module.exports = {
  MIGRATION_TABLE,
  acquireMigrationLock,
  applyMigration,
  ensureTrackingTable,
  printStatus,
  readAppliedMigrations,
  readMigrations,
  releaseMigrationLock,
  runMigrations,
  verifyAppliedMigrations
};
