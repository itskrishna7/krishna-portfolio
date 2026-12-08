const { checkPostgresConnection, closePostgresPool } = require("./pool");

const run = async () => {
  try {
    const result = await checkPostgresConnection();
    if (result?.connected !== 1) {
      console.error("PostgreSQL connection test failed: the test query returned an unexpected result.");
      process.exitCode = 1;
      return;
    }
    console.log("PostgreSQL connection test passed.");
    console.log("Server version:", result.server_version);
    console.log("Database:", result.database_name);
  } catch (error) {
    console.error("PostgreSQL connection test failed. Check the PostgreSQL URL and server availability.");
    console.error("Error code:", error.code || "UNKNOWN");
    process.exitCode = 1;
  } finally {
    await closePostgresPool();
  }
};

run().catch((error) => {
  console.error("PostgreSQL connection test could not complete.");
  console.error("Error code:", error.code || "UNKNOWN");
  process.exitCode = 1;
});
