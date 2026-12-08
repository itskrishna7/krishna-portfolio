const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const test = require("node:test");
const {
  APPLICATION_TABLES,
  EXPECTED_SOURCE_COUNTS,
  INSERT_ORDER,
  PRESEEDED_ROLES,
  formatPlan,
  insertTableRows,
  normalizeRow,
  orderReleasesByParent,
  parseArguments,
  queryMysqlRows,
  readPostgresBaseline,
  readSourceRows,
  resetAuditIdentity,
  runDataMigration,
  verifyPostgresCounts
} = require("../src/db/mysql-to-postgres-data-migration");

test("the transfer allowlist omits roles, sessions, publication pointer, and migration tracking", () => {
  assert.equal(APPLICATION_TABLES.length, 32);
  assert.equal(INSERT_ORDER.length, 29);
  assert.equal(new Set(INSERT_ORDER).size, INSERT_ORDER.length);
  assert.equal(INSERT_ORDER.includes("admin_sessions"), false);
  assert.equal(INSERT_ORDER.includes("roles"), false);
  assert.equal(INSERT_ORDER.includes("site_publication"), false);
  assert.equal(INSERT_ORDER.includes("cms_schema_migrations"), false);
  assert.equal(EXPECTED_SOURCE_COUNTS.admin_sessions, 2);
  assert.deepEqual(PRESEEDED_ROLES.map(([code]) => code), [
    "administrator", "editor", "owner", "publisher"
  ]);
});

test("explicit apply is required and unsupported CLI arguments are rejected", () => {
  assert.deepEqual(parseArguments([]), { help: false, apply: false });
  assert.deepEqual(parseArguments(["--apply"]), { help: false, apply: true });
  assert.deepEqual(parseArguments(["--help"]), { help: true, apply: false });
  assert.throws(() => parseArguments(["--apply", "--force"]), {
    code: "DATA_MIGRATION_ARGUMENT_INVALID"
  });
});

test("release rows are inserted parent-first and invalid parent graphs fail closed", () => {
  const rows = [
    { id: "child", parent_release_id: "parent" },
    { id: "root", parent_release_id: null },
    { id: "parent", parent_release_id: "root" }
  ];
  assert.deepEqual(orderReleasesByParent(rows).map(({ id }) => id), [
    "root", "parent", "child"
  ]);
  assert.throws(
    () => orderReleasesByParent([{ id: "orphan", parent_release_id: "missing" }]),
    { code: "DATA_MIGRATION_RELEASE_PARENT_INVALID" }
  );
  assert.throws(
    () => orderReleasesByParent([
      { id: "a", parent_release_id: "b" },
      { id: "b", parent_release_id: "a" }
    ]),
    { code: "DATA_MIGRATION_RELEASE_PARENT_INVALID" }
  );
});

test("MySQL audit identifiers are selected as strings to preserve BIGINT values", async () => {
  let observedSql;
  const connection = {
    async query(sql) {
      observedSql = sql;
      return [[{ id: "18446744073709551614" }], [{ name: "id" }]];
    }
  };
  const result = await queryMysqlRows(connection, "admin_audit_log");
  assert.match(observedSql, /CAST\(`id` AS CHAR\) AS `id`/);
  assert.equal(result.rows[0].id, "18446744073709551614");
});

test("source-only generated release columns are excluded from PostgreSQL inserts", async () => {
  const sourceCounts = { ...EXPECTED_SOURCE_COUNTS };
  const connection = {
    async query(sql) {
      const table = /FROM `([a-z_]+)`/.exec(sql)?.[1];
      const columns = table === "content_releases"
        ? ["id", "parent_release_id", "active_slot"]
        : table === "admin_audit_log"
          ? ["id", "actor_admin_id", "action", "entity_type", "entity_id", "release_id", "request_id", "metadata", "created_at"]
          : ["id"];
      const rows = table === "content_releases"
        ? [{ id: "release", parent_release_id: null, active_slot: null }]
        : Array.from({ length: sourceCounts[table] }, (_unused, index) => ({ id: `${table}-${index}` }));
      return [rows, columns.map((name) => ({ name }))];
    }
  };
  const rowsByTable = await readSourceRows(connection, sourceCounts);
  assert.deepEqual(rowsByTable.content_releases.columns, ["id", "parent_release_id"]);
  assert.equal(Object.hasOwn(rowsByTable.content_releases.rows[0], "active_slot"), true);
  assert.equal(Object.hasOwn(rowsByTable, "admin_sessions"), false);
  assert.equal(Object.hasOwn(rowsByTable, "site_publication"), false);
});

test("row normalization preserves exact values and converts MySQL boolean representations", () => {
  const passwordHash = "$argon2id$preserved-test-hash";
  const metadata = { event: "auth", items: [1, 2] };
  const timestamp = new Date("2026-01-02T03:04:05.000Z");
  const row = normalizeRow({
    password_hash: passwordHash,
    is_visible: 1,
    is_current: "0",
    created_at: timestamp,
    metadata
  }, ["password_hash", "is_visible", "is_current", "created_at", "metadata"]);

  assert.equal(row.password_hash, passwordHash);
  assert.equal(row.is_visible, true);
  assert.equal(row.is_current, false);
  assert.equal(row.created_at, timestamp);
  assert.equal(row.created_at.toISOString(), "2026-01-02T03:04:05.000Z");
  assert.equal(row.metadata, metadata);
  assert.throws(
    () => normalizeRow({ present: undefined }, ["missing"]),
    { code: "DATA_MIGRATION_SOURCE_COLUMN_MISSING" }
  );
  assert.throws(
    () => normalizeRow({ is_visible: "unexpected" }, ["is_visible"]),
    { code: "DATA_MIGRATION_BOOLEAN_INVALID" }
  );
});

test("date-only allowlisted fields become UTC calendar dates and preserve nulls", () => {
  const date = new Date("2026-01-02T00:15:00.000Z");
  const dateFieldsByTable = {
    education_entries: ["start_date", "end_date"],
    experience_entries: ["start_date", "end_date"],
    certifications: ["issue_date", "expiry_date"],
    learning_milestones: ["achieved_at"]
  };

  for (const [table, fields] of Object.entries(dateFieldsByTable)) {
    for (const field of fields) {
      const normalized = normalizeRow({ [field]: date }, [field], table);
      assert.equal(normalized[field], "2026-01-02", `${table}.${field}`);

      const nullDate = normalizeRow({ [field]: null }, [field], table);
      assert.equal(nullDate[field], null, `${table}.${field}`);
    }
  }
});

test("date-only conversion uses UTC rather than the process local timezone", () => {
  const modulePath = require.resolve("../src/db/mysql-to-postgres-data-migration");
  const script = `
    const { normalizeRow } = require(${JSON.stringify(modulePath)});
    const value = new Date("2026-01-02T00:15:00.000Z");
    const localDate = [
      value.getFullYear(),
      String(value.getMonth() + 1).padStart(2, "0"),
      String(value.getDate()).padStart(2, "0")
    ].join("-");
    const normalized = normalizeRow(
      { start_date: value },
      ["start_date"],
      "education_entries"
    );
    process.stdout.write(JSON.stringify({ localDate, date: normalized.start_date }));
  `;
  const result = JSON.parse(execFileSync(process.execPath, ["-e", script], {
    encoding: "utf8",
    env: { ...process.env, TZ: "America/Los_Angeles" }
  }));

  assert.equal(result.localDate, "2026-01-01");
  assert.equal(result.date, "2026-01-02");
});

test("bulk insert uses normalized date values as parameterized values", async () => {
  const calls = [];
  const columns = ["release_id", "start_date", "end_date", "created_at"];
  const client = {
    async query(sql, values) {
      if (sql.includes("information_schema.columns")) {
        return { rows: columns.map((column_name) => ({ column_name })) };
      }
      calls.push({ sql, values });
      return { rowCount: 1, rows: [] };
    }
  };
  const timestamp = new Date("2026-01-02T03:04:05.000Z");
  await insertTableRows(client, "education_entries", {
    columns,
    rows: [{
      release_id: "release-id",
      start_date: new Date("2026-01-02T00:15:00.000Z"),
      end_date: null,
      created_at: timestamp
    }]
  });

  assert.match(calls[0].sql, /VALUES \(\$1, \$2, \$3, \$4\)/);
  assert.deepEqual(calls[0].values, ["release-id", "2026-01-02", null, timestamp]);
});

test("non-date Date values remain unchanged even when their column name is date-like", () => {
  const timestamp = new Date("2026-01-02T00:15:00.000Z");
  const normalized = normalizeRow({ created_at: timestamp }, ["created_at"], "education_entries");
  assert.equal(normalized.created_at, timestamp);

  const unlistedDateField = normalizeRow(
    { issue_date: timestamp },
    ["issue_date"],
    "education_entries"
  );
  assert.equal(unlistedDateField.issue_date, timestamp);
});

test("bulk insert retains JSON and timestamps and uses the PostgreSQL column list", async () => {
  const calls = [];
  const columns = [
    "id", "actor_admin_id", "action", "entity_type", "entity_id",
    "release_id", "request_id", "metadata", "created_at"
  ];
  const client = {
    async query(sql, values) {
      if (sql.includes("information_schema.columns")) {
        return { rows: columns.map((column_name) => ({ column_name })) };
      }
      calls.push({ sql, values });
      return { rowCount: 1, rows: [] };
    }
  };
  const metadata = { event: "auth", details: ["login", "verified"] };
  await insertTableRows(client, "admin_audit_log", {
    columns,
    rows: [{
      id: "14",
      actor_admin_id: "bb6e5b7d-7a2b-41d1-9f36-f6b4426baab9",
      action: "admin.login",
      entity_type: "admin",
      entity_id: "bb6e5b7d-7a2b-41d1-9f36-f6b4426baab9",
      release_id: null,
      request_id: "request",
      metadata,
      created_at: new Date("2026-01-02T03:04:05.000Z")
    }]
  });
  assert.match(calls[0].sql, /INSERT INTO public\."admin_audit_log" \("id", "actor_admin_id"/);
  assert.deepEqual(calls[0].values, [
    "14",
    "bb6e5b7d-7a2b-41d1-9f36-f6b4426baab9",
    "admin.login",
    "admin",
    "bb6e5b7d-7a2b-41d1-9f36-f6b4426baab9",
    null,
    "request",
    metadata,
    new Date("2026-01-02T03:04:05.000Z")
  ]);
});

test("destination baseline requires only seeded roles and a NULL publication pointer", async () => {
  const client = {
    async query(sql) {
      if (sql.includes("current_database()")) {
        return { rows: [{ database_name: "portfolio_cms", role_name: "portfolio_migrator" }] };
      }
      if (sql.includes("FROM public.roles")) {
        return { rows: PRESEEDED_ROLES.map(([role_code, role_name]) => ({ role_code, role_name })) };
      }
      if (sql.includes("FROM public.site_publication")) {
        return { rows: [{ singleton_id: 1, current_release_id: null }] };
      }
      if (sql.includes("COUNT(*)")) {
        const table = /FROM public\."([a-z_]+)"/.exec(sql)?.[1];
        const row_count = table === "roles" ? "4" : table === "site_publication" ? "1" : "0";
        return { rows: [{ row_count }] };
      }
      throw new Error("Unexpected query.");
    }
  };
  assert.deepEqual((await readPostgresBaseline(client)).issues, []);

  const contaminatedClient = {
    ...client,
    async query(sql) {
      if (sql.includes("COUNT(*)") && sql.includes('"admins"')) {
        return { rows: [{ row_count: "1" }] };
      }
      return client.query(sql);
    }
  };
  const contaminated = await readPostgresBaseline(contaminatedClient);
  assert.ok(contaminated.issues.some((issue) => issue.includes("admins")));
});

test("audit identity restart is transactional SQL and protects signed BIGINT capacity", async () => {
  const statements = [];
  const client = {
    async query(sql) {
      statements.push(sql);
      return { rows: [] };
    }
  };
  await resetAuditIdentity(client, [{ id: "14" }, { id: "9" }]);
  assert.deepEqual(statements, [
    "ALTER TABLE public.admin_audit_log ALTER COLUMN id RESTART WITH 15"
  ]);
  await assert.rejects(
    resetAuditIdentity(client, [{ id: "18446744073709551614" }]),
    { code: "DATA_MIGRATION_AUDIT_ID_RANGE" }
  );
});

test("post-transfer count checks reject mismatches and keep sessions and publication pointer untouched", async () => {
  let actualCurrentRelease = null;
  const client = {
    async query(sql) {
      if (sql.includes("COUNT(*)")) {
        const table = /FROM public\."([a-z_]+)"/.exec(sql)?.[1];
        return { rows: [{ row_count: String(table === "roles" ? 4 : table === "site_publication" ? 1 : 0) }] };
      }
      if (sql.includes("current_release_id")) {
        return { rows: [{ current_release_id: actualCurrentRelease }] };
      }
      throw new Error("Unexpected query.");
    }
  };
  const sourceCounts = Object.fromEntries(APPLICATION_TABLES.map((table) => [
    table,
    table === "roles" ? 4 : table === "site_publication" ? 1 : table === "admin_sessions" ? 0 : 0
  ]));
  assert.equal((await verifyPostgresCounts(client, sourceCounts)).roles, 4);
  actualCurrentRelease = "unexpected-release";
  await assert.rejects(
    verifyPostgresCounts(client, sourceCounts),
    { code: "DATA_MIGRATION_PUBLICATION_CHANGED" }
  );
});

test("dry-run plan reports counts and migration exclusions without sensitive row values", () => {
  const sourceCounts = { ...EXPECTED_SOURCE_COUNTS };
  const destinationCounts = Object.fromEntries(APPLICATION_TABLES.map((table) => [
    table,
    table === "roles" ? 4 : table === "site_publication" ? 1 : 0
  ]));
  const plan = formatPlan({ sourceCounts, destinationCounts, issues: [], apply: false });
  assert.match(plan, /DRY RUN/);
  assert.match(plan, /skip sessions/);
  assert.match(plan, /retain pre-seeded roles/);
  assert.match(plan, /retain NULL pointer/);
  assert.match(plan, /Use --apply only after reviewing this plan/);
  assert.doesNotMatch(plan, /argon2|password_hash|token_hash|cms_schema_migrations/i);
});

test("dry-run execution uses read-only transactions and never issues data writes", async () => {
  const sourceQueries = [];
  const sourceConnection = {
    async query(sql) {
      sourceQueries.push(sql);
      if (sql.includes("SELECT DATABASE()")) {
        return [[{ database_name: "portfolio_cms" }], []];
      }
      if (sql.includes("FROM roles")) {
        return [PRESEEDED_ROLES.map(([role_code, role_name]) => ({ role_code, role_name })), []];
      }
      if (sql.includes("FROM admins")) {
        return [[{ id: "bb6e5b7d-7a2b-41d1-9f36-f6b4426baab9", status: "active" }], []];
      }
      if (sql.includes("FROM admin_roles")) {
        return [[{ admin_id: "bb6e5b7d-7a2b-41d1-9f36-f6b4426baab9", role_code: "owner" }], []];
      }
      if (sql.includes("FROM content_releases")) {
        return [[{
          id: "40585168-249e-495d-bddd-49fa5a172791",
          status: "draft",
          created_by: "bb6e5b7d-7a2b-41d1-9f36-f6b4426baab9"
        }], []];
      }
      if (sql.includes("FROM site_publication")) {
        return [[{ singleton_id: 1, current_release_id: null }], []];
      }
      const table = /FROM `([a-z_]+)`/.exec(sql)?.[1];
      return [[{ row_count: EXPECTED_SOURCE_COUNTS[table] }], []];
    },
    async beginTransaction() {},
    async rollback() { sourceQueries.push("ROLLBACK"); },
    release() {}
  };
  const targetQueries = [];
  const targetClient = {
    async query(sql) {
      targetQueries.push(sql);
      if (sql.includes("current_database()")) {
        return { rows: [{ database_name: "portfolio_cms", role_name: "portfolio_migrator" }] };
      }
      if (sql.includes("FROM public.roles")) {
        return { rows: PRESEEDED_ROLES.map(([role_code, role_name]) => ({ role_code, role_name })) };
      }
      if (sql.includes("FROM public.site_publication")) {
        return { rows: [{ singleton_id: 1, current_release_id: null }] };
      }
      if (sql.includes("COUNT(*)")) {
        const table = /FROM public\."([a-z_]+)"/.exec(sql)?.[1];
        return { rows: [{ row_count: String(table === "roles" ? 4 : table === "site_publication" ? 1 : 0) }] };
      }
      return { rows: [] };
    },
    release() {}
  };
  const logs = [];
  const result = await runDataMigration({
    mysqlPool: { async getConnection() { return sourceConnection; } },
    postgresPool: { async connect() { return targetClient; } },
    configuredMysqlDatabase: "portfolio_cms",
    logger: { log(message) { logs.push(message); } }
  });

  assert.deepEqual(result, { applied: false, blocked: false, issues: [] });
  assert.match(logs[0], /DRY RUN/);
  assert.ok(targetQueries.includes("BEGIN READ ONLY"));
  assert.ok(targetQueries.includes("COMMIT"));
  assert.equal(targetQueries.some((sql) => /^(INSERT|UPDATE|DELETE|ALTER)\b/.test(sql)), false);
  assert.equal(sourceQueries.some((sql) => sql.includes("SELECT *")), false);
});

test("an apply failure rolls back the destination transaction and releases both pools", async () => {
  const events = [];
  const mysqlRows = (sql) => {
    if (sql.includes("SELECT DATABASE()")) return [{ database_name: "portfolio_cms" }];
    const table = /FROM [`"]([a-z_]+)[`"]/.exec(sql)?.[1];
    if (sql.includes("COUNT(*)")) {
      if (!Object.hasOwn(EXPECTED_SOURCE_COUNTS, table)) {
        throw new Error(`Unexpected source count query for ${table}.`);
      }
      return [{ row_count: EXPECTED_SOURCE_COUNTS[table] }];
    }
    if (sql.includes("FROM roles")) {
      return PRESEEDED_ROLES.map(([role_code, role_name]) => ({ role_code, role_name }));
    }
    if (sql.includes("FROM admins")) {
      return [{ id: "bb6e5b7d-7a2b-41d1-9f36-f6b4426baab9", status: "active" }];
    }
    if (sql.includes("FROM admin_roles")) {
      return [{ admin_id: "bb6e5b7d-7a2b-41d1-9f36-f6b4426baab9", role_code: "owner" }];
    }
    if (sql.includes("FROM content_releases") && !sql.includes("COUNT(*)")) {
      return [{
        id: "40585168-249e-495d-bddd-49fa5a172791",
        status: "draft",
        created_by: "bb6e5b7d-7a2b-41d1-9f36-f6b4426baab9"
      }];
    }
    if (sql.includes("FROM site_publication")) {
      return [{ singleton_id: 1, current_release_id: null }];
    }
    const columns = table === "content_releases"
      ? ["id", "parent_release_id", "active_slot"]
      : table === "admin_audit_log"
        ? ["id", "actor_admin_id", "action", "entity_type", "entity_id", "release_id", "request_id", "metadata", "created_at"]
        : ["id"];
    const rows = Array.from({ length: EXPECTED_SOURCE_COUNTS[table] }, (_unused, index) => {
      if (table === "content_releases") {
        return {
          id: "40585168-249e-495d-bddd-49fa5a172791",
          parent_release_id: null,
          active_slot: null
        };
      }
      if (table === "admin_audit_log") {
        return {
          id: String(index + 1),
          actor_admin_id: null,
          action: "action",
          entity_type: "entity",
          entity_id: null,
          release_id: null,
          request_id: null,
          metadata: {},
          created_at: new Date("2026-01-02T03:04:05.000Z")
        };
      }
      return { id: `${table}-${index}` };
    });
    return { rows, fields: columns.map((name) => ({ name })) };
  };
  const mysqlConnection = {
    async query(sql) {
      events.push(`mysql:${sql.startsWith("ROLLBACK") ? "ROLLBACK" : "query"}`);
      if (sql.startsWith("SELECT")) {
        const result = mysqlRows(sql);
        return Array.isArray(result) ? [result, []] : [result.rows, result.fields];
      }
      return [[], []];
    },
    async beginTransaction() {
      events.push("mysql:BEGIN");
    },
    async rollback() {
      events.push("mysql:ROLLBACK");
    },
    release() {
      events.push("mysql:RELEASE");
    }
  };
  const mysqlPool = { async getConnection() { return mysqlConnection; } };
  let postgresReleased = false;
  const postgresClient = {
    async query(sql) {
      events.push(`pg:${sql.startsWith("INSERT") ? "INSERT" : sql}`);
      if (sql.includes("current_database()")) {
        return { rows: [{ database_name: "portfolio_cms", role_name: "portfolio_migrator" }] };
      }
      if (sql.includes("FROM public.roles")) {
        return { rows: PRESEEDED_ROLES.map(([role_code, role_name]) => ({ role_code, role_name })) };
      }
      if (sql.includes("FROM public.site_publication")) {
        return { rows: [{ singleton_id: 1, current_release_id: null }] };
      }
      if (sql.includes("COUNT(*)")) {
        const table = /FROM public\."([a-z_]+)"/.exec(sql)?.[1];
        return { rows: [{ row_count: String(table === "roles" ? 4 : table === "site_publication" ? 1 : 0) }] };
      }
      if (sql.includes("information_schema.columns")) {
        return { rows: [{ column_name: "id" }] };
      }
      if (sql.startsWith("INSERT")) {
        throw Object.assign(new Error("mock insert failure"), { code: "MOCK_INSERT_FAILURE" });
      }
      return { rows: [] };
    },
    release() {
      postgresReleased = true;
    }
  };
  const postgresPool = { async connect() { return postgresClient; } };

  await assert.rejects(runDataMigration({
    apply: true,
    mysqlPool,
    postgresPool,
    configuredMysqlDatabase: "portfolio_cms",
    logger: { log() {} }
  }), { code: "MOCK_INSERT_FAILURE" });
  assert.ok(events.includes("pg:ROLLBACK"));
  assert.equal(events.includes("pg:COMMIT"), false);
  assert.ok(events.indexOf("mysql:RELEASE") < events.indexOf("pg:BEGIN"));
  assert.ok(events.includes("mysql:ROLLBACK"));
  assert.equal(postgresReleased, true);
});
