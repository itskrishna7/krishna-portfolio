const express = require("express");
const { checkDatabase, isDatabaseConfigured } = require("../db/cms-store");

const router = express.Router();

router.get("/", (_request, response) => {
  response.status(200).json({ status: "ok" });
});

router.get("/database", async (_request, response) => {
  if (!isDatabaseConfigured()) {
    return response.status(503).json({
      status: "unavailable",
      database: "not_configured"
    });
  }

  try {
    const connected = await checkDatabase();
    if (!connected) {
      return response.status(503).json({
        status: "unavailable",
        database: "disconnected"
      });
    }
    return response.status(200).json({
      status: "ok",
      database: "connected"
    });
  } catch (error) {
    console.error("CMS database health check failed:", error.code || "UNKNOWN");
    return response.status(503).json({
      status: "unavailable",
      database: "disconnected"
    });
  }
});

module.exports = router;
