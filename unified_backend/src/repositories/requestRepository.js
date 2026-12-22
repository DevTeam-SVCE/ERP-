/**
 * Requests engine — SQL only (BACKEND_PLAN §4 step 2, docs/api/requests.md).
 * Every function takes `db`: a transaction client, or the pool for reads.
 */

const OPEN = ['submitted', 'under_review'];

// SQL predicate: user $me is the current approver of request alias `r`.
// $me must be bound by the caller as the given placeholder.
const currentApproverSql = (me) => `(
  r.status IN ('submitted','under_review')
  AND r.requester_user_id IS DISTINCT FROM ${me}
  AND EXISTS (
    SELECT 1
      FROM user_roles ur
      JOIN roles ro ON ro.role_id = ur.role_id
      JOIN users uu ON uu.user_id = ur.user_id AND uu.status = 'active'
     WHERE ur.user_id = ${me} AND ur.is_active AND ro.role_name = r.current_approver_role
       AND CASE r.current_scope_rule
             WHEN 'section_class_teacher' THEN ur.scope_section_id = r.current_scope_section_id
             WHEN 'department'            THEN ur.scope_department_id = r.current_scope_department_id
             WHEN 'college'               THEN TRUE
             WHEN 'lab_incharge'          THEN EXISTS (
               SELECT 1 FROM laboratories l
                 JOIN users lu ON lu.faculty_id = l.faculty_incharge_id
                WHERE l.lab_id = r.current_lab_id AND lu.user_id = ${me})
             ELSE FALSE END))`;

// ─── Types and routes ───────────────────────────────────────────────────────

const APPLIES_TO = {
  student: ['student', 'both', 'any'],
  faculty: ['faculty', 'both', 'any'],
  parent: ['parent', 'any'],
  staff: ['staff', 'any'],
};

async function listTypes(db, kind) {
  const { rows } = await db.query(
    `SELECT t.request_type_id AS "requestTypeId", t.type_name AS name, t.category, t.description,
            t.requires_dates AS "requiresDates",
            COALESCE((SELECT json_agg(json_build_object('maxDays', d.max_days, 'decidedBy', d.decision_role)
                                      ORDER BY d.max_days NULLS LAST)
                        FROM request_decision_rules d
                       WHERE d.request_type_id = t.request_type_id AND d.is_active
                         AND (d.requester_kind = $2 OR (d.requester_kind IS NULL AND NOT EXISTS (
                               SELECT 1 FROM request_decision_rules k
                                WHERE k.request_type_id = t.request_type_id AND k.is_active AND k.requester_kind = $2)))),
                     '[]'::json) AS "decisionRules"
       FROM request_types t
      WHERE t.is_active AND t.applies_to = ANY($1::text[])
      ORDER BY t.type_name`,
    [APPLIES_TO[kind] || [], kind],
  );
  return rows;
}

/**
 * Active decision rules for a type that can apply to this requester kind,
 * most specific first: own-kind before any-kind, then smallest max_days,
 * then open-ended rules (z_032).
 */
async function decisionRules(db, typeId, kind) {
  const { rows } = await db.query(
    `SELECT rule_id, requester_kind, max_days, decision_role
       FROM request_decision_rules
      WHERE request_type_id = $1 AND is_active AND (requester_kind = $2 OR requester_kind IS NULL)
      ORDER BY (requester_kind IS NULL), max_days NULLS LAST, rule_id`,
    [typeId, kind],
  );
  return rows.map((r) => ({ ...r, rule_id: Number(r.rule_id), max_days: r.max_days == null ? null : Number(r.max_days) }));
}

async function setDecisionPoint(db, requestId, { level, role }) {
  await db.query('UPDATE requests SET decides_at_level = $2, decides_at_role = $3 WHERE request_id = $1',
    [requestId, level, role]);
}

async function findType(db, typeId) {
  const { rows } = await db.query(
    `SELECT request_type_id, type_name, applies_to, category, decision_level, requires_dates,
            allows_section_requests, is_active
       FROM request_types WHERE request_type_id = $1`,
    [typeId],
  );
  return rows[0] || null;
}

const typeAppliesTo = (type, kind) => (APPLIES_TO[kind] || []).includes(type.applies_to);

/**
 * The chain for a request: the type's own chain (request_type_routes) for
 * this requester kind when it has active rows (z_034), otherwise the
 * (kind × category) chain from request_routes.
 */
async function routesFor(db, kind, category, typeId = null) {
  const { rows } = await db.query(
    `SELECT level, approver_role, scope_rule, escalate_after_days
       FROM request_type_routes
      WHERE request_type_id = $3 AND requester_kind = $1 AND is_active
     UNION ALL
     SELECT level, approver_role, scope_rule, escalate_after_days
       FROM request_routes
      WHERE requester_kind = $1 AND category = $2 AND is_active
        AND NOT EXISTS (SELECT 1 FROM request_type_routes t
                         WHERE t.request_type_id = $3 AND t.requester_kind = $1 AND t.is_active)
      ORDER BY level`,
    [kind, category, typeId],
  );
  return rows.map((r) => ({ ...r, level: Number(r.level), escalate_after_days: Number(r.escalate_after_days) }));
}

// ─── Context for routing ────────────────────────────────────────────────────

async function sectionDepartment(db, sectionId) {
  const { rows } = await db.query('SELECT department_id FROM sections WHERE section_id = $1', [sectionId]);
  return rows[0] ? Number(rows[0].department_id) : null;
}

async function studentSection(db, libraryId) {
  const { rows } = await db.query(
    `SELECT s.section_id, sec.department_id
       FROM students s JOIN sections sec ON sec.section_id = s.section_id
      WHERE s.library_id = $1`,
    [libraryId],
  );
  return rows[0] ? { sectionId: Number(rows[0].section_id), departmentId: Number(rows[0].department_id) } : null;
}

async function isLinkedChild(db, parentId, libraryId) {
  const { rows } = await db.query(
    'SELECT 1 FROM student_parents WHERE parent_id = $1 AND student_id = $2',
    [parentId, libraryId],
  );
  return rows.length > 0;
}

async function linkedChildren(db, parentId) {
  const { rows } = await db.query('SELECT student_id FROM student_parents WHERE parent_id = $1', [parentId]);
  return rows.map((r) => r.student_id);
}

async function staffLabs(db, staffId) {
  const { rows } = await db.query(
    `SELECT l.lab_id, l.department_id
       FROM lab_staff_assignments la JOIN laboratories l ON l.lab_id = la.lab_id
      WHERE la.staff_id = $1 AND la.is_active AND (la.end_date IS NULL OR la.end_date >= CURRENT_DATE)
      ORDER BY l.lab_id`,
    [staffId],
  );
  return rows.map((r) => ({ labId: Number(r.lab_id), departmentId: Number(r.department_id) }));
}

/** The section / department / lab a request routes by, derived from the row. */
async function routingContext(db, requestId) {
  const { rows } = await db.query(
    `SELECT r.request_id, r.requester_kind, r.requester_user_id, r.status, r.current_level,
            r.current_lab_id, t.category, t.decision_level, t.type_name, r.decides_at_level, r.request_type_id,
            COALESCE(r.on_behalf_of_section_id, s.section_id, ab.section_id) AS section_id,
            COALESCE(sec.department_id, f.department_id, l.department_id)    AS department_id
       FROM requests r
       JOIN request_types t      ON t.request_type_id = r.request_type_id
       LEFT JOIN students s      ON s.library_id = r.requester_student_id
       LEFT JOIN students ab     ON ab.library_id = r.about_student_id
       LEFT JOIN sections sec    ON sec.section_id = COALESCE(r.on_behalf_of_section_id, s.section_id, ab.section_id)
       LEFT JOIN faculty f       ON f.faculty_id = r.requester_faculty_id
       LEFT JOIN laboratories l  ON l.lab_id = r.current_lab_id
      WHERE r.request_id = $1`,
    [requestId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    requestId: Number(r.request_id),
    kind: r.requester_kind,
    requesterUserId: r.requester_user_id == null ? null : Number(r.requester_user_id),
    status: r.status,
    currentLevel: r.current_level == null ? null : Number(r.current_level),
    category: r.category,
    decisionLevel: Number(r.decision_level),
    decidesAtLevel: r.decides_at_level == null ? null : Number(r.decides_at_level),
    typeId: Number(r.request_type_id),
    typeName: r.type_name,
    sectionId: r.section_id == null ? null : Number(r.section_id),
    departmentId: r.department_id == null ? null : Number(r.department_id),
    labId: r.current_lab_id == null ? null : Number(r.current_lab_id),
  };
}

/** Active, active-account holders of a route level for this context. */
async function holdersFor(db, route, ctx) {
  const { approver_role: role, scope_rule: rule } = route;
  if (rule === 'lab_incharge') {
    if (!ctx.labId) return [];
    const { rows } = await db.query(
      `SELECT u.user_id
         FROM laboratories l
         JOIN users u ON u.faculty_id = l.faculty_incharge_id AND u.status = 'active'
        WHERE l.lab_id = $1
          AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles ro ON ro.role_id = ur.role_id
                       WHERE ur.user_id = u.user_id AND ur.is_active AND ro.role_name = $2)`,
      [ctx.labId, role],
    );
    return rows.map((r) => Number(r.user_id));
  }
  const scopeSql = {
    section_class_teacher: 'ur.scope_section_id = $2',
    department: 'ur.scope_department_id = $2',
    college: '$2::bigint IS NULL OR TRUE',
  }[rule];
  if (!scopeSql) return [];
  const scopeValue = { section_class_teacher: ctx.sectionId, department: ctx.departmentId, college: null }[rule];
  if (rule !== 'college' && scopeValue == null) return [];
  const { rows } = await db.query(
    `SELECT DISTINCT ur.user_id
       FROM user_roles ur
       JOIN roles ro ON ro.role_id = ur.role_id
       JOIN users u  ON u.user_id = ur.user_id AND u.status = 'active'
      WHERE ur.is_active AND ro.role_name = $1 AND (${scopeSql})`,
    [role, scopeValue],
  );
  return rows.map((r) => Number(r.user_id));
}

// ─── Writes ─────────────────────────────────────────────────────────────────

async function insertRequest(db, f) {
  const { rows } = await db.query(
    `INSERT INTO requests (request_type_id, requester_user_id, requester_kind, requester_student_id,
                           requester_faculty_id, on_behalf_of_section_id, about_student_id, current_lab_id,
                           subject, description, supporting_document_url, from_date, to_date, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'submitted')
     RETURNING request_id`,
    [f.requestTypeId, f.requesterUserId, f.kind, f.requesterStudentId || null, f.requesterFacultyId || null,
      f.onBehalfOfSectionId || null, f.aboutStudentId || null, f.labId || null, f.subject,
      f.description || null, f.attachmentUrl || null, f.fromDate || null, f.toDate || null],
  );
  return Number(rows[0].request_id);
}

async function insertApproval(db, { requestId, level, role, status = 'pending', dueDays = null, remarks = null }) {
  const { rows } = await db.query(
    `INSERT INTO request_approvals (request_id, approval_level, approver_role, status, remarks, due_at, decided_at)
     VALUES ($1, $2, $3, $4::text, $5,
             CASE WHEN $6::int IS NULL THEN NULL ELSE NOW() + make_interval(days => $6::int) END,
             CASE WHEN $4::text = 'pending' THEN NULL ELSE NOW() END)
     RETURNING due_at`,
    [requestId, level, role, status, remarks, dueDays],
  );
  return rows[0].due_at;
}

async function setCurrent(db, requestId, { level, route, scope, dueAt, status }) {
  await db.query(
    `UPDATE requests
        SET current_level = $2, current_approver_role = $3, current_scope_rule = $4,
            current_scope_section_id = $5, current_scope_department_id = $6,
            escalate_after = $7, status = $8, updated_at = NOW()
      WHERE request_id = $1`,
    [requestId, level, route.approver_role, route.scope_rule,
      route.scope_rule === 'section_class_teacher' ? scope.sectionId : null,
      ['section_class_teacher', 'department'].includes(route.scope_rule) ? scope.departmentId : null,
      dueAt, status],
  );
}

/** Close the pending row of the current level. Returns false if it was not pending. */
async function closeLevel(db, { requestId, level, status, approverUserId = null, remarks = null, escalated = false }) {
  const { rowCount } = await db.query(
    `UPDATE request_approvals
        SET status = $3, approver_user_id = $4, remarks = $5, decided_at = NOW(),
            escalated = escalated OR $6, updated_at = NOW()
      WHERE request_id = $1 AND approval_level = $2 AND status = 'pending'`,
    [requestId, level, status, approverUserId, remarks, escalated],
  );
  return rowCount === 1;
}

async function finish(db, requestId, status) {
  await db.query(
    `UPDATE requests
        SET status = $2::text, final_decision_at = CASE WHEN $2::text IN ('approved','rejected') THEN NOW() END,
            escalate_after = NULL, updated_at = NOW()
      WHERE request_id = $1`,
    [requestId, status],
  );
}

async function stopEscalation(db, requestId) {
  await db.query('UPDATE requests SET escalate_after = NULL, updated_at = NOW() WHERE request_id = $1', [requestId]);
}

/** Lock an open request row; null when it is not open (or locked elsewhere with skipLocked). */
async function lockOpen(db, requestId, { skipLocked = false, dueOnly = false } = {}) {
  const { rows } = await db.query(
    `SELECT request_id, current_level, requester_user_id, escalate_after
       FROM requests
      WHERE request_id = $1 AND status = ANY($2::text[])
        ${dueOnly ? 'AND escalate_after <= NOW()' : ''}
      FOR UPDATE ${skipLocked ? 'SKIP LOCKED' : ''}`,
    [requestId, OPEN],
  );
  return rows[0] || null;
}

async function levelStartedAt(db, requestId, level) {
  const { rows } = await db.query(
    'SELECT created_at FROM request_approvals WHERE request_id = $1 AND approval_level = $2',
    [requestId, level],
  );
  return rows[0]?.created_at || null;
}

async function dueForEscalation(db, limit) {
  const { rows } = await db.query(
    `SELECT request_id FROM requests
      WHERE status = ANY($1::text[]) AND escalate_after <= NOW()
      ORDER BY escalate_after
      LIMIT $2`,
    [OPEN, limit],
  );
  return rows.map((r) => Number(r.request_id));
}

// ─── Visibility ─────────────────────────────────────────────────────────────

async function isCurrentApprover(db, requestId, userId) {
  const { rows } = await db.query(
    `SELECT ${currentApproverSql('$2')} AS ok FROM requests r WHERE r.request_id = $1`,
    [requestId, userId],
  );
  return rows[0]?.ok === true;
}

/**
 * Who may open a request: the requester; a linked parent of the student it
 * concerns; anyone who decided a level; and anyone who holds the approver
 * role (with matching scope) of a level the request has REACHED. Approvers of
 * levels not reached yet cannot see it.
 */
async function canView(db, requestId, { userId, parentId }) {
  const { rows } = await db.query(
    `WITH ctx AS (
       SELECT r.request_id, r.requester_user_id, r.requester_kind, r.about_student_id,
              r.requester_student_id, r.current_lab_id, t.category, r.request_type_id, r.on_behalf_of_section_id,
              COALESCE(r.on_behalf_of_section_id, s.section_id, ab.section_id) AS section_id,
              COALESCE(sec.department_id, f.department_id, l.department_id)    AS department_id
         FROM requests r
         JOIN request_types t     ON t.request_type_id = r.request_type_id
         LEFT JOIN students s     ON s.library_id = r.requester_student_id
         LEFT JOIN students ab    ON ab.library_id = r.about_student_id
         LEFT JOIN sections sec   ON sec.section_id = COALESCE(r.on_behalf_of_section_id, s.section_id, ab.section_id)
         LEFT JOIN faculty f      ON f.faculty_id = r.requester_faculty_id
         LEFT JOIN laboratories l ON l.lab_id = r.current_lab_id
        WHERE r.request_id = $1)
     SELECT (
        ctx.requester_user_id = $2
        OR ($3::bigint IS NOT NULL AND EXISTS (
              SELECT 1 FROM student_parents sp
               WHERE sp.parent_id = $3
                 AND sp.student_id IN (ctx.about_student_id, ctx.requester_student_id)))
        OR EXISTS (SELECT 1 FROM request_approvals ra
                    WHERE ra.request_id = ctx.request_id AND ra.approver_user_id = $2)
        -- an active CR of the section a class request was raised for (step 4)
        OR (ctx.on_behalf_of_section_id IS NOT NULL AND EXISTS (
              SELECT 1 FROM user_roles cr JOIN roles cro ON cro.role_id = cr.role_id AND cro.role_name = 'cr'
               WHERE cr.user_id = $2 AND cr.is_active AND cr.scope_section_id = ctx.on_behalf_of_section_id))
        OR EXISTS (
          SELECT 1
            FROM request_approvals ra
            JOIN (SELECT level, approver_role, scope_rule FROM request_type_routes
                   WHERE request_type_id = ctx.request_type_id AND requester_kind = ctx.requester_kind AND is_active
                  UNION ALL
                  SELECT level, approver_role, scope_rule FROM request_routes
                   WHERE requester_kind = ctx.requester_kind AND category = ctx.category AND is_active
                     AND NOT EXISTS (SELECT 1 FROM request_type_routes t
                                      WHERE t.request_type_id = ctx.request_type_id
                                        AND t.requester_kind = ctx.requester_kind AND t.is_active)
                 ) rr ON rr.level = ra.approval_level
            JOIN user_roles ur     ON ur.user_id = $2 AND ur.is_active
            JOIN roles ro          ON ro.role_id = ur.role_id AND ro.role_name = rr.approver_role
           WHERE ra.request_id = ctx.request_id AND ra.status <> 'skipped'
             AND CASE rr.scope_rule
                   WHEN 'section_class_teacher' THEN ur.scope_section_id = ctx.section_id
                   WHEN 'department'            THEN ur.scope_department_id = ctx.department_id
                   WHEN 'college'               THEN TRUE
                   WHEN 'lab_incharge'          THEN EXISTS (
                     SELECT 1 FROM laboratories l2
                       JOIN users lu ON lu.faculty_id = l2.faculty_incharge_id
                      WHERE l2.lab_id = ctx.current_lab_id AND lu.user_id = $2)
                   ELSE FALSE END)
      ) AS ok
       FROM ctx`,
    [requestId, userId, parentId],
  );
  return rows[0]?.ok === true;
}

// ─── Reads for the API ──────────────────────────────────────────────────────

const SUMMARY_SELECT = `
  r.request_id, r.subject, r.status, r.created_at, r.from_date, r.to_date, r.current_level,
  r.current_approver_role, r.escalate_after, r.requester_kind, r.requester_user_id,
  t.type_name, t.category,
  COALESCE(st.name, fa.name, pa.name, ns.name, ru.username) AS requester_name,
  st.usn AS requester_usn,
  COALESCE(ob.section_id, sts.section_id, abs.section_id) AS section_id,
  COALESCE(obd.department_code, stsd.department_code, absd.department_code, fad.department_code) AS department_code,
  COALESCE(obsem.semester_number, stsem.semester_number, absem.semester_number) AS semester_number,
  COALESCE(ob.section_name, sts.section_name, abs.section_name) AS section_name,
  r.on_behalf_of_section_id, r.about_student_id, ab.name AS about_student_name, ab.usn AS about_student_usn,
  r.decides_at_level, r.decides_at_role`;

const SUMMARY_FROM = `
  FROM requests r
  JOIN request_types t        ON t.request_type_id = r.request_type_id
  LEFT JOIN users ru          ON ru.user_id = r.requester_user_id
  LEFT JOIN students st       ON st.library_id = COALESCE(r.requester_student_id, ru.student_id)
  LEFT JOIN faculty fa        ON fa.faculty_id = COALESCE(r.requester_faculty_id, ru.faculty_id)
  LEFT JOIN departments fad   ON fad.department_id = fa.department_id
  LEFT JOIN parents pa        ON pa.user_id = r.requester_user_id
  LEFT JOIN non_teaching_staff ns ON ns.staff_id = ru.staff_id
  LEFT JOIN students ab       ON ab.library_id = r.about_student_id
  LEFT JOIN sections ob       ON ob.section_id = r.on_behalf_of_section_id
  LEFT JOIN departments obd   ON obd.department_id = ob.department_id
  LEFT JOIN semesters obsem   ON obsem.semester_id = ob.semester_id
  LEFT JOIN sections sts      ON sts.section_id = st.section_id
  LEFT JOIN departments stsd  ON stsd.department_id = sts.department_id
  LEFT JOIN semesters stsem   ON stsem.semester_id = sts.semester_id
  LEFT JOIN sections abs      ON abs.section_id = ab.section_id
  LEFT JOIN departments absd  ON absd.department_id = abs.department_id
  LEFT JOIN semesters absem   ON absem.semester_id = abs.semester_id`;

async function findSummary(db, requestId) {
  const { rows } = await db.query(
    `SELECT ${SUMMARY_SELECT}, r.description, r.supporting_document_url, r.final_decision_at
       ${SUMMARY_FROM}
      WHERE r.request_id = $1`,
    [requestId],
  );
  return rows[0] || null;
}

async function timeline(db, requestId) {
  const { rows } = await db.query(
    `SELECT ra.approval_level, ra.approver_role, ra.status, ra.remarks, ra.created_at, ra.decided_at,
            ra.due_at, ra.escalated,
            COALESCE(f.name, u.username) AS approver_name
       FROM request_approvals ra
       LEFT JOIN users u   ON u.user_id = ra.approver_user_id
       LEFT JOIN faculty f ON f.faculty_id = COALESCE(ra.approver_faculty_id, u.faculty_id)
      WHERE ra.request_id = $1
      ORDER BY ra.approval_level`,
    [requestId],
  );
  return rows;
}

/** Names of the users who can act at the current level (for display). */
async function names(db, userIds) {
  if (!userIds.length) return [];
  const { rows } = await db.query(
    `SELECT COALESCE(f.name, u.username) AS name
       FROM users u LEFT JOIN faculty f ON f.faculty_id = u.faculty_id
      WHERE u.user_id = ANY($1::bigint[]) ORDER BY 1`,
    [userIds],
  );
  return rows.map((r) => r.name);
}

async function listMine(db, { userId, childIds }, { page, pageSize, status }) {
  const params = [userId, childIds, status || null, pageSize, (page - 1) * pageSize];
  const where = `(r.requester_user_id = $1
                  OR r.about_student_id = ANY($2::varchar[])
                  OR r.requester_student_id = ANY($2::varchar[]))
                 AND ($3::text IS NULL OR r.status = $3)`;
  const { rows } = await db.query(
    `SELECT ${SUMMARY_SELECT}, count(*) OVER () AS total_count
       ${SUMMARY_FROM}
      WHERE ${where}
      ORDER BY r.created_at DESC, r.request_id DESC
      LIMIT $4 OFFSET $5`,
    params,
  );
  return rows;
}

/** Requests raised on behalf of a section (by a CR or the class teacher). */
async function listForSection(db, sectionId, { page, pageSize, status }) {
  const { rows } = await db.query(
    `SELECT ${SUMMARY_SELECT}, count(*) OVER () AS total_count
       ${SUMMARY_FROM}
      WHERE r.on_behalf_of_section_id = $1 AND ($2::text IS NULL OR r.status = $2)
      ORDER BY r.created_at DESC, r.request_id DESC
      LIMIT $3 OFFSET $4`,
    [sectionId, status || null, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

async function sectionRequestCounts(db, sectionId) {
  const { rows } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE status IN ('submitted', 'under_review'))::int AS open,
            COUNT(*) FILTER (WHERE status = 'approved')::int AS approved,
            COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected
       FROM requests WHERE on_behalf_of_section_id = $1`,
    [sectionId],
  );
  return rows[0];
}

/** Requests waiting for this user's decision (same rule as the inbox). */
async function inboxCount(db, userId) {
  return (await inboxCounts(db, userId)).pending;
}

/** { pending, overdue } — overdue: past escalate_after. */
async function inboxCounts(db, userId) {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS pending, COUNT(*) FILTER (WHERE r.escalate_after < NOW())::int AS overdue
       FROM requests r WHERE ${currentApproverSql('$1')}`, [userId],
  );
  return rows[0];
}

async function listInbox(db, { userId }, { page, pageSize, view, category }) {
  const where = view === 'decided'
    ? `EXISTS (SELECT 1 FROM request_approvals ra
                WHERE ra.request_id = r.request_id AND ra.approver_user_id = $1)`
    : currentApproverSql('$1');
  const { rows } = await db.query(
    `SELECT ${SUMMARY_SELECT}, count(*) OVER () AS total_count
       ${SUMMARY_FROM}
      WHERE ${where} AND ($2::text IS NULL OR t.category = $2)
      ORDER BY ${view === 'decided' ? 'r.updated_at DESC' : 'r.escalate_after ASC NULLS LAST, r.created_at'}, r.request_id
      LIMIT $3 OFFSET $4`,
    [userId, category || null, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

// ─── Notifications and audit ────────────────────────────────────────────────

async function notify(db, userIds, { title, message, requestId }) {
  const ids = [...new Set(userIds.filter((x) => x != null))];
  if (!ids.length) return;
  await db.query(
    `INSERT INTO notifications (user_id, title, message, category, entity_type, entity_id)
     SELECT u, $2, $3, 'request', 'request', $4 FROM unnest($1::bigint[]) AS u`,
    [ids, title.slice(0, 255), message, String(requestId)],
  );
}

async function audit(db, userId, action, requestId, details) {
  await db.query(
    `INSERT INTO audit_logs (user_id, action, module, record_id, new_value)
     VALUES ($1, $2, 'requests', $3, $4::jsonb)`,
    [userId || null, action, String(requestId), JSON.stringify(details || {})],
  );
}

module.exports = {
  OPEN,
  listTypes,
  findType, decisionRules, setDecisionPoint,
  typeAppliesTo,
  routesFor,
  sectionDepartment,
  studentSection,
  isLinkedChild,
  linkedChildren,
  staffLabs,
  routingContext,
  holdersFor,
  insertRequest,
  insertApproval,
  setCurrent,
  closeLevel,
  finish,
  stopEscalation,
  lockOpen,
  levelStartedAt,
  dueForEscalation,
  isCurrentApprover,
  canView,
  findSummary,
  timeline,
  names,
  listMine,
  listForSection,
  inboxCount,
  inboxCounts,
  sectionRequestCounts,
  listInbox,
  notify,
  audit,
};
