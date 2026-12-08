const config = require("../config/env");
const { HttpError } = require("../utils/http-error");
const { csrfTokenMatches, isAllowedOrigin } = require("../utils/auth-tokens");

const requireTrustedOrigin = (request, _response, next) => {
  const origin = request.get("origin");
  if (!isAllowedOrigin(origin, config.allowedOrigins)) {
    return next(new HttpError(403, "ORIGIN_DENIED", "The request origin is not allowed."));
  }
  return next();
};

const requireCsrf = (request, _response, next) => {
  if (!request.sessionToken || !csrfTokenMatches(request.sessionToken, request.get("x-csrf-token"))) {
    return next(new HttpError(403, "CSRF_VALIDATION_FAILED", "The request could not be verified."));
  }
  return next();
};

module.exports = { requireCsrf, requireTrustedOrigin };
