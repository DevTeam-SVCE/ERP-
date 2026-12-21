/**
 * Regression tests for the login-path audit (docs/BACKEND_PLAN.md §1).
 * Each test is named after the finding it guards.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { SKIP, srcRequire, withApp, closePool } = require('./_db');

const config = SKIP ? null : srcRequire('config');

test.after(closePool);

test('A1: registry export requires an admin session', { skip: SKIP }, async (t) => {
  await withApp(async ({ http }) => {
    await t.test('no token → 401 (preview and download)', async () => {
      for (const entity of ['students', 'faculty', 'non-teaching-staff']) {
        assert.equal((await http('GET', `/export/${entity}/preview`)).status, 401, `${entity} preview`);
        assert.equal((await http('POST', `/export/${entity}`, { body: {} })).status, 401, `${entity} download`);
      }
    });

    const admin = await http('POST', '/auth/admin/login', { body: { username: 'admin', password: 'Admin@123' } });
    const adminToken = admin.body?.data?.token;

    await t.test('admin token → 200', { skip: adminToken ? false : 'admin login unavailable in this DB' }, async () => {
      const res = await http('GET', '/export/students/preview', { token: adminToken });
      assert.equal(res.status, 200);
    });

    const fac = await http('POST', '/auth/faculty/login', { body: { username: 'amit.patel', password: 'Faculty@123' } });
    const facultyToken = fac.body?.data?.token;
    await t.test('faculty token → 403', { skip: facultyToken ? false : 'no faculty in this DB' }, async () => {
      assert.equal((await http('GET', '/export/students/preview', { token: facultyToken })).status, 403);
      assert.equal((await http('POST', '/export/students', { token: facultyToken, body: {} })).status, 403);
    });
  });
});

// ─── A2–A9: logins and sessions (Phase 3 step 1) ────────────────────────────

const { makeAccounts } = require('./authFixtures');

/** Shared helpers over withApp()'s http(). */
function helpers(http, sql, accounts) {
  const resetLock = () => sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
  return {
    async login(portal, identifier, { password = accounts.PASSWORD, client = 'app' } = {}) {
      await resetLock();
      return http('POST', '/auth/login', { body: { portal, identifier, password, client } });
    },
    async token(portal, identifier) {
      const res = await this.login(portal, identifier);
      assert.equal(res.status, 200, `${identifier} → ${portal}: ${res.text}`);
      return res.body.data.accessToken;
    },
    revoke: (userId, role) => sql(
      `UPDATE user_roles SET is_active = FALSE
        WHERE user_id = $1 AND role_id = (SELECT role_id FROM roles WHERE role_name = $2)`,
      [userId, role],
    ),
  };
}

test('A2–A5: a valid password alone never grants a role the user does not actively hold', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const h = helpers(http, sql, a);

    // Portal × account matrix: exactly the portals each account's roles open.
    const matrix = [
      [a.teacher, ['faculty']],
      [a.hod, ['faculty', 'hod']],
      [a.admin, ['admin']],
      [a.dean, ['dean']],
      [a.principal, ['principal']],
      [a.md, ['md']],
      [a.student, ['student']],
      [a.parent, ['parent']],
      [a.lab, ['lab']],
    ];
    const portals = ['admin', 'md', 'principal', 'dean', 'hod', 'faculty', 'lab', 'student', 'parent'];
    await t.test('portal login matrix (9 accounts × 9 portals)', async () => {
      for (const [acct, allowed] of matrix) {
        for (const portal of portals) {
          const res = await h.login(portal, acct.login);
          if (allowed.includes(portal)) {
            assert.equal(res.status, 200, `${acct.login} should open ${portal}: ${res.text}`);
            assert.equal(res.body.data.user.portal, portal);
          } else {
            assert.equal(res.status, 401, `${acct.login} must NOT open ${portal}`);
            assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
          }
        }
      }
    });

    await t.test('A4: legacy HOD logins refuse a non-HOD with a valid password', async () => {
      await h.login('faculty', a.teacher.login); // clears lockout keys
      const byCode = await http('POST', '/auth/faculty/login', {
        body: { username: a.teacher.login, password: a.PASSWORD, departmentCode: 'TJT' },
      });
      assert.equal(byCode.status, 401);
      const byEmail = await http('POST', '/hod/auth/login', {
        body: { email: 'jt.t1@test.invalid', password: a.PASSWORD },
      });
      assert.equal(byEmail.status, 401);

      const hodByCode = await http('POST', '/auth/faculty/login', {
        body: { username: a.hod.login, password: a.PASSWORD, departmentCode: 'TJT' },
      });
      assert.equal(hodByCode.status, 200, hodByCode.text);
      assert.equal(hodByCode.body.data.isHOD, true);
      const hodWrongDept = await http('POST', '/auth/faculty/login', {
        body: { username: a.hod.login, password: a.PASSWORD, departmentCode: 'TJU' },
      });
      assert.equal(hodWrongDept.status, 401, 'HOD of TJT must not open the TJU HOD portal');
      const hodByEmail = await http('POST', '/hod/auth/login', {
        body: { email: a.hod.email, password: a.PASSWORD },
      });
      assert.equal(hodByEmail.status, 200, hodByEmail.text);
    });

    await t.test('A5: an old-style e-mail token (no session) for a non-HOD is refused', async () => {
      const forged = jwt.sign({ id: a.teacher.facultyId, email: 'jt.t1@test.invalid', name: 'x' }, config.jwt.secret);
      const res = await http('GET', '/students/list', { token: forged });
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, 'SESSION_INVALID');
    });

    await t.test('A2: revoking HOD takes effect on the next request (new and legacy tokens)', async () => {
      const hodToken = await h.token('hod', a.hod.login);
      const facultyToken = await h.token('faculty', a.hod.login);
      const legacy = (await http('POST', '/auth/faculty/login', {
        body: { username: a.hod.login, password: a.PASSWORD, departmentCode: 'TJT' },
      })).body.data.token;
      for (const tk of [hodToken, facultyToken, legacy]) {
        assert.equal((await http('GET', '/hod/academic/classes', { token: tk })).status, 200);
      }

      await h.revoke(a.hod.userId, 'hod');

      const r1 = await http('GET', '/hod/academic/classes', { token: hodToken });
      assert.equal(r1.status, 401, 'HOD-portal session closes when the HOD role is revoked');
      assert.equal(r1.body.error.code, 'SESSION_INVALID');
      assert.equal((await http('GET', '/hod/academic/classes', { token: legacy })).status, 401);
      const r3 = await http('GET', '/hod/academic/classes', { token: facultyToken });
      assert.equal(r3.status, 403, 'faculty-portal session stays open but loses HOD routes');
      assert.equal((await http('GET', '/faculty/me', { token: facultyToken })).status, 200);
    });

    await t.test('A2: revoking admin takes effect on the next request', async () => {
      const adminToken = await h.token('admin', a.admin.login);
      const legacy = (await http('POST', '/auth/admin/login', {
        body: { username: a.admin.login, password: a.PASSWORD },
      })).body.data.token;
      assert.equal((await http('GET', '/admin-users', { token: adminToken })).status, 200);
      assert.equal((await http('GET', '/admin-users', { token: legacy })).status, 200);
      await h.revoke(a.admin.userId, 'admin');
      assert.equal((await http('GET', '/admin-users', { token: adminToken })).status, 401);
      assert.equal((await http('GET', '/admin-users', { token: legacy })).status, 401);
    });

    await t.test('A3: deactivating an account closes its sessions on the next request', async () => {
      const tk = await h.token('faculty', a.classTeacher.login);
      assert.equal((await http('GET', '/faculty/me', { token: tk })).status, 200);
      await sql("UPDATE faculty SET status = 'INACTIVE' WHERE faculty_id = $1", [a.classTeacher.facultyId]);
      const res = await http('GET', '/faculty/me', { token: tk });
      assert.equal(res.status, 401);
      assert.equal((await h.login('faculty', a.classTeacher.login)).status, 401, 'and it cannot log in again');

      // Accounts without a staff record: the users.status flag alone decides.
      for (const [portal, acct] of [['dean', a.dean], ['student', a.student], ['parent', a.parent]]) {
        const s = await h.token(portal, acct.login);
        assert.equal((await http('GET', '/auth/me', { token: s })).status, 200);
        await sql("UPDATE users SET status = 'inactive' WHERE user_id = $1", [acct.userId]);
        assert.equal((await http('GET', '/auth/me', { token: s })).status, 401, `${portal} session after deactivation`);
        assert.equal((await h.login(portal, acct.login)).status, 401, `${portal} login after deactivation`);
      }
    });
  });
});

test('A6: staff see only the students in their scope', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const h = helpers(http, sql, a);
    const mine = a.section.students[2];
    const other = a.otherSection.students[0];

    const teacher = await h.token('faculty', a.teacher.login);
    const hod = await h.token('hod', a.hod.login);
    const admin = await h.token('admin', a.admin.login);
    const dean = await h.token('dean', a.dean.login);

    await t.test('profile: own section 200, another section 404', async () => {
      assert.equal((await http('GET', `/students/${mine}/profile`, { token: teacher })).status, 200);
      assert.equal((await http('GET', `/students/${other}/profile`, { token: teacher })).status, 404);
      assert.equal((await http('GET', `/students/${mine}/profile`, { token: hod })).status, 200);
      assert.equal((await http('GET', `/students/${other}/profile`, { token: hod })).status, 404);
      assert.equal((await http('GET', `/students/${other}/profile`, { token: admin })).status, 200);
    });

    await t.test('a mentor sees a mentee outside their classes', async () => {
      await sql(
        `INSERT INTO mentor_assignments (faculty_id, student_id, academic_year, is_active)
         VALUES ($1, $2, '2026-27', TRUE)`,
        [a.teacher.facultyId, other],
      );
      assert.equal((await http('GET', `/students/${other}/profile`, { token: teacher })).status, 200);
    });

    await t.test('registry list and detail are admin-only', async () => {
      assert.equal((await http('GET', '/students/list', { token: teacher })).status, 403);
      assert.equal((await http('GET', `/students/${mine}`, { token: teacher })).status, 403);
      assert.equal((await http('GET', '/students/list', { token: hod })).status, 403);
      assert.equal((await http('GET', '/students/list', { token: admin })).status, 200);
    });

    await t.test('by-section returns only sections the caller teaches', async () => {
      const own = await http('GET', '/students/by-section/3/JTA', { token: teacher });
      assert.equal(own.status, 200);
      assert.ok(own.body.students.length >= 3);
      const foreign = await http('GET', '/students/by-section/3/JUA', { token: teacher });
      assert.equal(foreign.status, 200);
      assert.equal(foreign.body.students.length, 0);
    });

    await t.test('a pure dean account (not faculty) cannot use the legacy staff routers', async () => {
      assert.equal((await http('GET', '/faculty/me', { token: dean })).status, 403);
    });

    await t.test('student, parent and lab sessions never reach staff routers', async () => {
      for (const [portal, acct] of [['student', a.student], ['parent', a.parent], ['lab', a.lab]]) {
        const tk = await h.token(portal, acct.login);
        for (const path of ['/students/list', `/students/${mine}/profile`, '/faculty/me', '/attendance', '/dropdown/department']) {
          assert.equal((await http('GET', path, { token: tk })).status, 403, `${portal} → ${path}`);
        }
      }
    });
  });
});

test('A7: dropdown and ai-checker require a staff session', { skip: SKIP }, async () => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const h = helpers(http, sql, a);
    assert.equal((await http('GET', '/dropdown/department')).status, 401);
    assert.equal((await http('POST', '/ai-checker/extract', { body: {} })).status, 401);
    const tk = await h.token('faculty', a.teacher.login);
    assert.equal((await http('GET', '/dropdown/department', { token: tk })).status, 200);
    const admin = await h.token('admin', a.admin.login);
    assert.equal((await http('POST', '/ai-checker/extract', { token: admin, body: {} })).status, 403);
  });
});

test('A9: five failed logins lock the identifier for 15 minutes', { skip: SKIP }, async () => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
    for (let i = 1; i <= 5; i += 1) {
      const res = await http('POST', '/auth/login', {
        body: { portal: 'faculty', identifier: a.teacher.login, password: `wrong-${i}` },
      });
      assert.equal(res.status, 401, `attempt ${i}`);
    }
    const locked = await http('POST', '/auth/login', {
      body: { portal: 'faculty', identifier: a.teacher.login, password: a.PASSWORD },
    });
    assert.equal(locked.status, 429);
    assert.equal(locked.body.error.code, 'ACCOUNT_LOCKED');
    const { rows } = await sql(
      `SELECT count(*)::int AS n FROM audit_logs
        WHERE module = 'auth' AND action = 'LOGIN_FAILED' AND new_value->>'identifier' = $1`,
      [a.teacher.login],
    );
    assert.equal(rows[0].n, 5);
  });
});

test('route coverage: every /api route has an access rule', { skip: SKIP }, async () => {
  const express = require('express');
  const { access, listUncoveredRoutes } = srcRequire('middleware/access');
  assert.deepEqual(listUncoveredRoutes(srcRequire('app')), []);

  // The check itself catches an unguarded route, and accepts mount-level rules.
  const probe = express();
  const api = express.Router();
  const guarded = express.Router();
  guarded.get('/ok', (req, res) => res.end());
  api.use('/guarded', access({ roles: ['faculty'] }), guarded);
  api.get('/open', (req, res) => res.end());
  api.get('/public', access.public(), (req, res) => res.end());
  probe.use('/api', api);
  assert.deepEqual(listUncoveredRoutes(probe), ['GET /api/open']);
});
