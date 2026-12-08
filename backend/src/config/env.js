require("dotenv").config();
const { resolveDatabaseDriver } = require("./database-driver");

const parseInteger = (name, value, fallback, { min, max }) => {
  const parsed = value === undefined || value === "" ? fallback : Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return parsed;
};

const nodeEnv = process.env.NODE_ENV || "development";
if (!["development", "test", "production"].includes(nodeEnv)) {
  throw new Error("NODE_ENV must be development, test, or production");
}

const parseOrigins = (name, value) => {
  const origins = (value || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  for (const origin of origins) {
    if (origin === "*") {
      throw new Error(`${name} cannot contain a wildcard`);
    }
    let parsedOrigin;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      throw new Error(`${name} must contain valid HTTP or HTTPS origins`);
    }
    if (!["http:", "https:"].includes(parsedOrigin.protocol) || parsedOrigin.origin !== origin) {
      throw new Error(`${name} must contain valid HTTP or HTTPS origins`);
    }
  }

  return Object.freeze(origins);
};

const allowedOrigins = parseOrigins("CORS_ORIGINS", process.env.CORS_ORIGINS);
const publicContentOrigins = parseOrigins("PUBLIC_CONTENT_ORIGINS", process.env.PUBLIC_CONTENT_ORIGINS);

if (allowedOrigins.some((origin) => publicContentOrigins.includes(origin))) {
  throw new Error("An origin cannot be listed in both CORS_ORIGINS and PUBLIC_CONTENT_ORIGINS");
}

const config = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === "production",
  cmsDatabaseDriver: resolveDatabaseDriver(process.env.CMS_DATABASE_DRIVER),
  host: process.env.HOST || "127.0.0.1",
  port: parseInteger("PORT", process.env.PORT, 3000, { min: 1, max: 65535 }),
  allowedOrigins,
  publicContentOrigins,
  db: Object.freeze({
    host: process.env.DB_HOST || "",
    port: parseInteger("DB_PORT", process.env.DB_PORT, 3306, { min: 1, max: 65535 }),
    user: process.env.DB_USER || "",
    password: process.env.DB_PASSWORD || "",
    name: process.env.DB_NAME || "",
    connectionLimit: parseInteger("DB_CONNECTION_LIMIT", process.env.DB_CONNECTION_LIMIT, 10, { min: 1, max: 100 })
  }),
  migrationDb: Object.freeze({
    host: process.env.DB_MIGRATION_HOST || "",
    port: parseInteger("DB_MIGRATION_PORT", process.env.DB_MIGRATION_PORT, 3306, { min: 1, max: 65535 }),
    user: process.env.DB_MIGRATION_USER || "",
    password: process.env.DB_MIGRATION_PASSWORD || "",
    name: process.env.DB_MIGRATION_NAME || ""
  })
});

module.exports = config;
