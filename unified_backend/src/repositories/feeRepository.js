/**
 * Fees ledger queries (Phase 3 step 9; z_023 + z_036).
 *
 * Demand totals and status are maintained by the database (allocations,
 * adjustments and refunds recompute them); this layer never writes them.
 * Every function taking `db` runs inside the caller's transaction.
 */

const { query } = require('../config/db');

const ONLINE_GATEWAY = 'razorpay';

// ── Student statement ─────────────────────────────────────────────────────────

async function studentHead(libraryId) {
  const { rows } = await query(
    `SELECT s.library_id, s.usn, s.name, s.status, s.department_id, d.department_code, d.department_name,
            p.program_code, sec.section_name, sem.semester_number
       FROM students s
       LEFT JOIN departments d ON d.department_id = s.department_id
       LEFT JOIN programs p    ON p.program_id = s.program_id
       LEFT JOIN sections sec  ON sec.section_id = s.section_id
       LEFT JOIN semesters sem ON sem.semester_id = s.semester_id
      WHERE s.library_id = $1`,
    [libraryId],
  );
  return rows[0] || null;
}

async function dues(libraryId) {
  const { rows } = await query(
    `SELECT v.*, fs.description
       FROM v_student_fee_dues v
       JOIN student_fee_demands d ON d.demand_id = v.demand_id
       JOIN fee_structures fs     ON fs.fee_structure_id = d.fee_structure_id
      WHERE v.student_id = $1
      ORDER BY v.due_date NULLS LAST, v.demand_id`,
    [libraryId],
  );
  return rows;
}

/** Completed / refunded payments with their receipt and refunds. Pending orders are left out. */
async function payments(libraryId) {
  const { rows } = await query(
    `SELECT p.payment_id, p.amount_paid, p.payment_mode, p.status, p.paid_at, p.payment_date,
            p.receipt_number, p.gateway_payment_id, p.transaction_ref,
            COALESCE((SELECT SUM(r.amount) FROM fee_refunds r
                       WHERE r.payment_id = p.payment_id AND r.status = 'processed'), 0)::numeric(12,2) AS refunded
       FROM fee_payments p
      WHERE p.student_id = $1 AND p.status IN ('completed', 'refunded')
      ORDER BY COALESCE(p.paid_at, p.created_at) DESC, p.payment_id DESC`,
    [libraryId],
  );
  return rows;
}

// ── Orders ────────────────────────────────────────────────────────────────────

/** The student's demands with these ids (others are silently not returned). */
async function demandsOf(db, libraryId, demandIds) {
  const { rows } = await db.query(
    `SELECT d.demand_id, d.academic_year, d.fee_category, d.status, d.net_amount, d.paid_amount,
            (d.net_amount - d.paid_amount)::numeric(12,2) AS balance
       FROM student_fee_demands d
      WHERE d.student_id = $1 AND d.demand_id = ANY($2::bigint[])
      ORDER BY d.due_date NULLS LAST, d.demand_id`,
    [libraryId, demandIds],
  );
  return rows;
}

async function createPendingOnline(db, { libraryId, amount, orderId, academicYear }) {
  const { rows } = await db.query(
    `INSERT INTO fee_payments (student_id, amount_paid, payment_mode, status, gateway, gateway_order_id,
                               currency, academic_year)
     VALUES ($1, $2, 'Online', 'pending', $3, $4, 'INR', $5)
     RETURNING *`,
    [libraryId, amount, ONLINE_GATEWAY, orderId, academicYear],
  );
  return rows[0];
}

async function addOrderLine(db, paymentId, demandId, amount, userId) {
  await db.query(
    `INSERT INTO fee_order_lines (payment_id, demand_id, amount, created_by_user_id) VALUES ($1, $2, $3, $4)`,
    [paymentId, demandId, amount, userId],
  );
}

/** `expired`: still pending and older than ttlMinutes (database clock). */
async function paymentByOrder(db, orderId, { lock = false, ttlMinutes = 1440 } = {}) {
  const { rows } = await db.query(
    `SELECT p.*, (p.status = 'pending' AND p.created_at < NOW() - make_interval(mins => $3::int)) AS expired
       FROM fee_payments p WHERE p.gateway = $1 AND p.gateway_order_id = $2 ${lock ? 'FOR UPDATE' : ''}`,
    [ONLINE_GATEWAY, orderId, ttlMinutes],
  );
  return rows[0] || null;
}

/** Online orders pending for at least minAgeMinutes, oldest first. */
async function stalePendingOrders(db, minAgeMinutes, limit) {
  const { rows } = await db.query(
    `SELECT payment_id FROM fee_payments
      WHERE gateway = $1 AND status = 'pending' AND gateway_order_id IS NOT NULL
        AND created_at < NOW() - make_interval(mins => $2::int)
      ORDER BY created_at LIMIT $3`,
    [ONLINE_GATEWAY, minAgeMinutes, limit],
  );
  return rows.map((r) => r.payment_id);
}

/** A pending order, locked; null when another runner holds it or it is no longer pending. */
async function lockPendingOrder(db, paymentId, ttlMinutes) {
  const { rows } = await db.query(
    `SELECT p.*, (p.created_at < NOW() - make_interval(mins => $2::int)) AS expired
       FROM fee_payments p WHERE p.payment_id = $1 AND p.status = 'pending'
        FOR UPDATE SKIP LOCKED`,
    [paymentId, ttlMinutes],
  );
  return rows[0] || null;
}

const EXPIRED_REMARK = 'Expired: not paid in time';

async function expireOrder(db, paymentId) {
  await db.query(
    `UPDATE fee_payments SET status = 'failed', remarks = $2 WHERE payment_id = $1 AND status = 'pending'`,
    [paymentId, EXPIRED_REMARK],
  );
}

async function lateFlagged(db, paymentId, reference) {
  const { rows } = await db.query(
    `SELECT 1 FROM audit_logs WHERE action = 'FEE_LATE_PAYMENT' AND record_id = $1 AND new_value->>'reference' = $2`,
    [String(paymentId), reference],
  );
  return rows.length > 0;
}

/** Active admin / super_admin accounts (accounts follow-ups). */
async function adminUsers() {
  const { rows } = await query(
    `SELECT DISTINCT ur.user_id FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id
       JOIN users u ON u.user_id = ur.user_id
      WHERE ur.is_active AND r.role_name IN ('admin', 'super_admin') AND u.status = 'active'`,
  );
  return rows.map((r) => r.user_id);
}

async function paymentForUpdate(db, paymentId) {
  const { rows } = await db.query('SELECT * FROM fee_payments WHERE payment_id = $1 FOR UPDATE', [paymentId]);
  return rows[0] || null;
}

async function orderLines(db, paymentId) {
  const { rows } = await db.query(
    'SELECT demand_id, amount FROM fee_order_lines WHERE payment_id = $1 ORDER BY line_id',
    [paymentId],
  );
  return rows;
}

async function completePayment(db, paymentId, { gatewayPaymentId = null, paymentDate }) {
  const { rows } = await db.query(
    `UPDATE fee_payments
        SET status = 'completed', gateway_payment_id = COALESCE($2, gateway_payment_id),
            payment_date = $3::date, paid_at = NOW()
      WHERE payment_id = $1
      RETURNING *`,
    [paymentId, gatewayPaymentId, paymentDate],
  );
  return rows[0];
}

/** Outstanding on a demand, locked for the allocation that follows. */
async function demandForUpdate(db, demandId) {
  const { rows } = await db.query(
    `SELECT d.*, (d.net_amount - d.paid_amount)::numeric(12,2) AS balance
       FROM student_fee_demands d WHERE d.demand_id = $1 FOR UPDATE`,
    [demandId],
  );
  return rows[0] || null;
}

async function allocate(db, paymentId, demandId, amount, userId) {
  await db.query(
    `INSERT INTO fee_payment_allocations (payment_id, demand_id, amount, created_by_user_id) VALUES ($1, $2, $3, $4)`,
    [paymentId, demandId, amount, userId],
  );
}

async function allocations(db, paymentId) {
  const { rows } = await db.query(
    `SELECT a.demand_id, a.amount, d.fee_category, d.academic_year
       FROM fee_payment_allocations a JOIN student_fee_demands d ON d.demand_id = a.demand_id
      WHERE a.payment_id = $1 ORDER BY a.allocation_id`,
    [paymentId],
  );
  return rows;
}

// ── Receipts ──────────────────────────────────────────────────────────────────

async function nextReceiptNumber(db, yy) {
  const { rows } = await db.query(`SELECT nextval('fee_receipt_seq') AS n`);
  return `SVCE-${yy}-${String(rows[0].n).padStart(6, '0')}`;
}

async function insertReceipt(db, paymentId, receiptNumber, snapshot, userId) {
  await db.query(
    `INSERT INTO fee_receipts (payment_id, receipt_number, snapshot, issued_by_user_id) VALUES ($1, $2, $3::jsonb, $4)`,
    [paymentId, receiptNumber, JSON.stringify(snapshot), userId],
  );
  await db.query('UPDATE fee_payments SET receipt_number = $2 WHERE payment_id = $1', [paymentId, receiptNumber]);
}

async function receiptByNumber(receiptNumber) {
  const { rows } = await query(
    `SELECT r.receipt_number, r.snapshot, r.issued_at, p.student_id, p.status, p.amount_paid,
            COALESCE((SELECT SUM(f.amount) FROM fee_refunds f
                       WHERE f.payment_id = p.payment_id AND f.status = 'processed'), 0)::numeric(12,2) AS refunded
       FROM fee_receipts r JOIN fee_payments p ON p.payment_id = r.payment_id
      WHERE r.receipt_number = $1`,
    [receiptNumber],
  );
  return rows[0] || null;
}

async function receiptOfPayment(db, paymentId) {
  const { rows } = await db.query('SELECT receipt_number, snapshot FROM fee_receipts WHERE payment_id = $1', [paymentId]);
  return rows[0] || null;
}

// ── Gateway events ────────────────────────────────────────────────────────────

/** Store an event once; returns the locked row (processed_at set = already handled). */
async function claimEvent(db, { eventId, eventType, orderId, payload }) {
  await db.query(
    `INSERT INTO payment_gateway_events (gateway, gateway_event_id, event_type, gateway_order_id, signature_valid, payload)
     VALUES ($1, $2, $3, $4, TRUE, $5::jsonb)
     ON CONFLICT (gateway, gateway_event_id) DO NOTHING`,
    [ONLINE_GATEWAY, eventId, eventType, orderId, JSON.stringify(payload)],
  );
  const { rows } = await db.query(
    'SELECT * FROM payment_gateway_events WHERE gateway = $1 AND gateway_event_id = $2 FOR UPDATE',
    [ONLINE_GATEWAY, eventId],
  );
  return rows[0];
}

async function finishEvent(db, eventRowId, error) {
  await db.query(
    'UPDATE payment_gateway_events SET processed_at = NOW(), processing_error = $2 WHERE event_id = $1',
    [eventRowId, error],
  );
}

// ── Refunds ───────────────────────────────────────────────────────────────────

async function insertRefund(db, { paymentId, demandId, amount, reason, status, userId }) {
  const { rows } = await db.query(
    `INSERT INTO fee_refunds (payment_id, demand_id, amount, reason, status, created_by_user_id)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [paymentId, demandId, amount, reason, status, userId],
  );
  return rows[0];
}

async function setRefundGateway(db, refundId, gatewayRefundId, status) {
  const { rows } = await db.query(
    `UPDATE fee_refunds SET gateway_refund_id = $2, status = $3::varchar WHERE refund_id = $1 RETURNING *`,
    [refundId, gatewayRefundId, status],
  );
  return rows[0];
}

async function refundByGatewayId(db, gatewayRefundId) {
  const { rows } = await db.query('SELECT * FROM fee_refunds WHERE gateway_refund_id = $1 FOR UPDATE', [gatewayRefundId]);
  return rows[0] || null;
}

async function setRefundStatus(db, refundId, status) {
  const { rows } = await db.query(
    'UPDATE fee_refunds SET status = $2::varchar WHERE refund_id = $1 RETURNING *',
    [refundId, status],
  );
  return rows[0];
}

/** Mark a payment refunded once processed refunds cover it. */
async function markRefundedIfFull(db, paymentId) {
  await db.query(
    `UPDATE fee_payments p SET status = 'refunded'
      WHERE p.payment_id = $1 AND p.status = 'completed'
        AND (SELECT COALESCE(SUM(amount), 0) FROM fee_refunds
              WHERE payment_id = p.payment_id AND status = 'processed') >= p.amount_paid`,
    [paymentId],
  );
}

async function refundedOrPending(db, paymentId, demandId) {
  const { rows } = await db.query(
    `SELECT COALESCE(SUM(amount), 0)::numeric(12,2) AS amount FROM fee_refunds
      WHERE payment_id = $1 AND status <> 'failed' AND demand_id IS NOT DISTINCT FROM $2::bigint`,
    [paymentId, demandId],
  );
  return rows[0].amount;
}

// ── Admin ─────────────────────────────────────────────────────────────────────

const STRUCTURE_SELECT = `
  SELECT fs.*, p.program_code, d.department_code, sem.semester_number,
         (SELECT COUNT(*) FROM student_fee_demands sd WHERE sd.fee_structure_id = fs.fee_structure_id)::int AS demands
    FROM fee_structures fs
    LEFT JOIN programs p    ON p.program_id = fs.program_id
    LEFT JOIN departments d ON d.department_id = fs.department_id
    LEFT JOIN semesters sem ON sem.semester_id = fs.semester_id`;

async function structures({ academicYear, programId }) {
  const { rows } = await query(
    `${STRUCTURE_SELECT}
      WHERE ($1::varchar IS NULL OR fs.academic_year = $1) AND ($2::bigint IS NULL OR fs.program_id = $2)
      ORDER BY fs.academic_year DESC, p.program_code, sem.semester_number NULLS FIRST, fs.fee_category`,
    [academicYear || null, programId || null],
  );
  return rows;
}

async function structure(db, id, { lock = false } = {}) {
  const { rows } = await db.query(`${STRUCTURE_SELECT} WHERE fs.fee_structure_id = $1`, [id]);
  if (lock && rows[0]) await db.query('SELECT 1 FROM fee_structures WHERE fee_structure_id = $1 FOR UPDATE', [id]);
  return rows[0] || null;
}

async function createStructure(db, s) {
  const { rows } = await db.query(
    `INSERT INTO fee_structures (academic_year, program_id, department_id, semester_id, fee_category, amount,
                                 due_date, description, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE) RETURNING fee_structure_id`,
    [s.academicYear, s.programId, s.departmentId || null, s.semesterId || null, s.feeCategory, s.amount,
      s.dueDate || null, s.description || null],
  );
  return rows[0].fee_structure_id;
}

const STRUCTURE_FIELDS = { amount: 'amount', dueDate: 'due_date', description: 'description', isActive: 'is_active' };

async function updateStructure(db, id, changes) {
  const sets = [];
  const values = [id];
  for (const [key, col] of Object.entries(STRUCTURE_FIELDS)) {
    if (changes[key] !== undefined) {
      values.push(changes[key]);
      sets.push(`${col} = $${values.length}`);
    }
  }
  if (!sets.length) return;
  await db.query(`UPDATE fee_structures SET ${sets.join(', ')} WHERE fee_structure_id = $1`, values);
}

/**
 * Demands from active structures of a year for enrolled students of the
 * structure's program (and department / semester when the structure names
 * one). Existing demands are left alone (UNIQUE student + structure).
 */
async function generateDemands(db, { academicYear, programId, departmentId, semesterId, userId }) {
  const { rows } = await db.query(
    `INSERT INTO student_fee_demands (student_id, fee_structure_id, academic_year, semester_id, fee_category,
                                      amount, due_date, created_by_user_id)
     SELECT s.library_id, fs.fee_structure_id, fs.academic_year, COALESCE(fs.semester_id, s.semester_id),
            fs.fee_category, fs.amount, fs.due_date, $5
       FROM fee_structures fs
       JOIN students s ON s.program_id = fs.program_id
                      AND (fs.department_id IS NULL OR s.department_id = fs.department_id)
                      AND (fs.semester_id IS NULL OR s.semester_id = fs.semester_id)
      WHERE fs.is_active AND fs.academic_year = $1
        AND s.status = 'Enrolled'
        AND ($2::bigint IS NULL OR fs.program_id = $2)
        AND ($3::bigint IS NULL OR s.department_id = $3)
        AND ($4::bigint IS NULL OR s.semester_id = $4)
     ON CONFLICT (student_id, fee_structure_id) DO NOTHING
     RETURNING demand_id`,
    [academicYear, programId || null, departmentId || null, semesterId || null, userId],
  );
  return rows.length;
}

async function studentExists(libraryId) {
  const { rows } = await query('SELECT 1 FROM students WHERE library_id = $1', [libraryId]);
  return rows.length > 0;
}

/** The student's open demands, oldest due first, locked. */
async function openDemandsForUpdate(db, libraryId, demandIds) {
  const { rows } = await db.query(
    `SELECT d.demand_id, d.academic_year, d.fee_category, (d.net_amount - d.paid_amount)::numeric(12,2) AS balance
       FROM student_fee_demands d
      WHERE d.student_id = $1 AND d.status IN ('pending', 'partially_paid')
        AND ($2::bigint[] IS NULL OR d.demand_id = ANY($2::bigint[]))
      ORDER BY d.due_date NULLS LAST, d.demand_id
      FOR UPDATE`,
    [libraryId, demandIds || null],
  );
  return rows;
}

async function insertOfflinePayment(db, p) {
  const { rows } = await db.query(
    `INSERT INTO fee_payments (student_id, amount_paid, payment_date, payment_mode, transaction_ref, status,
                               remarks, processed_by, gateway, currency, academic_year, paid_at)
     VALUES ($1, $2, $3::date, $4, $5, 'completed', $6, $7, 'offline', 'INR', $8, NOW())
     RETURNING *`,
    [p.libraryId, p.amount, p.paidOn, p.mode, p.reference || null, p.remarks || null, p.userId, p.academicYear],
  );
  return rows[0];
}

async function insertAdjustment(db, { demandId, kind, amount, reason, userId }) {
  const { rows } = await db.query(
    `INSERT INTO fee_adjustments (demand_id, kind, amount, reason, approved_by_user_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING adjustment_id`,
    [demandId, kind, amount, reason, userId],
  );
  return rows[0].adjustment_id;
}

async function demand(db, demandId) {
  const { rows } = await db.query(
    `SELECT v.*, d.student_id FROM v_student_fee_dues v JOIN student_fee_demands d USING (demand_id)
      WHERE v.demand_id = $1`,
    [demandId],
  );
  return rows[0] || null;
}

const GROUPS = {
  department: { key: 'dep.department_code', join: 'LEFT JOIN departments dep ON dep.department_id = s.department_id' },
  program: { key: 'p.program_code', join: 'LEFT JOIN programs p ON p.program_id = s.program_id' },
  head: { key: 'v.fee_category', join: '' },
};

async function collection({ academicYear, groupBy, departmentId = null }) {
  const g = GROUPS[groupBy];
  const { rows } = await query(
    `SELECT ${g.key} AS grp,
            COUNT(DISTINCT v.student_id)::int                                AS students,
            COALESCE(SUM(v.net_amount), 0)::numeric(12,2)                     AS demanded,
            COALESCE(SUM(v.paid_amount), 0)::numeric(12,2)                    AS collected,
            COALESCE(SUM(v.balance), 0)::numeric(12,2)                        AS outstanding,
            COALESCE(SUM(v.balance) FILTER (WHERE v.is_overdue), 0)::numeric(12,2) AS overdue
       FROM v_student_fee_dues v
       JOIN students s ON s.library_id = v.student_id
       ${g.join}
      WHERE v.academic_year = $1 AND ($2::bigint IS NULL OR s.department_id = $2)
      GROUP BY ${g.key}
      ORDER BY ${g.key}`,
    [academicYear, departmentId],
  );
  return rows;
}

async function studentUser(libraryId) {
  const { rows } = await query('SELECT user_id FROM users WHERE student_id = $1 AND status = $2', [libraryId, 'active']);
  return rows[0] ? rows[0].user_id : null;
}

/** Active user accounts of the student's linked parents. */
async function parentUsers(libraryId) {
  const { rows } = await query(
    `SELECT pr.user_id FROM student_parents sp JOIN parents pr ON pr.parent_id = sp.parent_id
      WHERE sp.student_id = $1 AND pr.user_id IS NOT NULL AND pr.status = 'active'`,
    [libraryId],
  );
  return rows.map((r) => r.user_id);
}

/** A payment recorded for this gateway payment id (late payments are stored once). */
async function paymentByGatewayPayment(db, gatewayPaymentId) {
  const { rows } = await db.query('SELECT * FROM fee_payments WHERE gateway = $1 AND gateway_payment_id = $2',
    [ONLINE_GATEWAY, gatewayPaymentId]);
  return rows[0] || null;
}

/** Still owed on the demands of an (expired) order. */
async function owedOnOrder(db, paymentId) {
  const { rows } = await db.query(
    `SELECT COALESCE(SUM(LEAST(l.amount, d.balance)) FILTER (WHERE d.status IN ('pending', 'partially_paid') AND d.balance > 0), 0)::numeric(12,2) AS owed
       FROM fee_order_lines l JOIN v_student_fee_dues d ON d.demand_id = l.demand_id
      WHERE l.payment_id = $1`,
    [paymentId],
  );
  return rows[0].owed;
}

/** Money that reached an expired order, recorded as its own completed online payment. */
async function insertLateOnlinePayment(db, { libraryId, amount, gatewayPaymentId, academicYear, paymentDate, orderId }) {
  const { rows } = await db.query(
    `INSERT INTO fee_payments (student_id, amount_paid, payment_date, payment_mode, status, gateway, gateway_payment_id,
                               currency, academic_year, remarks, paid_at)
     VALUES ($1, $2, $3::date, 'Online', 'completed', $4, $5, 'INR', $6, $7, NOW())
     RETURNING *`,
    [libraryId, amount, paymentDate, ONLINE_GATEWAY, gatewayPaymentId, academicYear,
      `Late payment on expired order ${orderId}`],
  );
  return rows[0];
}

/** Part of a payment that paid no demand and has not been refunded yet. */
async function unallocatedRefundable(db, paymentId) {
  const { rows } = await db.query(
    `SELECT (p.amount_paid
             - COALESCE((SELECT SUM(a.amount) FROM fee_payment_allocations a WHERE a.payment_id = p.payment_id), 0)
             - COALESCE((SELECT SUM(r.amount) FROM fee_refunds r
                          WHERE r.payment_id = p.payment_id AND r.demand_id IS NULL AND r.status <> 'failed'), 0))::numeric(12,2) AS left
       FROM fee_payments p WHERE p.payment_id = $1`,
    [paymentId],
  );
  return rows[0] ? rows[0].left : '0.00';
}

module.exports = {
  ONLINE_GATEWAY, EXPIRED_REMARK, stalePendingOrders, paymentByGatewayPayment, owedOnOrder, insertLateOnlinePayment,
  unallocatedRefundable, lateFlagged, lockPendingOrder, expireOrder, adminUsers,
  studentHead, dues, payments,
  demandsOf, createPendingOnline, addOrderLine, paymentByOrder, paymentForUpdate, orderLines, completePayment,
  demandForUpdate, allocate, allocations,
  nextReceiptNumber, insertReceipt, receiptByNumber, receiptOfPayment,
  claimEvent, finishEvent,
  insertRefund, setRefundGateway, refundByGatewayId, setRefundStatus, markRefundedIfFull, refundedOrPending,
  structures, structure, createStructure, updateStructure, generateDemands, studentExists, openDemandsForUpdate,
  insertOfflinePayment, insertAdjustment, demand, collection, studentUser, parentUsers,
};
