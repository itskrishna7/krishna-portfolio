const mysql = require("mysql2/promise");
const config = require("../config/env");
const { setUtcSessionTimezone } = require("./initialize-session");

const migrationConfig = config.migrationDb;
const missingMigrationVariables = [
  ["DB_MIGRATION_HOST", migrationConfig.host],
  ["DB_MIGRATION_USER", migrationConfig.user],
  ["DB_MIGRATION_PASSWORD", migrationConfig.password],
  ["DB_MIGRATION_NAME", migrationConfig.name]
].filter(([, value]) => !value).map(([name]) => name);

const createMigrationPool = () => {
  if (missingMigrationVariables.length) {
    const error = new Error(`Missing dedicated migration settings: ${missingMigrationVariables.join(", ")}`);
    error.code = "MIGRATION_CONFIG_MISSING";
    throw error;
  }
  if (migrationConfig.user === config.db.user) {
    const error = new Error("The migration account must be different from the runtime database account.");
    error.code = "MIGRATION_ACCOUNT_NOT_SEPARATE";
    throw error;
  }
  if (config.db.name && migrationConfig.name !== config.db.name) {
    const error = new Error("DB_MIGRATION_NAME must match the configured portfolio database name.");
    error.code = "MIGRATION_DATABASE_MISMATCH";
    throw error;
  }

  const isLocalDevelopment = config.nodeEnv === "development" &&
    ["localhost", "127.0.0.1", "::1"].includes(migrationConfig.host.toLowerCase());
  const useTls = config.isProduction || (config.nodeEnv === "development" && !isLocalDevelopment);

  const pool = mysql.createPool({
    host: migrationConfig.host,
    port: migrationConfig.port,
    user: migrationConfig.user,
    password: migrationConfig.password,
    database: migrationConfig.name,
    connectionLimit: 1,
    connectTimeout: 60000,
    charset: "utf8mb4",
    timezone: "Z",
    waitForConnections: true,
    queueLimit: 0,
    multipleStatements: true,
    allowPublicKeyRetrieval: isLocalDevelopment,
    ssl: useTls ? { rejectUnauthorized: true } : undefined
  });
  pool.on("connection", setUtcSessionTimezone);
  return pool;
};

module.exports = { createMigrationPool, missingMigrationVariables };
