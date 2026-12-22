/**
 * Lab technician portal SQL (Phase 3 step 8; docs/api/lab.md).
 *
 * Scope: labs with an active, unexpired lab_staff_assignments row for the
 * technician (the same rule the login gate counts). Issue routing (to the
 * in-charge, or the HOD when the lab has none) is done by trg_route_lab_issue.
 */

const { query } = require('../config/db');

const ASSIGNED = `EXISTS (SELECT 1 FROM lab_staff_assignments la
                           WHERE la.lab_id = l.lab_id AND la.staff_id = $1 AND la.is_active
                             AND (la.end_date IS NULL OR la.end_date >= CURRENT_DATE))`;

async function technician(staffId) {
  const { rows } = await query('SELECT staff_id, name, employee_id FROM non_teaching_staff WHERE staff_id = $1', [staffId]);
  return rows[0] || null;
}

const LAB_SELECT = `
  SELECT l.lab_id, l.lab_code, l.lab_name, l.location, l.capacity, l.equipment_notes, l.department_id,
         d.department_code, f.name AS incharge, fu.user_id AS incharge_user_id
    FROM laboratories l
    JOIN departments d ON d.department_id = l.department_id
    LEFT JOIN faculty f ON f.faculty_id = l.faculty_incharge_id
    LEFT JOIN users fu  ON fu.faculty_id = l.faculty_incharge_id AND fu.status = 'active'`;

async function myLabs(staffId) {
  const { rows } = await query(`${LAB_SELECT} WHERE l.is_active AND ${ASSIGNED} ORDER BY l.lab_code NULLS LAST, l.lab_name`, [staffId]);
  return rows;
}

/** The lab if the technician is assigned to it; null otherwise. */
async function myLab(staffId, labId) {
  const { rows } = await query(`${LAB_SELECT} WHERE l.is_active AND l.lab_id = $2 AND ${ASSIGNED}`, [staffId, labId]);
  return rows[0] || null;
}

// ── equipment ───────────────────────────────────────────────────────────────

async function equipment(labId, status) {
  const { rows } = await query(
    `SELECT e.*, m.next_due_on, m.performed_on AS last_maintained_on
       FROM lab_equipment e
       LEFT JOIN LATERAL (SELECT next_due_on, performed_on FROM lab_maintenance_logs
                           WHERE equipment_id = e.equipment_id ORDER BY performed_on DESC, log_id DESC LIMIT 1) m ON TRUE
      WHERE e.lab_id = $1 AND ($2::text IS NULL OR e.status = $2)
      ORDER BY e.name, e.equipment_id`,
    [labId, status || null],
  );
  return rows;
}

async function equipmentStatusCounts(labId) {
  const { rows } = await query(
    `SELECT status, COUNT(*)::int AS n, COALESCE(SUM(quantity), 0)::int AS units FROM lab_equipment WHERE lab_id = $1 GROUP BY status`,
    [labId],
  );
  return rows;
}

async function equipmentForUpdate(db, labId, equipmentId) {
  const { rows } = await db.query('SELECT * FROM lab_equipment WHERE equipment_id = $1 AND lab_id = $2 FOR UPDATE', [equipmentId, labId]);
  return rows[0] || null;
}

const EQUIPMENT_FIELDS = {
  name: 'name', category: 'category', assetTag: 'asset_tag', makeModel: 'make_model', serialNumber: 'serial_number',
  quantity: 'quantity', purchaseDate: 'purchase_date', cost: 'cost', status: 'status', notes: 'notes',
};

async function createEquipment(db, labId, e) {
  const { rows } = await db.query(
    `INSERT INTO lab_equipment (lab_id, name, category, asset_tag, make_model, serial_number, quantity, purchase_date, cost, status, notes)
     VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, 1), $8, $9, COALESCE($10, 'working'), $11) RETURNING *`,
    [labId, e.name, e.category ?? null, e.assetTag ?? null, e.makeModel ?? null, e.serialNumber ?? null,
      e.quantity ?? null, e.purchaseDate ?? null, e.cost ?? null, e.status ?? null, e.notes ?? null],
  );
  return rows[0];
}

/** Only the fields present in `e` change. */
async function updateEquipment(db, equipmentId, e) {
  const sets = [];
  const params = [equipmentId];
  for (const [k, col] of Object.entries(EQUIPMENT_FIELDS)) {
    if (Object.prototype.hasOwnProperty.call(e, k)) {
      params.push(e[k] ?? null);
      sets.push(`${col} = $${params.length}`);
    }
  }
  if (!sets.length) return null;
  const { rows } = await db.query(`UPDATE lab_equipment SET ${sets.join(', ')} WHERE equipment_id = $1 RETURNING *`, params);
  return rows[0];
}

async function maintenanceLogs(equipmentId) {
  const { rows } = await query(
    `SELECT m.*, COALESCE(st.name, f.name, u.username) AS performed_by
       FROM lab_maintenance_logs m
       LEFT JOIN users u ON u.user_id = m.performed_by_user_id
       LEFT JOIN non_teaching_staff st ON st.staff_id = u.staff_id
       LEFT JOIN faculty f ON f.faculty_id = u.faculty_id
      WHERE m.equipment_id = $1 ORDER BY m.performed_on DESC, m.log_id DESC`,
    [equipmentId],
  );
  return rows;
}

async function createMaintenance(db, equipmentId, userId, m) {
  const { rows } = await db.query(
    `INSERT INTO lab_maintenance_logs (equipment_id, issue_id, maintenance_type, performed_on, performed_by_user_id, vendor, cost, notes, next_due_on)
     VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5, $6, $7, $8, $9) RETURNING *`,
    [equipmentId, m.issueId ?? null, m.maintenanceType, m.performedOn ?? null, userId, m.vendor ?? null, m.cost ?? null,
      m.notes ?? null, m.nextDueOn ?? null],
  );
  return rows[0];
}

/** Equipment whose latest log says the next maintenance is due within `days`. */
async function maintenanceDue(labId, days = 14) {
  const { rows } = await query(
    `SELECT e.equipment_id, e.name, m.next_due_on
       FROM lab_equipment e
       JOIN LATERAL (SELECT next_due_on FROM lab_maintenance_logs
                      WHERE equipment_id = e.equipment_id ORDER BY performed_on DESC, log_id DESC LIMIT 1) m ON TRUE
      WHERE e.lab_id = $1 AND e.status <> 'condemned' AND m.next_due_on IS NOT NULL
        AND m.next_due_on <= CURRENT_DATE + $2::int
      ORDER BY m.next_due_on`,
    [labId, days],
  );
  return rows;
}

// ── issues ──────────────────────────────────────────────────────────────────

async function issues(labId, open) {
  const { rows } = await query(
    `SELECT i.issue_id, i.title, i.description, i.severity, i.status, i.created_at, i.updated_at, i.resolved_at,
            i.resolution_notes, i.escalated_at, i.escalation_reason, e.name AS equipment, i.equipment_id,
            f.name AS assigned_to, hf.name AS escalated_to, COALESCE(st.name, u.username) AS reported_by
       FROM lab_issue_reports i
       JOIN users u ON u.user_id = i.reported_by_user_id
       LEFT JOIN non_teaching_staff st ON st.staff_id = u.staff_id
       LEFT JOIN lab_equipment e ON e.equipment_id = i.equipment_id
       LEFT JOIN faculty f ON f.faculty_id = i.assigned_to_faculty_id
       LEFT JOIN users hu ON hu.user_id = i.escalated_to_user_id
       LEFT JOIN faculty hf ON hf.faculty_id = hu.faculty_id
      WHERE i.lab_id = $1 AND (NOT $2::boolean OR i.status NOT IN ('resolved', 'closed'))
      ORDER BY (i.status IN ('resolved', 'closed')),
               CASE i.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, i.created_at DESC`,
    [labId, !!open],
  );
  return rows;
}

async function createIssue(db, labId, userId, i) {
  const { rows } = await db.query(
    `INSERT INTO lab_issue_reports (lab_id, equipment_id, reported_by_user_id, title, description, severity)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING issue_id, status, assigned_to_faculty_id, escalated_to_user_id, created_at`,
    [labId, i.equipmentId ?? null, userId, i.title, i.description, i.severity],
  );
  return rows[0];
}

async function issueInLab(labId, issueId) {
  const { rows } = await query('SELECT issue_id, equipment_id FROM lab_issue_reports WHERE issue_id = $1 AND lab_id = $2', [issueId, labId]);
  return rows[0] || null;
}

// ── consumables ─────────────────────────────────────────────────────────────

async function consumables(labId) {
  const { rows } = await query(
    `SELECT consumable_id, name, unit, quantity_in_stock, reorder_level, updated_at,
            (reorder_level IS NOT NULL AND quantity_in_stock <= reorder_level) AS low
       FROM lab_consumables WHERE lab_id = $1 ORDER BY name`,
    [labId],
  );
  return rows;
}

async function consumableForUpdate(db, labId, consumableId) {
  const { rows } = await db.query('SELECT * FROM lab_consumables WHERE consumable_id = $1 AND lab_id = $2 FOR UPDATE', [consumableId, labId]);
  return rows[0] || null;
}

async function upsertConsumable(db, labId, c) {
  const { rows } = await db.query(
    `INSERT INTO lab_consumables (lab_id, name, unit, quantity_in_stock, reorder_level)
     VALUES ($1, $2, $3, $4, COALESCE($5, 0))
     ON CONFLICT (lab_id, name) DO UPDATE SET
       unit = COALESCE(EXCLUDED.unit, lab_consumables.unit),
       quantity_in_stock = EXCLUDED.quantity_in_stock,
       reorder_level = COALESCE($5, lab_consumables.reorder_level)
     RETURNING consumable_id, name, quantity_in_stock`,
    [labId, c.name, c.unit ?? null, c.quantityInStock, c.reorderLevel ?? null],
  );
  return rows[0];
}

async function updateConsumable(db, consumableId, c) {
  const { rows } = await db.query(
    `UPDATE lab_consumables SET
       unit = COALESCE($2, unit),
       quantity_in_stock = $3,
       reorder_level = COALESCE($4, reorder_level)
     WHERE consumable_id = $1 RETURNING consumable_id, name, quantity_in_stock`,
    [consumableId, c.unit ?? null, c.quantityInStock, c.reorderLevel ?? null],
  );
  return rows[0];
}

async function addStock(db, consumableId, quantity) {
  await db.query('UPDATE lab_consumables SET quantity_in_stock = quantity_in_stock + $2 WHERE consumable_id = $1', [consumableId, quantity]);
}

async function consumableRequests(labId) {
  const { rows } = await query(
    `SELECT r.request_id, r.consumable_id, r.item_name, r.quantity, r.justification, r.status, r.remarks,
            r.created_at, r.decided_at, COALESCE(df.name, du.username) AS decided_by
       FROM lab_consumable_requests r
       LEFT JOIN users du ON du.user_id = r.decided_by_user_id
       LEFT JOIN faculty df ON df.faculty_id = du.faculty_id
      WHERE r.lab_id = $1
      ORDER BY (r.status = 'pending') DESC, r.created_at DESC`,
    [labId],
  );
  return rows;
}

async function createConsumableRequest(db, labId, userId, r) {
  const { rows } = await db.query(
    `INSERT INTO lab_consumable_requests (lab_id, consumable_id, item_name, quantity, justification, requested_by_user_id, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending') RETURNING *`,
    [labId, r.consumableId ?? null, r.itemName, r.quantity, r.justification ?? null, userId],
  );
  return rows[0];
}

async function consumableRequestForUpdate(db, labId, requestId) {
  const { rows } = await db.query('SELECT * FROM lab_consumable_requests WHERE request_id = $1 AND lab_id = $2 FOR UPDATE', [requestId, labId]);
  return rows[0] || null;
}

async function setConsumableRequestStatus(db, requestId, status) {
  const { rows } = await db.query(
    'UPDATE lab_consumable_requests SET status = $2 WHERE request_id = $1 RETURNING request_id, status, updated_at', [requestId, status],
  );
  return rows[0];
}

// ── bookings ────────────────────────────────────────────────────────────────

async function bookings(labId, date) {
  const { rows } = await query(
    `SELECT b.booking_id, b.booking_date, to_char(b.start_time, 'HH24:MI') AS start_time, to_char(b.end_time, 'HH24:MI') AS end_time,
            b.status, b.purpose, f.name AS faculty, sub.subject_code,
            d.department_code || ' ' || sem.semester_number || sec.section_name AS section
       FROM lab_bookings b
       JOIN faculty f ON f.faculty_id = b.faculty_id
       LEFT JOIN classes c    ON c.class_id = b.class_id
       LEFT JOIN subjects sub ON sub.subject_id = c.subject_id
       LEFT JOIN sections sec ON sec.section_id = c.section_id
       LEFT JOIN semesters sem ON sem.semester_id = sec.semester_id
       LEFT JOIN departments d ON d.department_id = sec.department_id
      WHERE b.lab_id = $1 AND b.booking_date = $2 AND b.status IN ('pending', 'confirmed', 'completed')
      ORDER BY b.start_time`,
    [labId, date],
  );
  return rows;
}

/** Active admin / super admin accounts (told about issues nobody can take). */
async function adminUserIds(db) {
  const { rows } = await db.query(
    `SELECT DISTINCT ur.user_id FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id JOIN users u ON u.user_id = ur.user_id
      WHERE ur.is_active AND r.role_name IN ('admin', 'super_admin') AND u.status = 'active' ORDER BY ur.user_id`,
  );
  return rows.map((r) => Number(r.user_id));
}

module.exports = {
  technician, myLabs, myLab,
  equipment, equipmentStatusCounts, equipmentForUpdate, createEquipment, updateEquipment,
  maintenanceLogs, createMaintenance, maintenanceDue,
  issues, createIssue, issueInLab,
  consumables, consumableForUpdate, upsertConsumable, updateConsumable, addStock,
  consumableRequests, createConsumableRequest, consumableRequestForUpdate, setConsumableRequestStatus,
  bookings, adminUserIds,
};
