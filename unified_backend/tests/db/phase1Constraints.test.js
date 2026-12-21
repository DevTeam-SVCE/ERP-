/**
 * Runs database/tests/phase1_constraints.sql (152 must-succeed / must-fail
 * cases) through node-postgres, so it is part of the JS test suite and needs
 * no psql on the PATH. psql meta-commands are stripped; the script's own
 * BEGIN … ROLLBACK keeps the database unchanged.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { SKIP, pool, closePool } = require('./_db');

const SQL_FILE = path.resolve(__dirname, '..', '..', '..', 'database', 'tests', 'phase1_constraints.sql');

test.after(closePool);

test('phase1_constraints.sql: every case behaves as specified', { skip: SKIP }, async () => {
  const raw = fs.readFileSync(SQL_FILE, 'utf8').replace(/\r\n/g, '\n');
  const cut = raw.indexOf('-- ─── Report');
  assert.ok(cut > 0, 'report marker not found in phase1_constraints.sql');
  const body = raw.slice(0, cut)
    .split('\n')
    .filter((line) => !line.startsWith('\\'))     // psql meta-commands
    .join('\n');

  const client = await pool().connect();
  try {
    await client.query(body);                     // starts with BEGIN
    const { rows } = await client.query(
      'SELECT n, area, name, expected, outcome, ok FROM t_results ORDER BY n',
    );
    await client.query('ROLLBACK');

    assert.ok(rows.length >= 150, `expected at least 150 cases, got ${rows.length}`);
    const failed = rows.filter((r) => !r.ok);
    assert.deepEqual(
      failed.map((r) => `#${r.n} [${r.area}] ${r.name}: expected ${r.expected}, got ${r.outcome}`),
      [],
    );
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
});
