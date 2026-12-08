const crypto = require("node:crypto");
const readline = require("node:readline/promises");
const argon2 = require("argon2");
const config = require("../config/env");
const { getPool } = require("../db/cms-store");

const BOOTSTRAP_LOCK = "portfolio_cms_admin_bootstrap";
const passwordOptions = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1
};

const promptSecret = (prompt) => new Promise((resolve, reject) => {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== "function") {
    reject(new Error("Run this command in an interactive terminal so the password can be hidden."));
    return;
  }

  let value = "";
  const cleanup = () => {
    input.removeListener("data", onData);
    input.setRawMode(false);
    input.pause();
    process.stdout.write("\n");
  };
  const onData = (chunk) => {
    for (const character of chunk) {
      if (character === "\u0003") {
        cleanup();
        reject(new Error("Administrator creation cancelled."));
        return;
      }
      if (character === "\r" || character === "\n") {
        cleanup();
        resolve(value);
        return;
      }
      if (character === "\u007f" || character === "\b") {
        value = value.slice(0, -1);
      } else if (character >= " ") {
        value += character;
      }
    }
  };

  process.stdout.write(prompt);
  input.setRawMode(true);
  input.setEncoding("utf8");
  input.resume();
  input.on("data", onData);
});

const run = async () => {
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  let email;
  let displayName;
  try {
    email = (await terminal.question("Administrator email: ")).trim().toLowerCase();
    displayName = (await terminal.question("Display name: ")).trim();
  } finally {
    terminal.close();
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Enter a valid email address.");
  }
  if (!displayName || displayName.length > 120) {
    throw new Error("Display name must contain 1 to 120 characters.");
  }

  const password = await promptSecret("Password (hidden): ");
  const confirmation = await promptSecret("Confirm password (hidden): ");
  if (password.length < 12 || password.length > 128) {
    throw new Error("Password must contain 12 to 128 characters.");
  }
  if (password !== confirmation) {
    throw new Error("The password entries do not match.");
  }

  const passwordHash = await argon2.hash(password, passwordOptions);
  let connection;
  let lockAcquired = false;
  let transactionOpen = false;
  try {
    connection = await getPool().getConnection();
    const lockQuery = config.cmsDatabaseDriver === "postgres"
      ? "SELECT pg_try_advisory_lock(hashtextextended(?, 0)) AS acquired"
      : "SELECT GET_LOCK(?, 30) AS acquired";
    const [lockRows] = await connection.execute(lockQuery, [BOOTSTRAP_LOCK]);
    const lockWasAcquired = config.cmsDatabaseDriver === "postgres"
      ? lockRows[0]?.acquired === true
      : lockRows[0]?.acquired === 1;
    if (!lockWasAcquired) {
      throw Object.assign(new Error("Could not acquire the administrator bootstrap lock."), { code: "BOOTSTRAP_LOCK_UNAVAILABLE" });
    }
    lockAcquired = true;
    await connection.beginTransaction();
    transactionOpen = true;

    const [owners] = await connection.execute(
      "SELECT COUNT(*) AS count FROM admin_roles WHERE role_code = 'owner'"
    );
    if (Number(owners[0].count) > 0) {
      throw Object.assign(new Error("An owner account already exists; bootstrap is one-time only."), { code: "BOOTSTRAP_ALREADY_COMPLETED" });
    }

    const adminId = crypto.randomUUID();
    await connection.execute(
      "INSERT INTO admins (id, email, display_name, password_hash) VALUES (?, ?, ?, ?)",
      [adminId, email, displayName, passwordHash]
    );
    await connection.execute(
      "INSERT INTO admin_roles (admin_id, role_code, assigned_by) VALUES (?, 'owner', ?)",
      [adminId, adminId]
    );
    await connection.execute(
      `INSERT INTO admin_audit_log (actor_admin_id, action, entity_type, entity_id, request_id, metadata)
       VALUES (?, 'admin.bootstrap', 'admin', ?, ?, ?)`,
      [adminId, adminId, crypto.randomUUID(), JSON.stringify({ method: "one_time_cli" })]
    );
    await connection.commit();
    transactionOpen = false;
    console.log("Initial owner administrator created.");
  } catch (error) {
    if (connection && transactionOpen) {
      try {
        await connection.rollback();
      } catch {
        console.error("Administrator bootstrap rollback failed.");
      }
    }
    throw error;
  } finally {
    if (connection && lockAcquired) {
      try {
        const releaseQuery = config.cmsDatabaseDriver === "postgres"
          ? "SELECT pg_advisory_unlock(hashtextextended(?, 0))"
          : "SELECT RELEASE_LOCK(?)";
        await connection.execute(releaseQuery, [BOOTSTRAP_LOCK]);
      } catch (error) {
        console.error("Administrator bootstrap lock release failed:", error.code || "UNKNOWN");
      }
    }
    connection?.release();
  }
};

run().catch((error) => {
  const expectedError = [
    "BOOTSTRAP_LOCK_UNAVAILABLE",
    "BOOTSTRAP_ALREADY_COMPLETED"
  ].includes(error.code);
  if (expectedError || !error.code) {
    console.error(error.message);
  } else {
    console.error("Administrator bootstrap failed. Error code:", error.code);
  }
  process.exitCode = 1;
});
