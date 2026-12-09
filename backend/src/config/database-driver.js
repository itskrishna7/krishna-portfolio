const SUPPORTED_DATABASE_DRIVERS = new Set(["postgres"]);

const resolveDatabaseDriver = (value) => {
  const driver = value || "postgres";
  if (!SUPPORTED_DATABASE_DRIVERS.has(driver)) {
    throw new Error("CMS_DATABASE_DRIVER must be postgres");
  }
  return driver;
};

module.exports = { resolveDatabaseDriver };
