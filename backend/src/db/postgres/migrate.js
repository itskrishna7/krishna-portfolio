const { runMigrations } = require("./migration-runner");

const mode = process.argv[2];

runMigrations(mode).catch((error) => {
  console.error(error.message || "PostgreSQL migration command failed.");
  if (error.migrationName) {
    console.error(`Migration ${error.migrationName} did not complete successfully.`);
    if (error.commitOutcomeUnknown) {
      console.error("The connection failed while finalizing; inspect migration status before retrying.");
    }
  }
  if (error.code) console.error("Error code:", error.code);
  process.exitCode = 1;
});
