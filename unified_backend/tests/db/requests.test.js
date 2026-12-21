/**
 * Phase 3 step 2 — requests engine (docs/api/requests.md, decision Q6).
 *
 * Routing per requester kind × category, approver scope, decision levels,
 * reject / forward / withdraw, CR and parent rules, lab requests to the
 * in-charge, automatic escalation (once, never for closed requests, never
 * by two runners), "escalate now" after 24 h, notifications and audit rows.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { SKIP, DB, srcRequire, withApp, closePool } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

async function setup(http, sql) {
  const a = await makeAccounts(sql);
  const typeId = async (name) => Number((await sql('SELECT request_type_id FROM request_types WHERE type_name = $1', [name])).rows[0].request_type_id);
  const tokens = {};
  const token = async (portal, acct) => {
    const key = `${portal}:${acct.login}`;
    if (!tokens[key]) {
      await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
      const res = await http('POST', '/auth/login', {
        body: { portal, identifier: acct.login, password: a.PASSWORD, client: 'app' },
      });
      assert.equal(res.status, 200, res.text);
      tokens[key] = res.body.data.accessToken;
    }
    return tokens[key];
  };
  const as = async (portal, acct, method, path, body) => http(method, `/requests${path}`, {
    token: await token(portal, acct), body,
  });
  const raise = async (portal, acct, typeName, extra = {}) => {
    const dates = ['Leave', 'Duty Leave'].includes(typeName) && !extra.fromDate
      ? { fromDate: '2026-09-01', toDate: '2026-09-01' } : {};
    const res = await as(portal, acct, 'POST', '', {
      requestTypeId: await typeId(typeName), subject: `${typeName} please`, ...dates, ...extra,
    });
    assert.equal(res.status, 201, res.text);
    return res.body.data;
  };
  const notified = async (requestId, userId) => Number((await sql(
    `SELECT count(*) FROM notifications WHERE entity_type = 'request' AND entity_id = $1 AND user_id = $2`,
    [String(requestId), userId],
  )).rows[0].count);
  const auditActions = async (requestId) => (await sql(
    "SELECT action FROM audit_logs WHERE module = 'requests' AND record_id = $1 ORDER BY audit_id",
    [String(requestId)],
  )).rows.map((r) => r.action);
  return { a, typeId, token, as, raise, notified, auditActions };
}

test('routing, scope and decisions', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const { a, as, raise, notified, auditActions } = await setup(http, sql);

    await t.test('student leave → class teacher of the section decides (decision level 1)', async () => {
      const r = await raise('student', a.student, 'Leave', { fromDate: '2026-09-01', toDate: '2026-09-02' });
      assert.equal(r.status, 'submitted');
      assert.equal(r.current.level, 1);
      assert.equal(r.current.approverRole, 'class_teacher');
      assert.equal(await notified(r.requestId, a.classTeacher.userId), 1, 'class teacher notified');

      const inboxCt = await as('faculty', a.classTeacher, 'GET', '/inbox');
      assert.ok(inboxCt.body.data.some((x) => x.requestId === r.requestId));
      for (const [portal, acct] of [['faculty', a.teacher], ['hod', a.hod], ['dean', a.dean]]) {
        const inbox = await as(portal, acct, 'GET', '/inbox');
        assert.ok(!inbox.body.data.some((x) => x.requestId === r.requestId), `${acct.login} must not see it`);
      }
      // The HOD cannot act at level 1 and cannot even see it.
      assert.equal((await as('hod', a.hod, 'POST', `/${r.requestId}/decision`, { decision: 'approve' })).status, 404);

      const ok = await as('faculty', a.classTeacher, 'POST', `/${r.requestId}/decision`, { decision: 'approve' });
      assert.equal(ok.status, 200, ok.text);
      assert.equal(ok.body.data.status, 'approved');
      assert.equal(await notified(r.requestId, a.student.userId), 1, 'requester notified');
      assert.deepEqual(await auditActions(r.requestId), ['REQUEST_CREATED', 'REQUEST_APPROVED']);
    });

    await t.test('fee waiver (decision level 3): class teacher → HOD → principal; the dean never sees it', async () => {
      const r = await raise('student', a.student, 'Fee Waiver');
      let res = await as('faculty', a.classTeacher, 'POST', `/${r.requestId}/decision`, { decision: 'approve', remarks: 'Genuine' });
      assert.equal(res.body.data.status, 'under_review');
      assert.equal(res.body.data.current.approverRole, 'hod');
      assert.equal(await notified(r.requestId, a.hod.userId), 1);
      res = await as('hod', a.hod, 'POST', `/${r.requestId}/decision`, { decision: 'approve' });
      assert.equal(res.body.data.current.approverRole, 'principal');
      assert.equal((await as('dean', a.dean, 'GET', `/${r.requestId}`)).status, 404);
      res = await as('principal', a.principal, 'POST', `/${r.requestId}/decision`, { decision: 'approve' });
      assert.equal(res.body.data.status, 'approved');
      assert.deepEqual(res.body.data.timeline.map((s) => [s.level, s.role, s.status]),
        [[1, 'class_teacher', 'approved'], [2, 'hod', 'approved'], [3, 'principal', 'approved']]);
    });

    await t.test('reject closes at any level; remarks required', async () => {
      const r = await raise('student', a.student, 'Bonafide');
      const noRemarks = await as('faculty', a.classTeacher, 'POST', `/${r.requestId}/decision`, { decision: 'reject' });
      assert.equal(noRemarks.status, 400);
      const res = await as('faculty', a.classTeacher, 'POST', `/${r.requestId}/decision`, { decision: 'reject', remarks: 'Use the office form' });
      assert.equal(res.body.data.status, 'rejected');
      const again = await as('faculty', a.classTeacher, 'POST', `/${r.requestId}/decision`, { decision: 'approve' });
      assert.equal(again.status, 409);
    });

    await t.test('forward moves up without deciding', async () => {
      const r = await raise('student', a.student, 'Leave');
      const res = await as('faculty', a.classTeacher, 'POST', `/${r.requestId}/decision`, { decision: 'forward', remarks: 'Long leave, HOD to decide' });
      assert.equal(res.body.data.current.approverRole, 'hod');
      assert.equal(res.body.data.timeline[0].status, 'forwarded');
    });

    await t.test('another section\'s class teacher cannot see or act', async () => {
      const r = await raise('student', a.student, 'Leave');
      const juCt = { login: 'ju_ct' };
      await sql("UPDATE users SET password_hash = (SELECT password_hash FROM users WHERE username = 'jt_ct'), must_change_password = FALSE WHERE username = 'ju_ct'");
      const juInbox = await as('faculty', juCt, 'GET', '/inbox');
      assert.equal(juInbox.status, 200);
      assert.ok(!juInbox.body.data.some((x) => x.requestId === r.requestId), 'JU class teacher inbox');
      assert.equal((await as('faculty', juCt, 'GET', `/${r.requestId}`)).status, 404);
      assert.equal((await as('faculty', juCt, 'POST', `/${r.requestId}/decision`, { decision: 'approve' })).status, 404);
    });
  });
});

test('who can raise what: CR, parent, faculty, lab technician', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const { a, as, raise, typeId } = await setup(http, sql);
    const jt = a.section.sectionId;
    await sql(`INSERT INTO cr_assignments (student_id, section_id, academic_year, is_active) VALUES ($1, $2, '2026-27', TRUE)`,
      [a.student.libraryId, jt]);

    await t.test('an active CR raises a class request for their own section only', async () => {
      const r = await raise('student', a.student, 'Class Request', { onBehalfOfSectionId: jt });
      assert.equal(r.current.approverRole, 'class_teacher');
      const other = await as('student', a.student, 'POST', '', {
        requestTypeId: await typeId('Class Request'), subject: 'For JU', onBehalfOfSectionId: a.otherSection.sectionId,
      });
      assert.equal(other.status, 403);
      const notCr = await as('student', a.studentNoUsn, 'POST', '', {
        requestTypeId: await typeId('Class Request'), subject: 'For JT', onBehalfOfSectionId: jt,
      });
      assert.equal(notCr.status, 403);
    });

    await t.test('a parent raises about a linked child only; it routes by the child\'s section', async () => {
      const missing = await as('parent', a.parent, 'POST', '', { requestTypeId: await typeId('Parent Concern'), subject: 'Concern' });
      assert.equal(missing.status, 400);
      const unlinked = await as('parent', a.parent, 'POST', '', {
        requestTypeId: await typeId('Parent Concern'), subject: 'Concern', aboutStudentId: a.otherSection.students[0],
      });
      assert.equal(unlinked.status, 404);
      const r = await raise('parent', a.parent, 'Parent Concern', { aboutStudentId: a.student.libraryId });
      assert.equal(r.current.approverRole, 'class_teacher');
      assert.equal(r.aboutStudent.libraryId, a.student.libraryId);

      // The parent also sees the child's own requests.
      const childOwn = await raise('student', a.student, 'Leave');
      const mine = await as('parent', a.parent, 'GET', '/mine');
      const ids = mine.body.data.map((x) => x.requestId);
      assert.ok(ids.includes(r.requestId) && ids.includes(childOwn.requestId));
      assert.equal(mine.body.meta.total, ids.length);
      assert.equal((await as('parent', a.parent, 'GET', `/${childOwn.requestId}`)).status, 200);
    });

    await t.test('faculty → HOD; the HOD\'s own request skips themself and goes to the dean', async () => {
      const r = await raise('faculty', a.teacher, 'Duty Leave');
      assert.equal(r.current.approverRole, 'hod');
      const own = await raise('hod', a.hod, 'Duty Leave');
      assert.equal(own.current.approverRole, 'dean');
      assert.equal(own.timeline[0].status, 'skipped');
      assert.equal((await as('hod', a.hod, 'POST', `/${own.requestId}/decision`, { decision: 'approve' })).status, 409,
        'nobody approves their own request');
    });

    await t.test('lab technician → the lab\'s faculty in-charge', async () => {
      const r = await raise('lab', a.lab, 'Lab Requirement');
      assert.equal(r.current.approverRole, 'faculty');
      const inbox = await as('faculty', a.teacher, 'GET', '/inbox');
      assert.ok(inbox.body.data.some((x) => x.requestId === r.requestId), 'in-charge sees it');
      const ct = await as('faculty', a.classTeacher, 'GET', '/inbox');
      assert.ok(!ct.body.data.some((x) => x.requestId === r.requestId), 'other faculty do not');
      const ok = await as('faculty', a.teacher, 'POST', `/${r.requestId}/decision`, { decision: 'approve' });
      assert.equal(ok.body.data.status, 'approved');
    });

    await t.test('types offered per requester; MD and admin have no access', async () => {
      const st = (await as('student', a.student, 'GET', '/types')).body.data.map((x) => x.name);
      assert.ok(st.includes('Leave') && st.includes('Fee Waiver') && !st.includes('Duty Leave') && !st.includes('Parent Concern'));
      const pt = (await as('parent', a.parent, 'GET', '/types')).body.data.map((x) => x.name);
      assert.deepEqual(pt, ['Parent Concern']);
      assert.equal((await as('md', a.md, 'GET', '/mine')).status, 403);
      assert.equal((await as('admin', a.admin, 'GET', '/inbox')).status, 403);
      const wrongType = await as('student', a.student, 'POST', '', { requestTypeId: await typeId('Duty Leave'), subject: 'x x x' });
      assert.equal(wrongType.status, 400);
      const badDates = await as('student', a.student, 'POST', '', {
        requestTypeId: await typeId('Leave'), subject: 'Leave', fromDate: '2026-09-05', toDate: '2026-09-01',
      });
      assert.equal(badDates.status, 400);
    });

    await t.test('MD can never be on a route (database rule)', async () => {
      await assert.rejects(sql(
        `INSERT INTO request_routes (requester_kind, category, level, approver_role, scope_rule)
         VALUES ('student', 'fees', 9, 'md', 'college')`,
      ), /chk_request_route_not_md/);
    });
  });
});

test('withdraw, escalation job and escalate-now', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const { a, as, raise, notified, auditActions } = await setup(http, sql);
    const requestService = srcRequire('services/requestService');
    const overdue = (id) => sql("UPDATE requests SET escalate_after = NOW() - interval '1 hour' WHERE request_id = $1", [id]);

    await t.test('withdraw: requester only, while open; approver can no longer act', async () => {
      const r = await raise('student', a.student, 'Leave');
      assert.equal((await as('faculty', a.classTeacher, 'POST', `/${r.requestId}/cancel`)).status, 403);
      const res = await as('student', a.student, 'POST', `/${r.requestId}/cancel`);
      assert.equal(res.body.data.status, 'withdrawn');
      assert.equal((await as('faculty', a.classTeacher, 'POST', `/${r.requestId}/decision`, { decision: 'approve' })).status, 409);
      assert.equal((await as('student', a.student, 'POST', `/${r.requestId}/cancel`)).status, 409);
    });

    await t.test('job escalates an overdue request exactly once and notifies old and new approver', async () => {
      const r = await raise('student', a.student, 'Leave');
      const closed = await raise('student', a.student, 'Leave');
      await as('student', a.student, 'POST', `/${closed.requestId}/cancel`);
      await overdue(r.requestId);
      await overdue(closed.requestId);

      const run1 = await requestService.runEscalations();
      assert.equal(run1.locked, false);
      const after = (await as('student', a.student, 'GET', `/${r.requestId}`)).body.data;
      assert.equal(after.current.approverRole, 'hod');
      assert.equal(after.timeline[0].status, 'escalated');
      assert.equal(after.timeline[0].escalated, true);
      assert.equal(await notified(r.requestId, a.classTeacher.userId), 2, 'old approver: new + escalated');
      assert.equal(await notified(r.requestId, a.hod.userId), 1, 'new approver');

      const closedAfter = (await as('student', a.student, 'GET', `/${closed.requestId}`)).body.data;
      assert.equal(closedAfter.status, 'withdrawn', 'withdrawn requests are never escalated');

      const run2 = await requestService.runEscalations();
      assert.equal(run2.escalated, 0, 'second run: nothing left to escalate');
      assert.deepEqual((await auditActions(r.requestId)).filter((x) => x === 'REQUEST_ESCALATED'), ['REQUEST_ESCALATED']);
    });

    await t.test('at the top level the timer stops instead of looping', async () => {
      const r = await raise('student', a.student, 'Leave');
      await sql("UPDATE requests SET escalate_after = NOW() - interval '1 hour' WHERE request_id = $1", [r.requestId]);
      await requestService.runEscalations(); // → HOD
      await overdue(r.requestId);
      await requestService.runEscalations(); // → dean
      await overdue(r.requestId);
      await requestService.runEscalations(); // top: stop
      const d = (await as('student', a.student, 'GET', `/${r.requestId}`)).body.data;
      assert.equal(d.current.approverRole, 'dean');
      assert.equal(d.current.dueAt, null);
      assert.ok((await auditActions(r.requestId)).includes('REQUEST_ESCALATION_EXHAUSTED'));
    });

    await t.test('a second runner is refused while one holds the lock', async () => {
      const r = await raise('student', a.student, 'Leave');
      await overdue(r.requestId);
      const other = new Client({
        database: DB, host: process.env.PG_HOST, user: process.env.PG_USER, password: process.env.PG_PASSWORD,
      });
      await other.connect();
      try {
        await other.query("SELECT pg_advisory_lock(hashtext('svce_erp_request_escalation'))");
        const res = await requestService.runEscalations();
        assert.equal(res.locked, true);
        assert.equal(res.escalated, 0);
        const still = (await as('student', a.student, 'GET', `/${r.requestId}`)).body.data;
        assert.equal(still.current.level, 1);
      } finally {
        await other.query("SELECT pg_advisory_unlock(hashtext('svce_erp_request_escalation'))");
        await other.end();
      }
    });

    await t.test('escalate now: requester only, and only 24 hours after reaching the level', async () => {
      const r = await raise('student', a.student, 'Leave');
      const early = await as('student', a.student, 'POST', `/${r.requestId}/escalate`);
      assert.equal(early.status, 409);
      assert.equal(early.body.data, undefined);
      await sql("UPDATE request_approvals SET created_at = NOW() - interval '25 hours' WHERE request_id = $1", [r.requestId]);
      const before = (await as('student', a.student, 'GET', `/${r.requestId}`)).body.data;
      assert.equal(before.actions.canEscalate, true);
      assert.equal((await as('faculty', a.classTeacher, 'POST', `/${r.requestId}/escalate`)).status, 403);
      const ok = await as('student', a.student, 'POST', `/${r.requestId}/escalate`);
      assert.equal(ok.status, 200, ok.text);
      assert.equal(ok.body.data.current.approverRole, 'hod');
      assert.equal(await notified(r.requestId, a.classTeacher.userId), 2);
      assert.equal(await notified(r.requestId, a.hod.userId), 1);
    });
  });
});

test('who decides: request_decision_rules (z_032)', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const { a, as, raise, typeId } = await setup(http, sql);
    const approve = (portal, acct, id) => as(portal, acct, 'POST', `/${id}/decision`, { decision: 'approve' })
      .then((r) => { assert.equal(r.status, 200, r.text); return r.body.data; });

    await t.test('leave up to 2 days: the class teacher decides', async () => {
      const r = await raise('student', a.student, 'Leave', { fromDate: '2026-09-01', toDate: '2026-09-02' });
      assert.deepEqual(r.decidesAt, { level: 1, approverRole: 'class_teacher' });
      assert.equal((await approve('faculty', a.classTeacher, r.requestId)).status, 'approved');
    });

    await t.test('longer leave: class teacher recommends, the HOD decides', async () => {
      const r = await raise('student', a.student, 'Leave', { fromDate: '2026-09-01', toDate: '2026-09-03' });
      assert.deepEqual(r.decidesAt, { level: 2, approverRole: 'hod' });
      const rec = await approve('faculty', a.classTeacher, r.requestId);
      assert.equal(rec.status, 'under_review');
      assert.equal(rec.current.approverRole, 'hod');
      assert.equal((await approve('hod', a.hod, r.requestId)).status, 'approved');
    });

    await t.test('leave needs dates; toDate needs fromDate', async () => {
      const noDates = await as('student', a.student, 'POST', '', { requestTypeId: await typeId('Leave'), subject: 'Leave' });
      assert.equal(noDates.status, 400);
      const onlyTo = await as('student', a.student, 'POST', '', {
        requestTypeId: await typeId('Bonafide'), subject: 'Bonafide', toDate: '2026-09-01',
      });
      assert.equal(onlyTo.status, 400);
    });

    await t.test('defaults: condonation and academic requests → dean; section change → HOD; branch change / TC → principal; NOC → HOD; others → first level', async () => {
      const expect = {
        'Attendance Condonation': [3, 'dean'], 'Re-test': [3, 'dean'], 'Subject Change': [3, 'dean'],
        'Section Change': [2, 'hod'], 'Branch Change': [4, 'principal'],
        'Transfer Certificate': [3, 'principal'], NOC: [2, 'hod'],
        'Fee Waiver': [3, 'principal'], Scholarship: [3, 'principal'], Bonafide: [1, 'class_teacher'],
      };
      for (const [name, [level, role]] of Object.entries(expect)) {
        const r = await raise('student', a.student, name);
        assert.deepEqual(r.decidesAt, { level, approverRole: role }, name);
      }
      // Faculty leave has no faculty rule: first level (HOD) decides.
      const fl = await raise('faculty', a.teacher, 'Leave', { fromDate: '2026-09-01', toDate: '2026-09-05' });
      assert.deepEqual(fl.decidesAt, { level: 1, approverRole: 'hod' });
    });

    await t.test('TC end to end: class teacher and HOD recommend, the principal decides', async () => {
      const r = await raise('student', a.student, 'Transfer Certificate');
      assert.equal((await approve('faculty', a.classTeacher, r.requestId)).current.approverRole, 'hod');
      assert.equal((await approve('hod', a.hod, r.requestId)).current.approverRole, 'principal');
      assert.equal((await approve('principal', a.principal, r.requestId)).status, 'approved');
    });

    await t.test('branch change: own chain — class teacher, HOD and dean recommend, the principal decides', async () => {
      const r = await raise('student', a.student, 'Branch Change');
      assert.equal((await approve('faculty', a.classTeacher, r.requestId)).current.approverRole, 'hod');
      assert.equal((await as('principal', a.principal, 'GET', `/${r.requestId}`)).status, 404, 'principal: not reached yet');
      assert.equal((await approve('hod', a.hod, r.requestId)).current.approverRole, 'dean');
      const rec = await approve('dean', a.dean, r.requestId);
      assert.equal(rec.status, 'under_review', 'dean only recommends');
      assert.equal(rec.current.approverRole, 'principal');
      const done = await approve('principal', a.principal, r.requestId);
      assert.equal(done.status, 'approved');
      assert.deepEqual(done.timeline.map((x) => x.role), ['class_teacher', 'hod', 'dean', 'principal']);
      // Other academic requests keep the category chain (no principal).
      const leave = await raise('student', a.student, 'Re-test');
      assert.deepEqual(leave.decidesAt, { level: 3, approverRole: 'dean' });
    });

    await t.test('the old Transfer type is no longer offered', async () => {
      const names = (await as('student', a.student, 'GET', '/types')).body.data.map((x) => x.name);
      assert.ok(!names.includes('Transfer'));
      assert.ok(names.includes('Section Change') && names.includes('Branch Change'));
    });

    await t.test('types list the rules for the requester', async () => {
      const types = (await as('student', a.student, 'GET', '/types')).body.data;
      const leave = types.find((x) => x.name === 'Leave');
      assert.equal(leave.requiresDates, true);
      assert.deepEqual(leave.decisionRules, [{ maxDays: 2, decidedBy: 'class_teacher' }, { maxDays: null, decidedBy: 'hod' }]);
      const fac = (await as('faculty', a.teacher, 'GET', '/types')).body.data.find((x) => x.name === 'Leave');
      assert.deepEqual(fac.decisionRules, [], 'student-only rules are not shown to faculty');
    });

    await t.test('rules are data: an edit applies to new requests, not to ones in flight', async () => {
      const before = await raise('student', a.student, 'Leave', { fromDate: '2026-09-01', toDate: '2026-09-04' });
      await sql(`UPDATE request_decision_rules SET max_days = 5
                  WHERE request_type_id = $1 AND requester_kind = 'student' AND max_days = 2`, [await typeId('Leave')]);
      const after = await raise('student', a.student, 'Leave', { fromDate: '2026-09-01', toDate: '2026-09-04' });
      assert.deepEqual(after.decidesAt, { level: 1, approverRole: 'class_teacher' });
      assert.equal((await approve('faculty', a.classTeacher, after.requestId)).status, 'approved');
      assert.equal((await approve('faculty', a.classTeacher, before.requestId)).status, 'under_review', 'in flight: still HOD');
    });

    await t.test('a decision role missing from the chain means the top of the chain', async () => {
      await sql(`INSERT INTO request_decision_rules (request_type_id, requester_kind, decision_role)
                 VALUES ($1, 'faculty', 'class_teacher')`, [await typeId('Duty Leave')]);
      const r = await raise('faculty', a.teacher, 'Duty Leave');
      assert.deepEqual(r.decidesAt, { level: 2, approverRole: 'dean' });
    });

    await t.test('re-running z_032 keeps admin edits (no re-seeding)', async () => {
      const fs = require('fs');
      const path = require('path');
      const noc = await typeId('NOC');
      await sql('DELETE FROM request_decision_rules WHERE request_type_id = $1', [noc]);
      await sql(`UPDATE request_decision_rules SET decision_role = 'principal' WHERE request_type_id = $1`, [await typeId('Re-test')]);
      await sql(fs.readFileSync(path.join(__dirname, '../../../database/migrations/z_032_request_decision_rules.sql'), 'utf8'));
      assert.equal(Number((await sql('SELECT count(*) FROM request_decision_rules WHERE request_type_id = $1', [noc])).rows[0].count), 0);
      const role = (await sql('SELECT decision_role FROM request_decision_rules WHERE request_type_id = $1', [await typeId('Re-test')])).rows[0].decision_role;
      assert.equal(role, 'principal');
      await assert.rejects(sql(`INSERT INTO request_decision_rules (request_type_id, decision_role) VALUES ($1, 'md')`, [noc]),
        /chk_decision_rule_role/);
    });
  });
});
