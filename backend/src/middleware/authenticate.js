const { getPool } = require("../db/cms-store");
const { HttpError } = require("../utils/http-error");
const { hashSessionToken, readSessionCookie } = require("../utils/auth-tokens");

const authenticate = async (request, _response, next) => {
  const sessionToken = readSessionCookie(request.headers.cookie);
  if (!sessionToken || sessionToken.length < 40) {
    return next(new HttpError(401, "AUTHENTICATION_REQUIRED", "Administrator authentication is required."));
  }

  try {
    const pool = getPool();
    const [sessions] = await pool.execute(
      `SELECT admin_session.admin_id, admin.email, admin.display_name
       FROM admin_sessions AS admin_session
       JOIN admins AS admin ON admin.id = admin_session.admin_id
       WHERE admin_session.token_hash = ?
         AND admin_session.revoked_at IS NULL
         AND admin_session.expires_at > CURRENT_TIMESTAMP(3)
         AND admin.status = 'active'
       LIMIT 1`,
      [hashSessionToken(sessionToken)]
    );
    if (!sessions.length) {
      return next(new HttpError(401, "AUTHENTICATION_REQUIRED", "Administrator authentication is required."));
    }

    const [roleRows] = await pool.execute(
      "SELECT role_code FROM admin_roles WHERE admin_id = ? ORDER BY role_code",
      [sessions[0].admin_id]
    );
    await pool.execute(
      "UPDATE admin_sessions SET last_seen_at = CURRENT_TIMESTAMP(3) WHERE token_hash = ?",
      [hashSessionToken(sessionToken)]
    );

    request.admin = {
      id: sessions[0].admin_id,
      email: sessions[0].email,
      displayName: sessions[0].display_name,
      roles: roleRows.map((row) => row.role_code)
    };
    request.sessionToken = sessionToken;
    request.sessionTokenHash = hashSessionToken(sessionToken);
    return next();
  } catch (error) {
    return next(error);
  }
};

const requireRole = (...permittedRoles) => (request, _response, next) => {
  if (!request.admin) {
    return next(new HttpError(401, "AUTHENTICATION_REQUIRED", "Administrator authentication is required."));
  }
  if (
    !request.admin.roles.includes("owner") &&
    !request.admin.roles.includes("administrator") &&
    !permittedRoles.some((role) => request.admin.roles.includes(role))
  ) {
    return next(new HttpError(403, "INSUFFICIENT_ROLE", "This administrator role cannot perform the requested action."));
  }
  return next();
};

module.exports = { authenticate, requireRole };
