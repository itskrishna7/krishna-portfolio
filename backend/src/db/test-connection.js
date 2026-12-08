const { closePool, checkDatabase, isDatabaseConfigured } = require("./pool");

const run = async () => {
  if (!isDatabaseConfigured()) {
    console.error("Database connection not tested: configure DB_HOST, DB_USER, DB_PASSWORD, and DB_NAME in backend/.env.");
    process.exitCode = 1;
    return;
  }

  try {
    const connected = await checkDatabase();
    if (!connected) {
      console.error("MySQL connection test failed: the test query did not return the expected result.");
      process.exitCode = 1;
      return;
    }
    console.log("MySQL connection test passed.");
  } catch (error) {
    console.error("MySQL connection test failed. Check the backend configuration and MySQL availability.");
    console.error("Error code:", error.code || "UNKNOWN");
    process.exitCode = 1;
  } finally {
    await closePool();
  }
};

run().catch(() => {
  console.error("MySQL connection test could not complete.");
  process.exitCode = 1;
});
