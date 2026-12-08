const config = require("../config/env");
const { resolveDatabaseDriver } = require("../config/database-driver");
const mysqlPool = require("./pool");
const postgresPool = require("./postgres/pool");

const POSTGRES_ERROR_CODES = new Map([
  ["22P02", "ER_TRUNCATED_WRONG_VALUE"],
  ["22001", "ER_DATA_TOO_LONG"],
  ["22003", "ER_WARN_DATA_OUT_OF_RANGE"],
  ["23502", "ER_BAD_NULL_ERROR"],
  ["23503", "ER_NO_REFERENCED_ROW_2"],
  ["23505", "ER_DUP_ENTRY"],
  ["23514", "ER_CHECK_CONSTRAINT_VIOLATED"]
]);

const toPostgresPlaceholders = (sql) => {
  let parameterIndex = 0;
  return sql.replace(/\?/g, () => `$${++parameterIndex}`);
};

const executePostgres = async (executor, sql, values = []) => {
  try {
    const result = await executor.query(toPostgresPlaceholders(sql), values);
    const metadata = { affectedRows: result.rowCount, rowCount: result.rowCount };
    return result.command === "SELECT"
      ? [result.rows, metadata]
      : [metadata, result];
  } catch (error) {
    const postgresCode = error.code;
    const compatibleCode = POSTGRES_ERROR_CODES.get(postgresCode);
    if (compatibleCode) {
      error.postgresCode = postgresCode;
      error.code = compatibleCode;
    }
    throw error;
  }
};

const wrapPostgresConnection = (client) => ({
  execute: (sql, values) => executePostgres(client, sql, values),
  beginTransaction: () => client.query("BEGIN"),
  commit: () => client.query("COMMIT"),
  rollback: () => client.query("ROLLBACK"),
  release: () => client.release()
});

const wrapPostgresPool = (pool) => ({
  execute: (sql, values) => executePostgres(pool, sql, values),
  getConnection: async () => wrapPostgresConnection(await pool.connect())
});

const selectCmsStore = (driver, mysqlStore, postgresStore) => {
  const selectedDriver = resolveDatabaseDriver(driver);
  if (selectedDriver === "mysql") return mysqlStore;
  return postgresStore;
};

const getPool = () => {
  const selectedStore = selectCmsStore(config.cmsDatabaseDriver, mysqlPool, postgresPool);
  if (selectedStore === mysqlPool) return selectedStore.getPool();
  return wrapPostgresPool(selectedStore.getPostgresPool());
};

const isDatabaseConfigured = () => (
  config.cmsDatabaseDriver === "mysql"
    ? mysqlPool.isDatabaseConfigured()
    : Boolean(process.env.PG_RUNTIME_URL)
);

const checkDatabase = async () => {
  if (config.cmsDatabaseDriver === "mysql") return mysqlPool.checkDatabase();
  const result = await postgresPool.checkPostgresConnection();
  return result?.connected === 1;
};

const closePool = async () => {
  if (config.cmsDatabaseDriver === "mysql") {
    await mysqlPool.closePool();
    return;
  }
  await postgresPool.closePostgresPool();
};

module.exports = {
  checkDatabase,
  closePool,
  getPool,
  isDatabaseConfigured,
  selectCmsStore,
  toPostgresPlaceholders,
  wrapPostgresConnection,
  wrapPostgresPool
};
