const crypto = require("node:crypto");
const argon2 = require("argon2");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const config = require("../config/env");
const { getPool } = require("../db/cms-store");
const { authenticate } = require("../middleware/authenticate");
const { requireCsrf, requireTrustedOrigin } = require("../middleware/csrf");
const { HttpError } = require("../utils/http-error");
const {
  clearSessionCookie,
  createCsrfToken,
  createSessionCookie,
  hashSessionToken,
  SESSION_TTL_SECONDS
} = require("../utils/auth-tokens");

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1
};
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MINUTES = 15;
const router = express.Router();
router.use((_request, response, next) => {
  response.set("Cache-Control", "no-store");
  next();
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: "LOGIN_RATE_LIMITED",
      message: "Too many sign-in attempts. Try again later."
    }
  }
});

const recordAuthAudit = async (connection, actorId, action) => {
  await connection.execute(
    `INSERT INTO admin_audit_log (actor_admin_id, action, request_id, metadata)
     VALUES (?, ?, ?, ?)`,
    [actorId, action, crypto.randomUUID(), JSON.stringify({ source: "auth_api" })]
  );
};

const login = async (request, response, next) => {
  const { email, password } = request.body || {};
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    email.trim().length < 3 ||
    email.trim().length > 254 ||
    password.length < 1 ||
    password.length > 1024
  ) {
    return next(new HttpError(400, "INVALID_LOGIN_REQUEST", "Enter a valid email address and password."));
  }

  let connection;
  let transactionOpen = false;
  try {
    connection = await getPool().getConnection();
    await connection.beginTransaction();
    transactionOpen = true;

    const normalizedEmail = email.trim().toLowerCase();
    const [admins] = await connection.execute(
      `SELECT id, email, display_name, password_hash, status, failed_login_count, locked_until
       FROM admins WHERE email = ? LIMIT 1 FOR UPDATE`,
      [normalizedEmail]
    );
    const admin = admins[0];
    const currentlyLocked = admin?.locked_until && new Date(admin.locked_until).getTime() > Date.now();
    const passwordMatches = admin && admin.status === "active" && !currentlyLocked
      ? await argon2.verify(admin.password_hash, password).catch(() => false)
      : (await argon2.hash(password, ARGON2_OPTIONS), false);

    if (!admin || !passwordMatches) {
      if (admin?.status === "active" && !currentlyLocked) {
        const previousLockExpired = admin.locked_until && new Date(admin.locked_until).getTime() <= Date.now();
        const failedCount = previousLockExpired ? 1 : Math.min(Number(admin.failed_login_count) + 1, MAX_FAILED_LOGINS);
        const lockoutDeadline = config.cmsDatabaseDriver === "postgres"
          ? `statement_timestamp() + make_interval(mins => ${LOCKOUT_MINUTES})`
          : `DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ${LOCKOUT_MINUTES} MINUTE)`;
        await connection.execute(
          `UPDATE admins
           SET failed_login_count = ?,
               locked_until = CASE WHEN ? THEN ${lockoutDeadline} ELSE NULL END
           WHERE id = ?`,
          [failedCount, failedCount >= MAX_FAILED_LOGINS, admin.id]
        );
      }
      await recordAuthAudit(connection, admin?.id || null, "auth.login_failed");
      await connection.commit();
      transactionOpen = false;
      return next(new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password."));
    }

    const sessionToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = hashSessionToken(sessionToken);
    const [roles] = await connection.execute(
      "SELECT role_code FROM admin_roles WHERE admin_id = ? ORDER BY role_code",
      [admin.id]
    );
    if (!roles.length) {
      await connection.rollback();
      transactionOpen = false;
      return next(new HttpError(403, "ADMIN_ROLE_REQUIRED", "This account has no administrator role."));
    }
    await connection.execute(
      `UPDATE admins
       SET failed_login_count = 0, locked_until = NULL, last_login_at = CURRENT_TIMESTAMP(3)
       WHERE id = ?`,
      [admin.id]
    );
    const expiresAt = config.cmsDatabaseDriver === "postgres"
      ? `statement_timestamp() + make_interval(secs => ${SESSION_TTL_SECONDS})`
      : `DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ${SESSION_TTL_SECONDS} SECOND)`;
    await connection.execute(
      `INSERT INTO admin_sessions (token_hash, admin_id, expires_at, last_seen_at)
       VALUES (?, ?, ${expiresAt}, CURRENT_TIMESTAMP(3))`,
      [tokenHash, admin.id]
    );
    await recordAuthAudit(connection, admin.id, "auth.login_succeeded");
    await connection.commit();
    transactionOpen = false;

    response.setHeader("Set-Cookie", createSessionCookie(sessionToken));
    return response.status(200).json({
      admin: {
        id: admin.id,
        email: admin.email,
        displayName: admin.display_name,
        roles: roles.map((row) => row.role_code)
      },
      csrfToken: createCsrfToken(sessionToken)
    });
  } catch (error) {
    if (connection && transactionOpen) {
      try {
        await connection.rollback();
      } catch {
        console.error("Authentication transaction rollback failed.");
      }
    }
    return next(error);
  } finally {
    connection?.release();
  }
};

const logout = async (request, response, next) => {
  let connection;
  let transactionOpen = false;
  try {
    connection = await getPool().getConnection();
    await connection.beginTransaction();
    transactionOpen = true;
    await connection.execute(
      "UPDATE admin_sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE token_hash = ? AND revoked_at IS NULL",
      [request.sessionTokenHash]
    );
    await recordAuthAudit(connection, request.admin.id, "auth.logout");
    await connection.commit();
    transactionOpen = false;
    response.setHeader("Set-Cookie", clearSessionCookie());
    return response.status(204).end();
  } catch (error) {
    if (connection && transactionOpen) {
      try {
        await connection.rollback();
      } catch {
        console.error("Authentication transaction rollback failed.");
      }
    }
    return next(error);
  } finally {
    connection?.release();
  }
};

router.post("/login", requireTrustedOrigin, loginLimiter, login);

router.get("/session", authenticate, (request, response) => {
  response.status(200).json({
    admin: request.admin,
    csrfToken: createCsrfToken(request.sessionToken)
  });
});

router.post("/logout", requireTrustedOrigin, authenticate, requireCsrf, logout);

module.exports = router;
