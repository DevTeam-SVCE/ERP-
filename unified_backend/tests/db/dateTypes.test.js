/**
 * DATE columns come back exactly as stored ("YYYY-MM-DD"); TIMESTAMPTZ keeps
 * its time and zone (a full ISO timestamp in JSON). Checked on the driver and
 * through the API.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withApp, closePool, srcRequire } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

const ISO_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

test('pg driver: DATE as text, TIMESTAMPTZ as instant', { skip: SKIP }, async () => {
  const { query } = srcRequire('config/db');
  const { rows: [r] } = await query(
    `SELECT DATE '2026-12-27' AS d, ARRAY[DATE '2026-12-27', NULL, DATE '2027-01-01']::date[] AS ds,
            TIMESTAMPTZ '2026-12-27 10:15:30+05:30' AS ts, NULL::date AS nd`,
  );
  assert.equal(r.d, '2026-12-27');
  assert.deepEqual(r.ds, ['2026-12-27', null, '2027-01-01']);
  assert.equal(r.nd, null);
  assert.ok(r.ts instanceof Date);
  assert.equal(r.ts.toISOString(), '2026-12-27T04:45:30.000Z', 'time and zone kept');
  assert.equal(JSON.stringify({ d: r.d, ts: r.ts }), '{"d":"2026-12-27","ts":"2026-12-27T04:45:30.000Z"}');
});

test('API: DATE fields are "YYYY-MM-DD", timestamps stay ISO', { skip: SKIP }, async () => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
    const tok = (await http('POST', '/auth/login', {
      body: { portal: 'faculty', identifier: a.teacher.login, password: a.PASSWORD, client: 'app' },
    })).body.data.accessToken;
    const r = await http('POST', `/faculty-portal/classes/${a.section.classId}/assignments`, {
      token: tok, body: { title: 'Date check', marks: 10, dueDate: '2026-12-27' },
    });
    assert.equal(r.status, 201, r.text);
    assert.equal(r.body.data.dueDate, '2026-12-27');
    assert.match(r.body.data.createdAt, ISO_TS);
    // Same through a list and a legacy-style raw row (student portal reads the same column).
    const list = (await http('GET', `/faculty-portal/classes/${a.section.classId}/assignments`, { token: tok })).body.data;
    assert.equal(list[0].dueDate, '2026-12-27');
    await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
    const st = (await http('POST', '/auth/login', {
      body: { portal: 'student', identifier: a.student.login, password: a.PASSWORD, client: 'app' },
    })).body.data.accessToken;
    const sa = (await http('GET', '/student/assignments', { token: st })).body.data;
    const item = (Array.isArray(sa) ? sa : sa.items || sa.assignments).find((x) => x.title === 'Date check');
    assert.equal(item.dueDate, '2026-12-27');
  });
});
