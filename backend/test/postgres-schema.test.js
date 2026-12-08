const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const { readMigrations } = require("../src/db/postgres/migration-runner");

const backendRoot = path.resolve(__dirname, "..");
const mysqlDirectory = path.join(backendRoot, "src", "db", "migrations");
const postgresDirectory = path.join(backendRoot, "src", "db", "postgres", "migrations");
const provisioningDirectory = path.join(backendRoot, "src", "db", "postgres", "provisioning");

const readDirectorySql = async (directory) => {
  const files = (await fs.readdir(directory))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  return Promise.all(files.map((name) => fs.readFile(path.join(directory, name), "utf8")));
};

const getTableNames = (sql) => [...sql.matchAll(/CREATE TABLE\s+(?:public\.)?([a-z_][a-z0-9_]*)\s*\(/gi)]
  .map((match) => match[1].toLowerCase());

const splitTableElements = (body) => {
  const elements = [];
  let depth = 0;
  let inString = false;
  let start = 0;
  for (let index = 0; index < body.length; index += 1) {
    const character = body[index];
    if (inString) {
      if (character === "'" && body[index + 1] === "'") {
        index += 1;
      } else if (character === "'") {
        inString = false;
      }
    } else if (character === "'") {
      inString = true;
    } else if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;
    } else if (character === "," && depth === 0) {
      elements.push(body.slice(start, index).trim());
      start = index + 1;
    }
  }
  elements.push(body.slice(start).trim());
  return elements;
};

const getTableDefinitions = (sql) => {
  const definitions = new Map();
  const pattern = /CREATE TABLE\s+(?:public\.)?([a-z_][a-z0-9_]*)\s*\(/gi;
  let match;
  while ((match = pattern.exec(sql))) {
    const bodyStart = pattern.lastIndex;
    let depth = 1;
    let inString = false;
    let index = bodyStart;
    for (; index < sql.length && depth > 0; index += 1) {
      const character = sql[index];
      if (inString) {
        if (character === "'" && sql[index + 1] === "'") {
          index += 1;
        } else if (character === "'") {
          inString = false;
        }
      } else if (character === "'") {
        inString = true;
      } else if (character === "(") {
        depth += 1;
      } else if (character === ")") {
        depth -= 1;
      }
    }
    const body = sql.slice(bodyStart, index - 1);
    const elements = splitTableElements(body);
    const columnDefinitions = new Map();
    for (const element of elements) {
      const columnMatch = /^\s*([a-z_][a-z0-9_]*)\s+/i.exec(element);
      if (!columnMatch || ["CONSTRAINT", "PRIMARY", "UNIQUE", "KEY", "FOREIGN", "CHECK"].includes(columnMatch[1].toUpperCase())) {
        continue;
      }
      columnDefinitions.set(columnMatch[1].toLowerCase(), element);
    }
    const primaryKey = elements
      .map((element) => /^PRIMARY KEY\s*\(([^)]*)\)/i.exec(element)?.[1])
      .find(Boolean)
      ?.replace(/\s/g, "")
      .toLowerCase();
    definitions.set(match[1].toLowerCase(), {
      columns: [...columnDefinitions.keys()],
      columnDefinitions,
      elements,
      primaryKey
    });
    pattern.lastIndex = index;
  }
  return definitions;
};

const getForeignKeys = (sql) => {
  const definitions = getTableDefinitions(sql);
  const foreignKeys = [];
  for (const [table, definition] of definitions) {
    for (const element of definition.elements) {
      const match = /^CONSTRAINT\s+([a-z0-9_]+)\s+FOREIGN KEY\s*\(([^)]*)\)\s+REFERENCES\s+(?:public\.)?([a-z0-9_]+)\s*\(([^)]*)\)([\s\S]*)$/i.exec(element);
      if (!match) continue;
      const action = (name) => (
        new RegExp(`\\bON ${name}\\s+(CASCADE|RESTRICT|SET NULL|SET DEFAULT|NO ACTION)\\b`, "i")
          .exec(match[5])?.[1]?.toUpperCase() || "RESTRICT"
      );
      foreignKeys.push({
        table,
        name: match[1].toLowerCase(),
        columns: match[2].replace(/\s/g, "").toLowerCase(),
        referencedTable: match[3].toLowerCase(),
        referencedColumns: match[4].replace(/\s/g, "").toLowerCase(),
        onDelete: action("DELETE"),
        onUpdate: action("UPDATE")
      });
    }
  }
  return foreignKeys.sort((left, right) => left.name.localeCompare(right.name));
};

const getIndexDefinitions = (sql, dialect) => {
  const definitions = getTableDefinitions(sql);
  const indexes = [];
  for (const [table, definition] of definitions) {
    for (const element of definition.elements) {
      let match;
      if (dialect === "mysql") {
        match = /^(UNIQUE\s+)?KEY\s+([a-z0-9_]+)\s*\(([^)]*)\)/i.exec(element);
      } else {
        match = /^CONSTRAINT\s+([a-z0-9_]+)\s+UNIQUE\s*\(([^)]*)\)/i.exec(element);
        if (match) {
          indexes.push({
            name: match[1].toLowerCase(),
            table,
            unique: true,
            columns: match[2].replace(/\s/g, "").toLowerCase(),
            predicate: null
          });
          continue;
        }
      }
      if (!match) continue;
      indexes.push({
        name: (dialect === "mysql" ? match[2] : match[1]).toLowerCase(),
        table,
        unique: dialect === "mysql" ? Boolean(match[1]) : false,
        columns: (dialect === "mysql" ? match[3] : match[2]).replace(/\s/g, "").toLowerCase(),
        predicate: null
      });
    }
  }

  if (dialect === "postgres") {
    for (const match of sql.matchAll(
      /CREATE\s+(UNIQUE\s+)?INDEX\s+([a-z0-9_]+)\s+ON\s+(?:public\.)?([a-z0-9_]+)\s*\(([^)]*)\)([\s\S]*?);/gi
    )) {
      indexes.push({
        name: match[2].toLowerCase(),
        table: match[3].toLowerCase(),
        unique: Boolean(match[1]),
        columns: match[4].replace(/\s/g, "").toLowerCase(),
        predicate: /\bWHERE\s+([\s\S]*)/i.exec(match[5])?.[1]?.trim().toLowerCase() || null
      });
    }
  }
  return indexes.sort((left, right) => left.name.localeCompare(right.name));
};

const getColumnAttributes = (definition) => {
  const match = /^\s*[a-z_][a-z0-9_]*\s+(ENUM\s*\([^)]*\)|[A-Z]+(?:\s*\([^)]*\))?)/i.exec(definition);
  assert.ok(match, `could not parse column type from: ${definition}`);
  const defaultValue = /\bDEFAULT\s+(CURRENT_TIMESTAMP(?:\(\d+\))?|TRUE|FALSE|NULL|-?\d+(?:\.\d+)?|'(?:''|[^'])*')/i.exec(definition)?.[1];
  const identity = /\bGENERATED\s+BY\s+DEFAULT\s+AS\s+IDENTITY\b/i.test(definition);
  return {
    type: match[1].trim(),
    nullable: !/\bNOT NULL\b/i.test(definition) && !identity,
    defaultValue: defaultValue?.startsWith("'")
      ? defaultValue
      : defaultValue?.toUpperCase() || null,
    autoIncrement: /\bAUTO_INCREMENT\b/i.test(definition),
    identity
  };
};

const expectedPostgresType = (mysqlDefinition) => {
  const mysql = getColumnAttributes(mysqlDefinition);
  const unsigned = /\bUNSIGNED\b/i.test(mysqlDefinition);
  const typeMatch = /^([A-Z]+)(?:\(([^)]*)\))?/i.exec(mysql.type);
  const [, rawBase, parameters] = typeMatch;
  const base = rawBase.toUpperCase();
  if (base === "CHAR" && parameters === "36") return { base: "UUID" };
  if (base === "TIMESTAMP" || base === "DATETIME") {
    return { base: "TIMESTAMPTZ", signature: parameters ? `TIMESTAMPTZ(${parameters})` : "TIMESTAMPTZ" };
  }
  if (base === "DECIMAL") return { base: "NUMERIC", signature: `NUMERIC(${parameters})` };
  if (base === "JSON") return { base: "JSONB" };
  if (base === "TINYINT" && unsigned) return { base: "SMALLINT" };
  if (base === "SMALLINT" && unsigned) return { base: "INTEGER" };
  if (base === "INT" && unsigned) return { base: "BIGINT" };
  if (base === "ENUM") {
    const values = [...mysql.type.matchAll(/'((?:''|[^'])*)'/g)].map((value) => value[1].length);
    return { base: "VARCHAR", minimumLength: Math.max(...values) };
  }
  if (base === "INT") return { base: "INTEGER" };
  if (base === "BOOLEAN" || base === "BOOL") return { base: "BOOLEAN" };
  return { base, signature: mysql.type };
};

const getEnumValues = (definition) => {
  const type = getColumnAttributes(definition).type;
  return [...type.matchAll(/'((?:''|[^'])*)'/g)].map((match) => match[1].replace(/''/g, "'"));
};

test("PostgreSQL migration inventory matches all six MySQL migrations and 32 application tables", async () => {
  const migrations = await readMigrations(postgresDirectory);
  const mysqlSql = (await readDirectorySql(mysqlDirectory)).join("\n");
  const postgresSql = migrations.map(({ sql }) => sql).join("\n");
  const mysqlTables = getTableNames(mysqlSql).sort();
  const postgresTables = getTableNames(postgresSql).sort();

  assert.equal(migrations.length, 6);
  assert.deepEqual(migrations.map(({ migrationId }) => migrationId), [1, 2, 3, 4, 5, 6]);
  assert.equal(mysqlTables.length, 32);
  assert.equal(postgresTables.length, 32);
  assert.deepEqual(postgresTables, mysqlTables);
});

test("PostgreSQL tables preserve every MySQL column except the replaced generated slot", async () => {
  const mysqlSql = (await readDirectorySql(mysqlDirectory)).join("\n");
  const postgresSql = (await readMigrations(postgresDirectory)).map(({ sql }) => sql).join("\n");
  const mysqlTables = getTableDefinitions(mysqlSql);
  const postgresTables = getTableDefinitions(postgresSql);

  for (const [table, mysqlDefinition] of mysqlTables) {
    const postgresDefinition = postgresTables.get(table);
    const expectedColumns = mysqlDefinition.columns.filter((column) => column !== "active_slot").sort();
    assert.deepEqual((postgresDefinition?.columns || []).sort(), expectedColumns, `${table} columns`);
    assert.equal(postgresDefinition?.primaryKey, mysqlDefinition.primaryKey, `${table} primary key`);

    for (const [column, mysqlColumnDefinition] of mysqlDefinition.columnDefinitions) {
      if (column === "active_slot") continue;
      const postgresColumnDefinition = postgresDefinition.columnDefinitions.get(column);
      const mysqlColumn = getColumnAttributes(mysqlColumnDefinition);
      const postgresColumn = getColumnAttributes(postgresColumnDefinition);
      const expectedType = expectedPostgresType(mysqlColumnDefinition);
      const postgresTypeMatch = /^([A-Z]+)(?:\(([^)]*)\))?/i.exec(postgresColumn.type);

      assert.equal(postgresTypeMatch[1].toUpperCase(), expectedType.base, `${table}.${column} type`);
      if (expectedType.minimumLength !== undefined) {
        assert.ok(Number(postgresTypeMatch[2]) >= expectedType.minimumLength, `${table}.${column} enum capacity`);
      } else if (expectedType.signature) {
        assert.equal(
          postgresColumn.type.replace(/\s/g, "").toUpperCase(),
          expectedType.signature.replace(/\s/g, "").toUpperCase(),
          `${table}.${column} precision`
        );
      }
      assert.equal(postgresColumn.nullable, mysqlColumn.nullable, `${table}.${column} nullability`);
      assert.equal(postgresColumn.defaultValue, mysqlColumn.defaultValue, `${table}.${column} default`);
      assert.equal(postgresColumn.identity, mysqlColumn.autoIncrement, `${table}.${column} identity`);
    }
  }

  const mysqlChecks = [...mysqlSql.matchAll(/CONSTRAINT\s+(chk_[a-z0-9_]+)\s+CHECK/gi)]
    .map((match) => match[1].toLowerCase())
    .sort();
  const postgresChecks = new Set([...postgresSql.matchAll(/CONSTRAINT\s+(chk_[a-z0-9_]+)\s+CHECK/gi)]
    .map((match) => match[1].toLowerCase()));
  assert.ok(mysqlChecks.every((name) => postgresChecks.has(name)), "all original named checks must be preserved");

  const generatedSlot = mysqlTables.get("content_releases").columnDefinitions.get("active_slot");
  assert.match(generatedSlot, /GENERATED ALWAYS AS/i);
  assert.equal(postgresTables.get("content_releases").columnDefinitions.has("active_slot"), false);

  for (const [table, definition] of mysqlTables) {
    for (const [column, columnDefinition] of definition.columnDefinitions) {
      if (!/\bUNSIGNED\b/i.test(columnDefinition)) continue;
      const rangeCheck = postgresTables.get(table).elements.find((element) => (
        /^CONSTRAINT\s+[a-z0-9_]+\s+CHECK/i.test(element) &&
        new RegExp(`\\b${column}\\b`, "i").test(element)
      ));
      assert.ok(rangeCheck, `${table}.${column} unsigned range constraint`);
    }
  }
});

test("PostgreSQL migrations preserve foreign keys, delete behavior, and index names", async () => {
  const mysqlSql = (await readDirectorySql(mysqlDirectory)).join("\n");
  const postgresSql = (await readMigrations(postgresDirectory)).map(({ sql }) => sql).join("\n");

  const mysqlForeignKeys = getForeignKeys(mysqlSql).map((foreignKey) => ({
    ...foreignKey,
    onDelete: foreignKey.onDelete === "NO ACTION" ? "RESTRICT" : foreignKey.onDelete,
    onUpdate: foreignKey.onUpdate === "NO ACTION" ? "RESTRICT" : foreignKey.onUpdate
  }));
  const postgresForeignKeys = getForeignKeys(postgresSql).map((foreignKey) => ({
    ...foreignKey,
    onDelete: foreignKey.onDelete === "NO ACTION" ? "RESTRICT" : foreignKey.onDelete,
    onUpdate: foreignKey.onUpdate === "NO ACTION" ? "RESTRICT" : foreignKey.onUpdate
  }));
  assert.deepEqual(postgresForeignKeys, mysqlForeignKeys);

  const mysqlIndexes = getIndexDefinitions(mysqlSql, "mysql");
  const postgresIndexes = getIndexDefinitions(postgresSql, "postgres");
  const generatedSlotIndex = postgresIndexes.find(({ name }) => name === "uq_content_releases_active_slot");
  assert.ok(generatedSlotIndex?.unique);
  assert.equal(generatedSlotIndex.columns, "status");
  assert.match(generatedSlotIndex.predicate, /^status in \('draft', 'published'\)$/);

  const comparableMysqlIndexes = mysqlIndexes
    .filter(({ name }) => name !== "uq_content_releases_active_slot")
    .map(({ name, table, unique, columns }) => ({ name, table, unique, columns }));
  const comparablePostgresIndexes = postgresIndexes
    .filter(({ name }) => name !== "uq_content_releases_active_slot")
    .map(({ name, table, unique, columns }) => ({ name, table, unique, columns }));
  assert.deepEqual(comparablePostgresIndexes, comparableMysqlIndexes);
});

test("updated-at triggers and PostgreSQL-specific constraints replace MySQL-only schema syntax", async () => {
  const mysqlFiles = (await fs.readdir(mysqlDirectory)).filter((name) => name.endsWith(".sql"));
  const mysqlTableBlocks = await Promise.all(mysqlFiles.map(async (name) => (
    fs.readFile(path.join(mysqlDirectory, name), "utf8")
  )));
  const mysqlTablesNeedingTriggers = [];
  for (const sql of mysqlTableBlocks) {
    for (const match of sql.matchAll(/CREATE TABLE\s+([a-z_][a-z0-9_]*)\s*\([\s\S]*?\) ENGINE=/gi)) {
      if (/ON UPDATE CURRENT_TIMESTAMP/i.test(match[0])) mysqlTablesNeedingTriggers.push(match[1]);
    }
  }

  const migrations = await readMigrations(postgresDirectory);
  const postgresSql = migrations.map(({ sql }) => sql).join("\n");
  const postgresUpdatedAtTriggers = [...postgresSql.matchAll(
    /CREATE TRIGGER trg_([a-z0-9_]+)_updated_at/gi
  )].map((match) => match[1].toLowerCase()).sort();
  assert.deepEqual(postgresUpdatedAtTriggers, [...new Set(mysqlTablesNeedingTriggers)].sort());
  for (const table of mysqlTablesNeedingTriggers) {
    assert.match(postgresSql, new RegExp(`CREATE TRIGGER trg_${table}_updated_at`, "i"), table);
  }
  assert.match(postgresSql, /to_jsonb\(NEW\)\s*-\s*'updated_at'[\s\S]*?to_jsonb\(OLD\)\s*-\s*'updated_at'/i);
  assert.match(postgresSql, /NEW\.updated_at\s*:=\s*statement_timestamp\(\)/i);
  assert.match(postgresSql, /CREATE UNIQUE INDEX uq_content_releases_active_slot[\s\S]*?WHERE status IN \('draft', 'published'\)/i);
  assert.match(postgresSql, /CREATE COLLATION public\.cms_unicode_ci[\s\S]*?deterministic = false/i);
  assert.match(postgresSql, /content_snapshot JSONB NOT NULL/i);
  assert.doesNotMatch(postgresSql, /AUTO_INCREMENT|ENGINE=InnoDB|CHARACTER SET|UNSIGNED|REGEXP|`|\?/i);
});

test("PostgreSQL CHECK constraints preserve MySQL enum values and unsigned ranges", async () => {
  const mysqlSql = (await readDirectorySql(mysqlDirectory)).join("\n");
  const postgresSql = (await readMigrations(postgresDirectory)).map(({ sql }) => sql).join("\n");
  const mysqlTables = getTableDefinitions(mysqlSql);
  const postgresTables = getTableDefinitions(postgresSql);
  const enumColumns = [
    ["admins", "status"],
    ["content_releases", "status"],
    ["publication_history", "action"],
    ["project_content_items", "item_type"],
    ["media_assets", "mime_type"],
    ["theme_settings", "heading_font"],
    ["theme_settings", "body_font"],
    ["theme_settings", "accent_font"],
    ["theme_settings", "card_surface"]
  ];

  for (const [table, column] of enumColumns) {
    const expectedValues = getEnumValues(mysqlTables.get(table).columnDefinitions.get(column));
    const check = postgresTables.get(table).elements.find((element) => (
      /^CONSTRAINT\s+[a-z0-9_]+\s+CHECK/i.test(element) &&
      new RegExp(`\\b${column}\\s+IN\\s*\\(`, "i").test(element)
    ));
    assert.ok(check, `${table}.${column} check`);
    const values = new RegExp(`\\b${column}\\s+IN\\s*\\(([^)]*)\\)`, "i").exec(check)?.[1];
    assert.deepEqual(
      [...values.matchAll(/'((?:''|[^'])*)'/g)].map((match) => match[1].replace(/''/g, "'")),
      expectedValues,
      `${table}.${column} enum order and values`
    );
  }

  assert.match(postgresTables.get("sections").elements.join("\n"), /sort_order BETWEEN 0 AND 65535/i);
  assert.match(postgresTables.get("admins").elements.join("\n"), /failed_login_count BETWEEN 0 AND 65535/i);
  assert.match(postgresTables.get("media_assets").elements.join("\n"), /width_px BETWEEN 1 AND 4294967295/i);
  assert.match(postgresTables.get("media_assets").elements.join("\n"), /height_px BETWEEN 1 AND 4294967295/i);
});

test("Neon provisioning SQL creates only least-privilege roles and blocks runtime DDL", async () => {
  const preflight = await fs.readFile(path.join(provisioningDirectory, "00_preflight.sql"), "utf8");
  const database = await fs.readFile(path.join(provisioningDirectory, "01_create_database.sql"), "utf8");
  const roles = await fs.readFile(path.join(provisioningDirectory, "02_create_roles.sql"), "utf8");
  const grants = await fs.readFile(path.join(provisioningDirectory, "03_grant_database_privileges.sql"), "utf8");
  const runtime = await fs.readFile(path.join(provisioningDirectory, "04_runtime_privileges.sql"), "utf8");

  assert.match(preflight, /current_database\(\)/i);
  assert.match(preflight, /pg_database/i);
  assert.match(preflight, /pg_roles/i);
  assert.doesNotMatch(
    preflight,
    /^\s*(?:CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|TRUNCATE|GRANT|REVOKE)\s/im
  );
  assert.match(database, /^CREATE DATABASE portfolio_cms OWNER neondb_owner;\s*$/i);
  assert.match(roles, /CREATE ROLE portfolio_app[\s\S]*?NOSUPERUSER[\s\S]*?NOCREATEDB[\s\S]*?NOCREATEROLE[\s\S]*?NOINHERIT/i);
  assert.match(roles, /CREATE ROLE portfolio_migrator[\s\S]*?NOSUPERUSER[\s\S]*?NOCREATEDB[\s\S]*?NOCREATEROLE[\s\S]*?NOINHERIT/i);
  assert.doesNotMatch(roles, /\b(?:SUPERUSER|CREATEDB|CREATEROLE)\b/i);
  assert.doesNotMatch([database, roles, grants, runtime].join("\n"), /\b(?:DROP|TRUNCATE)\b/i);
  assert.match(grants, /REVOKE CREATE ON SCHEMA public FROM PUBLIC, portfolio_app/i);
  assert.match(grants, /GRANT CREATE ON SCHEMA public TO portfolio_migrator/i);
  assert.match(runtime, /ALTER DEFAULT PRIVILEGES(?: FOR ROLE portfolio_migrator)? IN SCHEMA public/i);
  assert.match(runtime, /REVOKE ALL PRIVILEGES ON TABLE public\.cms_schema_migrations\s+FROM PUBLIC, portfolio_app/i);
});

test("PostgreSQL HTTPS checks use case-insensitive matching without relaxing HTTPS-only validation", async () => {
  const postgresSql = (await readMigrations(postgresDirectory)).map(({ sql }) => sql).join("\n");
  const checks = [...postgresSql.matchAll(
    /COLLATE "C"\s+(~\*|~)\s+'([^']+)'/g
  )].filter(([, , pattern]) => pattern.startsWith("^https://"));

  assert.equal(checks.length, 5);
  assert.ok(checks.every(([, operator]) => operator === "~*"));
});
