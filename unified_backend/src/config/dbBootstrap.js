const fs = require('fs');
const path = require('path');
const { query, getClient } = require('./db');
const { logger } = require('../utils/logger');
const { splitSqlStatements } = require('../utils/sqlSplitter');

async function initializeDatabase() {
  const schemaPath = path.join(__dirname, '..', '..', '..', 'database', 'unified_schema.sql');
  const seedPath = path.join(__dirname, '..', '..', '..', 'database', 'unified_seed_empty.sql');
  const backendMigrationsDir = path.join(__dirname, '..', '..', 'database', 'migrations');
  const rootMigrationsDir = path.join(__dirname, '..', '..', '..', 'database', 'migrations');

  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const seedSql = fs.readFileSync(seedPath, 'utf8');

  const client = await getClient();

  try {
    await client.query('BEGIN');
    // Two backend instances starting together must not run the same DDL at the
    // same time (deadlocks / duplicate-object errors). The second one waits here
    // and then finds everything already applied.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('svce_erp_db_bootstrap'))");

    for (const statement of splitSqlStatements(schemaSql)) {
      await client.query(statement);
    }

    // Migrations live outside unified_schema.sql but, like it, are written
    // to be safe to re-run every startup (CREATE TABLE/ADD COLUMN/CREATE
    // INDEX ... IF NOT EXISTS) — running them here means a fresh clone ends
    // up with the same schema as a longer-lived dev database without any
    // manual `psql -f ...` step.
    //
    // Load migrations from both backend-specific and repository root locations.
    // Merge and deduplicate by filename to prevent running the same migration twice.
    const allMigrationFiles = new Map(); // filename -> full path

    // Load backend-specific migrations first (existing behavior)
    if (fs.existsSync(backendMigrationsDir)) {
      const backendFiles = fs.readdirSync(backendMigrationsDir)
        .filter((f) => f.endsWith('.sql'));
      for (const file of backendFiles) {
        allMigrationFiles.set(file, path.join(backendMigrationsDir, file));
      }
    }

    // Load repository root migrations, avoiding duplicates
    if (fs.existsSync(rootMigrationsDir)) {
      const rootFiles = fs.readdirSync(rootMigrationsDir)
        .filter((f) => f.endsWith('.sql'));
      for (const file of rootFiles) {
        if (!allMigrationFiles.has(file)) {
          allMigrationFiles.set(file, path.join(rootMigrationsDir, file));
        }
      }
    }

    // Execute all migrations in sorted filename order
    const sortedMigrations = Array.from(allMigrationFiles.entries()).sort();
    for (const [filename, fullPath] of sortedMigrations) {
      logger.info(`Executing migration: ${filename}`);
      const migrationSql = fs.readFileSync(fullPath, 'utf8');
      for (const statement of splitSqlStatements(migrationSql)) {
        await client.query(statement);
      }
    }

    for (const statement of splitSqlStatements(seedSql)) {
      await client.query(statement);
    }

    await client.query(
      `INSERT INTO users (username, email, password_hash, status)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (username) DO NOTHING`,
      ['admin', 'admin@svce.edu', '$2b$10$sTEWPHN82n8UpjoMfg4XfOy6GMOdNOBOmfdb1SoNpuKz4/E58kemO', 'active'],
    );

    await client.query(
      `UPDATE users
       SET role_id = (SELECT role_id FROM roles WHERE role_name = 'admin')
       WHERE username = $1 AND role_id IS NULL`,
      ['admin'],
    );

    await client.query(
      `INSERT INTO settings (user_id, theme, language, notification_enabled)
       SELECT user_id, 'light', 'en', TRUE FROM users WHERE username = $1
       ON CONFLICT (user_id) DO NOTHING`,
      ['admin'],
    );

    await client.query('COMMIT');
    logger.info('Database bootstrap completed successfully');
    return { ready: true };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('Database bootstrap failed', error);
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { initializeDatabase };
