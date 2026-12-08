const { closePool: closeMysqlPool, getPool: getMysqlPool } = require("./pool");
const { INSERT_ORDER } = require("./mysql-to-postgres-data-migration");
const { createPostgresMigrationPool } = require("./postgres/migration-pool");

const EXPECTED_POSTGRES_DATABASE = "portfolio_cms";
const EXPECTED_POSTGRES_ROLE = "portfolio_migrator";
const EXCLUDED_MYSQL_COLUMNS = new Set(["active_slot"]);
const IDENTIFIER_PATTERN = /^[a-z_][a-z0-9_]*$/;

const verificationError = (code, message) => Object.assign(new Error(message), { code });

const assertIdentifier = (identifier) => {
  if (!IDENTIFIER_PATTERN.test(identifier)) {
    throw verificationError("DATA_VERIFY_IDENTIFIER_INVALID", "A database identifier was not on the verification allowlist.");
  }
  return identifier;
};

const quoteIdentifier = (identifier, dialect) => {
  const validIdentifier = assertIdentifier(identifier);
  return dialect === "mysql"
    ? `\`${validIdentifier}\``
    : `"${validIdentifier}"`;
};

const normalizeDate = (value) => {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw verificationError("DATA_VERIFY_DATE_INVALID", "A date value could not be normalized.");
    }
    return value.toISOString().slice(0, 10);
  }
  const date = String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw verificationError("DATA_VERIFY_DATE_INVALID", "A date value could not be normalized.");
  }
  return date;
};

const normalizeTimestamp = (value) => {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw verificationError("DATA_VERIFY_TIMESTAMP_INVALID", "A timestamp value could not be normalized.");
    }
    return value.toISOString();
  }

  let timestamp = String(value).trim().replace(" ", "T");
  if (!/(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(timestamp)) {
    timestamp += "Z";
  } else {
    timestamp = timestamp.replace(/([+-]\d{2})$/, "$1:00");
  }

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    throw verificationError("DATA_VERIFY_TIMESTAMP_INVALID", "A timestamp value could not be normalized.");
  }
  return date.toISOString();
};

const normalizeBoolean = (value) => {
  if (value === true || value === 1 || value === "1" || value === "true" || value === "t") {
    return true;
  }
  if (value === false || value === 0 || value === "0" || value === "false" || value === "f") {
    return false;
  }
  throw verificationError("DATA_VERIFY_BOOLEAN_INVALID", "A boolean value could not be normalized.");
};

const canonicalizeJson = (value) => {
  if (Array.isArray(value)) return value.map(canonicalizeJson);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, canonicalizeJson(value[key])])
    );
  }
  return value;
};

const normalizeJson = (value) => {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      throw verificationError("DATA_VERIFY_JSON_INVALID", "A JSON value could not be normalized.");
    }
  }
  return JSON.stringify(canonicalizeJson(parsed));
};

const normalizeInteger = (value) => {
  try {
    return BigInt(value).toString();
  } catch {
    throw verificationError("DATA_VERIFY_INTEGER_INVALID", "An integer value could not be normalized.");
  }
};

const normalizeDecimal = (value) => {
  const decimal = String(value).trim();
  const match = /^([+-]?)(\d+)(?:\.(\d*))?$/.exec(decimal);
  if (!match) {
    throw verificationError("DATA_VERIFY_DECIMAL_INVALID", "A decimal value could not be normalized.");
  }
  const whole = match[2].replace(/^0+(?=\d)/, "");
  const fraction = (match[3] || "").replace(/0+$/, "");
  const isZero = /^0+$/.test(whole) && !fraction;
  const sign = match[1] === "-" && !isZero ? "-" : "";
  return `${sign}${whole}${fraction ? `.${fraction}` : ""}`;
};

const normalizeValue = (value, column) => {
  if (value === null) return null;

  const dataType = String(column.data_type || "").toLowerCase();
  const typeName = String(column.udt_name || column.column_type || "").toLowerCase();
  if (dataType === "date") return normalizeDate(value);
  if (dataType.startsWith("timestamp") || ["timestamp", "timestamptz"].includes(typeName)) {
    return normalizeTimestamp(value);
  }
  if (dataType === "boolean" || typeName === "bool") return normalizeBoolean(value);
  if (["json", "jsonb"].includes(typeName) || dataType === "json") return normalizeJson(value);
  if (dataType === "uuid" || typeName === "uuid") return String(value).toLowerCase();
  if (["smallint", "integer", "bigint"].includes(dataType) ||
      ["int2", "int4", "int8"].includes(typeName)) {
    return normalizeInteger(value);
  }
  if (["numeric", "decimal"].includes(dataType)) return normalizeDecimal(value);
  if (Buffer.isBuffer(value)) return value.toString("hex");
  if (value instanceof Date) return normalizeTimestamp(value);
  return value;
};

const valueKey = (value, column) => JSON.stringify(normalizeValue(value, column));

const readMysqlIdentity = async (connection) => {
  const [rows] = await connection.query("SELECT DATABASE() AS database_name");
  return rows[0]?.database_name;
};

const readPostgresIdentity = async (client) => {
  const result = await client.query(
    "SELECT current_database() AS database_name, current_user AS role_name"
  );
  return result.rows[0] || {};
};

const readMysqlTableMetadata = async (connection, table) => {
  const [columns] = await connection.query(
    `SELECT COLUMN_NAME AS column_name, DATA_TYPE AS data_type, COLUMN_TYPE AS column_type
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
     ORDER BY ORDINAL_POSITION`,
    [table]
  );
  const [primaryKeyRows] = await connection.query(
    `SELECT COLUMN_NAME AS column_name
     FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = 'PRIMARY'
     ORDER BY ORDINAL_POSITION`,
    [table]
  );
  return {
    columns: columns.filter((column) => !EXCLUDED_MYSQL_COLUMNS.has(column.column_name)),
    primaryKey: primaryKeyRows.map((row) => row.column_name)
  };
};

const readPostgresTableMetadata = async (client, table) => {
  const columns = await client.query(
    `SELECT column_name, data_type, udt_name
     FROM information_schema.columns
     WHERE table_schema = $1 AND table_name = $2
     ORDER BY ordinal_position`,
    ["public", table]
  );
  const primaryKeyRows = await client.query(
    `SELECT key_column.column_name
     FROM information_schema.table_constraints AS table_constraint
     JOIN information_schema.key_column_usage AS key_column
       ON key_column.constraint_catalog = table_constraint.constraint_catalog
       AND key_column.constraint_schema = table_constraint.constraint_schema
       AND key_column.constraint_name = table_constraint.constraint_name
       AND key_column.table_name = table_constraint.table_name
     WHERE table_constraint.table_schema = $1
       AND table_constraint.table_name = $2
       AND table_constraint.constraint_type = 'PRIMARY KEY'
     ORDER BY key_column.ordinal_position`,
    ["public", table]
  );
  return {
    columns: columns.rows,
    primaryKey: primaryKeyRows.rows.map((row) => row.column_name)
  };
};

const readMysqlTableRows = async (connection, table, columns) => {
  const selection = columns.map((column) => {
    const quoted = quoteIdentifier(column.column_name, "mysql");
    return String(column.data_type).toLowerCase() === "bigint"
      ? `CAST(${quoted} AS CHAR) AS ${quoted}`
      : quoted;
  }).join(", ");
  const [rows] = await connection.query(
    `SELECT ${selection} FROM ${quoteIdentifier(table, "mysql")}`
  );
  return rows;
};

const readPostgresTableRows = async (client, table, columns) => {
  const selection = columns
    .map((column) => quoteIdentifier(column.column_name, "postgres"))
    .join(", ");
  const result = await client.query(
    `SELECT ${selection} FROM public.${quoteIdentifier(table, "postgres")}`
  );
  return result.rows;
};

const indexRows = (rows, primaryKey, columnByName, table) => {
  const indexed = new Map();
  for (const row of rows) {
    const key = JSON.stringify(primaryKey.map((column) => (
      normalizeValue(row[column], columnByName.get(column))
    )));
    if (indexed.has(key)) {
      throw verificationError("DATA_VERIFY_DUPLICATE_PRIMARY_KEY", `Duplicate primary keys were returned for ${table}.`);
    }
    indexed.set(key, row);
  }
  return indexed;
};

const compareTableRows = ({
  table,
  columns,
  primaryKey,
  targetColumnByName,
  sourceRows,
  targetRows
}) => {
  const sourceByKey = indexRows(sourceRows, primaryKey, targetColumnByName, table);
  const targetByKey = indexRows(targetRows, primaryKey, targetColumnByName, table);
  const keys = [...new Set([...sourceByKey.keys(), ...targetByKey.keys()])].sort();
  const missingRows = [];
  const extraRows = [];
  const differingRows = [];

  keys.forEach((key, index) => {
    const rowNumber = index + 1;
    const sourceRow = sourceByKey.get(key);
    const targetRow = targetByKey.get(key);
    if (!targetRow) {
      missingRows.push(rowNumber);
      return;
    }
    if (!sourceRow) {
      extraRows.push(rowNumber);
      return;
    }
    const differingColumns = columns.filter((column) => (
      valueKey(sourceRow[column], targetColumnByName.get(column)) !==
      valueKey(targetRow[column], targetColumnByName.get(column))
    ));
    if (differingColumns.length) differingRows.push({ row: rowNumber, columns: differingColumns });
  });

  return { missingRows, extraRows, differingRows };
};

const compareTable = async (connection, client, table) => {
  const [sourceSchema, targetSchema] = await Promise.all([
    readMysqlTableMetadata(connection, table),
    readPostgresTableMetadata(client, table)
  ]);
  const sourceColumnNames = sourceSchema.columns.map((column) => column.column_name);
  const targetColumnNames = targetSchema.columns.map((column) => column.column_name);
  const sourceColumnSet = new Set(sourceColumnNames);
  const targetColumnSet = new Set(targetColumnNames);
  const commonColumns = sourceColumnNames.filter((column) => targetColumnSet.has(column));
  const primaryKeyMatches =
    JSON.stringify(sourceSchema.primaryKey) === JSON.stringify(targetSchema.primaryKey);
  const schemaDifferences = {
    sourceOnlyColumns: sourceColumnNames.filter((column) => !targetColumnSet.has(column)),
    targetOnlyColumns: targetColumnNames.filter((column) => !sourceColumnSet.has(column)),
    sourcePrimaryKey: sourceSchema.primaryKey,
    targetPrimaryKey: targetSchema.primaryKey,
    comparisonUnavailable: !commonColumns.length ||
      !sourceSchema.primaryKey.length ||
      !targetSchema.primaryKey.length ||
      !primaryKeyMatches ||
      sourceSchema.primaryKey.some((column) => !targetColumnSet.has(column))
  };
  const hasSchemaDifferences =
    schemaDifferences.sourceOnlyColumns.length > 0 ||
    schemaDifferences.targetOnlyColumns.length > 0 ||
    !sourceSchema.primaryKey.length ||
    !targetSchema.primaryKey.length ||
    !primaryKeyMatches;
  const report = {
    sourceRows: null,
    targetRows: null,
    missingRows: [],
    extraRows: [],
    differingRows: [],
    schemaDifferences: hasSchemaDifferences ? schemaDifferences : null
  };

  if (schemaDifferences.comparisonUnavailable) {
    return report;
  }

  const targetColumnByName = new Map(
    targetSchema.columns.map((column) => [column.column_name, column])
  );
  const [sourceRows, targetRows] = await Promise.all([
    readMysqlTableRows(connection, table, sourceSchema.columns),
    readPostgresTableRows(client, table, targetSchema.columns)
  ]);
  report.sourceRows = sourceRows.length;
  report.targetRows = targetRows.length;
  Object.assign(report, compareTableRows({
    table,
    columns: commonColumns,
    primaryKey: sourceSchema.primaryKey,
    targetColumnByName,
    sourceRows,
    targetRows
  }));
  return report;
};

const summarize = (tables) => {
  const tableReports = Object.values(tables);
  const rowsMissing = tableReports.reduce((count, table) => count + table.missingRows.length, 0);
  const rowsExtra = tableReports.reduce((count, table) => count + table.extraRows.length, 0);
  const rowsDiffering = tableReports.reduce((count, table) => count + table.differingRows.length, 0);
  const tablesWithSchemaDifferences = tableReports.filter((table) => table.schemaDifferences).length;
  const unavailableComparisons = tableReports.filter(
    (table) => table.schemaDifferences?.comparisonUnavailable
  ).length;
  return {
    tablesChecked: tableReports.length,
    unavailableComparisons,
    rowsMissing,
    rowsExtra,
    rowsDiffering,
    tablesWithSchemaDifferences,
    match: rowsMissing === 0 && rowsExtra === 0 && rowsDiffering === 0 &&
      tablesWithSchemaDifferences === 0
  };
};

const verifyData = async ({
  mysqlPool,
  postgresPool,
  configuredMysqlDatabase,
  expectedPostgresDatabase = EXPECTED_POSTGRES_DATABASE,
  expectedPostgresRole = EXPECTED_POSTGRES_ROLE
}) => {
  const connection = await mysqlPool.getConnection();
  let client;
  let mysqlTransactionOpen = false;
  let postgresTransactionOpen = false;
  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
    await connection.beginTransaction();
    mysqlTransactionOpen = true;
    client = await postgresPool.connect();
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    postgresTransactionOpen = true;

    const mysqlDatabase = await readMysqlIdentity(connection);
    if (!configuredMysqlDatabase || mysqlDatabase !== configuredMysqlDatabase) {
      throw verificationError("DATA_VERIFY_MYSQL_IDENTITY_INVALID", "MySQL source identity did not match the configured database.");
    }
    const postgresIdentity = await readPostgresIdentity(client);
    if (
      postgresIdentity.database_name !== expectedPostgresDatabase ||
      postgresIdentity.role_name !== expectedPostgresRole
    ) {
      throw verificationError("DATA_VERIFY_POSTGRES_IDENTITY_INVALID", "PostgreSQL target identity did not match the expected database and role.");
    }

    const tables = {};
    for (const table of INSERT_ORDER) {
      tables[table] = await compareTable(connection, client, table);
    }

    await connection.rollback();
    mysqlTransactionOpen = false;
    await client.query("COMMIT");
    postgresTransactionOpen = false;
    return { tables, summary: summarize(tables) };
  } catch (error) {
    let rollbackFailed = false;
    if (mysqlTransactionOpen) {
      try {
        await connection.rollback();
      } catch {
        rollbackFailed = true;
      }
    }
    if (postgresTransactionOpen && client) {
      try {
        await client.query("ROLLBACK");
      } catch {
        rollbackFailed = true;
      }
    }
    if (rollbackFailed) {
      throw verificationError("DATA_VERIFY_ROLLBACK_FAILED", "A read-only verification transaction could not be rolled back.");
    }
    throw error;
  } finally {
    try {
      connection.release();
    } finally {
      if (client) client.release();
    }
  }
};

const formatReport = ({ tables, summary }) => {
  const lines = [
    `Status: ${summary.match ? "MATCH" : "DIFFERENCES FOUND"}`,
    `Checked ${summary.tablesChecked} transferable application tables; row comparisons unavailable: ${summary.unavailableComparisons}.`,
    `Missing rows: ${summary.rowsMissing}; extra rows: ${summary.rowsExtra}; rows with differing columns: ${summary.rowsDiffering}; schema differences: ${summary.tablesWithSchemaDifferences}.`,
    "",
    "Table row counts (MySQL / PostgreSQL):"
  ];

  for (const [table, report] of Object.entries(tables)) {
    lines.push(
      `  ${table.padEnd(30)}${report.sourceRows ?? "unavailable"} / ${report.targetRows ?? "unavailable"}`
    );
    if (!report.missingRows.length && !report.extraRows.length &&
        !report.differingRows.length && !report.schemaDifferences) continue;
    lines.push("", table);
    if (report.schemaDifferences) {
      if (report.schemaDifferences.sourceOnlyColumns.length) {
        lines.push(`  MySQL-only columns: ${report.schemaDifferences.sourceOnlyColumns.join(", ")}`);
      }
      if (report.schemaDifferences.targetOnlyColumns.length) {
        lines.push(`  PostgreSQL-only columns: ${report.schemaDifferences.targetOnlyColumns.join(", ")}`);
      }
      if (JSON.stringify(report.schemaDifferences.sourcePrimaryKey) !==
          JSON.stringify(report.schemaDifferences.targetPrimaryKey)) {
        lines.push("  Primary key definitions differ.");
      }
      if (report.schemaDifferences.comparisonUnavailable) {
        lines.push("  Row comparison was unavailable because required columns or primary keys were missing.");
      }
    }
    for (const row of report.missingRows) lines.push(`  Missing from PostgreSQL: row ${row}`);
    for (const row of report.extraRows) lines.push(`  Extra in PostgreSQL: row ${row}`);
    for (const row of report.differingRows) {
      lines.push(`  Row ${row.row}: differing columns ${row.columns.join(", ")}`);
    }
  }
  return lines.join("\n");
};

const main = async () => {
  let postgresPool;
  let mysqlPool;
  try {
    const config = require("../config/env");
    mysqlPool = getMysqlPool();
    postgresPool = createPostgresMigrationPool();
    const report = await verifyData({
      mysqlPool,
      postgresPool,
      configuredMysqlDatabase: config.db.name
    });
    console.log(formatReport(report));
    if (!report.summary.match) process.exitCode = 1;
  } catch (error) {
    console.error("MySQL-to-PostgreSQL data verification failed.");
    if (typeof error?.code === "string" && /^[A-Z0-9_]+$/.test(error.code)) {
      console.error("Error code:", error.code);
    }
    process.exitCode = 1;
  } finally {
    if (postgresPool) {
      await postgresPool.end().catch(() => {
        console.error("PostgreSQL migration pool did not close cleanly.");
        process.exitCode = 1;
      });
    }
    if (mysqlPool) {
      await closeMysqlPool().catch(() => {
        console.error("MySQL runtime pool did not close cleanly.");
        process.exitCode = 1;
      });
    }
  }
};

if (require.main === module) main();

module.exports = {
  EXCLUDED_MYSQL_COLUMNS,
  EXPECTED_POSTGRES_DATABASE,
  EXPECTED_POSTGRES_ROLE,
  INSERT_ORDER,
  compareTableRows,
  formatReport,
  normalizeValue,
  summarize,
  verifyData
};
