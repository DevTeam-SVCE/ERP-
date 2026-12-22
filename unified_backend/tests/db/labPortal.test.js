/**
 * Phase 3 step 8 — lab technician portal (docs/api/lab.md).
 *
 * Assigned labs only (active, unexpired assignment; otherwise 404);
 * equipment and maintenance; issues routed to the in-charge, or the HOD when
 * the lab has none; stock and consumable requests (in-charge decides;
 * technician cancels / fulfils); read-only bookings; staff requests start at
 * the lab in-charge.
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

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

test('lab portal', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const one = async (text, params) => (await sql(text, params)).rows[0];
    const lab1 = Number(a.lab.labId);
    // Lab 2: same department, assigned to the technician, no faculty in-charge.
    const lab2 = Number((await one(`INSERT INTO laboratories (lab_name, lab_code, department_id) VALUES ('JT Lab 2', 'JTL2', $1) RETURNING lab_id`,
      [a.section.departmentId])).lab_id);
    await sql('INSERT INTO lab_staff_assignments (lab_id, staff_id, is_active) VALUES ($1, $2, TRUE)', [lab2, a.lab.staffId]);
    // Lab 3: not assigned to the technician.
    const lab3 = Number((await one(`INSERT INTO laboratories (lab_name, lab_code, department_id, faculty_incharge_id) VALUES ('JU Lab', 'JUL1', $1, $2) RETURNING lab_id`,
      [a.otherSection.departmentId, a.teacher.facultyId])).lab_id);
    // Lab 3 has its own technician.
    const tech2 = (await one(`INSERT INTO non_teaching_staff (employee_id, name, email, designation, status)
                              VALUES ('JU-NT1', 'JU Tech', 'ju.tech@test.invalid', 'Lab Technician', 'ACTIVE') RETURNING staff_id`)).staff_id;
    await sql('INSERT INTO lab_staff_assignments (lab_id, staff_id, is_active) VALUES ($1, $2, TRUE)', [lab3, tech2]);
    const tech2User = (await one(`INSERT INTO users (username, email, password_hash, staff_id, status)
                                  VALUES ('ju_lab', 'ju.lab@test.invalid', 'x', $1, 'active') RETURNING user_id`, [tech2])).user_id;
    const otherReq = Number((await one(`INSERT INTO lab_consumable_requests (lab_id, item_name, quantity, requested_by_user_id)
                                        VALUES ($1, 'Solder', 1, $2) RETURNING request_id`, [lab3, tech2User])).request_id);
    const otherEq = Number((await one(`INSERT INTO lab_equipment (lab_id, name) VALUES ($1, 'JU scope') RETURNING equipment_id`, [lab3])).equipment_id);

    const tok = await login(http, sql, 'lab', a.lab.login, a.PASSWORD);
    const as = (method, path, body, token = tok) => http(method, `/lab${path}`, { token, body });
    const audits = async (action) => Number((await one('SELECT COUNT(*) AS n FROM audit_logs WHERE action = $1', [action])).n);
    const notes = async (userId) => Number((await one('SELECT COUNT(*) AS n FROM notifications WHERE user_id = $1', [userId])).n);

    await t.test('access: lab-portal sessions only; assigned labs only', async () => {
      assert.equal((await http('GET', '/lab/dashboard', {})).status, 401);
      for (const [portal, acct] of [['faculty', a.teacher], ['hod', a.hod], ['student', a.student], ['admin', a.admin]]) {
        const o = await login(http, sql, portal, acct.login, a.PASSWORD);
        assert.equal((await http('GET', '/lab/dashboard', { token: o })).status, 403, portal);
      }
      // The technician's own account on another portal (dean) is not a lab session.
      await sql("UPDATE user_roles SET is_active = FALSE WHERE role_id = (SELECT role_id FROM roles WHERE role_name = 'dean')");
      await sql("SELECT fn_set_user_role($1, 'dean', NULL, NULL, NULL, TRUE)", [a.lab.userId]);
      const dean = await login(http, sql, 'dean', a.lab.login, a.PASSWORD);
      assert.equal((await http('GET', '/lab/dashboard', { token: dean })).status, 403, 'dean session');
      await sql("SELECT fn_set_user_role($1, 'dean', NULL, NULL, NULL, FALSE)", [a.lab.userId]);
      const d = (await as('GET', '/dashboard')).body.data;
      assert.equal(d.technician.name, 'JT Tech');
      assert.deepEqual(d.labs.map((l) => l.labId).sort(), [lab1, lab2].sort());
      assert.equal(d.labs.find((l) => l.labId === lab1).inCharge, 'JT-T1');
      for (const p of ['', '/equipment', '/issues', '/consumables', '/bookings']) {
        assert.equal((await as('GET', `/labs/${lab3}${p}`)).status, 404, `lab3${p}`);
      }
      assert.equal((await as('POST', `/labs/${lab3}/issues`, { title: 'Not mine', description: 'Other lab', severity: 'low' })).status, 404);
    });

    let eq;
    await t.test('equipment and maintenance', async () => {
      let r = await as('POST', `/labs/${lab1}/equipment`, { name: 'UPS 2', category: 'Power', assetTag: 'JT-UPS-2', quantity: 1 });
      assert.equal(r.status, 201, r.text);
      eq = r.body.data.equipmentId;
      assert.equal(r.body.data.status, 'working');
      r = await as('PUT', `/labs/${lab1}/equipment/${eq}`, { status: 'under_repair', notes: 'Battery weak' });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'under_repair');
      assert.equal((await as('PUT', `/labs/${lab1}/equipment/${otherEq}`, { status: 'condemned' })).status, 404, 'equipment of another lab');
      assert.equal((await as('PUT', `/labs/${lab3}/equipment/${otherEq}`, { status: 'condemned' })).status, 404);
      assert.equal((await as('PUT', `/labs/${lab1}/equipment/${eq}`, { status: 'broken' })).status, 400);

      const due = new Date(Date.now() + 5 * 864e5).toLocaleDateString('en-CA');
      r = await as('POST', `/labs/${lab1}/equipment/${eq}/maintenance`, {
        maintenanceType: 'corrective', vendor: 'PowerCo', cost: 2500, notes: 'Battery replaced', nextDueOn: due, equipmentStatus: 'working',
      });
      assert.equal(r.status, 201, r.text);
      // DATE columns are serialised as local midnight in UTC (see report): compare the local date.
      const next = (await as('GET', `/labs/${lab1}/equipment?status=working`)).body.data.find((e) => e.equipmentId === eq).nextDueOn;
      assert.equal(new Date(next).toLocaleDateString('en-CA'), due);
      const logs = (await as('GET', `/labs/${lab1}/equipment/${eq}/maintenance`)).body.data;
      assert.equal(logs[0].performedBy, 'JT Tech');
      assert.equal((await as('POST', `/labs/${lab1}/equipment/${eq}/maintenance`, { maintenanceType: 'inspection', performedOn: '2999-01-01' })).status, 400);
      const d = (await as('GET', '/dashboard')).body.data.labs.find((l) => l.labId === lab1);
      assert.equal(d.maintenanceDue[0].equipment, 'UPS 2');
      assert.equal(d.equipment.working, 1);
      await sql("UPDATE lab_equipment SET status = 'condemned' WHERE equipment_id = $1", [otherEq]);
      assert.ok(await audits('LAB_MAINTENANCE_LOGGED') >= 1);
    });

    await t.test('condemned equipment is final', async () => {
      const r = await as('PUT', `/labs/${lab1}/equipment/${eq}`, { status: 'condemned' });
      assert.equal(r.status, 200);
      assert.equal((await as('PUT', `/labs/${lab1}/equipment/${eq}`, { status: 'working' })).status, 409);
      assert.equal((await as('POST', `/labs/${lab1}/equipment/${eq}/maintenance`, { maintenanceType: 'inspection' })).status, 409);
    });

    await t.test('issues: to the in-charge, or straight to the HOD without one', async () => {
      const before = await notes(a.teacher.userId);
      let r = await as('POST', `/labs/${lab1}/issues`, { title: 'PC 4 not booting', description: 'No display', severity: 'medium' });
      assert.equal(r.status, 201, r.text);
      assert.equal(r.body.data.status, 'open');
      assert.equal(r.body.data.assignedTo, 'JT-T1');
      assert.equal(await notes(a.teacher.userId), before + 1, 'in-charge notified');
      // The in-charge sees it in the faculty portal.
      const t1 = await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD);
      const fl = (await http('GET', '/faculty-portal/labs', { token: t1 })).body.data.find((l) => l.labId === lab1);
      assert.equal(fl.openIssues[0].title, 'PC 4 not booting');

      const hodBefore = await notes(a.hod.userId);
      r = await as('POST', `/labs/${lab2}/issues`, { title: 'AC leaking', description: 'Water on the floor', severity: 'high' });
      assert.equal(r.status, 201, r.text);
      assert.equal(r.body.data.status, 'escalated');
      assert.equal(r.body.data.escalatedTo, 'JT HOD');
      assert.equal(await notes(a.hod.userId), hodBefore + 1, 'HOD notified');
      assert.equal((await as('POST', `/labs/${lab1}/issues`, { title: 'Wrong lab', description: 'Equipment elsewhere', severity: 'low', equipmentId: otherEq })).status, 404);
      const list = (await as('GET', `/labs/${lab1}/issues`)).body.data;
      assert.deepEqual(list.map((i) => i.title), ['PC 4 not booting']);
    });

    await t.test('stock and consumable requests', async () => {
      let r = await as('PUT', `/labs/${lab1}/consumables`, { items: [{ name: 'Ethernet cable', unit: 'nos', quantityInStock: 3, reorderLevel: 10 }] });
      assert.equal(r.status, 200, r.text);
      const cable = r.body.data[0];
      assert.equal(cable.low, true);
      r = await as('PUT', `/labs/${lab1}/consumables`, { items: [{ consumableId: cable.consumableId, quantityInStock: 4 }] });
      assert.equal(r.body.data[0].inStock, 4);
      assert.equal((await as('PUT', `/labs/${lab1}/consumables`, { items: [{ quantityInStock: 4 }] })).status, 400);
      assert.equal((await as('PUT', `/labs/${lab1}/consumables`, { items: [{ consumableId: cable.consumableId, quantityInStock: -1 }] })).status, 400);

      r = await as('POST', `/labs/${lab1}/consumable-requests`, { consumableId: cable.consumableId, quantity: 20, justification: 'Re-cabling' });
      assert.equal(r.status, 201, r.text);
      const req = r.body.data.requestId;
      assert.equal(r.body.data.item, 'Ethernet cable');
      assert.equal((await as('POST', `/labs/${lab2}/consumable-requests`, { itemName: 'Mops', quantity: 2 })).status, 409, 'no in-charge');
      assert.equal((await as('POST', `/labs/${lab1}/consumable-requests/${req}/fulfil`)).status, 409, 'not approved yet');

      const t1 = await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD);
      assert.equal((await http('POST', `/faculty-portal/labs/consumable-requests/${req}/decision`, { token: t1, body: { decision: 'approve' } })).status, 200);
      r = await as('POST', `/labs/${lab1}/consumable-requests/${req}/fulfil`);
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'fulfilled');
      const stock = (await as('GET', `/labs/${lab1}/consumables`)).body.data;
      assert.equal(stock.stock[0].inStock, 24);
      assert.equal(stock.stock[0].low, false);

      r = await as('POST', `/labs/${lab1}/consumable-requests`, { itemName: 'Thermal paste', quantity: 1 });
      assert.equal((await as('POST', `/labs/${lab1}/consumable-requests/${r.body.data.requestId}/cancel`)).body.data.status, 'cancelled');
      assert.equal((await as('POST', `/labs/${lab3}/consumable-requests/${req}/cancel`)).status, 404);
      assert.equal((await as('POST', `/labs/${lab1}/consumable-requests/${otherReq}/cancel`)).status, 404, 'request of another lab');
      assert.ok(await audits('LAB_STOCK_UPDATED') >= 2);
    });

    await t.test('bookings are read-only and per lab', async () => {
      await sql(`INSERT INTO lab_bookings (lab_id, booking_date, start_time, end_time, faculty_id, class_id, status)
                 VALUES ($1, $2, '09:00', '11:00', $3, $4, 'confirmed')`, [lab1, today(), a.teacher.facultyId, a.section.classId]);
      const r = (await as('GET', `/labs/${lab1}/bookings`)).body.data;
      assert.deepEqual(r.bookings.map((b) => [b.start, b.end, b.class, b.faculty]), [['09:00', '11:00', 'TJT 3JTA — TJT301', 'JT-T1']]);
      assert.equal((await as('GET', `/labs/${lab1}`)).body.data.todayBookings.length, 1);
      assert.equal((await as('POST', `/labs/${lab1}/bookings`, {})).status, 404, 'no write route');
    });

    await t.test('staff request starts at the lab in-charge', async () => {
      const type = (await one(`SELECT request_type_id FROM request_types WHERE is_active AND category = 'administrative'
                                 AND applies_to IN ('staff', 'any') AND NOT requires_dates ORDER BY request_type_id LIMIT 1`));
      const r = await http('POST', '/requests', { token: tok, body: { requestTypeId: Number(type.request_type_id), subject: 'New mouse set', labId: lab1 } });
      assert.equal(r.status, 201, r.text);
      assert.equal(r.body.data.current.approverRole, 'faculty');
      const t1 = await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD);
      const inbox = (await http('GET', '/requests/inbox', { token: t1 })).body.data;
      assert.ok(inbox.some((x) => x.requestId === r.body.data.requestId), 'in-charge inbox');
    });

    await t.test('an ended assignment removes the lab at once', async () => {
      await sql(`UPDATE lab_staff_assignments SET end_date = CURRENT_DATE - 1, start_date = CURRENT_DATE - 30
                  WHERE lab_id = $1 AND staff_id = $2`, [lab2, a.lab.staffId]);
      assert.equal((await as('GET', `/labs/${lab2}`)).status, 404);
      assert.deepEqual((await as('GET', '/dashboard')).body.data.labs.map((l) => l.labId), [lab1]);
      await sql('UPDATE lab_staff_assignments SET is_active = FALSE WHERE staff_id = $1', [a.lab.staffId]);
      assert.equal((await as('GET', '/dashboard')).status, 401, 'no lab left: the lab portal closes');
    });
  });
});
