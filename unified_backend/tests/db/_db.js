/**
 * Shared setup for database-backed tests (tests/db/*.test.js).
 *
 * Opt-in: set TEST_PG_DATABASE to a database the backend has already
 * bootstrapped (npm run dev / initializeDatabase()). Without it every DB test
 * is skipped, so `npm run test:unit` stays database-free.
 *
 *   TEST_PG_DATABASE=erp_p1_backup npm run test:db
 *
 * Isolation: withRollback() patches the shared pg pool so that EVERYTHING the
 * code under test runs (pool.query and pool.connect() clients) goes through one
 * connection inside one transaction that is rolled back at the end. Each
 * statement runs in its own savepoint, so an expected database error (EL423 …)
 * does not abort the surrounding transaction. Nothing is ever committed.
 */

const path = require('node:path');

const DB = process.env.TEST_PG_DATABASE || '';
const SKIP = DB ? false : 'set TEST_PG_DATABASE to a bootstrapped database to run DB tests';

if (DB) {
  process.env.NODE_ENV = 'test';
  process.env.PG_DATABASE = DB;
  process.env.PG_HOST = process.env.TEST_PG_HOST || process.env.PG_HOST || 'localhost';
  process.env.PG_USER = process.env.TEST_PG_USER || process.env.PG_USER || 'postgres';
  if (process.env.TEST_PG_PASSWORD !== undefined) process.env.PG_PASSWORD = process.env.TEST_PG_PASSWORD;
  process.env.DUCKDB_ENABLED = 'false';
  process.env.LOG_LEVEL = process.env.LOG_LEVEL || 'error';
  // HTTP tests log in many times from 127.0.0.1; the per-IP login limit is
  // exercised separately, the per-identifier lockout is tested explicitly.
  process.env.AUTH_RATE_LIMIT_MAX = process.env.AUTH_RATE_LIMIT_MAX || '100000';
}

const SRC = path.resolve(__dirname, '..', '..', 'src');
const srcRequire = (rel) => require(path.join(SRC, rel));

function pool() {
  return srcRequire('config/db').pool;
}

/** Run fn() with the shared pool redirected into one rolled-back transaction. */
async function withRollback(fn) {
  const p = pool();
  const client = await p.connect();
  const origQuery = p.query;
  const origConnect = p.connect;
  let seq = 0;
  let chain = Promise.resolve();

  // Serialise statements: savepoint bookkeeping must not interleave.
  const run = (text, params) => {
    const next = chain.then(async () => {
      const sp = `t_sp_${++seq}`;
      await client.query(`SAVEPOINT ${sp}`);
      try {
        const res = await client.query(text, params);
        await client.query(`RELEASE SAVEPOINT ${sp}`);
        return res;
      } catch (err) {
        await client.query(`ROLLBACK TO SAVEPOINT ${sp}`);
        throw err;
      }
    });
    chain = next.catch(() => {});
    return next;
  };
  // Transaction control for a checked-out client: run as-is (no wrapping
  // savepoint — releasing that would also release the client's own).
  const runRaw = (text) => {
    const next = chain.then(() => client.query(text));
    chain = next.catch(() => {});
    return next;
  };

  const txWord = (text) => (typeof text === 'string' ? text.trim().replace(/;$/, '').toUpperCase() : '');

  await client.query('BEGIN');
  p.query = (text, params) => run(text, params);
  p.connect = async () => {
    const name = `t_conn_${++seq}`;
    return {
      query: (text, params) => {
        const word = txWord(text);
        if (word === 'BEGIN') return runRaw(`SAVEPOINT ${name}`);
        if (word === 'COMMIT') return runRaw(`RELEASE SAVEPOINT ${name}`);
        if (word === 'ROLLBACK') return runRaw(`ROLLBACK TO SAVEPOINT ${name}`);
        return run(text, params);
      },
      release: () => {},
    };
  };

  try {
    return await fn({ sql: (text, params) => run(text, params) });
  } finally {
    await chain;
    await client.query('ROLLBACK');
    client.release();
    p.query = origQuery;
    p.connect = origConnect;
  }
}

/** Minimal Express-style res double. */
function mockRes() {
  const res = { statusCode: 200, body: undefined };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  return res;
}

async function closePool() {
  if (DB) await pool().end();
}

module.exports = { SKIP, DB, srcRequire, pool, withRollback, mockRes, closePool };

/**
 * Start the real Express app on a free port inside withRollback(), call
 * fn({ base, sql, login }) and stop the server. Every query the app runs goes
 * through the rolled-back transaction.
 */
async function withApp(fn) {
  const app = srcRequire('app');
  return withRollback(async ({ sql }) => {
    const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const http = async (method, path, { token, body, headers = {} } = {}) => {
      const res = await fetch(base + path, {
        method,
        headers: {
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* binary / empty */ }
      return { status: res.status, body: json, text, headers: res.headers };
    };
    try {
      return await fn({ base, sql, http });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
}

module.exports.withApp = withApp;
