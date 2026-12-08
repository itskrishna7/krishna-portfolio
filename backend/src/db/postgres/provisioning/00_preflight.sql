SELECT
  current_database() AS database_name,
  current_user AS current_role,
  current_setting('server_version') AS server_version;

SELECT
  datname AS database_name,
  datallowconn AS allows_connections
FROM pg_database
WHERE datname IN ('neondb', 'portfolio_cms')
ORDER BY datname;

SELECT
  rolname AS role_name,
  rolsuper AS is_superuser,
  rolcreatedb AS can_create_database,
  rolcreaterole AS can_create_roles,
  rolcanlogin AS can_login,
  rolinherit AS inherits_roles,
  rolbypassrls AS bypasses_row_security
FROM pg_roles
WHERE rolname IN ('neondb_owner', 'portfolio_app', 'portfolio_migrator')
ORDER BY rolname;

SELECT
  member.rolname AS member_role,
  granted.rolname AS granted_role,
  membership.admin_option,
  membership.inherit_option,
  membership.set_option
FROM pg_auth_members AS membership
JOIN pg_roles AS member ON member.oid = membership.member
JOIN pg_roles AS granted ON granted.oid = membership.roleid
WHERE member.rolname IN ('neondb_owner', 'portfolio_app', 'portfolio_migrator')
ORDER BY member_role, granted_role;

SELECT
  role.rolname AS role_name,
  has_database_privilege(role.rolname, current_database(), 'CONNECT') AS database_connect,
  has_database_privilege(role.rolname, current_database(), 'CREATE') AS database_create,
  has_schema_privilege(role.rolname, 'public', 'USAGE') AS public_usage,
  has_schema_privilege(role.rolname, 'public', 'CREATE') AS public_create
FROM pg_roles AS role
WHERE role.rolname IN ('neondb_owner', 'portfolio_app', 'portfolio_migrator')
ORDER BY role_name;

SELECT
  table_schema,
  table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
ORDER BY table_name;
