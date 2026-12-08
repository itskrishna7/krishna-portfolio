const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");
const test = require("node:test");

const adminOrigin = "https://admin.example.test";
const publicOrigin = "https://portfolio.example.test";
process.env.NODE_ENV = "test";
process.env.CORS_ORIGINS = adminOrigin;
process.env.PUBLIC_CONTENT_ORIGINS = publicOrigin;

const app = require("../src/app");

test("public content CORS is read-only and never credentialed", async (t) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const publicPreflight = await fetch(`${baseUrl}/api/v1/public/content`, {
    method: "OPTIONS",
    headers: {
      Origin: publicOrigin,
      "Access-Control-Request-Method": "GET"
    }
  });
  assert.equal(publicPreflight.status, 204);
  assert.equal(publicPreflight.headers.get("access-control-allow-origin"), publicOrigin);
  assert.equal(publicPreflight.headers.get("access-control-allow-credentials"), null);
  assert.match(publicPreflight.headers.get("access-control-allow-methods") || "", /\bGET\b/);

  const adminPreflight = await fetch(`${baseUrl}/api/v1/admin/releases`, {
    method: "OPTIONS",
    headers: {
      Origin: adminOrigin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,x-csrf-token"
    }
  });
  assert.equal(adminPreflight.status, 204);
  assert.equal(adminPreflight.headers.get("access-control-allow-origin"), adminOrigin);
  assert.equal(adminPreflight.headers.get("access-control-allow-credentials"), "true");

  const publicAuthRequest = await fetch(`${baseUrl}/api/v1/auth/session`, {
    headers: { Origin: publicOrigin }
  });
  assert.equal(publicAuthRequest.status, 403);
  assert.equal((await publicAuthRequest.json()).error.code, "CORS_ORIGIN_DENIED");
});

test("credentialed and public content origin lists cannot overlap", () => {
  const script = `
    process.env.NODE_ENV = "test";
    process.env.CORS_ORIGINS = "https://same.example.test";
    process.env.PUBLIC_CONTENT_ORIGINS = "https://same.example.test";
    try {
      require("./src/config/env");
      process.exitCode = 1;
    } catch (error) {
      if (!error.message.includes("cannot be listed in both")) process.exitCode = 1;
    }
  `;
  execFileSync(process.execPath, ["-e", script], {
    cwd: path.resolve(__dirname, ".."),
    stdio: "pipe"
  });
});
