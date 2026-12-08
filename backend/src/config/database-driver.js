const SUPPORTED_DATABASE_DRIVERS = new Set(["mysql", "postgres"]);

const resolveDatabaseDriver = (value) => {
  const driver = value || "mysql";
  if (!SUPPORTED_DATABASE_DRIVERS.has(driver)) {
    throw new Error("CMS_DATABASE_DRIVER must be mysql or postgres");
  }
  return driver;
};

module.exports = { resolveDatabaseDriver };
