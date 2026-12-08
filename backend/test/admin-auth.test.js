const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");
const test = require("node:test");
process.env.CMS_DATABASE_DRIVER = "mysql";
for (const name of ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"]) process.env[name] = "";
const config = require("../src/config/env");
const {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  createCsrfToken,
  createSessionCookie,
  csrfTokenMatches,
  hashSessionToken,
  isAllowedOrigin,
  readSessionCookie
} = require("../src/utils/auth-tokens");

const sessionToken = "session-token-used-only-by-auth-unit-tests";

test("session tokens are stored as hashes and produce verifiable CSRF tokens", () => {
  const hash = hashSessionToken(sessionToken);
  const csrfToken = createCsrfToken(sessionToken);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.notEqual(hash, sessionToken);
  assert.equal(csrfTokenMatches(sessionToken, csrfToken), true);
  assert.equal(csrfTokenMatches(sessionToken, `${csrfToken}x`), false);
  assert.equal(csrfTokenMatches(sessionToken, undefined), false);
});

test("session cookie is HttpOnly, SameSite strict, and cleared with matching scope", () => {
  const cookie = createSessionCookie(sessionToken);
  const clearedCookie = clearSessionCookie();
  assert.ok(cookie.startsWith(`${SESSION_COOKIE_NAME}=`));
  assert.match(cookie, /;\s*Path=\/;/);
  assert.match(cookie, /;\s*HttpOnly;/);
  assert.match(cookie, /;\s*SameSite=Strict;/);
  assert.match(cookie, /;\s*Max-Age=28800/);
  assert.match(clearedCookie, new RegExp(`^${SESSION_COOKIE_NAME}=;`));
  assert.match(clearedCookie, /;\s*Max-Age=0;/);
  if (config.isProduction) {
    assert.match(cookie, /;\s*Secure(?:;|$)/);
    assert.match(clearedCookie, /;\s*Secure(?:;|$)/);
  } else {
    assert.doesNotMatch(cookie, /;\s*Secure(?:;|$)/);
  }
});

test("production cookies are Secure and use the host-only cookie prefix", () => {
  const script = `
    const assert = require("node:assert/strict");
    const cookies = require("./src/utils/auth-tokens");
    assert.match(cookies.createSessionCookie("test-token"), /^__Host-portfolio_admin_session=/);
    assert.match(cookies.createSessionCookie("test-token"), /; Secure(?:;|$)/);
    assert.match(cookies.clearSessionCookie(), /^__Host-portfolio_admin_session=/);
    assert.match(cookies.clearSessionCookie(), /; Secure(?:;|$)/);
  `;
  execFileSync(process.execPath, ["-e", script], {
    cwd: path.resolve(__dirname, ".."),
    stdio: "pipe",
    env: { ...process.env, NODE_ENV: "production" }
  });
});

test("session cookie parsing handles extra cookies and malformed encoding safely", () => {
  assert.equal(
    readSessionCookie(`theme=dark; ${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionToken)}`),
    sessionToken
  );
  assert.equal(readSessionCookie("theme=dark"), null);
  assert.equal(readSessionCookie(`${SESSION_COOKIE_NAME}=%E0%A4%A`), null);
});

test("trusted origins require an exact configured origin", () => {
  assert.equal(isAllowedOrigin(undefined, config.allowedOrigins), false);
  assert.equal(isAllowedOrigin("*", config.allowedOrigins), false);
  if (config.allowedOrigins.length) {
    const origin = config.allowedOrigins[0];
    assert.equal(isAllowedOrigin(origin, config.allowedOrigins), true);
    assert.equal(isAllowedOrigin(`${origin}/`, config.allowedOrigins), false);
  }
});

test("auth endpoints reject untrusted mutation origins and anonymous sessions", async (t) => {
  const app = require("../src/app");
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1/auth`;

  const loginResponse = await fetch(`${baseUrl}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}"
  });
  assert.equal(loginResponse.status, 403);
  assert.equal((await loginResponse.json()).error.code, "ORIGIN_DENIED");

  if (config.allowedOrigins.length) {
    const invalidLoginResponse = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: config.allowedOrigins[0]
      },
      body: "{}"
    });
    assert.equal(invalidLoginResponse.status, 400);
    assert.equal(invalidLoginResponse.headers.get("cache-control"), "no-store");
    assert.equal((await invalidLoginResponse.json()).error.code, "INVALID_LOGIN_REQUEST");
  }

  const sessionResponse = await fetch(`${baseUrl}/session`);
  assert.equal(sessionResponse.status, 401);
  assert.equal((await sessionResponse.json()).error.code, "AUTHENTICATION_REQUIRED");
});

test("health endpoints respond without exposing infrastructure configuration", async (t) => {
  const app = require("../src/app");
  const { closePool } = require("../src/db/cms-store");
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await closePool();
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/health`;

  const applicationResponse = await fetch(baseUrl);
  assert.equal(applicationResponse.status, 200);
  assert.deepEqual(await applicationResponse.json(), { status: "ok" });

  const databaseResponse = await fetch(`${baseUrl}/database`);
  assert.ok([200, 503].includes(databaseResponse.status));
  const databaseStatus = await databaseResponse.json();
  assert.ok(["connected", "disconnected", "not_configured"].includes(databaseStatus.database));
  assert.ok(["ok", "unavailable"].includes(databaseStatus.status));
  assert.equal(Object.keys(databaseStatus).some((key) => /host|password|error|config/i.test(key)), false);
});

test("admin release APIs require authentication and public content omits media storage keys", async (t) => {
  const app = require("../src/app");
  const { closePool, isDatabaseConfigured } = require("../src/db/cms-store");
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await closePool();
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  const adminResponse = await fetch(`${baseUrl}/admin/releases`);
  assert.equal(adminResponse.status, 401);
  assert.equal(adminResponse.headers.get("cache-control"), "no-store");

  const publicResponse = await fetch(`${baseUrl}/public/content`);
  if (!isDatabaseConfigured()) {
    assert.equal(publicResponse.status, 500);
    const publicBody = await publicResponse.json();
    assert.equal(publicBody.error.code, "INTERNAL_ERROR");
    return;
  }
  assert.ok([200, 404].includes(publicResponse.status));
  const publicBody = await publicResponse.json();
  if (publicResponse.status === 404) {
    assert.equal(publicBody.error.code, "CONTENT_NOT_PUBLISHED");
  } else {
    const forbiddenKeys = new Set([
      "release_id", "draft_object_key", "published_object_key",
      "password_hash", "admin_sessions", "admin_audit_log"
    ]);
    const inspect = (value) => {
      if (Array.isArray(value)) return value.forEach(inspect);
      if (value && typeof value === "object") {
        for (const [key, nestedValue] of Object.entries(value)) {
          assert.equal(forbiddenKeys.has(key), false, `public content contains ${key}`);
          inspect(nestedValue);
        }
      }
    };
    inspect(publicBody);
    assert.equal(publicResponse.headers.get("cache-control"), "public, max-age=60, stale-while-revalidate=300");
  }
});

test("the dashboard is served as same-origin static UI by the backend", async (t) => {
  const app = require("../src/app");
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const baseUrl = `http://127.0.0.1:${server.address().port}/admin/`;

  const pageResponse = await fetch(baseUrl);
  assert.equal(pageResponse.status, 200);
  const page = await pageResponse.text();
  assert.match(page, /Portfolio CMS/);
  assert.match(page, /src="\/admin\/app\.js"/);
  assert.doesNotMatch(page, /<script>[\s\S]*?<\/script>/i);

  const scriptResponse = await fetch(`${baseUrl}app.js`);
  assert.equal(scriptResponse.status, 200);
  assert.match(await scriptResponse.text(), /X-CSRF-Token/);
});

test("draft preview pages and content require administrator authentication", async (t) => {
  const app = require("../src/app");
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const releaseId = "00000000-0000-4000-8000-000000000001";

  for (const route of [
    `/admin/preview/${releaseId}`,
    `/admin/preview/${releaseId}/site/index.html`,
    `/api/v1/admin/releases/${releaseId}/preview-content`
  ]) {
    const response = await fetch(`${baseUrl}${route}`);
    assert.equal(response.status, 401, route);
    assert.match(response.headers.get("cache-control") || "", /(?:private,\s*)?no-store/, route);
    assert.equal((await response.json()).error.code, "AUTHENTICATION_REQUIRED", route);
  }
});
