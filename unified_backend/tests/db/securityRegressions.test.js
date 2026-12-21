/**
 * Regression tests for the login-path audit (docs/BACKEND_PLAN.md §1).
 * Each test is named after the finding it guards.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withApp, closePool } = require('./_db');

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
