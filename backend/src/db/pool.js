const config = require("../config/env");
const { setUtcSessionTimezone } = require("./initialize-session");

let pool;

const isDatabaseConfigured = () => Boolean(
  config.db.host &&
  config.db.user &&
  config.db.password &&
  config.db.name
);

const getPool = () => {
  if (!isDatabaseConfigured()) {
    const error = new Error("Database configuration is incomplete");
    error.code = "DB_NOT_CONFIGURED";
    throw error;
  }
  if (!pool) {
    const mysql = require("mysql2/promise");
    const isLocalDevelopment = config.nodeEnv === "development" &&
      ["localhost", "127.0.0.1", "::1"].includes(config.db.host.toLowerCase());
    const useTls = config.isProduction || (config.nodeEnv === "development" && !isLocalDevelopment);
    pool = mysql.createPool({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: config.db.name,
      connectionLimit: config.db.connectionLimit,
      connectTimeout: 60000,
      charset: "utf8mb4",
      timezone: "Z",
      waitForConnections: true,
      queueLimit: 0,
      enableKeepAlive: true,
      allowPublicKeyRetrieval: isLocalDevelopment,
      ssl: useTls ? { rejectUnauthorized: true } : undefined
    });
    pool.on("connection", (connection) => {
      setUtcSessionTimezone(connection);
      connection.on("error", (error) => {
        console.error("MySQL connection error:", error.code || "UNKNOWN");
      });
    });
  }
  return pool;
};

const checkDatabase = async () => {
  const [rows] = await getPool().query("SELECT 1 AS connected");
  return rows[0]?.connected === 1;
};

const closePool = async () => {
  if (!pool) return;
  const activePool = pool;
  pool = undefined;
  await activePool.end();
};

module.exports = { checkDatabase, closePool, getPool, isDatabaseConfigured };
