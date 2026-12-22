/**
 * z_037 — lab issue routing fallback.
 *
 * A new issue for a lab with no faculty in-charge goes to the HOD of the
 * lab's department; with no HOD either, to the principal (before z_037 the
 * insert was refused by chk_lab_issue_escalation). With no principal account
 * the issue is kept open and unassigned, never refused.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withApp, closePool } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

async function login(http, sql, portal, identifier, password) {
  await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
  const res = await http('POST', '/auth/login', { body: { portal, identifier, password, client: 'app' } });
  assert.equal(res.status, 200, res.text);
  return res.body.data.accessToken;
}

test('lab issue routing: in-charge → HOD → principal', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const one = async (text, params) => (await sql(text, params)).rows[0];
    const U = a.otherSection;   // department JU: no HOD account
    assert.equal((await one('SELECT fn_wf_hod_user($1) AS u', [U.departmentId])).u, null);

    // The JT technician also works in a JU lab that has no in-charge.
    const juLab = (await one(`INSERT INTO laboratories (lab_name, lab_code, department_id) VALUES ('JU Lab', 'JUL9', $1) RETURNING lab_id`,
      [U.departmentId])).lab_id;
    await sql('INSERT INTO lab_staff_assignments (lab_id, staff_id, is_active) VALUES ($1, $2, TRUE)', [juLab, a.lab.staffId]);
    const jtNoIncharge = (await one(`INSERT INTO laboratories (lab_name, lab_code, department_id) VALUES ('JT Lab 2', 'JTL9', $1) RETURNING lab_id`,
      [a.section.departmentId])).lab_id;
    await sql('INSERT INTO lab_staff_assignments (lab_id, staff_id, is_active) VALUES ($1, $2, TRUE)', [jtNoIncharge, a.lab.staffId]);

    const tech = await login(http, sql, 'lab', a.lab.login, a.PASSWORD);
    const report = (labId, title) => http('POST', `/lab/labs/${labId}/issues`, { token: tech, body: { title, description: 'Broken', severity: 'high' } });
    const row = (title) => one('SELECT * FROM lab_issue_reports WHERE title = $1', [title]);

    await t.test('in-charge: assigned, not escalated (unchanged)', async () => {
      assert.equal((await report(a.lab.labId, 'Mouse broken')).status, 201);
      const i = await row('Mouse broken');
      assert.deepEqual([i.status, i.escalated_to_user_id], ['open', null]);
    });

    await t.test('no in-charge, HOD present: the HOD (unchanged)', async () => {
      assert.equal((await report(jtNoIncharge, 'Projector dead')).status, 201);
      const i = await row('Projector dead');
      assert.deepEqual([i.status, Number(i.escalated_to_user_id), i.escalation_reason],
        ['escalated', a.hod.userId, 'Lab has no faculty in-charge']);
    });

    await t.test('no in-charge, no HOD: the principal, notified; shown in the principal portal', async () => {
      const r = await report(juLab, 'UPS failed');
      assert.equal(r.status, 201, r.text);
      const i = await row('UPS failed');
      assert.deepEqual([i.status, Number(i.escalated_to_user_id), i.escalation_reason],
        ['escalated', a.principal.userId, 'Lab has no faculty in-charge and its department has no HOD']);
      assert.ok(await one("SELECT 1 FROM notifications WHERE user_id = $1 AND title LIKE 'Lab issue (high): UPS failed'", [a.principal.userId]));
      const p = await login(http, sql, 'principal', a.principal.login, a.PASSWORD);
      const esc = (await http('GET', '/principal/labs/escalations', { token: p })).body.data.items;
      assert.ok(esc.some((x) => x.issueId === Number(i.issue_id) && x.escalatedTo), 'principal sees it at once');
    });

    await t.test('no in-charge, no HOD, no principal: kept open, not refused', async () => {
      await sql("UPDATE user_roles SET is_active = FALSE WHERE role_id = (SELECT role_id FROM roles WHERE role_name = 'principal')");
      assert.equal((await report(juLab, 'Fan noisy')).status, 201);
      const i = await row('Fan noisy');
      assert.deepEqual([i.status, i.escalated_to_user_id, i.escalation_reason], ['open', null, null]);
    });

    await t.test('admins see issues nobody can act on, and route them once someone is appointed', async () => {
      const i = await row('Fan noisy');
      assert.ok(await one("SELECT 1 FROM notifications WHERE user_id = $1 AND title = 'Lab issue with nobody to handle it: Fan noisy'", [a.admin.userId]),
        'admins notified when raised');
      assert.equal((await one("SELECT new_value FROM audit_logs WHERE action = 'LAB_ISSUE_REPORTED' AND record_id = $1", [String(i.issue_id)])).new_value.unassigned, true);
      const admin = await login(http, sql, 'admin', a.admin.login, a.PASSWORD);
      const as = (method, path, body) => http(method, `/admin${path}`, { token: admin, body });
      const list = (await as('GET', '/lab-issues/unassigned')).body.data;
      const mine = list.find((x) => x.issueId === Number(i.issue_id));
      assert.deepEqual([mine.problem, mine.canRouteNow, mine.department], ['nobody_assigned', false, 'TJU']);
      assert.ok(!list.some((x) => x.title === 'Mouse broken' || x.title === 'Projector dead'), 'assigned issues not listed');
      assert.ok((await as('GET', '/dashboard')).body.data.labs.unassignedIssues >= 1);
      assert.equal((await as('POST', `/lab-issues/${i.issue_id}/route`)).body.error.code, 'NO_ONE_TO_ROUTE_TO');

      // Appoint a principal (hand-over), then route.
      assert.equal((await as('PUT', '/roles/college/principal', { userId: a.principal.userId })).status, 200);
      const r = await as('POST', `/lab-issues/${i.issue_id}/route`);
      assert.equal(r.status, 200, r.text);
      assert.deepEqual([r.body.data.route, r.body.data.toUserId], ['principal', a.principal.userId]);
      const after = await row('Fan noisy');
      assert.deepEqual([after.status, Number(after.escalated_to_user_id)], ['escalated', a.principal.userId]);
      assert.ok(!(await as('GET', '/lab-issues/unassigned')).body.data.some((x) => x.issueId === Number(i.issue_id)));
      assert.ok(await one("SELECT 1 FROM audit_logs WHERE action = 'LAB_ISSUE_ROUTED' AND record_id = $1", [String(i.issue_id)]));

      // Escalated to an account that is later deactivated → listed again.
      await sql("UPDATE users SET status = 'inactive' WHERE user_id = $1", [a.principal.userId]);
      const again = (await as('GET', '/lab-issues/unassigned')).body.data.filter((x) => ['Fan noisy', 'UPS failed'].includes(x.title));
      assert.deepEqual(again.map((x) => x.problem), ['escalated_to_inactive_account', 'escalated_to_inactive_account']);
      assert.equal((await as('POST', '/lab-issues/999999999/route')).status, 404);
    });
  });
});
