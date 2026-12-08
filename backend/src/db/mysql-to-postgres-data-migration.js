const { closePool: closeMysqlPool, getPool: getMysqlPool } = require("./pool");
const { createPostgresMigrationPool } = require("./postgres/migration-pool");

const APPLICATION_TABLES = Object.freeze([
  "roles",
  "admins",
  "admin_roles",
  "admin_sessions",
  "content_releases",
  "site_publication",
  "publication_history",
  "admin_audit_log",
  "profiles",
  "homepage_content",
  "resume_content",
  "sections",
  "projects",
  "project_categories",
  "project_category_assignments",
  "technologies",
  "project_technologies",
  "project_content_items",
  "media_assets",
  "project_media",
  "profile_media",
  "homepage_featured_projects",
  "skill_categories",
  "skills",
  "education_entries",
  "experience_entries",
  "certifications",
  "learning_milestones",
  "social_links",
  "theme_settings",
  "background_settings",
  "content_revision_history"
]);

const INSERT_ORDER = Object.freeze([
  "admins",
  "admin_roles",
  "content_releases",
  "profiles",
  "homepage_content",
  "resume_content",
  "sections",
  "projects",
  "project_categories",
  "technologies",
  "project_category_assignments",
  "project_technologies",
  "project_content_items",
  "media_assets",
  "project_media",
  "profile_media",
  "homepage_featured_projects",
  "skill_categories",
  "skills",
  "education_entries",
  "experience_entries",
  "certifications",
  "learning_milestones",
  "social_links",
  "theme_settings",
  "background_settings",
  "publication_history",
  "content_revision_history",
  "admin_audit_log"
]);

const EXPECTED_SOURCE_COUNTS = Object.freeze({
  roles: 4,
  admins: 1,
  admin_roles: 1,
  admin_sessions: 2,
  content_releases: 1,
  site_publication: 1,
  publication_history: 0,
  admin_audit_log: 14,
  profiles: 1,
  homepage_content: 1,
  resume_content: 1,
  sections: 9,
  projects: 8,
  project_categories: 3,
  project_category_assignments: 16,
  technologies: 44,
  project_technologies: 71,
  project_content_items: 83,
  media_assets: 0,
  project_media: 0,
  profile_media: 0,
  homepage_featured_projects: 2,
  skill_categories: 5,
  skills: 9,
  education_entries: 1,
  experience_entries: 0,
  certifications: 0,
  learning_milestones: 4,
  social_links: 3,
  theme_settings: 1,
  background_settings: 1,
  content_revision_history: 7
});

const PRESEEDED_ROLES = Object.freeze([
  ["administrator", "Administrator"],
  ["editor", "Editor"],
  ["owner", "Owner"],
  ["publisher", "Publisher"]
]);
const EXPECTED_ADMIN_ID = "bb6e5b7d-7a2b-41d1-9f36-f6b4426baab9";
const EXPECTED_RELEASE_ID = "40585168-249e-495d-bddd-49fa5a172791";
const EXCLUDED_MYSQL_COLUMNS = new Set(["active_slot"]);
const BOOLEAN_COLUMNS = new Set([
  "show_contact",
  "is_visible",
  "is_featured",
  "show_in_resume",
  "is_current"
]);
const DATE_ONLY_COLUMNS = Object.freeze({
  education_entries: Object.freeze(["start_date", "end_date"]),
  experience_entries: Object.freeze(["start_date", "end_date"]),
  certifications: Object.freeze(["issue_date", "expiry_date"]),
  learning_milestones: Object.freeze(["achieved_at"])
});
const AUDIT_ID_COLUMNS = [
  "id", "actor_admin_id", "action", "entity_type", "entity_id",
  "release_id", "request_id", "metadata", "created_at"
];
const MAX_POSTGRES_BIGINT = 9_223_372_036_854_775_807n;
const INSERT_BATCH_SIZE = 200;

const migrationError = (code, message) => Object.assign(new Error(message), { code });

const quoteIdentifier = (identifier) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(identifier)) {
    throw migrationError("DATA_MIGRATION_IDENTIFIER_INVALID", "A database identifier was not on the migration allowlist.");
  }
  return `"${identifier}"`;
};

const countValue = (value) => {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw migrationError("DATA_MIGRATION_COUNT_INVALID", "A database returned an invalid row count.");
  }
  return count;
};

const getMysqlRows = async (connection, sql, values = []) => {
  const [rows] = await connection.query(sql, values);
  return rows;
};

const queryMysqlRows = async (connection, table) => {
  const tableName = quoteIdentifier(table).replaceAll('"', "`");
  if (table === "admin_audit_log") {
    const columns = AUDIT_ID_COLUMNS.map((column) => {
      const quoted = quoteIdentifier(column).replaceAll('"', "`");
      return column === "id" ? `CAST(${quoted} AS CHAR) AS ${quoted}` : quoted;
    }).join(", ");
    const [rows, fields] = await connection.query(
      `SELECT ${columns} FROM ${tableName}`
    );
    return { fields, rows };
  }
  const [rows, fields] = await connection.query(`SELECT * FROM ${tableName}`);
  return { fields, rows };
};

const getFieldNames = (fields, rows) => {
  const names = Array.isArray(fields) && fields.length
    ? fields.map((field) => field.name)
    : Object.keys(rows[0] || {});
  if (!names.length) {
    throw migrationError("DATA_MIGRATION_SOURCE_COLUMNS_MISSING", "Could not read the source table column metadata.");
  }
  return names;
};

const orderReleasesByParent = (rows) => {
  const byId = new Map();
  for (const row of rows) {
    const id = String(row.id).toLowerCase();
    if (byId.has(id)) {
      throw migrationError("DATA_MIGRATION_RELEASE_DUPLICATE", "The source contains duplicate release identifiers.");
    }
    byId.set(id, row);
  }

  const ordered = [];
  const inserted = new Set();
  while (ordered.length < rows.length) {
    const before = ordered.length;
    for (const row of rows) {
      const id = String(row.id).toLowerCase();
      if (inserted.has(id)) continue;
      const parentId = row.parent_release_id ? String(row.parent_release_id).toLowerCase() : null;
      if (parentId && (!byId.has(parentId) || !inserted.has(parentId))) continue;
      ordered.push(row);
      inserted.add(id);
    }
    if (ordered.length === before) {
      throw migrationError("DATA_MIGRATION_RELEASE_PARENT_INVALID", "Source release parent links are missing or cyclic.");
    }
  }
  return ordered;
};

const normalizeRow = (row, columns, table) => {
  const normalized = {};
  for (const column of columns) {
    if (!Object.hasOwn(row, column)) {
      throw migrationError("DATA_MIGRATION_SOURCE_COLUMN_MISSING", "A source row is missing a destination column.");
    }
    const value = row[column];
    if (value === null) {
      normalized[column] = value;
    } else if (DATE_ONLY_COLUMNS[table]?.includes(column) && value instanceof Date) {
      if (Number.isNaN(value.getTime())) {
        throw migrationError("DATA_MIGRATION_DATE_INVALID", "A source date value could not be normalized.");
      }
      normalized[column] = value.toISOString().slice(0, 10);
    } else if (!BOOLEAN_COLUMNS.has(column)) {
      normalized[column] = value;
    } else if (value === true || value === 1 || value === "1" || value === "true") {
      normalized[column] = true;
    } else if (value === false || value === 0 || value === "0" || value === "false") {
      normalized[column] = false;
    } else {
      throw migrationError("DATA_MIGRATION_BOOLEAN_INVALID", "A source boolean value could not be normalized.");
    }
  }
  return normalized;
};

const getSourceIdentityAndState = async (connection, configuredDatabase) => {
  const [identity] = await getMysqlRows(
    connection,
    "SELECT DATABASE() AS database_name"
  );
  const roles = await getMysqlRows(
    connection,
    "SELECT role_code, role_name FROM roles ORDER BY role_code"
  );
  const admins = await getMysqlRows(
    connection,
    "SELECT id, status FROM admins"
  );
  const adminRoles = await getMysqlRows(
    connection,
    "SELECT admin_id, role_code FROM admin_roles"
  );
  const releases = await getMysqlRows(
    connection,
    "SELECT id, status, created_by FROM content_releases"
  );
  const publications = await getMysqlRows(
    connection,
    "SELECT singleton_id, current_release_id FROM site_publication"
  );

  const issues = [];
  if (!identity || identity.database_name !== configuredDatabase) {
    issues.push("The MySQL source database does not match the configured CMS database.");
  }
  if (
    roles.length !== PRESEEDED_ROLES.length ||
    roles.some((role, index) => (
      role.role_code !== PRESEEDED_ROLES[index][0] ||
      role.role_name !== PRESEEDED_ROLES[index][1]
    ))
  ) {
    issues.push("The source role reference data differs from the expected seeded roles.");
  }
  if (
    admins.length !== 1 ||
    String(admins[0]?.id).toLowerCase() !== EXPECTED_ADMIN_ID ||
    admins[0]?.status !== "active"
  ) {
    issues.push("The expected active source administrator was not found.");
  }
  if (
    adminRoles.length !== 1 ||
    String(adminRoles[0]?.admin_id).toLowerCase() !== EXPECTED_ADMIN_ID ||
    adminRoles[0]?.role_code !== "owner"
  ) {
    issues.push("The expected source owner role assignment was not found.");
  }
  if (
    releases.length !== 1 ||
    String(releases[0]?.id).toLowerCase() !== EXPECTED_RELEASE_ID ||
    String(releases[0]?.created_by).toLowerCase() !== EXPECTED_ADMIN_ID ||
    releases[0]?.status !== "draft"
  ) {
    issues.push("The expected source draft release was not found in draft state.");
  }
  if (
    publications.length !== 1 ||
    Number(publications[0]?.singleton_id) !== 1 ||
    publications[0]?.current_release_id !== null
  ) {
    issues.push("The source publication pointer must be a single NULL pointer.");
  }
  return issues;
};

const readSourceCounts = async (connection) => {
  const counts = {};
  for (const table of APPLICATION_TABLES) {
    const name = quoteIdentifier(table).replaceAll('"', "`");
    const rows = await getMysqlRows(
      connection,
      `SELECT COUNT(*) AS row_count FROM ${name}`
    );
    counts[table] = countValue(rows[0]?.row_count);
  }
  return counts;
};

const readSourceRows = async (connection, sourceCounts) => {
  const rowsByTable = {};
  for (const table of INSERT_ORDER) {
    const result = await queryMysqlRows(connection, table);
    const names = getFieldNames(result.fields, result.rows);
    const columns = names.filter((column) => !EXCLUDED_MYSQL_COLUMNS.has(column));
    if (result.rows.length !== sourceCounts[table]) {
      throw migrationError("DATA_MIGRATION_SOURCE_SNAPSHOT_MISMATCH", "Source counts changed within the migration snapshot.");
    }
    rowsByTable[table] = {
      columns,
      rows: table === "content_releases"
        ? orderReleasesByParent(result.rows)
        : result.rows
    };
  }
  return rowsByTable;
};

const getSourceSnapshot = async (mysqlPool, configuredDatabase, includeRows) => {
  const connection = await mysqlPool.getConnection();
  let transactionOpen = false;
  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
    await connection.beginTransaction();
    transactionOpen = true;

    const issues = await getSourceIdentityAndState(connection, configuredDatabase);
    const counts = await readSourceCounts(connection);
    for (const [table, expected] of Object.entries(EXPECTED_SOURCE_COUNTS)) {
      if (counts[table] !== expected) {
        issues.push(`The source row count for ${table} differs from the reviewed inventory.`);
      }
    }
    const rowsByTable = includeRows && issues.length === 0
      ? await readSourceRows(connection, counts)
      : null;
    return { connection, counts, issues, rowsByTable, transactionOpen };
  } catch (error) {
    let rollbackFailed = false;
    if (transactionOpen) {
      try {
        await connection.rollback();
      } catch {
        rollbackFailed = true;
      }
    }
    try {
      connection.release();
    } finally {
      if (rollbackFailed) {
        throw migrationError("DATA_MIGRATION_SOURCE_ROLLBACK_FAILED", "Could not close the read-only MySQL snapshot.");
      }
    }
    throw error;
  }
};

const closeSourceSnapshot = async (source) => {
  if (source.released) return;
  try {
    if (source.transactionOpen) {
      await source.connection.rollback();
      source.transactionOpen = false;
    }
  } finally {
    source.connection.release();
    source.released = true;
  }
};

const readPostgresIdentity = async (client) => {
  const result = await client.query(
    "SELECT current_database() AS database_name, current_user AS role_name"
  );
  if (
    result.rows[0]?.database_name !== "portfolio_cms" ||
    result.rows[0]?.role_name !== "portfolio_migrator"
  ) {
    throw migrationError("DATA_MIGRATION_TARGET_IDENTITY_INVALID", "PostgreSQL target identity is not the expected migration database and role.");
  }
};

const readPostgresCounts = async (client) => {
  const counts = {};
  for (const table of APPLICATION_TABLES) {
    const result = await client.query(
      `SELECT COUNT(*) AS row_count FROM public.${quoteIdentifier(table)}`
    );
    counts[table] = countValue(result.rows[0]?.row_count);
  }
  return counts;
};

const readPostgresBaseline = async (client) => {
  await readPostgresIdentity(client);
  const counts = await readPostgresCounts(client);
  const roleResult = await client.query(
    "SELECT role_code, role_name FROM public.roles ORDER BY role_code"
  );
  const publicationResult = await client.query(
    "SELECT singleton_id, current_release_id FROM public.site_publication"
  );
  const issues = [];

  if (
    roleResult.rows.length !== PRESEEDED_ROLES.length ||
    roleResult.rows.some((role, index) => (
      role.role_code !== PRESEEDED_ROLES[index][0] ||
      role.role_name !== PRESEEDED_ROLES[index][1]
    ))
  ) {
    issues.push("The PostgreSQL seeded role data differs from the expected four roles.");
  }
  if (
    publicationResult.rows.length !== 1 ||
    Number(publicationResult.rows[0]?.singleton_id) !== 1 ||
    publicationResult.rows[0]?.current_release_id !== null
  ) {
    issues.push("The PostgreSQL publication pointer must be the single seeded NULL pointer.");
  }
  for (const [table, count] of Object.entries(counts)) {
    const expected = table === "roles" ? 4 : table === "site_publication" ? 1 : 0;
    if (count !== expected) {
      issues.push(`The PostgreSQL destination table ${table} contains unexpected rows.`);
    }
  }
  return { counts, issues };
};

const verifySourceAndTargetColumns = async (client, table, sourceColumns) => {
  const result = await client.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1
     ORDER BY ordinal_position`,
    [table]
  );
  const targetColumns = result.rows.map((row) => row.column_name);
  const sourceSet = new Set(sourceColumns);
  const targetSet = new Set(targetColumns);
  if (
    targetColumns.length !== sourceColumns.length ||
    targetColumns.some((column) => !sourceSet.has(column)) ||
    sourceColumns.some((column) => !targetSet.has(column))
  ) {
    throw migrationError("DATA_MIGRATION_SCHEMA_MISMATCH", `Column definitions do not match for ${table}.`);
  }
  return targetColumns;
};

const insertTableRows = async (client, table, sourceTable) => {
  const columns = await verifySourceAndTargetColumns(client, table, sourceTable.columns);
  if (sourceTable.rows.length === 0) return;
  const columnSql = columns.map(quoteIdentifier).join(", ");
  for (let offset = 0; offset < sourceTable.rows.length; offset += INSERT_BATCH_SIZE) {
    const batch = sourceTable.rows.slice(offset, offset + INSERT_BATCH_SIZE);
    const values = [];
    const tuples = batch.map((row, rowIndex) => {
      const normalized = normalizeRow(row, columns, table);
      const placeholders = columns.map((_column, columnIndex) => {
        values.push(normalized[columns[columnIndex]]);
        return `$${values.length}`;
      });
      return `(${placeholders.join(", ")})`;
    });
    await client.query(
      `INSERT INTO public.${quoteIdentifier(table)} (${columnSql}) VALUES ${tuples.join(", ")}`,
      values
    );
  }
};

const resetAuditIdentity = async (client, auditRows) => {
  let maximumId = 0n;
  for (const row of auditRows) {
    let id;
    try {
      id = BigInt(row.id);
    } catch {
      throw migrationError("DATA_MIGRATION_AUDIT_ID_INVALID", "A source audit identifier is not an integer.");
    }
    if (id < 1n || id > MAX_POSTGRES_BIGINT) {
      throw migrationError("DATA_MIGRATION_AUDIT_ID_RANGE", "A source audit identifier exceeds PostgreSQL BIGINT capacity.");
    }
    if (id > maximumId) maximumId = id;
  }
  if (maximumId === MAX_POSTGRES_BIGINT) {
    throw migrationError("DATA_MIGRATION_AUDIT_ID_RANGE", "The next PostgreSQL audit identity would exceed BIGINT capacity.");
  }
  const nextId = maximumId + 1n;
  await client.query(
    `ALTER TABLE public.admin_audit_log ALTER COLUMN id RESTART WITH ${nextId.toString()}`
  );
};

const verifyPostgresCounts = async (client, sourceCounts) => {
  const destinationCounts = await readPostgresCounts(client);
  for (const table of INSERT_ORDER) {
    if (destinationCounts[table] !== sourceCounts[table]) {
      throw migrationError("DATA_MIGRATION_COUNT_MISMATCH", `Destination row count verification failed for ${table}.`);
    }
  }
  if (destinationCounts.roles !== 4 || destinationCounts.admin_sessions !== 0) {
    throw migrationError("DATA_MIGRATION_BASELINE_CHANGED", "Seeded roles or excluded session rows changed unexpectedly.");
  }
  const publicationResult = await client.query(
    "SELECT current_release_id FROM public.site_publication WHERE singleton_id = 1"
  );
  if (
    publicationResult.rows.length !== 1 ||
    publicationResult.rows[0].current_release_id !== null
  ) {
    throw migrationError("DATA_MIGRATION_PUBLICATION_CHANGED", "The destination publication pointer is not NULL.");
  }
  return destinationCounts;
};

const formatPlan = ({ sourceCounts, destinationCounts, issues, apply }) => {
  const lines = [
    apply ? "MySQL to PostgreSQL data transfer (APPLY)" : "MySQL to PostgreSQL data transfer (DRY RUN)",
    "",
    "Table                         Source  Destination  Action"
  ];
  for (const table of APPLICATION_TABLES) {
    const action = table === "roles"
      ? "retain pre-seeded roles"
      : table === "admin_sessions"
        ? "skip sessions"
        : table === "site_publication"
          ? "retain NULL pointer"
          : "transfer";
    lines.push(
      `${table.padEnd(30)}${String(sourceCounts[table]).padStart(6)}${String(destinationCounts[table]).padStart(13)}  ${action}`
    );
  }
  lines.push("", issues.length ? "Status: BLOCKED" : "Status: READY");
  for (const issue of issues) lines.push(`- ${issue}`);
  if (!issues.length) {
    lines.push(apply
      ? "No application sessions will be copied; no release will be published."
      : "No writes will be performed. Use --apply only after reviewing this plan.");
  }
  return lines.join("\n");
};

const runDataMigration = async ({
  apply = false,
  mysqlPool,
  postgresPool,
  configuredMysqlDatabase,
  logger = console
}) => {
  const source = await getSourceSnapshot(mysqlPool, configuredMysqlDatabase, apply);
  let pgClient;
  let destinationCounts = {};
  let issues = [...source.issues];
  let transactionOpen = false;
  try {
    await closeSourceSnapshot(source);
    pgClient = await postgresPool.connect();
    await pgClient.query(apply ? "BEGIN" : "BEGIN READ ONLY");
    transactionOpen = true;
    const destination = await readPostgresBaseline(pgClient);
    destinationCounts = destination.counts;
    issues.push(...destination.issues);
    logger.log(formatPlan({
      sourceCounts: source.counts,
      destinationCounts,
      issues,
      apply
    }));

    if (issues.length) {
      await pgClient.query("ROLLBACK");
      transactionOpen = false;
      return { applied: false, blocked: true, issues };
    }
    if (!apply) {
      await pgClient.query("COMMIT");
      transactionOpen = false;
      return { applied: false, blocked: false, issues: [] };
    }

    for (const table of INSERT_ORDER) {
      await insertTableRows(pgClient, table, source.rowsByTable[table]);
    }
    await resetAuditIdentity(pgClient, source.rowsByTable.admin_audit_log.rows);
    destinationCounts = await verifyPostgresCounts(pgClient, source.counts);
    await pgClient.query("COMMIT");
    transactionOpen = false;
    logger.log("Transfer committed; source and destination row counts match.");
    return { applied: true, blocked: false, sourceCounts: source.counts, destinationCounts };
  } catch (error) {
    if (transactionOpen && pgClient) {
      try {
        await pgClient.query("ROLLBACK");
      } catch {
        throw migrationError("DATA_MIGRATION_ROLLBACK_FAILED", "Destination rollback failed; inspect the disposable/target database before retrying.");
      }
    }
    throw error;
  } finally {
    if (pgClient) pgClient.release();
    await closeSourceSnapshot(source);
  }
};

const parseArguments = (args) => {
  const allowed = new Set(["--apply", "--help"]);
  const unsupported = args.find((argument) => !allowed.has(argument));
  if (unsupported) {
    throw migrationError("DATA_MIGRATION_ARGUMENT_INVALID", "Supported arguments are --apply and --help.");
  }
  if (args.includes("--help")) return { help: true, apply: false };
  return { help: false, apply: args.includes("--apply") };
};

const main = async (args = process.argv.slice(2)) => {
  let options;
  try {
    options = parseArguments(args);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    console.log("Usage: node src/db/mysql-to-postgres-data-migration.js [--apply]");
    console.log("Without --apply, only a read-only migration plan is produced.");
    return;
  }

  let sourcePool;
  let postgresPool;
  try {
    sourcePool = getMysqlPool();
    postgresPool = createPostgresMigrationPool();
    const config = require("../config/env");
    const result = await runDataMigration({
      apply: options.apply,
      mysqlPool: sourcePool,
      postgresPool,
      configuredMysqlDatabase: config.db.name
    });
    if (result.blocked) process.exitCode = 1;
  } catch (error) {
    console.error("MySQL to PostgreSQL data migration failed; no successful transfer was reported.");
    if (typeof error?.code === "string" && /^[A-Z0-9_]+$/.test(error.code)) {
      console.error("Error code:", error.code);
    }
    process.exitCode = 1;
  } finally {
    if (postgresPool) await postgresPool.end().catch(() => {
      console.error("PostgreSQL migration pool did not close cleanly.");
      process.exitCode = 1;
    });
    if (sourcePool) await closeMysqlPool().catch(() => {
      console.error("MySQL source pool did not close cleanly.");
      process.exitCode = 1;
    });
  }
};

if (require.main === module) {
  main();
}

module.exports = {
  APPLICATION_TABLES,
  EXPECTED_SOURCE_COUNTS,
  INSERT_ORDER,
  PRESEEDED_ROLES,
  formatPlan,
  getSourceIdentityAndState,
  insertTableRows,
  normalizeRow,
  orderReleasesByParent,
  parseArguments,
  queryMysqlRows,
  readPostgresBaseline,
  readPostgresCounts,
  readSourceCounts,
  readSourceRows,
  resetAuditIdentity,
  runDataMigration,
  verifyPostgresCounts
};
