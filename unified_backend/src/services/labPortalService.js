/**
 * Lab technician portal (Phase 3 step 8; docs/api/lab.md).
 *
 * The technician comes from the session (users.staff_id). Every lab, piece
 * of equipment, issue, consumable and request is checked against the labs
 * they are actively assigned to; anything else is 404. The technician
 * reports; the lab's faculty in-charge decides (faculty portal) and can
 * escalate to the HOD. Issues for a lab without an in-charge go straight to
 * the HOD, or to the principal when the department has no HOD (database
 * trigger, z_037); with neither they stay open for the lab and admins.
 */

const { withTransaction } = require('../config/db');
const config = require('../config');
const { ApiError } = require('../utils/response');
const repo = require('../repositories/labPortalRepository');
const facultyRepo = require('../repositories/facultyPortalRepository');

const TZ = (config.college && config.college.timezone) || 'Asia/Kolkata';
const notFound = (what) => new ApiError(404, what, null, 'NOT_FOUND');
const conflict = (message, code = 'WORKFLOW_STEP_NOT_ALLOWED') => new ApiError(409, message, null, code);
const num = (v) => (v == null ? null : Number(v));
const tx = (principal, fn) => withTransaction(fn, { actorUserId: principal.userId });
const audit = (db, principal, action, module, id, details) => facultyRepo.audit(db, principal.userId, action, module, id, details);
const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

function me(principal) {
  if (!principal.staff || !principal.staff.staffId) {
    throw new ApiError(403, 'Only lab technicians can use the lab portal.', null, 'FORBIDDEN');
  }
  return { staffId: Number(principal.staff.staffId), userId: Number(principal.userId) };
}

async function lab(principal, labId) {
  const l = await repo.myLab(me(principal).staffId, labId);
  if (!l) throw notFound('Lab not found.');
  return l;
}

const labHead = (l) => ({
  labId: Number(l.lab_id), labCode: l.lab_code, name: l.lab_name, department: l.department_code,
  location: l.location, inCharge: l.incharge,
});

const bookingItem = (b) => ({
  bookingId: Number(b.booking_id), start: b.start_time, end: b.end_time, status: b.status,
  class: b.section ? `${b.section} — ${b.subject_code}` : null, faculty: b.faculty, purpose: b.purpose,
});

const equipmentItem = (e) => ({
  equipmentId: Number(e.equipment_id), name: e.name, category: e.category, assetTag: e.asset_tag,
  makeModel: e.make_model, serialNumber: e.serial_number, quantity: e.quantity, purchaseDate: e.purchase_date,
  cost: e.cost, status: e.status, notes: e.notes, lastMaintainedOn: e.last_maintained_on ?? null, nextDueOn: e.next_due_on ?? null,
});

const issueItem = (i) => ({
  issueId: Number(i.issue_id), title: i.title, description: i.description, severity: i.severity, status: i.status,
  equipment: i.equipment, equipmentId: num(i.equipment_id), assignedTo: i.assigned_to, escalatedTo: i.escalated_to,
  escalationReason: i.escalation_reason, reportedBy: i.reported_by, createdAt: i.created_at, resolvedAt: i.resolved_at,
  resolutionNotes: i.resolution_notes,
});

const consumableItem = (c) => ({
  consumableId: Number(c.consumable_id), item: c.name, unit: c.unit, inStock: num(c.quantity_in_stock),
  reorderLevel: num(c.reorder_level), low: c.low,
});

const requestItem = (r) => ({
  requestId: Number(r.request_id), consumableId: num(r.consumable_id), item: r.item_name, quantity: num(r.quantity),
  justification: r.justification, status: r.status, remarks: r.remarks, decidedBy: r.decided_by ?? null,
  decidedAt: r.decided_at ?? null, createdAt: r.created_at,
});

// ── dashboard, lab ──────────────────────────────────────────────────────────

async function dashboard(principal) {
  const { staffId } = me(principal);
  const [tech, labs] = await Promise.all([repo.technician(staffId), repo.myLabs(staffId)]);
  const today = todayIso();
  let pending = 0;
  const cards = [];
  for (const l of labs) {
    const [counts, open, stock, due, book, reqs] = await Promise.all([
      repo.equipmentStatusCounts(l.lab_id), repo.issues(l.lab_id, true), repo.consumables(l.lab_id),
      repo.maintenanceDue(l.lab_id), repo.bookings(l.lab_id, today), repo.consumableRequests(l.lab_id),
    ]);
    const c = Object.fromEntries(counts.map((r) => [r.status, r.n]));
    pending += reqs.filter((r) => r.status === 'pending').length;
    cards.push({
      ...labHead(l),
      equipment: { working: c.working || 0, underRepair: c.under_repair || 0, outOfOrder: c.out_of_order || 0, condemned: c.condemned || 0 },
      openIssues: open.map((i) => ({ issueId: Number(i.issue_id), title: i.title, severity: i.severity, status: i.status,
        assignedTo: i.escalated_to && i.status === 'escalated' ? i.escalated_to : i.assigned_to, createdAt: i.created_at })),
      lowStock: stock.filter((s) => s.low).map((s) => ({ item: s.name, inStock: num(s.quantity_in_stock), reorderLevel: num(s.reorder_level), unit: s.unit })),
      maintenanceDue: due.map((d) => ({ equipmentId: Number(d.equipment_id), equipment: d.name, dueOn: d.next_due_on })),
      todayBookings: book.map(bookingItem),
    });
  }
  return {
    technician: tech ? { name: tech.name, employeeId: tech.employee_id } : null,
    labs: cards,
    pendingConsumableRequests: pending,
  };
}

async function labDetail(principal, labId) {
  const l = await lab(principal, labId);
  const [counts, book] = await Promise.all([repo.equipmentStatusCounts(l.lab_id), repo.bookings(l.lab_id, todayIso())]);
  return {
    ...labHead(l), capacity: l.capacity, equipmentNotes: l.equipment_notes,
    equipment: Object.fromEntries(counts.map((r) => [r.status, { items: r.n, units: r.units }])),
    todayBookings: book.map(bookingItem),
  };
}

// ── equipment and maintenance ───────────────────────────────────────────────

async function listEquipment(principal, labId, q) {
  const l = await lab(principal, labId);
  return (await repo.equipment(l.lab_id, q.status)).map(equipmentItem);
}

async function addEquipment(principal, labId, body) {
  const l = await lab(principal, labId);
  const row = await tx(principal, async (db) => {
    const e = await repo.createEquipment(db, l.lab_id, body);
    await audit(db, principal, 'LAB_EQUIPMENT_CREATED', 'lab_equipment', e.equipment_id, { labId: Number(l.lab_id), name: e.name, status: e.status });
    return e;
  });
  return equipmentItem(row);
}

async function updateEquipment(principal, labId, equipmentId, body) {
  const l = await lab(principal, labId);
  const row = await tx(principal, async (db) => {
    const e = await repo.equipmentForUpdate(db, l.lab_id, equipmentId);
    if (!e) throw notFound('Equipment not found.');
    if (e.status === 'condemned') throw conflict('Condemned equipment cannot be changed.');
    const u = await repo.updateEquipment(db, e.equipment_id, body);
    await audit(db, principal, 'LAB_EQUIPMENT_UPDATED', 'lab_equipment', e.equipment_id, {
      changed: Object.keys(body), fromStatus: e.status, toStatus: u.status,
    });
    return u;
  });
  return equipmentItem(row);
}

async function listMaintenance(principal, labId, equipmentId) {
  const l = await lab(principal, labId);
  const items = await repo.equipment(l.lab_id);
  if (!items.some((e) => Number(e.equipment_id) === Number(equipmentId))) throw notFound('Equipment not found.');
  return (await repo.maintenanceLogs(equipmentId)).map((m) => ({
    logId: Number(m.log_id), type: m.maintenance_type, performedOn: m.performed_on, performedBy: m.performed_by,
    vendor: m.vendor, cost: m.cost, notes: m.notes, nextDueOn: m.next_due_on, issueId: num(m.issue_id),
  }));
}

/** A maintenance log; optionally sets the equipment's status (e.g. back to working). */
async function addMaintenance(principal, labId, equipmentId, body) {
  const l = await lab(principal, labId);
  if (body.issueId != null && !(await repo.issueInLab(l.lab_id, body.issueId))) throw notFound('Issue not found.');
  if (body.performedOn && body.performedOn > todayIso()) {
    throw new ApiError(400, 'performedOn cannot be in the future.', null, 'VALIDATION_FAILED');
  }
  const row = await tx(principal, async (db) => {
    const e = await repo.equipmentForUpdate(db, l.lab_id, equipmentId);
    if (!e) throw notFound('Equipment not found.');
    if (e.status === 'condemned') throw conflict('Condemned equipment cannot be maintained.');
    const m = await repo.createMaintenance(db, e.equipment_id, principal.userId, body);
    if (body.equipmentStatus && body.equipmentStatus !== e.status) {
      await repo.updateEquipment(db, e.equipment_id, { status: body.equipmentStatus });
    }
    await audit(db, principal, 'LAB_MAINTENANCE_LOGGED', 'lab_maintenance_logs', m.log_id, {
      equipmentId: Number(e.equipment_id), type: m.maintenance_type, equipmentStatus: body.equipmentStatus || e.status,
    });
    return m;
  });
  return { logId: Number(row.log_id), type: row.maintenance_type, performedOn: row.performed_on, nextDueOn: row.next_due_on };
}

// ── issues ──────────────────────────────────────────────────────────────────

async function listIssues(principal, labId, q) {
  const l = await lab(principal, labId);
  return (await repo.issues(l.lab_id, q.open !== false && q.open !== 'false')).map(issueItem);
}

async function reportIssue(principal, labId, body) {
  const l = await lab(principal, labId);
  const row = await tx(principal, async (db) => {
    if (body.equipmentId != null && !(await repo.equipmentForUpdate(db, l.lab_id, body.equipmentId))) {
      throw notFound('Equipment not found.');
    }
    const i = await repo.createIssue(db, l.lab_id, principal.userId, body);
    // The trigger assigned it to the in-charge, or escalated it (HOD, else principal) when there is none.
    const to = i.status === 'escalated' ? i.escalated_to_user_id : l.incharge_user_id;
    const unassigned = to == null;
    await facultyRepo.notify(db, to, `Lab issue (${body.severity}): ${body.title}`,
      `${l.lab_code || l.lab_name}: ${body.description}`);
    if (unassigned) {
      // No in-charge, HOD or principal to take it: the admin office sees it (GET /admin/lab-issues/unassigned).
      for (const adminId of await repo.adminUserIds(db)) {
        await facultyRepo.notify(db, adminId, `Lab issue with nobody to handle it: ${body.title}`,
          `${l.lab_code || l.lab_name}: no lab in-charge, HOD or principal. Appoint one, then route the issue from the admin portal.`);
      }
    }
    await audit(db, principal, 'LAB_ISSUE_REPORTED', 'lab_issue_reports', i.issue_id,
      { labId: Number(l.lab_id), severity: body.severity, status: i.status, unassigned });
    return i;
  });
  const [item] = (await repo.issues(l.lab_id, false)).filter((x) => Number(x.issue_id) === Number(row.issue_id));
  return issueItem(item);
}

// ── consumables ─────────────────────────────────────────────────────────────

async function listConsumables(principal, labId) {
  const l = await lab(principal, labId);
  const [stock, requests] = await Promise.all([repo.consumables(l.lab_id), repo.consumableRequests(l.lab_id)]);
  return { stock: stock.map(consumableItem), requests: requests.map(requestItem) };
}

/** Stock count: existing items by consumableId, new ones by name. */
async function updateStock(principal, labId, { items }) {
  const l = await lab(principal, labId);
  await tx(principal, async (db) => {
    const changes = [];
    for (const it of items) {
      if (it.consumableId != null) {
        const c = await repo.consumableForUpdate(db, l.lab_id, it.consumableId);
        if (!c) throw notFound(`Consumable ${it.consumableId} not found.`);
        await repo.updateConsumable(db, c.consumable_id, it);
        changes.push({ consumableId: Number(c.consumable_id), item: c.name, from: num(c.quantity_in_stock), to: it.quantityInStock });
      } else {
        const c = await repo.upsertConsumable(db, l.lab_id, it);
        changes.push({ consumableId: Number(c.consumable_id), item: c.name, to: it.quantityInStock });
      }
    }
    await audit(db, principal, 'LAB_STOCK_UPDATED', 'lab_consumables', l.lab_id, { changes });
  });
  return (await repo.consumables(l.lab_id)).map(consumableItem);
}

async function requestConsumable(principal, labId, body) {
  const l = await lab(principal, labId);
  if (!l.incharge_user_id) {
    throw conflict('This lab has no faculty in-charge to decide; ask the HOD to appoint one.', 'NO_LAB_INCHARGE');
  }
  const row = await tx(principal, async (db) => {
    let itemName = body.itemName;
    if (body.consumableId != null) {
      const c = await repo.consumableForUpdate(db, l.lab_id, body.consumableId);
      if (!c) throw notFound('Consumable not found.');
      itemName = c.name;
    }
    const r = await repo.createConsumableRequest(db, l.lab_id, principal.userId, { ...body, itemName });
    await facultyRepo.notify(db, l.incharge_user_id, `Consumable request: ${itemName}`,
      `${l.lab_code || l.lab_name}: ${body.quantity} requested.${body.justification ? ` ${body.justification}` : ''}`);
    await audit(db, principal, 'CONSUMABLE_REQUESTED', 'lab_consumable_requests', r.request_id,
      { labId: Number(l.lab_id), item: itemName, quantity: body.quantity });
    return r;
  });
  return requestItem(row);
}

/** pending → cancelled (own lab); approved → fulfilled (adds the quantity to stock when it is a stock item). */
async function changeRequest(principal, labId, requestId, action) {
  const l = await lab(principal, labId);
  return tx(principal, async (db) => {
    const r = await repo.consumableRequestForUpdate(db, l.lab_id, requestId);
    if (!r) throw notFound('Request not found.');
    const from = action === 'cancel' ? 'pending' : 'approved';
    if (r.status !== from) throw conflict(`The request is ${r.status}; only a ${from} request can be ${action === 'cancel' ? 'cancelled' : 'fulfilled'}.`);
    const to = action === 'cancel' ? 'cancelled' : 'fulfilled';
    const u = await repo.setConsumableRequestStatus(db, r.request_id, to);
    if (to === 'fulfilled' && r.consumable_id) await repo.addStock(db, r.consumable_id, r.quantity);
    if (to === 'cancelled') {
      await facultyRepo.notify(db, l.incharge_user_id, `Consumable request: ${r.item_name}`, 'Cancelled by the lab technician.');
    }
    await audit(db, principal, to === 'cancelled' ? 'CONSUMABLE_REQUEST_CANCELLED' : 'CONSUMABLE_REQUEST_FULFILLED',
      'lab_consumable_requests', r.request_id, { quantity: num(r.quantity), stockUpdated: to === 'fulfilled' && !!r.consumable_id });
    return { requestId: Number(u.request_id), status: u.status };
  });
}

// ── bookings ────────────────────────────────────────────────────────────────

async function listBookings(principal, labId, q) {
  const l = await lab(principal, labId);
  const date = q.date || todayIso();
  return { date, bookings: (await repo.bookings(l.lab_id, date)).map(bookingItem) };
}

module.exports = {
  dashboard, labDetail, listEquipment, addEquipment, updateEquipment, listMaintenance, addMaintenance,
  listIssues, reportIssue, listConsumables, updateStock, requestConsumable, changeRequest, listBookings,
};
