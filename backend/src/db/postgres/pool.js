const { Pool } = require("pg");
const { getRuntimePoolOptions } = require("./config");
const { PostgresClient } = require("./client");

let pool;

const getPostgresPool = () => {
  if (!pool) {
    pool = new Pool({ ...getRuntimePoolOptions(), Client: PostgresClient });
    pool.on("error", (error) => {
      console.error("PostgreSQL runtime pool error:", error.code || "UNKNOWN");
    });
  }
  return pool;
};

const checkPostgresConnection = async () => {
  const result = await getPostgresPool().query(
    "SELECT 1 AS connected, current_setting('server_version') AS server_version, current_database() AS database_name"
  );
  return result.rows[0];
};

const closePostgresPool = async () => {
  if (!pool) return;
  const activePool = pool;
  pool = undefined;
  await activePool.end();
};

module.exports = { checkPostgresConnection, closePostgresPool, getPostgresPool };
