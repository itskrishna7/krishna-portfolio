require("dotenv").config();

const net = require("node:net");
const tls = require("node:tls");
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const TLS_PARAMETERS = new Set([
  "ssl",
  "sslmode",
  "sslcert",
  "sslkey",
  "sslrootcert",
  "sslpassword",
  "sslnegotiation",
  "sslcrl",
  "sslcrldir",
  "uselibpqcompat"
]);
const ALLOWED_QUERY_PARAMETERS = new Set(["sslmode", "channel_binding"]);
const CHANNEL_BINDING_MODES = new Set(["disable", "prefer", "require"]);
const TARGET_DATABASE = "portfolio_cms";
const CONNECTION_TIMEOUT_MS = 60000;
const IDLE_TIMEOUT_MS = 30000;

const configurationError = (code, message) => {
  const error = new Error(message);
  error.code = code;
  return error;
};

const parseUrlComponent = (value, settingName) => {
  try {
    return decodeURIComponent(value);
  } catch {
    throw configurationError("PG_CONFIG_INVALID", `${settingName} must be a valid PostgreSQL connection URL.`);
  }
};

const readQueryParameters = (url, settingName) => {
  const counts = new Map();
  for (const key of url.searchParams.keys()) {
    const normalizedKey = key.toLowerCase();
    counts.set(normalizedKey, (counts.get(normalizedKey) || 0) + 1);
  }

  for (const [key, count] of counts) {
    if (count > 1) {
      const code = key === "sslmode"
        ? "PG_SSL_PARAMETER_DUPLICATE"
        : key === "channel_binding"
          ? "PG_CHANNEL_BINDING_DUPLICATE"
          : TLS_PARAMETERS.has(key)
            ? "PG_SSL_PARAMETER_DUPLICATE"
            : "PG_CONFIG_PARAMETER_DUPLICATE";
      throw configurationError(code, `${settingName} must not contain duplicate connection parameters.`);
    }
  }

  for (const key of url.searchParams.keys()) {
    if (!ALLOWED_QUERY_PARAMETERS.has(key)) {
      const code = TLS_PARAMETERS.has(key.toLowerCase())
        ? "PG_SSL_PARAMETER_UNSUPPORTED"
        : "PG_CONFIG_PARAMETER_UNSUPPORTED";
      throw configurationError(
        code,
        `${settingName} contains an unsupported connection URL query parameter.`
      );
    }
  }
};

const readConnection = (env, settingName, expectedRole) => {
  const value = env[settingName];
  if (!value) {
    throw configurationError("PG_CONFIG_MISSING", `Configure ${settingName} before using PostgreSQL.`);
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw configurationError("PG_CONFIG_INVALID", `${settingName} must be a valid PostgreSQL connection URL.`);
  }

  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw configurationError("PG_CONFIG_INVALID", `${settingName} must use the PostgreSQL URL scheme.`);
  }

  const overriddenParameters = ["host", "hostaddr", "port", "user", "password", "dbname", "database"];
  if (url.hash || overriddenParameters.some((parameter) => url.searchParams.has(parameter))) {
    throw configurationError(
      "PG_CONFIG_INVALID",
      `${settingName} must not override connection identity or TLS settings through URL parameters.`
    );
  }
  readQueryParameters(url, settingName);

  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const port = url.port ? Number(url.port) : 5432;
  const database = parseUrlComponent(url.pathname.replace(/^\//, ""), settingName);
  const user = parseUrlComponent(url.username, settingName);
  const password = parseUrlComponent(url.password, settingName);

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 ||
      !database || !user || !password) {
    throw configurationError("PG_CONFIG_INVALID", `${settingName} must include a valid host, database, role, and password.`);
  }
  if (user !== expectedRole) {
    throw configurationError(
      "PG_ROLE_INVALID",
      `${settingName} must authenticate with its dedicated PostgreSQL role.`
    );
  }
  const testDatabase = env.NODE_ENV === "test" &&
    env.PG_CMS_TEST_DATABASE === "portfolio_cms_test"
    ? env.PG_CMS_TEST_DATABASE
    : TARGET_DATABASE;
  if (database !== testDatabase) {
    throw configurationError(
      "PG_DATABASE_INVALID",
      `${settingName} must target the configured CMS database.`
    );
  }

  const sslMode = url.searchParams.get("sslmode")?.toLowerCase();
  const channelBinding = url.searchParams.get("channel_binding")?.toLowerCase() || "disable";
  if (!CHANNEL_BINDING_MODES.has(channelBinding)) {
    throw configurationError(
      "PG_CHANNEL_BINDING_INVALID",
      `${settingName} channel_binding must be disable, prefer, or require.`
    );
  }

  const isLocal = LOCAL_HOSTS.has(host);
  const supportedTlsModes = ["require", "verify-full"];
  if (isLocal && sslMode && !["disable", ...supportedTlsModes].includes(sslMode)) {
    throw configurationError(
      "PG_SSL_MODE_INVALID",
      `${settingName} must use sslmode=disable, require, or verify-full for local connections.`
    );
  }
  if (!isLocal && !supportedTlsModes.includes(sslMode)) {
    throw configurationError(
      "PG_SSL_VERIFICATION_REQUIRED",
      `${settingName} must use sslmode=require or sslmode=verify-full for remote connections.`
    );
  }

  const tlsEnabled = isLocal
    ? Boolean(sslMode && sslMode !== "disable")
    : true;
  if (channelBinding === "require" && !tlsEnabled) {
    throw configurationError(
      "PG_CHANNEL_BINDING_TLS_REQUIRED",
      `${settingName} channel_binding=require requires a TLS connection.`
    );
  }

  const ssl = tlsEnabled
    ? {
        rejectUnauthorized: true,
        checkServerIdentity: (_serverName, certificate) => tls.checkServerIdentity(host, certificate),
        ...(net.isIP(host) === 0 ? { servername: host } : {})
      }
    : false;

  return {
    database,
    host,
    isLocal,
    password,
    port,
    ssl,
    enableChannelBinding: tlsEnabled && channelBinding !== "disable",
    requireChannelBinding: channelBinding === "require",
    user
  };
};

const neonEndpointIdentity = (host) => {
  if (!host.endsWith(".neon.tech")) return null;
  const labels = host.split(".");
  labels[0] = labels[0].replace(/-pooler$/, "");
  return labels.join(".");
};

const isNeonPoolerHost = (host) => (
  host.endsWith(".neon.tech") && host.split(".")[0].endsWith("-pooler")
);

const validateRuntimeEndpoint = (runtime) => {
  if (neonEndpointIdentity(runtime.host) && !isNeonPoolerHost(runtime.host)) {
    throw configurationError(
      "PG_RUNTIME_POOLER_REQUIRED",
      "PG_RUNTIME_URL must use a pooled Neon PostgreSQL endpoint."
    );
  }
};

const readInstanceIdentity = (env, settingName) => {
  const value = env[settingName];
  if (value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(value)) {
    throw configurationError(
      "PG_DATABASE_INSTANCE_ID_INVALID",
      `${settingName} must be a non-empty instance identifier using letters, numbers, ".", "_", ":" or "-".`
    );
  }
  return value;
};

const validateSameDatabaseInstance = (runtime, migration, env) => {
  if (runtime.database !== migration.database) {
    throw configurationError(
      "PG_DATABASE_INSTANCE_MISMATCH",
      "PG_RUNTIME_URL and PG_MIGRATION_URL must target the same PostgreSQL database."
    );
  }

  if (runtime.isLocal && migration.isLocal && runtime.port === migration.port) return;

  const runtimeNeonIdentity = neonEndpointIdentity(runtime.host);
  const migrationNeonIdentity = neonEndpointIdentity(migration.host);
  if (runtimeNeonIdentity && migrationNeonIdentity) {
    if (runtimeNeonIdentity !== migrationNeonIdentity || runtime.port !== migration.port) {
      throw configurationError(
        "PG_DATABASE_INSTANCE_MISMATCH",
        "PG_RUNTIME_URL and PG_MIGRATION_URL identify different Neon PostgreSQL instances."
      );
    }
    return;
  }

  const runtimeIdentity = readInstanceIdentity(env, "PG_RUNTIME_INSTANCE_ID");
  const migrationIdentity = readInstanceIdentity(env, "PG_MIGRATION_INSTANCE_ID");
  if (runtimeIdentity && migrationIdentity && runtimeIdentity === migrationIdentity) return;

  if (runtimeIdentity && migrationIdentity) {
    throw configurationError(
      "PG_DATABASE_INSTANCE_MISMATCH",
      "PG_RUNTIME_INSTANCE_ID and PG_MIGRATION_INSTANCE_ID must identify the same PostgreSQL instance."
    );
  }
  throw configurationError(
    "PG_DATABASE_INSTANCE_AMBIGUOUS",
    "For these PostgreSQL endpoints, configure matching PG_RUNTIME_INSTANCE_ID and PG_MIGRATION_INSTANCE_ID values after verifying the instance."
  );
};

const readPoolMaximum = (env) => {
  const raw = env.PG_POOL_MAX;
  const value = raw === undefined || raw === "" ? 10 : Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    throw configurationError("PG_POOL_MAX_INVALID", "PG_POOL_MAX must be an integer between 1 and 100.");
  }
  return value;
};

const getRuntimePoolOptions = (env = process.env) => {
  const runtime = readConnection(env, "PG_RUNTIME_URL", "portfolio_app");
  validateRuntimeEndpoint(runtime);
  return {
    host: runtime.host,
    port: runtime.port,
    database: runtime.database,
    user: runtime.user,
    password: runtime.password,
    max: readPoolMaximum(env),
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: IDLE_TIMEOUT_MS,
    keepAlive: true,
    ssl: runtime.ssl,
    enableChannelBinding: runtime.enableChannelBinding,
    requireChannelBinding: runtime.requireChannelBinding
  };
};

const getMigrationPoolOptions = (env = process.env) => {
  const runtime = readConnection(env, "PG_RUNTIME_URL", "portfolio_app");
  validateRuntimeEndpoint(runtime);
  const migration = readConnection(env, "PG_MIGRATION_URL", "portfolio_migrator");
  validateSameDatabaseInstance(runtime, migration, env);
  if (!migration.isLocal && migration.host.includes("-pooler")) {
    throw configurationError(
      "PG_MIGRATION_POOLER_FORBIDDEN",
      "PG_MIGRATION_URL must use a direct, non-pooled PostgreSQL endpoint."
    );
  }

  return {
    host: migration.host,
    port: migration.port,
    database: migration.database,
    user: migration.user,
    password: migration.password,
    max: 1,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: IDLE_TIMEOUT_MS,
    keepAlive: true,
    ssl: migration.ssl,
    enableChannelBinding: migration.enableChannelBinding,
    requireChannelBinding: migration.requireChannelBinding
  };
};

module.exports = {
  CONNECTION_TIMEOUT_MS,
  IDLE_TIMEOUT_MS,
  getMigrationPoolOptions,
  getRuntimePoolOptions
};
