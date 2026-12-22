/**
 * Unified Database Configuration
 * Merged from Admin-erp and faculty_student database connection patterns
 * PostgreSQL connection pool using pg library
 */

const { Pool, types } = require('pg');
const config = require('./index');

// DATE columns come back exactly as stored, "YYYY-MM-DD" (no time, no zone).
// Without this, pg builds a local-midnight Date that serialises in UTC as the
// previous day in IST. DATE[] uses the text[] parser. TIMESTAMPTZ is unchanged
// (a Date, sent as a full ISO timestamp).
types.setTypeParser(1082, (value) => value);
types.setTypeParser(1182, types.getTypeParser(1009));

// Create PostgreSQL connection pool
const pool = new Pool({
  host: config.db.host,
  port: config.db.port,
  database: config.db.database,
  user: config.db.user,
  password: config.db.password,
  max: 20,                          // Maximum number of clients in the pool
  idleTimeoutMillis: 30000,         // Close idle clients after 30 seconds
  connectionTimeoutMillis: 5000,    // Return error if connection takes more than 5 seconds
});

// Log pool creation
if (config.env === 'development') {
  console.log('🔗 Database pool created:', {
    host: config.db.host,
    port: config.db.port,
    database: config.db.database,
    user: config.db.user,
  });
}

// Handle pool errors
pool.on('error', (err) => {
  console.error('❌ Unexpected error on idle PostgreSQL client', err);
  process.exit(1);
});

// Handle pool connect events (optional, for debugging)
pool.on('connect', () => {
  if (config.env === 'development') {
    console.log('✅ New client connected to database');
  }
});

// Handle pool remove events (optional, for debugging)
pool.on('remove', () => {
  if (config.env === 'development') {
    console.log('🔌 Client removed from pool');
  }
});

/**
 * Execute a query using the connection pool
 * @param {string} text - SQL query text
 * @param {Array} params - Query parameters
 * @returns {Promise} Query result
 */
const query = (text, params) => pool.query(text, params);

/**
 * Get a client from the pool for transactions
 * Remember to call client.release() when done!
 * @returns {Promise} PostgreSQL client
 */
const getClient = () => pool.connect();

/**
 * Test database connection
 * @returns {Promise<boolean>} True if connection successful
 */
const testConnection = async () => {
  try {
    const result = await pool.query('SELECT NOW()');
    console.log('✅ Database connection successful:', result.rows[0].now);
    return true;
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    return false;
  }
};

/**
 * Close all connections in the pool
 * Use this for graceful shutdown
 * @returns {Promise}
 */
const closePool = async () => {
  try {
    await pool.end();
    console.log('🔒 Database pool closed');
  } catch (error) {
    console.error('❌ Error closing database pool:', error.message);
    throw error;
  }
};

/**
 * Run fn(client) in one transaction. When actorUserId is given it is set as
 * erp.actor_user_id for the transaction, so database history rows and guard
 * triggers see who acted. Rolls back on any error and rethrows it.
 */
const withTransaction = async (fn, { actorUserId = null } = {}) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (actorUserId != null) {
      await client.query("SELECT set_config('erp.actor_user_id', $1, true)", [String(actorUserId)]);
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};

// Export pool and utility functions
module.exports = {
  pool,           // Direct pool access (faculty_student pattern)
  query,          // Query helper (Admin-erp pattern)
  getClient,      // Get client for transactions
  withTransaction, // BEGIN / COMMIT / ROLLBACK around fn(client)
  testConnection, // Test database connection
  closePool,      // Graceful shutdown
};
