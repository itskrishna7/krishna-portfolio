const { Pool } = require("pg");
const { getMigrationPoolOptions } = require("./config");
const { PostgresClient } = require("./client");

const createPostgresMigrationPool = () => {
  const pool = new Pool({ ...getMigrationPoolOptions(), Client: PostgresClient });
  pool.on("error", (error) => {
    console.error("PostgreSQL migration pool error:", error.code || "UNKNOWN");
  });
  return pool;
};

module.exports = { createPostgresMigrationPool };
