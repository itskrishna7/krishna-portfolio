const http = require("node:http");
const app = require("./app");
const config = require("./config/env");
const { closePool } = require("./db/cms-store");

const server = http.createServer(app);
let shuttingDown = false;

server.listen(config.port, config.host, () => {
  console.log(`Portfolio CMS API listening on ${config.host}:${config.port} (${config.nodeEnv})`);
});

const shutdown = (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}; shutting down.`);

  const timeout = setTimeout(() => {
    console.error("Graceful shutdown timed out.");
    process.exit(1);
  }, 10_000);
  timeout.unref();

  server.close(async (error) => {
    try {
      await closePool();
    } catch {
      console.error("CMS database pool failed to close cleanly.");
      process.exitCode = 1;
    }
    clearTimeout(timeout);
    if (error) {
      console.error("HTTP server failed to close cleanly.");
      process.exitCode = 1;
    }
    process.exit();
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

server.on("error", (error) => {
  console.error("HTTP server error:", error.code || "UNKNOWN");
  process.exitCode = 1;
});
