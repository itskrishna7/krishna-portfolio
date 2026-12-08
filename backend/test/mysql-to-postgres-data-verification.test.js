const assert = require("node:assert/strict");
const test = require("node:test");
const {
  EXCLUDED_MYSQL_COLUMNS,
  INSERT_ORDER,
  formatReport,
  normalizeValue,
  verifyData
} = require("../src/db/mysql-to-postgres-data-verification");

const sourceSpecialColumns = [
  { column_name: "id", data_type: "bigint", column_type: "bigint unsigned" },
  { column_name: "date_value", data_type: "date", column_type: "date" },
  { column_name: "created_at", data_type: "timestamp", column_type: "timestamp(3)" },
  { column_name: "metadata", data_type: "json", column_type: "json" },
  { column_name: "enabled", data_type: "tinyint", column_type: "tinyint(1)" },
  { column_name: "byte_size", data_type: "bigint", column_type: "bigint unsigned" },
  { column_name: "item_uuid", data_type: "char", column_type: "char(36)" },
  { column_name: "amount", data_type: "decimal", column_type: "decimal(4,2)" },
  { column_name: "password_hash", data_type: "varchar", column_type: "varchar(255)" }
];
const targetSpecialColumns = [
  { column_name: "id", data_type: "bigint", udt_name: "int8" },
  { column_name: "date_value", data_type: "date", udt_name: "date" },
  { column_name: "created_at", data_type: "timestamp with time zone", udt_name: "timestamptz" },
  { column_name: "metadata", data_type: "jsonb", udt_name: "jsonb" },
  { column_name: "enabled", data_type: "boolean", udt_name: "bool" },
  { column_name: "byte_size", data_type: "bigint", udt_name: "int8" },
  { column_name: "item_uuid", data_type: "uuid", udt_name: "uuid" },
  { column_name: "amount", data_type: "numeric", udt_name: "numeric" },
  { column_name: "password_hash", data_type: "text", udt_name: "text" }
];

const createMockPools = ({ mysqlDatabase = "portfolio_cms", postgresIdentity, sourceRows = {}, targetRows = {} } = {}) => {
  const events = [];
  const mysqlQueries = [];
  const postgresQueries = [];
  const defaultSourceColumns = [
    { column_name: "id", data_type: "char", column_type: "char(36)" }
  ];
  const defaultTargetColumns = [
    { column_name: "id", data_type: "uuid", udt_name: "uuid" }
  ];
  const mysqlConnection = {
    async query(sql, values) {
      mysqlQueries.push({ sql, values });
      if (sql.includes("SELECT DATABASE()")) {
        events.push("mysql:identity");
        return [[{ database_name: mysqlDatabase }], []];
      }
      if (sql.includes("information_schema.COLUMNS")) {
        events.push("mysql:columns");
        const table = values[0];
        if (table === "admin_audit_log") return [sourceSpecialColumns, []];
        if (table === "profiles") {
          return [[
            ...defaultSourceColumns,
            { column_name: "display_name", data_type: "varchar", column_type: "varchar(120)" }
          ], []];
        }
        if (table === "content_releases") {
          return [[
            ...defaultSourceColumns,
            { column_name: "active_slot", data_type: "tinyint", column_type: "tinyint(1)" }
          ], []];
        }
        return [defaultSourceColumns, []];
      }
      if (sql.includes("information_schema.KEY_COLUMN_USAGE")) {
        const table = values[0];
        return [[{ column_name: "id" }], []];
      }
      const table = /FROM `([a-z_]+)`/.exec(sql)?.[1];
      if (table) {
        events.push(`mysql:rows:${table}`);
        return [sourceRows[table] || [], []];
      }
      return [[], []];
    },
    async beginTransaction() {
      events.push("mysql:begin");
    },
    async rollback() {
      events.push("mysql:rollback");
    },
    release() {
      events.push("mysql:release");
    }
  };
  const postgresClient = {
    async query(sql, values) {
      postgresQueries.push({ sql, values });
      if (sql.startsWith("SELECT current_database()")) {
        events.push("postgres:identity");
        return {
          rows: [{
            database_name: postgresIdentity?.database_name || "portfolio_cms",
            role_name: postgresIdentity?.role_name || "portfolio_migrator"
          }]
        };
      }
      if (sql.includes("FROM information_schema.columns")) {
        events.push("postgres:columns");
        const table = values[1];
        if (table === "admin_audit_log") return { rows: targetSpecialColumns };
        if (table === "profiles") {
          return {
            rows: [
              ...defaultTargetColumns,
              { column_name: "display_name", data_type: "text", udt_name: "text" }
            ]
          };
        }
        return { rows: defaultTargetColumns };
      }
      if (sql.includes("FROM information_schema.table_constraints")) {
        return { rows: [{ column_name: "id" }] };
      }
      const table = /FROM public\."([a-z_]+)"/.exec(sql)?.[1];
      if (table) {
        events.push(`postgres:rows:${table}`);
        return { rows: targetRows[table] || [] };
      }
      return { rows: [] };
    },
    release() {
      events.push("postgres:release");
    }
  };
  return {
    events,
    mysqlQueries,
    postgresQueries,
    mysqlPool: { async getConnection() { return mysqlConnection; } },
    postgresPool: { async connect() { return postgresClient; } }
  };
};

test("normalizes cross-provider DATE, timestamp, JSON, boolean, UUID, BIGINT, and decimal values", () => {
  assert.equal(normalizeValue(new Date("2026-01-02T00:15:00.000Z"), { data_type: "date" }), "2026-01-02");
  assert.equal(normalizeValue(null, { data_type: "date" }), null);
  assert.equal(
    normalizeValue(new Date("2026-01-02T03:04:05.123Z"), { data_type: "timestamp with time zone" }),
    "2026-01-02T03:04:05.123Z"
  );
  assert.equal(normalizeValue({ z: 2, a: 1 }, { data_type: "jsonb", udt_name: "jsonb" }), "{\"a\":1,\"z\":2}");
  assert.equal(normalizeValue(1, { data_type: "boolean" }), true);
  assert.equal(normalizeValue("00000000-0000-4000-8000-000000000ABC", { data_type: "uuid" }), "00000000-0000-4000-8000-000000000abc");
  assert.equal(normalizeValue("9007199254740993", { data_type: "bigint", udt_name: "int8" }), "9007199254740993");
  assert.equal(normalizeValue("1.2300", { data_type: "numeric" }), "1.23");
});

test("verifies all 29 transferable tables in read-only snapshots and reports differences without values", async () => {
  const sourceSensitiveHash = "source-password-hash-must-not-be-printed";
  const targetSensitiveHash = "target-password-hash-must-not-be-printed";
  const sourceRows = {
    admin_audit_log: [{
      id: "9007199254740993",
      date_value: new Date("2026-02-03T00:15:00.000Z"),
      created_at: new Date("2026-02-03T12:34:56.123Z"),
      metadata: { z: 2, a: 1 },
      enabled: 1,
      byte_size: "9007199254740995",
      item_uuid: "00000000-0000-4000-8000-000000000ABC",
      amount: "1.20",
      password_hash: sourceSensitiveHash
    }],
    profiles: [
      { id: "00000000-0000-4000-8000-000000000001", display_name: "first" },
      { id: "00000000-0000-4000-8000-000000000002", display_name: "second" }
    ],
    content_releases: [{ id: "00000000-0000-4000-8000-000000000010", active_slot: 1 }]
  };
  const targetRows = {
    admin_audit_log: [{
      id: "9007199254740993",
      date_value: "2026-02-03",
      created_at: new Date("2026-02-03T12:34:56.123Z"),
      metadata: { a: 1, z: 2 },
      enabled: true,
      byte_size: "9007199254740995",
      item_uuid: "00000000-0000-4000-8000-000000000abc",
      amount: "1.2",
      password_hash: targetSensitiveHash
    }],
    profiles: [
      { id: "00000000-0000-4000-8000-000000000002", display_name: "changed" },
      { id: "00000000-0000-4000-8000-000000000003", display_name: "third" }
    ],
    content_releases: [{ id: "00000000-0000-4000-8000-000000000010" }]
  };
  const mocks = createMockPools({ sourceRows, targetRows });
  const report = await verifyData({
    mysqlPool: mocks.mysqlPool,
    postgresPool: mocks.postgresPool,
    configuredMysqlDatabase: "portfolio_cms"
  });
  const output = formatReport(report);

  assert.equal(INSERT_ORDER.length, 29);
  assert.equal(report.summary.tablesChecked, 29);
  assert.equal(report.summary.rowsMissing, 1);
  assert.equal(report.summary.rowsExtra, 1);
  assert.equal(report.summary.rowsDiffering, 2);
  assert.deepEqual(report.tables.profiles.missingRows, [1]);
  assert.deepEqual(report.tables.profiles.extraRows, [3]);
  assert.deepEqual(report.tables.profiles.differingRows, [{ row: 2, columns: ["display_name"] }]);
  assert.deepEqual(report.tables.admin_audit_log.differingRows, [{
    row: 1,
    columns: ["password_hash"]
  }]);
  assert.equal(report.tables.content_releases.schemaDifferences, null);
  assert.ok(EXCLUDED_MYSQL_COLUMNS.has("active_slot"));
  assert.match(output, /admin_audit_log\s+1 \/ 1/);
  assert.deepEqual(
    mocks.mysqlQueries.find(({ sql }) => sql.includes("information_schema.COLUMNS")).values,
    ["admins"]
  );
  assert.deepEqual(
    mocks.postgresQueries.find(({ sql }) => sql.includes("FROM information_schema.columns")).values,
    ["public", "admins"]
  );
  assert.doesNotMatch(
    mocks.mysqlQueries.find(({ sql }) => sql.includes("FROM `content_releases`")).sql,
    /active_slot/
  );
  assert.match(
    mocks.mysqlQueries.find(({ sql }) => sql.includes("FROM `admin_audit_log`")).sql,
    /CAST\(`id` AS CHAR\) AS `id`/
  );
  assert.ok(mocks.events.indexOf("mysql:identity") < mocks.events.indexOf("mysql:columns"));
  assert.ok(mocks.events.indexOf("postgres:identity") < mocks.events.indexOf("postgres:columns"));
  assert.ok(mocks.events.indexOf("postgres:identity") < mocks.events.indexOf("mysql:columns"));
  assert.ok(mocks.mysqlQueries.some(({ sql }) => sql.includes("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")));
  assert.ok(mocks.postgresQueries.some(({ sql }) => sql === "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY"));
  assert.ok(mocks.events.includes("mysql:rollback"));
  assert.ok(mocks.postgresQueries.some(({ sql }) => sql === "COMMIT"));
  assert.equal(
    mocks.mysqlQueries.some(({ sql }) => /^(INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE)\b/i.test(sql.trim())),
    false
  );
  assert.equal(
    mocks.postgresQueries.some(({ sql }) => /^(INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE)\b/i.test(sql.trim())),
    false
  );
  assert.doesNotMatch(output, /source-password-hash|target-password-hash/);
  assert.match(output, /differing columns password_hash/);
});

test("rejects an incorrect source identity before reading application tables", async () => {
  const mocks = createMockPools({ mysqlDatabase: "wrong_database" });

  await assert.rejects(verifyData({
    mysqlPool: mocks.mysqlPool,
    postgresPool: mocks.postgresPool,
    configuredMysqlDatabase: "portfolio_cms"
  }), { code: "DATA_VERIFY_MYSQL_IDENTITY_INVALID" });

  assert.equal(mocks.mysqlQueries.some(({ sql }) => sql.includes("information_schema")), false);
  assert.equal(mocks.mysqlQueries.some(({ sql }) => /FROM `/.test(sql)), false);
  assert.ok(mocks.events.includes("mysql:rollback"));
  assert.ok(mocks.postgresQueries.some(({ sql }) => sql === "ROLLBACK"));
});

test("rejects an incorrect PostgreSQL identity before reading application tables", async () => {
  const mocks = createMockPools({
    postgresIdentity: { database_name: "unexpected_database", role_name: "portfolio_migrator" }
  });

  await assert.rejects(verifyData({
    mysqlPool: mocks.mysqlPool,
    postgresPool: mocks.postgresPool,
    configuredMysqlDatabase: "portfolio_cms"
  }), { code: "DATA_VERIFY_POSTGRES_IDENTITY_INVALID" });

  assert.equal(mocks.mysqlQueries.some(({ sql }) => sql.includes("information_schema")), false);
  assert.equal(mocks.postgresQueries.some(({ sql }) => sql.includes("information_schema")), false);
  assert.ok(mocks.events.includes("mysql:rollback"));
  assert.ok(mocks.postgresQueries.some(({ sql }) => sql === "ROLLBACK"));
});
