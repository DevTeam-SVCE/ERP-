/**
 * Phase 3 step 1 — sessions and logins (BACKEND_PLAN §2.2, docs/api/auth.md):
 * refresh rotation and reuse detection, logout, forced password change,
 * login identifiers per portal (Q2), /auth/me shapes, portal switching, and
 * that no response echoes a password, hash or someone else's token.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withApp, closePool } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

const BCRYPT = /\$2[aby]\$\d\d\$/;

async function setup(http, sql) {
  const a = await makeAccounts(sql);
  const login = async (portal, identifier, opts = {}) => {
    await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
    return http('POST', '/auth/login', {
      body: { portal, identifier, password: opts.password || a.PASSWORD, client: opts.client || 'app' },
    });
  };
  return { a, login };
}

test('refresh tokens rotate; reusing an old one revokes the whole session', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const { a, login } = await setup(http, sql);
    const first = (await login('faculty', a.teacher.login)).body.data;
    assert.ok(first.refreshToken, 'app clients get the refresh token in the body');
    assert.ok(first.expiresIn > 0 && first.expiresIn <= 15 * 60, '15-minute access token');

    const r1 = await http('POST', '/auth/refresh', { body: { refreshToken: first.refreshToken, client: 'app' } });
    assert.equal(r1.status, 200, r1.text);
    const second = r1.body.data;
    assert.notEqual(second.refreshToken, first.refreshToken);
    assert.equal((await http('GET', '/faculty/me', { token: second.accessToken })).status, 200);

    await t.test('reuse of a rotated token → 401 and every token of the session dies', async () => {
      const reuse = await http('POST', '/auth/refresh', { body: { refreshToken: first.refreshToken } });
      assert.equal(reuse.status, 401);
      assert.equal((await http('GET', '/faculty/me', { token: second.accessToken })).status, 401);
      assert.equal((await http('POST', '/auth/refresh', { body: { refreshToken: second.refreshToken } })).status, 401);
      const { rows } = await sql(
        "SELECT count(*)::int AS n FROM audit_logs WHERE action = 'REFRESH_TOKEN_REUSED' AND user_id = $1",
        [a.teacher.userId],
      );
      assert.equal(rows[0].n, 1);
    });

    await t.test('refresh re-checks the role: a revoked portal role cannot refresh', async () => {
      const s = (await login('hod', a.hod.login)).body.data;
      await sql(`UPDATE user_roles SET is_active = FALSE
                  WHERE user_id = $1 AND role_id = (SELECT role_id FROM roles WHERE role_name = 'hod')`, [a.hod.userId]);
      assert.equal((await http('POST', '/auth/refresh', { body: { refreshToken: s.refreshToken } })).status, 401);
    });

    await t.test('web clients get the refresh token only as an httpOnly cookie', async () => {
      const res = await login('faculty', a.classTeacher.login, { client: 'web' });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.refreshToken, undefined);
      const cookie = res.headers.get('set-cookie') || '';
      assert.match(cookie, /refresh_token=[^;]+;.*HttpOnly/i);
      assert.match(cookie, /Path=\/api\/auth/i);
      const raw = cookie.match(/refresh_token=([^;]+)/)[1];
      const r = await http('POST', '/auth/refresh', { headers: { Cookie: `refresh_token=${raw}` } });
      assert.equal(r.status, 200, r.text);
    });
  });
});

test('logout closes the session immediately (new and legacy logins)', { skip: SKIP }, async () => {
  await withApp(async ({ http, sql }) => {
    const { a, login } = await setup(http, sql);
    const s = (await login('faculty', a.teacher.login)).body.data;
    assert.equal((await http('POST', '/auth/logout', { token: s.accessToken })).status, 200);
    assert.equal((await http('GET', '/faculty/me', { token: s.accessToken })).status, 401);
    assert.equal((await http('POST', '/auth/refresh', { body: { refreshToken: s.refreshToken } })).status, 401);

    const legacy = (await http('POST', '/auth/faculty/login', {
      body: { username: a.teacher.login, password: a.PASSWORD },
    })).body.data.token;
    assert.equal((await http('GET', '/faculty/me', { token: legacy })).status, 200);
    assert.equal((await http('POST', '/auth/logout', { token: legacy })).status, 200);
    assert.equal((await http('GET', '/faculty/me', { token: legacy })).status, 401);
  });
});

test('a pending password change blocks everything except me / change-password / logout', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const { a, login } = await setup(http, sql);
    const other = (await login('faculty', a.teacher.login)).body.data.accessToken;
    await sql('UPDATE users SET must_change_password = TRUE WHERE user_id = $1', [a.teacher.userId]);
    const tk = (await login('faculty', a.teacher.login)).body.data.accessToken;

    const blocked = await http('GET', '/faculty/me', { token: tk });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.error.code, 'PASSWORD_CHANGE_REQUIRED');
    const me = await http('GET', '/auth/me', { token: tk });
    assert.equal(me.status, 200);
    assert.equal(me.body.data.mustChangePassword, true);

    await t.test('policy and current password are enforced; values are never echoed', async () => {
      const weak = await http('POST', '/auth/change-password', {
        token: tk, body: { currentPassword: a.PASSWORD, newPassword: 'short' },
      });
      assert.equal(weak.status, 400);
      assert.ok(!weak.text.includes('short"'), 'new password echoed back');
      const wrong = await http('POST', '/auth/change-password', {
        token: tk, body: { currentPassword: 'nope-1234', newPassword: 'NewPassw0rd-1' },
      });
      assert.equal(wrong.status, 400);
      const empty = await http('POST', '/auth/login', {
        body: { portal: 'faculty', identifier: a.teacher.login, password: '' },
      });
      assert.equal(empty.status, 400);
      assert.ok(!('value' in empty.body.details.find((d) => d.field === 'password')), 'password value echoed');
    });

    await t.test('change succeeds, clears the flag, keeps this session and ends the others', async () => {
      const ok = await http('POST', '/auth/change-password', {
        token: tk, body: { currentPassword: a.PASSWORD, newPassword: 'NewPassw0rd-1' },
      });
      assert.equal(ok.status, 200, ok.text);
      assert.equal((await http('GET', '/faculty/me', { token: tk })).status, 200);
      assert.equal((await http('GET', '/faculty/me', { token: other })).status, 401);
      assert.equal((await login('faculty', a.teacher.login)).status, 401, 'old password no longer works');
      assert.equal((await login('faculty', a.teacher.login, { password: 'NewPassw0rd-1' })).status, 200);
    });
  });
});

test('login identifiers per portal (Q2)', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const { a, login } = await setup(http, sql);

    await t.test('student: USN (any case); library_id only while the USN is empty', async () => {
      assert.equal((await login('student', 'jtusn1')).status, 200);
      assert.equal((await login('student', a.student.libraryId)).status, 401, 'has a USN → library_id refused');
      assert.equal((await login('student', a.studentNoUsn.libraryId)).status, 200);
      assert.equal((await login('student', 'jt_student')).status, 401, 'username is not a student identifier');
    });

    await t.test('parent: phone in any format, or e-mail', async () => {
      assert.equal((await login('parent', '+91-90000-11122')).status, 200);
      assert.equal((await login('parent', '90000 11122')).status, 200);
      assert.equal((await login('parent', 'JT.Parent@test.invalid')).status, 200);
    });

    await t.test('staff: username or e-mail', async () => {
      assert.equal((await login('faculty', 'jt.t1@test.invalid')).status, 200);
    });

    await t.test('gates beyond the role: parent without a linked child, lab without an assignment, transferred student', async () => {
      await sql('DELETE FROM student_parents WHERE parent_id = $1', [a.parent.parentId]);
      assert.equal((await login('parent', a.parent.login)).status, 401);
      await sql('UPDATE lab_staff_assignments SET is_active = FALSE WHERE staff_id = $1', [a.lab.staffId]);
      assert.equal((await login('lab', a.lab.login)).status, 401);
      await sql("UPDATE students SET status = 'Transferred' WHERE library_id = $1", [a.student.libraryId]);
      assert.equal((await login('student', a.student.login)).status, 401);
    });
  });
});

test('/auth/me, portal switching and no secrets in responses', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const { a, login } = await setup(http, sql);
    const res = await login('faculty', a.hod.login);
    const s = res.body.data;

    await t.test('login and /auth/me never contain a hash', async () => {
      assert.ok(!BCRYPT.test(res.text));
      const me = await http('GET', '/auth/me', { token: s.accessToken });
      assert.equal(me.status, 200);
      assert.ok(!BCRYPT.test(me.text));
      assert.deepEqual(me.body.data.portals.sort(), ['faculty', 'hod']);
      assert.equal(me.body.data.faculty.employeeId, 'JT-HOD');
    });

    await t.test('legacy sessions keep the legacy /auth/me shape', async () => {
      const legacy = (await http('POST', '/auth/faculty/login', {
        body: { username: a.hod.login, password: a.PASSWORD },
      })).body.data.token;
      const me = await http('GET', '/auth/me', { token: legacy });
      assert.equal(me.status, 200);
      assert.equal(me.body.data.employee_id || me.body.data.employeeId, 'JT-HOD');
      assert.equal(me.body.data.isHOD, true);
      assert.ok(!BCRYPT.test(me.text));
    });

    await t.test('switch-portal opens only portals the user holds', async () => {
      const ok = await http('POST', '/auth/switch-portal', { token: s.accessToken, body: { portal: 'hod' } });
      assert.equal(ok.status, 200, ok.text);
      assert.equal(ok.body.data.user.portal, 'hod');
      const no = await http('POST', '/auth/switch-portal', { token: s.accessToken, body: { portal: 'admin' } });
      assert.equal(no.status, 403);
    });

    await t.test('an admin-portal session carries only admin roles', async () => {
      await sql('SELECT fn_set_user_role($1, $2, NULL, NULL, NULL, TRUE)', [a.hod.userId, 'admin']);
      const adm = await login('admin', a.hod.login);
      assert.equal(adm.status, 200);
      assert.deepEqual(adm.body.data.user.roles.map((r) => r.role), ['admin']);
      assert.equal((await http('GET', '/hod/academic/classes', { token: adm.body.data.accessToken })).status, 403);
      assert.equal((await http('GET', '/admin-users', { token: s.accessToken })).status, 403,
        'a faculty-portal session of the same person is not admin');
    });
  });
});
