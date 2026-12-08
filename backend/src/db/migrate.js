const { runMigrations } = require("./migration-runner");

const mode = process.argv[2];

runMigrations(mode).catch((error) => {
  console.error(error.message || "Migration command failed.");
  if (error.migrationName) {
    console.error("The migration is not marked applied. MySQL DDL may have partially completed; inspect the target schema before retrying.");
  }
  if (error.code) console.error("Error code:", error.code);
  process.exitCode = 1;
});
