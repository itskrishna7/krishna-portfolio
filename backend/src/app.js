const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const path = require("node:path");
const config = require("./config/env");
const healthRoutes = require("./routes/health");
const authRoutes = require("./routes/auth");
const releaseRoutes = require("./routes/releases");
const adminPreviewRoutes = require("./routes/admin-preview");
const publicContentRoutes = require("./routes/public-content");
const { errorHandler, notFound } = require("./middleware/error-handler");

const app = express();

app.disable("x-powered-by");
if (config.isProduction) {
  app.set("trust proxy", 1);
}
app.use(helmet());
app.use(cors((request, callback) => {
  const isPublicContentRequest = /^\/api\/v1\/public\/content\/?$/.test(request.path);
  const origins = isPublicContentRequest ? config.publicContentOrigins : config.allowedOrigins;
  const corsOptions = isPublicContentRequest
    ? {
        credentials: false,
        methods: ["GET", "HEAD"],
        allowedHeaders: ["Accept"]
      }
    : {
        credentials: true,
        methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "X-CSRF-Token"]
      };
  const origin = request.get("Origin");

  if (!origin) {
    return callback(null, { ...corsOptions, origin: false });
  }
  if (origins.includes(origin)) {
    return callback(null, { ...corsOptions, origin });
  }

  const error = new Error("Origin is not allowed.");
  error.statusCode = 403;
  error.code = "CORS_ORIGIN_DENIED";
  return callback(error);
}));
app.use(express.json({ limit: "1mb", strict: true }));
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false
}));

app.use("/api/v1/health", healthRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/admin", (_request, response, next) => {
  response.set("Cache-Control", "no-store");
  next();
});
app.use("/api/v1/admin/releases", releaseRoutes);
app.use("/api/v1/public/content", publicContentRoutes);
app.use("/admin/preview", adminPreviewRoutes);
app.use("/admin", express.static(path.join(__dirname, "../admin-ui"), {
  dotfiles: "deny",
  index: "index.html"
}));
app.use(notFound);
app.use(errorHandler);

module.exports = app;
