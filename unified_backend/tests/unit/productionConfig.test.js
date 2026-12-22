/**
 * Production start-up check: refuse to start when a secret is missing or
 * still a default; never print a value; never generate or write a secret.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { productionConfigProblems, describe } = require('../../src/config/productionCheck');

const GOOD = {
  JWT_SECRET: 'k'.repeat(20) + 'Q7v!unique-jwt-secret-value-xyz',
  PG_HOST: 'db.internal', PG_DATABASE: 'erp', PG_USER: 'erp_app', PG_PASSWORD: 'Db-Pass-unique-4471',
  CORS_ORIGIN: 'https://erp.example.edu', BASE_URL: 'https://erp.example.edu',
};
const errorNames = (env) => productionConfigProblems(env).errors.map((e) => e.name).sort();

test('a complete production config passes', () => {
  assert.deepEqual(productionConfigProblems(GOOD), { errors: [], warnings: [] });
});

test('JWT_SECRET: missing, placeholder (any case), too short → error', () => {
  for (const v of [undefined, '', '   ', 'change-this-to-a-long-random-secret', 'CHANGE-THIS-TO-A-LONG-RANDOM-SECRET', 'short-secret']) {
    assert.deepEqual(errorNames({ ...GOOD, JWT_SECRET: v }), ['JWT_SECRET'], String(v));
  }
});

test('database password: missing or a default → error; DB_* names accepted', () => {
  for (const v of [undefined, '', 'your_postgresql_password', 'postgres', 'Password']) {
    assert.deepEqual(errorNames({ ...GOOD, PG_PASSWORD: v }), ['PG_PASSWORD'], String(v));
  }
  const { PG_HOST, PG_DATABASE, PG_USER, PG_PASSWORD, ...rest } = GOOD;
  assert.deepEqual(errorNames(rest), ['PG_DATABASE', 'PG_HOST', 'PG_PASSWORD', 'PG_USER']);
  assert.deepEqual(errorNames({ ...rest, DB_HOST: 'h', DB_NAME: 'n', DB_USER: 'u', DB_PASSWORD: 'Another-Real-Pass-1' }), []);
});

test('Razorpay secrets are required only once a key id is set', () => {
  assert.deepEqual(errorNames({ ...GOOD, RAZORPAY_KEY_ID: '' }), []);
  assert.deepEqual(errorNames({ ...GOOD, RAZORPAY_KEY_ID: 'rzp_test_abc' }), ['RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']);
  assert.deepEqual(errorNames({ ...GOOD, RAZORPAY_KEY_ID: 'rzp_test_abc', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'w-real-1' }),
    ['RAZORPAY_KEY_SECRET']);
});

test('CORS "*" and a localhost BASE_URL are warnings, not errors', () => {
  const r = productionConfigProblems({ ...GOOD, CORS_ORIGIN: '*', BASE_URL: 'http://localhost:5000' });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings.map((w) => w.name), ['CORS_ORIGIN', 'BASE_URL']);
});

test('messages never contain a value', () => {
  const env = { ...GOOD, JWT_SECRET: 'tiny-SECRETVALUE', PG_PASSWORD: 'postgres', RAZORPAY_KEY_ID: 'rzp_test_KEYIDVALUE', RAZORPAY_KEY_SECRET: 'SECRET' };
  const text = describe(productionConfigProblems(env));
  for (const v of ['tiny-SECRETVALUE', 'rzp_test_KEYIDVALUE', 'Db-Pass', 'db.internal']) assert.ok(!text.includes(v), v);
  assert.match(text, /JWT_SECRET: shorter than 32/);
  assert.match(text, /PG_PASSWORD: still the default/);
});

// ── real process start (config module loaded as the server would) ────────────

const CONFIG = path.resolve(__dirname, '../../src/config/index.js');
const ENV_FILE = path.resolve(__dirname, '../../.env');
function start(env) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-prodcfg-'));   // no .env here
  const keep = Object.fromEntries(['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'HOME', 'USERPROFILE']
    .filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
  const r = spawnSync(process.execPath, ['-e',
    `const c = require(${JSON.stringify(CONFIG)}); console.log('STARTED', c.jwt.secret === process.env.JWT_SECRET)`],
  { cwd, env: { ...keep, NODE_ENV: 'production', ...env }, encoding: 'utf8', timeout: 20000 });
  fs.rmSync(cwd, { recursive: true, force: true });
  return r;
}

test('production start: missing / default secrets → exit 1, names only, nothing written', () => {
  const envFileBefore = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : null;
  const { JWT_SECRET, ...noJwt } = GOOD;
  const r = start({ ...noJwt, PG_PASSWORD: 'your_postgresql_password' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.ok(!r.stdout.includes('STARTED'));
  assert.match(r.stderr, /JWT_SECRET: missing/);
  assert.match(r.stderr, /PG_PASSWORD: still the default/);
  assert.ok(!r.stderr.includes('your_postgresql_password') && !r.stderr.includes(GOOD.PG_USER), 'no values printed');
  const envFileAfter = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : null;
  assert.equal(envFileAfter, envFileBefore, '.env not created or changed');
});

test('production start: complete config → starts with the given secret (not a generated one)', () => {
  const r = start(GOOD);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /STARTED true/);
  assert.ok(!r.stderr.includes(GOOD.JWT_SECRET));
});
