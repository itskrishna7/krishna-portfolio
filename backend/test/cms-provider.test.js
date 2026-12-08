const assert = require("node:assert/strict");
const test = require("node:test");
const { resolveDatabaseDriver } = require("../src/config/database-driver");
const {
  selectCmsStore,
  toPostgresPlaceholders,
  wrapPostgresConnection,
  wrapPostgresPool
} = require("../src/db/cms-store");

test("CMS database selection defaults to MySQL and rejects unknown providers", () => {
  assert.equal(resolveDatabaseDriver(undefined), "mysql");
  assert.equal(resolveDatabaseDriver("mysql"), "mysql");
  assert.equal(resolveDatabaseDriver("postgres"), "postgres");
  assert.throws(() => resolveDatabaseDriver("sqlite"), /CMS_DATABASE_DRIVER/);

  const mysqlStore = {};
  const postgresStore = {};
  assert.equal(selectCmsStore(undefined, mysqlStore, postgresStore), mysqlStore);
  assert.equal(selectCmsStore("mysql", mysqlStore, postgresStore), mysqlStore);
  assert.equal(selectCmsStore("postgres", mysqlStore, postgresStore), postgresStore);
});

test("PostgreSQL store maps parameter placeholders and normalizes result metadata", async () => {
  const calls = [];
  const pool = {
    async query(sql, values) {
      calls.push({ sql, values });
      return { command: "SELECT", rows: [{ id: "release-id" }], rowCount: 1 };
    },
    async connect() {
      return {
        async query(sql, values) {
          calls.push({ sql, values });
          return { command: "DELETE", rows: [], rowCount: 2 };
        },
        release() {}
      };
    }
  };
  const store = wrapPostgresPool(pool);
  const [rows, metadata] = await store.execute(
    "SELECT id FROM content_releases WHERE id = ? AND status = ?",
    ["release-id", "draft"]
  );
  assert.deepEqual(rows, [{ id: "release-id" }]);
  assert.equal(metadata.affectedRows, 1);
  assert.deepEqual(calls[0], {
    sql: "SELECT id FROM content_releases WHERE id = $1 AND status = $2",
    values: ["release-id", "draft"]
  });

  const connection = await store.getConnection();
  const [mutationMetadata] = await connection.execute(
    "DELETE FROM content_releases WHERE id = ?",
    ["release-id"]
  );
  assert.equal(mutationMetadata.affectedRows, 2);
  assert.equal(toPostgresPlaceholders("VALUES (?, ?, ?)"), "VALUES ($1, $2, $3)");
});

test("PostgreSQL transaction wrapper uses client-scoped transaction commands", async () => {
  const statements = [];
  const connection = wrapPostgresConnection({
    async query(sql) {
      statements.push(sql);
      return { rows: [], rowCount: null };
    },
    release() {
      statements.push("RELEASE");
    }
  });

  await connection.beginTransaction();
  await connection.commit();
  await connection.rollback();
  connection.release();
  assert.deepEqual(statements, ["BEGIN", "COMMIT", "ROLLBACK", "RELEASE"]);
});

test("PostgreSQL integrity errors retain their native code and expose compatible route codes", async () => {
  const duplicate = Object.assign(new Error("duplicate"), { code: "23505" });
  const pool = {
    async query() {
      throw duplicate;
    }
  };
  await assert.rejects(
    wrapPostgresPool(pool).execute("INSERT INTO admins (id) VALUES (?)", ["id"]),
    (error) => {
      assert.equal(error.code, "ER_DUP_ENTRY");
      assert.equal(error.postgresCode, "23505");
      return true;
    }
  );
});
