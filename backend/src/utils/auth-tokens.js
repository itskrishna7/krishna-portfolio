const crypto = require("node:crypto");
const config = require("../config/env");

const SESSION_TTL_SECONDS = 8 * 60 * 60;
const SESSION_COOKIE_NAME = config.isProduction
  ? "__Host-portfolio_admin_session"
  : "portfolio_admin_session";

const hashSessionToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const createCsrfToken = (sessionToken) => crypto
  .createHmac("sha256", sessionToken)
  .update("portfolio-cms-csrf-v1")
  .digest("base64url");

const csrfTokenMatches = (sessionToken, candidate) => {
  if (typeof candidate !== "string") return false;
  const expected = Buffer.from(createCsrfToken(sessionToken));
  const actual = Buffer.from(candidate);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

const readSessionCookie = (cookieHeader = "") => {
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== SESSION_COOKIE_NAME) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
};

const createSessionCookie = (token) => {
  const secure = config.isProduction ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}${secure}`;
};

const clearSessionCookie = () => {
  const secure = config.isProduction ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure}`;
};

const isAllowedOrigin = (origin, allowedOrigins) => Boolean(origin && allowedOrigins.includes(origin));

module.exports = {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  clearSessionCookie,
  createCsrfToken,
  createSessionCookie,
  csrfTokenMatches,
  hashSessionToken,
  isAllowedOrigin,
  readSessionCookie
};
