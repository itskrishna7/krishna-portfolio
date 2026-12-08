BEGIN;

REVOKE CONNECT, TEMPORARY ON DATABASE portfolio_cms FROM PUBLIC;
REVOKE CREATE ON DATABASE portfolio_cms FROM PUBLIC, portfolio_app, portfolio_migrator;
GRANT CONNECT ON DATABASE portfolio_cms TO portfolio_app, portfolio_migrator;

GRANT USAGE ON SCHEMA public TO portfolio_app, portfolio_migrator;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, portfolio_app;
GRANT CREATE ON SCHEMA public TO portfolio_migrator;

COMMIT;
