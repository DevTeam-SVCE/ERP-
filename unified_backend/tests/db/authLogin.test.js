/**
 * D1 + admin-login hardening.
 *
 *  - Every faculty / HOD account listed in LOGIN_CREDENTIALS.md still logs in
 *    with its OLD password after z_017 moved the hashes into users.
 *  - Every faculty row in the database has a credential test (no account is
 *    silently left without coverage).
 *  - HOD status comes from user_roles (via the faculty.is_hod cache).
 *  - Login never reads faculty.password_hash and never returns a hash.
 *  - Admin login requires an active admin / super_admin role: a faculty
 *    member's own valid credentials are rejected there.
 *
 * Needs the restored backup (database/erp_complete_backup.sql) bootstrapped:
 *   TEST_PG_DATABASE=erp_p1_backup npm run test:db
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const { SKIP, srcRequire, withRollback, closePool } = require('./_db');

const CREDENTIALS_FILE = path.resolve(__dirname, '..', '..', '..', 'LOGIN_CREDENTIALS.md');
const HOD_USERNAMES = new Set(['rajesh.kumar', 'arvind.menon', 'lakshmi.iyer', 'venkat.rao']);

function readCredentials() {
  const text = fs.readFileSync(CREDENTIALS_FILE, 'utf8').replace(/\r\n/g, '\n');
  const out = new Map();
  const re = /Username:\s*(\S+)\s*\nPassword:\s*(\S+)/g;
  let m;
  while ((m = re.exec(text))) out.set(m[1], m[2]);
  return out;
}

const HASH_KEYS = ['passwordHash', 'password_hash', 'login_password_hash', 'password'];
function assertNoSecrets(obj, where) {
  const json = JSON.stringify(obj);
  for (const k of HASH_KEYS) assert.ok(!json.includes(`"${k}"`), `${where} exposes ${k}`);
  assert.ok(!/\$2[aby]\$\d\d\$/.test(json), `${where} contains a bcrypt hash`);
}

test.after(closePool);

test('faculty and HOD accounts keep their old passwords; admin login is role-checked', { skip: SKIP }, async (t) => {
  const creds = readCredentials();
  const authService = srcRequire('services/authService');
  const config = srcRequire('config');

  await withRollback(async ({ sql }) => {
    const { rows: faculty } = await sql(
      `SELECT f.username, f.password_hash AS legacy_hash, u.user_id, d.department_code
         FROM faculty f
         JOIN departments d ON d.department_id = f.department_id
         LEFT JOIN users u ON u.faculty_id = f.faculty_id
        ORDER BY f.faculty_id`,
    );
    if (faculty.length === 0) {
      t.skip('no faculty in this database (use the restored backup)');
      return;
    }

    await t.test('every faculty row has a users login and no legacy hash at rest', () => {
      for (const f of faculty) {
        assert.ok(f.user_id, `${f.username} has no users row`);
        assert.equal(f.legacy_hash, null, `${f.username}: faculty.password_hash should be NULL`);
      }
    });

    await t.test('every faculty account is covered by LOGIN_CREDENTIALS.md', () => {
      const missing = faculty.map((f) => f.username).filter((u) => !creds.has(u));
      assert.deepEqual(missing, []);
    });

    for (const f of faculty) {
      await t.test(`${f.username} logs in with the old password`, async () => {
        const res = await authService.facultyLogin({ username: f.username, password: creds.get(f.username) });
        assert.ok(res.token);
        assert.equal(res.isHOD, HOD_USERNAMES.has(f.username), 'HOD flag');
        assertNoSecrets(res, 'login response');
        const payload = jwt.verify(res.token, config.jwt.secret);
        assertNoSecrets(payload, 'token');
        assert.equal(payload.isHOD, HOD_USERNAMES.has(f.username));
        assert.ok(!payload.isAdmin, 'faculty token must not be admin');
      });

      // A4: the HOD portal opens only for an active HOD of that department.
      await t.test(`${f.username} via the HOD portal (department code ${f.department_code})`, async () => {
        const attempt = authService.facultyLogin({
          departmentCode: f.department_code, username: f.username, password: creds.get(f.username),
        });
        if (HOD_USERNAMES.has(f.username)) {
          assert.ok((await attempt).token);
        } else {
          await assert.rejects(attempt, (err) => err.statusCode === 401 && err.code === 'INVALID_CREDENTIALS');
        }
      });
    }

    await t.test('wrong password is rejected', async () => {
      await assert.rejects(
        authService.facultyLogin({ username: faculty[0].username, password: 'not-the-password' }),
        (err) => err.statusCode === 401,
      );
    });

    await t.test('login reads ONLY users: a hash planted in faculty.password_hash is ignored', async () => {
      // The z_017 shim moves any written hash into users, so plant the hash
      // with the shim disabled (inside the rolled-back transaction) to prove
      // login never reads that column.
      const bcrypt = require('bcryptjs');
      const planted = await bcrypt.hash('planted-password', 4);
      await sql('ALTER TABLE faculty DISABLE TRIGGER trg_faculty_credentials_to_users');
      const upd = await sql('UPDATE faculty SET password_hash = $1 WHERE username = $2', [planted, faculty[0].username]);
      await sql('ALTER TABLE faculty ENABLE TRIGGER trg_faculty_credentials_to_users');
      assert.equal(upd.rowCount, 1);
      await assert.rejects(
        authService.facultyLogin({ username: faculty[0].username, password: 'planted-password' }),
        (err) => err.statusCode === 401,
      );
      const ok = await authService.facultyLogin({
        username: faculty[0].username, password: creds.get(faculty[0].username),
      });
      assert.ok(ok.token, 'the users credential still works');
    });

    await t.test('admin logs in through the admin portal', async () => {
      const res = await authService.adminLogin({ username: 'admin', password: creds.get('admin') });
      const payload = jwt.verify(res.token, config.jwt.secret);
      assert.equal(payload.isAdmin, true);
      assert.ok(['admin', 'super_admin'].includes(payload.role));
      assertNoSecrets(res, 'admin login response');
    });

    for (const f of faculty) {
      await t.test(`admin portal rejects faculty ${f.username} (valid password, no admin role)`, async () => {
        await assert.rejects(
          authService.adminLogin({ username: f.username, password: creds.get(f.username) }),
          (err) => err.statusCode === 401,
        );
      });
    }

    await t.test('a revoked admin role is rejected at the admin portal', async () => {
      await sql(
        `SELECT fn_set_user_role(user_id, 'admin', NULL, NULL, NULL, FALSE) FROM users WHERE username = 'admin'`,
      );
      await assert.rejects(
        authService.adminLogin({ username: 'admin', password: creds.get('admin') }),
        (err) => err.statusCode === 401,
      );
    });
  });
});
