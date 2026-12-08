const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {
  acquireMigrationLock,
  ensureTrackingTable,
  readAppliedMigrations,
  readMigrations,
  runMigrations,
  verifyAppliedMigrations
} = require("../src/db/postgres/migration-runner");

const makeTempDirectory = async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "portfolio-postgres-migrations-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return directory;
};

const writeMigration = async (directory, name = "001_test_schema.sql", sql = "CREATE TABLE public.test_table (id integer);") => {
  await fs.writeFile(path.join(directory, name), sql, "utf8");
  return { filename: name, sql, migrationId: Number(name.slice(0, 3)) };
};

const silentLogger = () => {
  const lines = [];
  return {
    lines,
    log: (...args) => lines.push(args.join(" ")),
    error: (...args) => lines.push(args.join(" "))
  };
};

const makeFakeDatabase = ({
  acquired = true,
  released = true,
  existingRows = [],
  trackingExists = false,
  failSql,
  failTrackingRevoke = false,
  failRollback = false
} = {}) => {
  const queries = [];
  let appliedRows = [...existingRows];
  let pendingRows;
  let pendingTableExists;
  let tableExists = trackingExists;
  let releaseError;
  let ended = false;
  let connectCount = 0;
  let releaseCount = 0;
  const client = {
    async query(sql, values = []) {
      const statement = sql.trim();
      queries.push({ statement, values });
      if (statement.startsWith("SELECT pg_try_advisory_lock")) {
        return { rows: [{ acquired }] };
      }
      if (statement.startsWith("SELECT pg_advisory_unlock")) {
        return { rows: [{ released }] };
      }
      if (statement === "BEGIN") {
        pendingRows = [...appliedRows];
        pendingTableExists = tableExists;
        return { rows: [] };
      }
      if (failTrackingRevoke &&
          statement.startsWith("REVOKE ALL PRIVILEGES ON TABLE public.cms_schema_migrations")) {
        throw Object.assign(new Error("simulated privilege error"), { code: "42501" });
      }
      if (statement === failSql) {
        throw Object.assign(new Error("simulated SQL error"), { code: "42601" });
      }
      if (statement.startsWith("CREATE TABLE IF NOT EXISTS public.cms_schema_migrations")) {
        if (pendingTableExists === undefined) tableExists = true;
        else pendingTableExists = true;
        return { rows: [] };
      }
      if (statement.startsWith("SELECT migration_id, filename")) {
        if (!tableExists) {
          throw Object.assign(new Error("table missing"), { code: "42P01" });
        }
        return { rows: [...appliedRows] };
      }
      if (statement.startsWith("INSERT INTO public.cms_schema_migrations")) {
        pendingRows.push({
          migration_id: values[0],
          filename: values[1],
          checksum_sha256: values[2],
          duration_ms: values[3],
          applied_at: new Date("2026-01-01T00:00:00.000Z")
        });
        return { rows: [] };
      }
      if (statement === "COMMIT") {
        if (pendingRows !== undefined) appliedRows = pendingRows;
        if (pendingTableExists !== undefined) tableExists = pendingTableExists;
        pendingRows = undefined;
        pendingTableExists = undefined;
        return { rows: [] };
      }
      if (statement === "ROLLBACK") {
        if (failRollback) throw Object.assign(new Error("simulated rollback error"), { code: "ECONNRESET" });
        pendingRows = undefined;
        pendingTableExists = undefined;
        return { rows: [] };
      }
      return { rows: [] };
    },
    release(error) {
      releaseCount += 1;
      releaseError = error;
    }
  };
  const pool = {
    async connect() {
      connectCount += 1;
      return client;
    },
    async end() {
      ended = true;
    }
  };
  return {
    client,
    pool,
    queries,
    get appliedRows() { return appliedRows; },
    get tableExists() { return tableExists; },
    get ended() { return ended; },
    get releaseError() { return releaseError; },
    get connectCount() { return connectCount; },
    get releaseCount() { return releaseCount; }
  };
};

test("PostgreSQL migration files are ordered and SHA-256 checksums are generated", async () => {
  const migrations = await readMigrations();
  assert.equal(migrations.length, 6);
  assert.deepEqual(migrations.map(({ migrationId }) => migrationId), [1, 2, 3, 4, 5, 6]);
  for (const migration of migrations) {
    assert.equal(
      migration.checksum,
      crypto.createHash("sha256").update(migration.sql.replace(/\r\n/g, "\n"), "utf8").digest("hex")
    );
  }
});

test("LF and CRLF migration files have identical checksums while content edits remain detectable", async (t) => {
  const lfDirectory = await makeTempDirectory(t);
  const crlfDirectory = await makeTempDirectory(t);
  const changedDirectory = await makeTempDirectory(t);
  const lfSql = "CREATE TABLE public.test_table (id integer);\n-- stable content\n";
  await writeMigration(lfDirectory, "001_test_schema.sql", lfSql);
  await writeMigration(crlfDirectory, "001_test_schema.sql", lfSql.replace(/\n/g, "\r\n"));
  await writeMigration(changedDirectory, "001_test_schema.sql", lfSql.replace("stable", "changed"));

  const [lf, crlf, changed] = await Promise.all([
    readMigrations(lfDirectory),
    readMigrations(crlfDirectory),
    readMigrations(changedDirectory)
  ]);
  assert.equal(lf[0].checksum, crlf[0].checksum);
  assert.notEqual(lf[0].checksum, changed[0].checksum);
});

test("duplicate migration sequences are rejected", async (t) => {
  const directory = await makeTempDirectory(t);
  await writeMigration(directory, "001_first.sql");
  await writeMigration(directory, "001_second.sql");
  await assert.rejects(readMigrations(directory), { code: "PG_MIGRATION_SEQUENCE_DUPLICATE" });
});

test("migration discovery rejects zero and accepts valid positive identifiers", async (t) => {
  const validDirectory = await makeTempDirectory(t);
  await writeMigration(validDirectory, "001_first.sql");
  await writeMigration(validDirectory, "999_last.sql");
  assert.deepEqual(
    (await readMigrations(validDirectory)).map(({ migrationId }) => migrationId),
    [1, 999]
  );

  const invalidDirectory = await makeTempDirectory(t);
  await writeMigration(invalidDirectory, "000_invalid.sql");
  await assert.rejects(readMigrations(invalidDirectory), { code: "PG_MIGRATION_ID_INVALID" });
});

test("applied migration changes and missing migration files are rejected", () => {
  const migration = {
    migrationId: 1,
    filename: "001_example.sql",
    checksum: "a".repeat(64)
  };
  assert.throws(() => verifyAppliedMigrations(
    [{ ...migration, checksum: "b".repeat(64) }],
    new Map([[migration.filename, { migration_id: 1, checksum_sha256: migration.checksum }]])
  ), { code: "PG_MIGRATION_CHECKSUM_MISMATCH" });
  assert.throws(() => verifyAppliedMigrations(
    [],
    new Map([[migration.filename, { migration_id: 1, checksum_sha256: migration.checksum }]])
  ), { code: "PG_MIGRATION_FILE_MISSING" });
});

test("legacy Windows checksums remain verifiable after checksum normalization", async (t) => {
  const directory = await makeTempDirectory(t);
  const lfSql = "CREATE TABLE public.test_table (id integer);\n";
  await writeMigration(directory, "001_test_schema.sql", lfSql);
  const [migration] = await readMigrations(directory);
  const legacyWindowsChecksum = crypto
    .createHash("sha256")
    .update(lfSql.replace(/\n/g, "\r\n"), "utf8")
    .digest("hex");

  assert.doesNotThrow(() => verifyAppliedMigrations([migration], new Map([[
    migration.filename,
    { migration_id: migration.migrationId, checksum_sha256: legacyWindowsChecksum }
  ]])));
  assert.throws(() => verifyAppliedMigrations([{
    ...migration,
    sql: lfSql.replace("integer", "bigint")
  }], new Map([[
    migration.filename,
    { migration_id: migration.migrationId, checksum_sha256: legacyWindowsChecksum }
  ]])), { code: "PG_MIGRATION_CHECKSUM_MISMATCH" });
});

test("migration tracking reads an empty state when its table does not exist", async () => {
  const result = await readAppliedMigrations({
    async query() {
      throw Object.assign(new Error("table missing"), { code: "42P01" });
    }
  });
  assert.equal(result.size, 0);
});

test("migration up records a successful migration in the same committed transaction", async (t) => {
  const directory = await makeTempDirectory(t);
  const migration = await writeMigration(directory);
  const fake = makeFakeDatabase();
  const logger = silentLogger();

  await runMigrations("up", {
    createPool: () => fake.pool,
    logger,
    migrationsDirectory: directory
  });

  const statements = fake.queries.map(({ statement }) => statement);
  assert.ok(statements.indexOf("BEGIN") < statements.indexOf(migration.sql));
  assert.ok(statements.indexOf(migration.sql) < statements.findIndex((statement) => statement.startsWith("INSERT INTO public.cms_schema_migrations")));
  assert.ok(statements.lastIndexOf("COMMIT") > statements.indexOf(migration.sql));
  assert.ok(statements.some((statement) => statement.startsWith("CREATE TABLE IF NOT EXISTS public.cms_schema_migrations")));
  assert.ok(statements.some((statement) => statement.startsWith("SELECT pg_try_advisory_lock")));
  assert.ok(statements.some((statement) => statement.startsWith("SELECT pg_advisory_unlock")));
  assert.ok(statements.some((statement) => statement.startsWith("REVOKE ALL PRIVILEGES ON TABLE public.cms_schema_migrations")));
  const trackingBegin = statements.indexOf("BEGIN");
  const trackingCreate = statements.findIndex((statement) => statement.startsWith("CREATE TABLE IF NOT EXISTS public.cms_schema_migrations"));
  const trackingRevoke = statements.findIndex((statement) => statement.startsWith("REVOKE ALL PRIVILEGES ON TABLE public.cms_schema_migrations"));
  const trackingCommit = statements.indexOf("COMMIT");
  assert.ok(trackingBegin < trackingCreate && trackingCreate < trackingRevoke && trackingRevoke < trackingCommit);
  assert.equal(fake.appliedRows.length, 1);
  assert.equal(fake.appliedRows[0].filename, migration.filename);
  assert.equal(fake.ended, true);
  assert.equal(fake.connectCount, 1);
  assert.equal(fake.releaseCount, 1);
  assert.match(logger.lines.at(-1), /migrations are up to date/);
});

test("migration up skips applied files after checksum verification", async (t) => {
  const directory = await makeTempDirectory(t);
  const migration = await writeMigration(directory);
  const checksum = crypto.createHash("sha256").update(migration.sql).digest("hex");
  const fake = makeFakeDatabase({
    trackingExists: true,
    existingRows: [{
      migration_id: migration.migrationId,
      filename: migration.filename,
      checksum_sha256: checksum,
      applied_at: new Date("2026-01-01T00:00:00.000Z"),
      duration_ms: 10
    }]
  });

  await runMigrations("up", {
    createPool: () => fake.pool,
    logger: silentLogger(),
    migrationsDirectory: directory
  });

  const statements = fake.queries.map(({ statement }) => statement);
  assert.equal(statements.includes(migration.sql), false);
  assert.equal(statements.filter((statement) => statement === "BEGIN").length, 1);
  assert.ok(statements.some((statement) => statement.startsWith("REVOKE ALL PRIVILEGES ON TABLE public.cms_schema_migrations")));
  assert.equal(fake.appliedRows.length, 1);
});

test("tracking-table privilege failure rolls back creation and prevents migrations", async (t) => {
  const directory = await makeTempDirectory(t);
  const migration = await writeMigration(directory);
  const fake = makeFakeDatabase({ failTrackingRevoke: true });

  await assert.rejects(runMigrations("up", {
    createPool: () => fake.pool,
    logger: silentLogger(),
    migrationsDirectory: directory
  }), { code: "42501" });

  const statements = fake.queries.map(({ statement }) => statement);
  assert.ok(statements.indexOf("BEGIN") <
    statements.findIndex((statement) => statement.startsWith("CREATE TABLE IF NOT EXISTS public.cms_schema_migrations")));
  assert.ok(statements.some((statement) => statement === "ROLLBACK"));
  assert.equal(statements.includes(migration.sql), false);
  assert.equal(fake.tableExists, false);
  assert.equal(fake.appliedRows.length, 0);
});

test("failed rollback of tracking-table protection discards the migration connection", async (t) => {
  const directory = await makeTempDirectory(t);
  await writeMigration(directory);
  const fake = makeFakeDatabase({ failTrackingRevoke: true, failRollback: true });

  await assert.rejects(runMigrations("up", {
    createPool: () => fake.pool,
    logger: silentLogger(),
    migrationsDirectory: directory
  }), { code: "42501" });

  assert.equal(fake.releaseError?.code, "ECONNRESET");
  assert.equal(fake.releaseCount, 1);
  assert.equal(fake.ended, true);
});

test("failed migration rolls back, releases its lock, and is not recorded", async (t) => {
  const directory = await makeTempDirectory(t);
  const migration = await writeMigration(directory);
  const fake = makeFakeDatabase({ failSql: migration.sql });

  await assert.rejects(runMigrations("up", {
    createPool: () => fake.pool,
    logger: silentLogger(),
    migrationsDirectory: directory
  }), (error) => {
    assert.equal(error.code, "42601");
    assert.equal(error.migrationName, migration.filename);
    return true;
  });

  const statements = fake.queries.map(({ statement }) => statement);
  assert.ok(statements.includes("ROLLBACK"));
  assert.ok(statements.some((statement) => statement.startsWith("SELECT pg_advisory_unlock")));
  assert.equal(fake.appliedRows.length, 0);
  assert.equal(fake.ended, true);
});

test("a later migration failure leaves earlier committed migrations recorded", async (t) => {
  const directory = await makeTempDirectory(t);
  const first = await writeMigration(directory, "001_first.sql", "CREATE TABLE public.first_table (id integer);");
  const second = await writeMigration(directory, "002_second.sql", "CREATE TABLE public.second_table (id integer);");
  const fake = makeFakeDatabase({ failSql: second.sql });

  await assert.rejects(runMigrations("up", {
    createPool: () => fake.pool,
    logger: silentLogger(),
    migrationsDirectory: directory
  }), { code: "42601" });

  assert.deepEqual(fake.appliedRows.map(({ filename }) => filename), [first.filename]);
  assert.equal(fake.queries.filter(({ statement }) => statement === "COMMIT").length, 2);
  assert.equal(fake.queries.filter(({ statement }) => statement === "ROLLBACK").length, 1);
});

test("migration status is read-only and reports applied and pending files", async (t) => {
  const directory = await makeTempDirectory(t);
  const migration = await writeMigration(directory);
  const checksum = crypto.createHash("sha256").update(migration.sql).digest("hex");
  const fake = makeFakeDatabase({
    trackingExists: true,
    existingRows: [{
      migration_id: 1,
      filename: migration.filename,
      checksum_sha256: checksum,
      applied_at: new Date("2026-01-01T00:00:00.000Z"),
      duration_ms: 12
    }]
  });
  await writeMigration(directory, "002_pending.sql", "CREATE TABLE public.pending_table (id integer);");
  const logger = silentLogger();

  await runMigrations("status", {
    createPool: () => fake.pool,
    logger,
    migrationsDirectory: directory
  });

  const statements = fake.queries.map(({ statement }) => statement);
  assert.equal(statements.some((statement) => statement.startsWith("CREATE TABLE")), false);
  assert.equal(statements.some((statement) => statement.includes("pg_advisory")), false);
  assert.ok(logger.lines.some((line) => line.startsWith(`applied  ${migration.filename}`)));
  assert.ok(logger.lines.some((line) => line.startsWith("pending  002_pending.sql")));
  assert.equal(fake.ended, true);
});

test("advisory lock acquisition times out and releases only when held", async () => {
  let attempts = 0;
  await assert.rejects(acquireMigrationLock({
    async query() {
      attempts += 1;
      return { rows: [{ acquired: false }] };
    }
  }, {
    timeoutMs: 2,
    retryMs: 1,
    wait: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
  }), { code: "PG_MIGRATION_LOCK_TIMEOUT" });
  assert.ok(attempts >= 1);

  let released = false;
  const client = {
    async query() {
      return { rows: [{ released: true }] };
    }
  };
  await assert.doesNotReject(async () => {
    await require("../src/db/postgres/migration-runner").releaseMigrationLock(client);
    released = true;
  });
  assert.equal(released, true);
});

test("advisory locks use a stable identifier and prevent a second client from acquiring", async () => {
  let held = false;
  const lockClient = {
    async query(sql, values = []) {
      if (sql.startsWith("SELECT pg_try_advisory_lock")) {
        assert.deepEqual(values, [0x504f5254, 0x434d5301]);
        if (held) return { rows: [{ acquired: false }] };
        held = true;
        return { rows: [{ acquired: true }] };
      }
      if (sql.startsWith("SELECT pg_advisory_unlock")) {
        assert.deepEqual(values, [0x504f5254, 0x434d5301]);
        held = false;
        return { rows: [{ released: true }] };
      }
      throw new Error("Unexpected lock query");
    }
  };
  await acquireMigrationLock(lockClient);
  await assert.rejects(acquireMigrationLock(lockClient, {
    timeoutMs: 0,
    retryMs: 1
  }), { code: "PG_MIGRATION_LOCK_TIMEOUT" });
  await require("../src/db/postgres/migration-runner").releaseMigrationLock(lockClient);
  await assert.doesNotReject(acquireMigrationLock(lockClient));
});

test("connection failures invalidate the checked-out migration client", async (t) => {
  const directory = await makeTempDirectory(t);
  await writeMigration(directory);
  const fake = makeFakeDatabase();
  fake.client.query = async (sql, values = []) => {
    fake.queries.push({ statement: sql.trim(), values });
    throw Object.assign(new Error("connection lost"), { code: "ECONNRESET" });
  };

  await assert.rejects(runMigrations("up", {
    createPool: () => fake.pool,
    logger: silentLogger(),
    migrationsDirectory: directory
  }), { code: "ECONNRESET" });
  assert.equal(fake.releaseError?.code, "ECONNRESET");
  assert.equal(fake.releaseCount, 1);
  assert.equal(fake.ended, true);
});

test("failed rollback and failed lock release discard the migration connection", async (t) => {
  const directory = await makeTempDirectory(t);
  const migration = await writeMigration(directory);
  const rollbackFailure = makeFakeDatabase({ failSql: migration.sql, failRollback: true });

  await assert.rejects(runMigrations("up", {
    createPool: () => rollbackFailure.pool,
    logger: silentLogger(),
    migrationsDirectory: directory
  }));
  assert.ok(rollbackFailure.releaseError);
  assert.equal(rollbackFailure.ended, true);

  const lockReleaseFailure = makeFakeDatabase({ released: false });
  await assert.rejects(runMigrations("up", {
    createPool: () => lockReleaseFailure.pool,
    logger: silentLogger(),
    migrationsDirectory: directory
  }), { code: "PG_MIGRATION_LOCK_NOT_HELD" });
  assert.ok(lockReleaseFailure.releaseError);
  assert.equal(lockReleaseFailure.ended, true);
});

test("tracking table definition records migration id, filename, checksum, timestamp, and duration", async () => {
  const statements = [];
  await ensureTrackingTable({
    async query(sql) {
      statements.push(sql);
      return { rows: [] };
    }
  });
  assert.equal(statements[0], "BEGIN");
  const ddl = statements[1];
  assert.match(ddl, /migration_id INTEGER PRIMARY KEY/i);
  assert.match(ddl, /filename VARCHAR\(255\)/i);
  assert.match(ddl, /checksum_sha256 CHAR\(64\)/i);
  assert.match(ddl, /applied_at TIMESTAMPTZ/i);
  assert.match(ddl, /duration_ms BIGINT/i);
  assert.match(statements[2], /^REVOKE ALL PRIVILEGES ON TABLE public\.cms_schema_migrations FROM PUBLIC, portfolio_app$/i);
  assert.equal(statements[3], "COMMIT");
});
