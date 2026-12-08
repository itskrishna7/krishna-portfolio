const setUtcSessionTimezone = (connection) => {
  connection.query("SET time_zone = '+00:00'", (error) => {
    if (!error) return;
    console.error("MySQL UTC session initialization failed:", error.code || "UNKNOWN");
    connection.destroy();
  });
};

module.exports = { setUtcSessionTimezone };
