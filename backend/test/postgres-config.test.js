const assert = require("node:assert/strict");
const test = require("node:test");
const tls = require("node:tls");
const { Client } = require("pg");
const { getMigrationPoolOptions, getRuntimePoolOptions } = require("../src/db/postgres/config");
const { PostgresClient } = require("../src/db/postgres/client");

const connectionUrl = (role, host = "127.0.0.1", database = "portfolio_cms", sslMode = "disable") => (
  `postgresql://${role}:local-test-password@${host}:5432/${database}?sslmode=${sslMode}`
);
const connectionUrlWithQuery = (role, host, query, database = "portfolio_cms") => (
  `postgresql://${role}:local-test-password@${host}:5432/${database}?${query}`
);
const neonConnectionUrl = (role, host, query, database = "portfolio_cms") => (
  `postgresql://${role}:local-test-password@${host}/${database}?${query}`
);

const localEnv = () => ({
  PG_RUNTIME_URL: connectionUrl("portfolio_app"),
  PG_MIGRATION_URL: connectionUrl("portfolio_migrator"),
  PG_POOL_MAX: "4"
});

test("runtime and migration URLs require their dedicated roles and target database", () => {
  const env = localEnv();
  assert.throws(() => getRuntimePoolOptions({}), { code: "PG_CONFIG_MISSING" });
  assert.throws(() => getMigrationPoolOptions({ PG_RUNTIME_URL: env.PG_RUNTIME_URL }), {
    code: "PG_CONFIG_MISSING"
  });
  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: connectionUrl("portfolio_migrator")
  }), { code: "PG_ROLE_INVALID" });
  assert.throws(() => getMigrationPoolOptions({
    ...env,
    PG_MIGRATION_URL: connectionUrl("portfolio_app")
  }), { code: "PG_ROLE_INVALID" });
  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: connectionUrl("portfolio_app", "127.0.0.1", "campusly")
  }), { code: "PG_DATABASE_INVALID" });
  assert.throws(() => getMigrationPoolOptions({
    ...env,
    PG_MIGRATION_URL: connectionUrl("portfolio_migrator", "127.0.0.1", "mediverse")
  }), { code: "PG_DATABASE_INVALID" });
  assert.throws(() => getMigrationPoolOptions({
    ...env,
    PG_MIGRATION_URL: connectionUrl("portfolio_migrator", "127.0.0.1", "other_database")
  }), { code: "PG_DATABASE_INVALID" });
});

test("the test database override is accepted only in test mode and for the dedicated disposable name", () => {
  const testUrl = connectionUrl("portfolio_app", "127.0.0.1", "portfolio_cms_test");
  assert.equal(getRuntimePoolOptions({
    NODE_ENV: "test",
    PG_CMS_TEST_DATABASE: "portfolio_cms_test",
    PG_RUNTIME_URL: testUrl
  }).database, "portfolio_cms_test");
  assert.throws(() => getRuntimePoolOptions({
    NODE_ENV: "development",
    PG_CMS_TEST_DATABASE: "portfolio_cms_test",
    PG_RUNTIME_URL: testUrl
  }), { code: "PG_DATABASE_INVALID" });
  assert.throws(() => getRuntimePoolOptions({
    NODE_ENV: "test",
    PG_CMS_TEST_DATABASE: "campusly",
    PG_RUNTIME_URL: connectionUrl("portfolio_app", "127.0.0.1", "campusly")
  }), { code: "PG_DATABASE_INVALID" });
});

test("local loopback aliases use the same instance and do not require TLS", () => {
  const env = {
    PG_RUNTIME_URL: connectionUrl("portfolio_app", "localhost"),
    PG_MIGRATION_URL: connectionUrl("portfolio_migrator", "127.0.0.1")
  };
  const options = getRuntimePoolOptions(localEnv());
  assert.equal(options.ssl, false);
  assert.equal(options.max, 4);
  assert.equal(options.connectionTimeoutMillis, 60000);
  assert.equal(options.idleTimeoutMillis, 30000);

  const migration = getMigrationPoolOptions(env);
  assert.equal(migration.ssl, false);
  assert.equal(migration.max, 1);
  assert.equal(migration.host, "127.0.0.1");
});

test("Neon pooled and direct URLs identify the same endpoint", () => {
  const env = {
    PG_RUNTIME_URL: connectionUrl("portfolio_app", "ep-example-pooler.region.aws.neon.tech", "portfolio_cms", "verify-full"),
    PG_MIGRATION_URL: connectionUrl("portfolio_migrator", "ep-example.region.aws.neon.tech", "portfolio_cms", "verify-full")
  };
  assert.equal(getRuntimePoolOptions(env).ssl.rejectUnauthorized, true);
  assert.equal(getMigrationPoolOptions(env).ssl.rejectUnauthorized, true);
  assert.equal(getRuntimePoolOptions(env).host.endsWith("-pooler.region.aws.neon.tech"), true);
  assert.equal(getMigrationPoolOptions(env).host.endsWith("-pooler.region.aws.neon.tech"), false);
});

test("Neon runtime requires a pooled endpoint and migrations reject pooled endpoints", () => {
  const runtimeDirect = {
    PG_RUNTIME_URL: connectionUrl("portfolio_app", "ep-example.region.aws.neon.tech", "portfolio_cms", "verify-full"),
    PG_MIGRATION_URL: connectionUrl("portfolio_migrator", "ep-example.region.aws.neon.tech", "portfolio_cms", "verify-full")
  };
  assert.throws(() => getRuntimePoolOptions(runtimeDirect), { code: "PG_RUNTIME_POOLER_REQUIRED" });
  assert.throws(() => getMigrationPoolOptions(runtimeDirect), { code: "PG_RUNTIME_POOLER_REQUIRED" });

  const migrationPooled = {
    ...runtimeDirect,
    PG_RUNTIME_URL: connectionUrl("portfolio_app", "ep-example-pooler.region.aws.neon.tech", "portfolio_cms", "verify-full"),
    PG_MIGRATION_URL: connectionUrl("portfolio_migrator", "ep-example-pooler.region.aws.neon.tech", "portfolio_cms", "verify-full")
  };
  assert.throws(() => getMigrationPoolOptions(migrationPooled), {
    code: "PG_MIGRATION_POOLER_FORBIDDEN"
  });
});

test("Neon connection URLs enforce verified TLS and support required SCRAM channel binding", () => {
  const env = {
    PG_RUNTIME_URL: neonConnectionUrl(
      "portfolio_app",
      "ep-example-pooler.region.aws.neon.tech",
      "sslmode=require&channel_binding=require"
    ),
    PG_MIGRATION_URL: neonConnectionUrl(
      "portfolio_migrator",
      "ep-example.region.aws.neon.tech",
      "sslmode=require&channel_binding=require"
    )
  };
  const runtimeOptions = getRuntimePoolOptions(env);
  const migrationOptions = getMigrationPoolOptions(env);

  for (const options of [runtimeOptions, migrationOptions]) {
    assert.equal(options.ssl.rejectUnauthorized, true);
    assert.equal(options.ssl.servername, options.host);
    assert.equal(options.port, 5432);
    assert.equal(
      options.ssl.checkServerIdentity("untrusted.example", {
        subjectaltname: `DNS:${options.host}`,
        subject: {}
      }),
      undefined
    );
    assert.equal(
      options.ssl.checkServerIdentity(options.host, {
        subjectaltname: "DNS:wrong.example",
        subject: {}
      })?.code,
      "ERR_TLS_CERT_ALTNAME_INVALID"
    );
    assert.equal(options.enableChannelBinding, true);
    assert.equal(options.requireChannelBinding, true);
    const client = new PostgresClient(options);
    assert.equal(client.enableChannelBinding, true);
    assert.equal(client.requireChannelBinding, true);
  }
  assert.equal(runtimeOptions.host.includes("-pooler"), true);
  assert.equal(migrationOptions.host.includes("-pooler"), false);
});

test("Neon sslmode=require still uses TLS certificate and hostname verification", () => {
  const options = getRuntimePoolOptions({
    ...localEnv(),
    PG_RUNTIME_URL: neonConnectionUrl(
      "portfolio_app",
      "ep-example-pooler.region.aws.neon.tech",
      "sslmode=require"
    )
  });
  assert.equal(options.ssl.rejectUnauthorized, true);
  assert.equal(typeof options.ssl.checkServerIdentity, "function");
  assert.notEqual(options.ssl.checkServerIdentity(options.host, {
    subjectaltname: "DNS:wrong.example",
    subject: {}
  }), undefined);
  assert.equal(tls.checkServerIdentity(options.host, {
    subjectaltname: `DNS:${options.host}`,
    subject: {}
  }), undefined);
});

test("required channel binding rejects servers that offer only unbound authentication", () => {
  const options = getRuntimePoolOptions({
    ...localEnv(),
    PG_RUNTIME_URL: neonConnectionUrl(
      "portfolio_app",
      "ep-example-pooler.region.aws.neon.tech",
      "sslmode=require&channel_binding=require"
    )
  });
  const client = new PostgresClient(options);
  let receivedError;
  client.connection.on("error", (error) => {
    receivedError = error;
  });

  client._handleAuthSASL({ mechanisms: ["SCRAM-SHA-256"] });

  assert.equal(receivedError?.code, "PG_CHANNEL_BINDING_REQUIRED");
});

test("required channel binding rejects non-SCRAM authentication methods", () => {
  const options = getRuntimePoolOptions({
    ...localEnv(),
    PG_RUNTIME_URL: neonConnectionUrl(
      "portfolio_app",
      "ep-example-pooler.region.aws.neon.tech",
      "sslmode=require&channel_binding=require"
    )
  });

  for (const handler of ["_handleAuthCleartextPassword", "_handleAuthMD5Password"]) {
    const client = new PostgresClient(options);
    let receivedError;
    client.connection.on("error", (error) => {
      receivedError = error;
    });

    client[handler]({});

    assert.equal(receivedError?.code, "PG_CHANNEL_BINDING_REQUIRED");
  }
});

test("required channel binding selects SCRAM-SHA-256-PLUS when the server offers it", () => {
  const options = getRuntimePoolOptions({
    ...localEnv(),
    PG_RUNTIME_URL: connectionUrlWithQuery(
      "portfolio_app",
      "ep-example-pooler.region.aws.neon.tech",
      "sslmode=require&channel_binding=require"
    )
  });
  const client = new PostgresClient(options);
  let selectedMechanism;
  client._getPassword = (callback) => callback();
  client.connection.stream = { getPeerCertificate: () => ({ raw: Buffer.from([1]) }) };
  client.connection.sendSASLInitialResponseMessage = (mechanism) => {
    selectedMechanism = mechanism;
  };

  client._handleAuthSASL({
    mechanisms: ["SCRAM-SHA-256", "SCRAM-SHA-256-PLUS"]
  });

  assert.equal(selectedMechanism, "SCRAM-SHA-256-PLUS");
});

test("different Neon projects are rejected even when matching instance labels are supplied", () => {
  const env = {
    PG_RUNTIME_URL: connectionUrl("portfolio_app", "ep-project-one-pooler.region.aws.neon.tech", "portfolio_cms", "verify-full"),
    PG_MIGRATION_URL: connectionUrl("portfolio_migrator", "ep-project-two.region.aws.neon.tech", "portfolio_cms", "verify-full")
  };
  assert.throws(() => getMigrationPoolOptions(env), { code: "PG_DATABASE_INSTANCE_MISMATCH" });
  assert.throws(() => getMigrationPoolOptions({
    ...env,
    PG_RUNTIME_INSTANCE_ID: "verified-dev-instance",
    PG_MIGRATION_INSTANCE_ID: "verified-dev-instance"
  }), { code: "PG_DATABASE_INSTANCE_MISMATCH" });
});

test("unsupported endpoint pairs require matching operator-verified instance labels", () => {
  const env = {
    PG_RUNTIME_URL: connectionUrl("portfolio_app", "db-runtime.example.test", "portfolio_cms", "verify-full"),
    PG_MIGRATION_URL: connectionUrl("portfolio_migrator", "db-migrations.internal", "portfolio_cms", "verify-full")
  };
  assert.throws(() => getMigrationPoolOptions(env), { code: "PG_DATABASE_INSTANCE_AMBIGUOUS" });
  assert.equal(getMigrationPoolOptions({
    ...env,
    PG_RUNTIME_INSTANCE_ID: "verified-dev-instance",
    PG_MIGRATION_INSTANCE_ID: "verified-dev-instance"
  }).user, "portfolio_migrator");
  assert.throws(() => getMigrationPoolOptions({
    ...env,
    PG_RUNTIME_INSTANCE_ID: "verified-dev-instance",
    PG_MIGRATION_INSTANCE_ID: "different-instance"
  }), { code: "PG_DATABASE_INSTANCE_MISMATCH" });
});

test("remote PostgreSQL connections require exactly one verified TLS mode", () => {
  const env = {
    PG_RUNTIME_URL: connectionUrl("portfolio_app", "ep-example-pooler.region.aws.neon.tech", "portfolio_cms", "verify-full"),
    PG_MIGRATION_URL: connectionUrl("portfolio_migrator", "ep-example.region.aws.neon.tech", "portfolio_cms", "verify-full")
  };
  const client = new Client(getRuntimePoolOptions(env));
  assert.equal(client.connectionParameters.ssl.rejectUnauthorized, true);

  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: connectionUrl("portfolio_app", "db.example.test", "portfolio_cms", "disable")
  }), { code: "PG_SSL_VERIFICATION_REQUIRED" });
  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: connectionUrlWithQuery(
      "portfolio_app",
      "db.example.test",
      "sslmode=require&sslmode=disable"
    )
  }), { code: "PG_SSL_PARAMETER_DUPLICATE" });
  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: connectionUrlWithQuery(
      "portfolio_app",
      "db.example.test",
      "sslmode=require&channel_binding=require&channel_binding=disable"
    )
  }), { code: "PG_CHANNEL_BINDING_DUPLICATE" });
  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: connectionUrlWithQuery(
      "portfolio_app",
      "db.example.test",
      "sslmode=verify-full&ssl=false"
    )
  }), { code: "PG_SSL_PARAMETER_UNSUPPORTED" });
  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: connectionUrlWithQuery(
      "portfolio_app",
      "db.example.test",
      "sslmode=require&sslrootcert=unverified.pem"
    )
  }), { code: "PG_SSL_PARAMETER_UNSUPPORTED" });
  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: connectionUrlWithQuery(
      "portfolio_app",
      "db.example.test",
      "sslmode=require&ssl=0"
    )
  }), { code: "PG_SSL_PARAMETER_UNSUPPORTED" });
  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: connectionUrlWithQuery(
      "portfolio_app",
      "db.example.test",
      "sslmode=require&channel_binding=required"
    )
  }), { code: "PG_CHANNEL_BINDING_INVALID" });
  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: connectionUrlWithQuery(
      "portfolio_app",
      "localhost",
      "sslmode=disable&channel_binding=require"
    )
  }), { code: "PG_CHANNEL_BINDING_TLS_REQUIRED" });

  assert.throws(() => getMigrationPoolOptions({
    ...env,
    PG_MIGRATION_URL: connectionUrl(
      "portfolio_migrator",
      "ep-example-pooler.region.aws.neon.tech",
      "portfolio_cms",
      "verify-full"
    )
  }), { code: "PG_MIGRATION_POOLER_FORBIDDEN" });
});

test("invalid pool sizes and malformed URLs fail without echoing connection secrets", () => {
  const env = localEnv();
  assert.throws(() => getRuntimePoolOptions({ ...env, PG_POOL_MAX: "0" }), {
    code: "PG_POOL_MAX_INVALID"
  });

  const secret = "never-echo-this-password";
  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: `not-a-url-${secret}`
  }), (error) => {
    assert.equal(error.code, "PG_CONFIG_INVALID");
    assert.equal(error.message.includes(secret), false);
    return true;
  });

  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: `${env.PG_RUNTIME_URL}&user=portfolio_migrator`
  }), { code: "PG_CONFIG_INVALID" });
  assert.throws(() => getRuntimePoolOptions({
    ...env,
    PG_RUNTIME_URL: "postgresql://portfolio_app:local-test-password@127.0.0.1:0/portfolio_cms?sslmode=disable"
  }), { code: "PG_CONFIG_INVALID" });
});
