/**
 * Requests engine (BACKEND_PLAN §4 step 2, decisions Q6; docs/api/requests.md).
 *
 * Routing: request_routes gives the chain for (requester kind × category),
 * or for the request type when it has its own chain (z_034, e.g. Branch Change).
 * The request sits at one level at a time; a level with no active approver
 * (or whose only approver is the requester) is recorded as `skipped`.
 *
 *   approve  — at or above the request's decision point: request approved.
 *              Below it: a recommendation, the request moves up. The
 *              decision point comes from request_decision_rules (type,
 *              requester kind, length in days → decision role), resolved
 *              once when the request is raised (z_032).
 *   reject   — closes the request at any level.
 *   forward  — moves up without a recommendation (remarks required).
 *   withdraw — the requester, while open.
 *   escalate — automatically when a level is overdue (escalate_after_days of
 *              the route, default 3), or by the requester ("escalate now")
 *              24 hours after the request reached the level. Resolved and
 *              withdrawn requests are never escalated. Old and new approvers
 *              (and the requester) are notified.
 *
 * The escalation job holds a database advisory lock while it runs and locks
 * each row with SKIP LOCKED, so two runs (two timers, two servers) can never
 * escalate the same request twice.
 */

const { pool, withTransaction } = require('../config/db');
const { ApiError } = require('../utils/response');
const { logger } = require('../utils/logger');
const repo = require('../repositories/requestRepository');

const ESCALATE_NOW_AFTER_HOURS = 24;
const ESCALATION_LOCK_SQL = "hashtext('svce_erp_request_escalation')";

const notFound = () => new ApiError(404, 'Request not found.', null, 'NOT_FOUND');
const stepNotAllowed = (message) => new ApiError(409, message, null, 'WORKFLOW_STEP_NOT_ALLOWED');

// ─── Who is asking ──────────────────────────────────────────────────────────

/** Requester kind for the session's portal, or null when this portal cannot raise requests. */
function requesterKind(principal) {
  switch (principal.portal) {
    case 'student': return principal.student ? 'student' : null;
    case 'parent': return principal.parent ? 'parent' : null;
    case 'lab': return principal.staff ? 'staff' : null;
    case 'faculty':
    case 'hod':
    case 'dean':
    case 'principal':
      return principal.faculty ? 'faculty' : null;
    default: return null;
  }
}

const holdsRole = (principal, role, test = () => true) => principal.roles.some((r) => r.role === role && test(r));

// ─── Routing ────────────────────────────────────────────────────────────────

/**
 * Move the request to the first level >= fromLevel that has an approver.
 * Inserts `skipped` rows for empty levels. Returns { level, route, holders }
 * or null when no remaining level has an approver.
 */
async function routeFrom(db, ctx, routes, fromLevel, status) {
  for (const route of routes.filter((r) => r.level >= fromLevel)) {
    // eslint-disable-next-line no-await-in-loop
    const holders = (await repo.holdersFor(db, route, ctx)).filter((u) => u !== ctx.requesterUserId);
    if (holders.length === 0) {
      // eslint-disable-next-line no-await-in-loop
      await repo.insertApproval(db, {
        requestId: ctx.requestId, level: route.level, role: route.approver_role,
        status: 'skipped', remarks: 'No active approver at this level',
      });
      continue; // eslint-disable-line no-continue
    }
    // eslint-disable-next-line no-await-in-loop
    const dueAt = await repo.insertApproval(db, {
      requestId: ctx.requestId, level: route.level, role: route.approver_role, dueDays: route.escalate_after_days,
    });
    // eslint-disable-next-line no-await-in-loop
    await repo.setCurrent(db, ctx.requestId, {
      level: route.level, route, scope: ctx, dueAt, status,
    });
    return { level: route.level, route, holders };
  }
  return null;
}

/** Does any level above `level` have an approver (other than the requester)? No writes. */
async function hasApproverAbove(db, ctx, routes, level) {
  for (const route of routes.filter((r) => r.level > level)) {
    // eslint-disable-next-line no-await-in-loop
    const holders = (await repo.holdersFor(db, route, ctx)).filter((u) => u !== ctx.requesterUserId);
    if (holders.length) return true;
  }
  return false;
}

const label = (summary) => `${summary.type_name}: ${summary.subject}`;

// ─── Create ─────────────────────────────────────────────────────────────────

/** Inclusive calendar days between two YYYY-MM-DD dates, or null. */
function spanDays(fromDate, toDate) {
  if (!fromDate) return null;
  const from = Date.parse(`${String(fromDate).slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${String(toDate || fromDate).slice(0, 10)}T00:00:00Z`);
  return Math.round((to - from) / 86400000) + 1;
}

/**
 * Level whose approval decides the request. The first matching rule (most
 * specific; a rule with max_days applies only when the request's length is
 * known and within it) names a role; the decision point is that role's level
 * in this chain. A role not in the chain → the top level (never lower than
 * asked). No rule → request_types.decision_level, capped at the top level.
 */
async function resolveDecisionPoint(db, { type, kind, routes, fromDate, toDate }) {
  const top = routes[routes.length - 1];
  const days = spanDays(fromDate, toDate);
  const rules = await repo.decisionRules(db, type.request_type_id, kind);
  const rule = rules.find((r) => r.max_days == null || (days != null && days <= r.max_days));
  if (!rule) {
    const level = Math.min(Number(type.decision_level) || 1, top.level);
    return { level, role: routes.find((r) => r.level === level).approver_role, ruleId: null, days };
  }
  const route = routes.find((r) => r.approver_role === rule.decision_role) || top;
  return { level: route.level, role: route.approver_role, ruleId: rule.rule_id, days };
}

async function createRequest(principal, body) {
  const kind = requesterKind(principal);
  if (!kind) throw new ApiError(403, 'Requests cannot be raised from this portal.', null, 'FORBIDDEN');

  const type = await repo.findType(pool, body.requestTypeId);
  if (!type || !type.is_active || !repo.typeAppliesTo(type, kind)) {
    throw new ApiError(400, 'This request type is not available to you.',
      [{ field: 'requestTypeId', message: 'Not available for this requester' }], 'VALIDATION_FAILED');
  }

  if (type.requires_dates && !body.fromDate) {
    throw new ApiError(400, 'This request needs a from date (and to date for more than one day).',
      [{ field: 'fromDate', message: 'Required for this request type' }], 'VALIDATION_FAILED');
  }

  const fields = {
    requestTypeId: Number(body.requestTypeId),
    requesterUserId: principal.userId,
    kind,
    subject: body.subject,
    description: body.description,
    attachmentUrl: body.attachmentUrl,
    fromDate: body.fromDate,
    toDate: body.toDate,
  };
  const onBehalf = body.onBehalfOfSectionId != null ? Number(body.onBehalfOfSectionId) : null;

  if (kind === 'student') {
    fields.requesterStudentId = principal.student.libraryId;
    if (onBehalf != null) {
      if (!holdsRole(principal, 'cr', (r) => r.sectionId === onBehalf)) {
        throw new ApiError(403, 'Only an active CR of that section can raise a class request.', null, 'FORBIDDEN');
      }
      if (!type.allows_section_requests) {
        throw new ApiError(400, 'This request type cannot be raised for the whole section.',
          [{ field: 'requestTypeId', message: 'Not a section request type' }], 'VALIDATION_FAILED');
      }
      fields.onBehalfOfSectionId = onBehalf;
    }
  } else if (kind === 'faculty') {
    fields.requesterFacultyId = principal.faculty.facultyId;
    if (onBehalf != null) {
      if (!holdsRole(principal, 'class_teacher', (r) => r.sectionId === onBehalf)) {
        throw new ApiError(403, 'Only the class teacher of that section can raise a request for it.', null, 'FORBIDDEN');
      }
      fields.onBehalfOfSectionId = onBehalf;
    }
  } else if (onBehalf != null) {
    throw new ApiError(400, 'onBehalfOfSectionId is for CRs and class teachers.',
      [{ field: 'onBehalfOfSectionId' }], 'VALIDATION_FAILED');
  }

  if (kind === 'parent') {
    if (!body.aboutStudentId) {
      throw new ApiError(400, 'Choose the child this request is about.',
        [{ field: 'aboutStudentId', message: 'Required for parents' }], 'VALIDATION_FAILED');
    }
    if (!await repo.isLinkedChild(pool, principal.parent.parentId, String(body.aboutStudentId))) throw notFound();
    fields.aboutStudentId = String(body.aboutStudentId);
  } else if (body.aboutStudentId) {
    throw new ApiError(400, 'aboutStudentId is for parents.', [{ field: 'aboutStudentId' }], 'VALIDATION_FAILED');
  }

  if (kind === 'staff') {
    const labs = await repo.staffLabs(pool, principal.staff.staffId);
    const wanted = body.labId != null ? Number(body.labId) : (labs.length === 1 ? labs[0].labId : null);
    if (wanted == null) {
      throw new ApiError(400, 'Choose the lab this request is for.', [{ field: 'labId' }], 'VALIDATION_FAILED');
    }
    if (!labs.some((l) => l.labId === wanted)) throw notFound();
    fields.labId = wanted;
  }

  const routes = await repo.routesFor(pool, kind, type.category, type.request_type_id);
  if (!routes.length) throw stepNotAllowed('No approval route is configured for this request type.');

  const requestId = await withTransaction(async (db) => {
    const id = await repo.insertRequest(db, fields);
    const point = await resolveDecisionPoint(db, {
      type, kind, routes, fromDate: fields.fromDate, toDate: fields.toDate,
    });
    await repo.setDecisionPoint(db, id, point);
    const ctx = await repo.routingContext(db, id);
    const at = await routeFrom(db, ctx, routes, 1, 'submitted');
    if (!at) throw stepNotAllowed('No approver is available for this request right now.');
    const summary = await repo.findSummary(db, id);
    await repo.audit(db, principal.userId, 'REQUEST_CREATED', id, {
      type: type.type_name, kind, level: at.level, approverRole: at.route.approver_role,
      decidesAt: { level: point.level, role: point.role, ruleId: point.ruleId, days: point.days },
    });
    await repo.notify(db, at.holders, {
      title: `New request: ${type.type_name}`,
      message: `${summary.requester_name} — ${summary.subject}`,
      requestId: id,
    });
    return id;
  }, { actorUserId: principal.userId });

  return getRequest(principal, requestId);
}

// ─── Read ───────────────────────────────────────────────────────────────────

function toListItem(r, now = new Date()) {
  const section = r.section_name
    ? `${r.department_code || ''} ${r.semester_number || ''}${r.section_name}`.trim()
    : (r.department_code || null);
  return {
    requestId: Number(r.request_id),
    type: r.type_name,
    category: r.category,
    subject: r.subject,
    status: r.status,
    requester: r.requester_usn ? `${r.requester_name} (${r.requester_usn})` : r.requester_name,
    requesterKind: r.requester_kind,
    section,
    aboutStudent: r.about_student_id
      ? { libraryId: r.about_student_id, name: r.about_student_name, usn: r.about_student_usn } : null,
    level: r.current_level == null ? null : Number(r.current_level),
    approverRole: repo.OPEN.includes(r.status) ? r.current_approver_role : null,
    dueAt: repo.OPEN.includes(r.status) ? r.escalate_after : null,
    overdue: repo.OPEN.includes(r.status) && !!r.escalate_after && new Date(r.escalate_after) < now,
    fromDate: r.from_date,
    toDate: r.to_date,
    createdAt: r.created_at,
  };
}

async function getRequest(principal, requestId) {
  const id = Number(requestId);
  if (!Number.isFinite(id)) throw notFound();
  const viewer = { userId: principal.userId, parentId: principal.parent ? principal.parent.parentId : null };
  if (!await repo.canView(pool, id, viewer)) throw notFound();

  const r = await repo.findSummary(pool, id);
  const steps = await repo.timeline(pool, id);
  const open = repo.OPEN.includes(r.status);

  let current = null;
  if (open && r.current_level != null) {
    const ctx = await repo.routingContext(pool, id);
    const route = { approver_role: r.current_approver_role, scope_rule: null };
    const step = steps.find((s) => Number(s.approval_level) === Number(r.current_level));
    const routes = await repo.routesFor(pool, ctx.kind, ctx.category, ctx.typeId);
    route.scope_rule = (routes.find((x) => x.level === Number(r.current_level)) || {}).scope_rule;
    const holders = route.scope_rule
      ? (await repo.holdersFor(pool, route, ctx)).filter((u) => u !== ctx.requesterUserId) : [];
    current = {
      level: Number(r.current_level),
      approverRole: r.current_approver_role,
      approvers: await repo.names(pool, holders),
      dueAt: r.escalate_after,
      since: step ? step.created_at : null,
    };
  }

  const isRequester = Number(r.requester_user_id) === principal.userId;
  const sinceMs = current && current.since ? Date.now() - new Date(current.since).getTime() : 0;

  return {
    ...toListItem(r),
    description: r.description,
    attachmentUrl: r.supporting_document_url,
    onBehalfOfSectionId: r.on_behalf_of_section_id == null ? null : Number(r.on_behalf_of_section_id),
    finalDecisionAt: r.final_decision_at,
    decidesAt: r.decides_at_level == null ? null
      : { level: Number(r.decides_at_level), approverRole: r.decides_at_role },
    current,
    timeline: steps.map((s) => ({
      level: Number(s.approval_level),
      role: s.approver_role,
      status: s.status,
      by: s.approver_name || null,
      remarks: s.remarks,
      reachedAt: s.created_at,
      decidedAt: s.decided_at,
      escalated: s.escalated === true,
    })),
    actions: {
      canDecide: open && await repo.isCurrentApprover(pool, id, principal.userId),
      canWithdraw: open && isRequester,
      canEscalate: open && isRequester && sinceMs >= ESCALATE_NOW_AFTER_HOURS * 3600 * 1000,
    },
  };
}

const paging = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(q.pageSize, 10) || 20));
  return { page, pageSize };
};

async function listMine(principal, query) {
  const { page, pageSize } = paging(query);
  const childIds = principal.parent ? await repo.linkedChildren(pool, principal.parent.parentId) : [];
  const rows = await repo.listMine(pool, { userId: principal.userId, childIds }, {
    page, pageSize, status: query.status,
  });
  return {
    items: rows.map((r) => toListItem(r)),
    meta: { page, pageSize, total: rows.length ? Number(rows[0].total_count) : 0 },
  };
}

async function inbox(principal, query) {
  const { page, pageSize } = paging(query);
  const view = query.status === 'decided' ? 'decided' : 'pending';
  const rows = await repo.listInbox(pool, { userId: principal.userId }, {
    page, pageSize, view, category: query.category,
  });
  return {
    items: rows.map((r) => toListItem(r)),
    meta: { page, pageSize, total: rows.length ? Number(rows[0].total_count) : 0 },
  };
}

async function listTypes(principal) {
  const kind = requesterKind(principal);
  if (!kind) return [];
  return repo.listTypes(pool, kind);
}

// ─── Decide, withdraw, escalate ─────────────────────────────────────────────

async function assertVisible(principal, id) {
  const viewer = { userId: principal.userId, parentId: principal.parent ? principal.parent.parentId : null };
  if (!await repo.canView(pool, id, viewer)) throw notFound();
}

async function decide(principal, requestId, { decision, remarks }) {
  const id = Number(requestId);
  await assertVisible(principal, id);

  await withTransaction(async (db) => {
    const row = await repo.lockOpen(db, id);
    if (!row || !await repo.isCurrentApprover(db, id, principal.userId)) {
      throw stepNotAllowed('You are not the current approver of this request.');
    }
    const level = Number(row.current_level);
    const ctx = await repo.routingContext(db, id);
    const routes = await repo.routesFor(db, ctx.kind, ctx.category, ctx.typeId);
    const lastLevel = routes.length ? routes[routes.length - 1].level : level;
    // Resolved when raised (z_032); older rows fall back to the type's level.
    const decisionLevel = Math.min(ctx.decidesAtLevel ?? ctx.decisionLevel, lastLevel);
    const summary = await repo.findSummary(db, id);

    if (decision === 'reject') {
      await repo.closeLevel(db, { requestId: id, level, status: 'rejected', approverUserId: principal.userId, remarks });
      await repo.finish(db, id, 'rejected');
      await repo.audit(db, principal.userId, 'REQUEST_REJECTED', id, { level, remarks });
      await repo.notify(db, [ctx.requesterUserId], {
        title: 'Request rejected', message: `${label(summary)} — ${remarks}`, requestId: id,
      });
      return;
    }

    const status = decision === 'approve' ? 'approved' : 'forwarded';
    await repo.closeLevel(db, { requestId: id, level, status, approverUserId: principal.userId, remarks });

    if (decision === 'approve' && level >= decisionLevel) {
      await repo.finish(db, id, 'approved');
      await repo.audit(db, principal.userId, 'REQUEST_APPROVED', id, { level, remarks: remarks || null });
      await repo.notify(db, [ctx.requesterUserId], {
        title: 'Request approved', message: label(summary), requestId: id,
      });
      return;
    }

    const next = await routeFrom(db, ctx, routes, level + 1, 'under_review');
    if (!next) {
      if (decision === 'forward') throw stepNotAllowed('There is no higher level to forward this request to.');
      // Recommended, but no higher approver exists: this approval decides.
      await repo.finish(db, id, 'approved');
      await repo.audit(db, principal.userId, 'REQUEST_APPROVED', id, {
        level, remarks: remarks || null, note: 'no higher approver available',
      });
      await repo.notify(db, [ctx.requesterUserId], {
        title: 'Request approved', message: label(summary), requestId: id,
      });
      return;
    }

    await repo.audit(db, principal.userId,
      decision === 'approve' ? 'REQUEST_RECOMMENDED' : 'REQUEST_FORWARDED', id,
      { fromLevel: level, toLevel: next.level, toRole: next.route.approver_role, remarks: remarks || null });
    await repo.notify(db, next.holders, {
      title: `Request for your decision: ${summary.type_name}`,
      message: `${summary.requester_name} — ${summary.subject}`,
      requestId: id,
    });
    await repo.notify(db, [ctx.requesterUserId], {
      title: 'Request moved up', message: `${label(summary)} is now with the ${next.route.approver_role}.`, requestId: id,
    });
  }, { actorUserId: principal.userId });

  return getRequest(principal, id);
}

async function withdraw(principal, requestId) {
  const id = Number(requestId);
  await assertVisible(principal, id);
  await withTransaction(async (db) => {
    const row = await repo.lockOpen(db, id);
    if (!row) throw stepNotAllowed('This request is already closed.');
    if (Number(row.requester_user_id) !== principal.userId) {
      throw new ApiError(403, 'Only the requester can withdraw a request.', null, 'FORBIDDEN');
    }
    const ctx = await repo.routingContext(db, id);
    const routes = await repo.routesFor(db, ctx.kind, ctx.category, ctx.typeId);
    const route = routes.find((r) => r.level === Number(row.current_level));
    const holders = route ? await repo.holdersFor(db, route, ctx) : [];
    await repo.closeLevel(db, { requestId: id, level: Number(row.current_level), status: 'withdrawn' });
    await repo.finish(db, id, 'withdrawn');
    await repo.audit(db, principal.userId, 'REQUEST_WITHDRAWN', id, { level: Number(row.current_level) });
    const summary = await repo.findSummary(db, id);
    await repo.notify(db, holders, { title: 'Request withdrawn', message: label(summary), requestId: id });
  }, { actorUserId: principal.userId });
  return getRequest(principal, id);
}

/**
 * Move an open request one level up. Used by the job and by "escalate now".
 * Returns { moved: true, from, to } or { moved: false } (no higher approver:
 * the request stays and is not escalated again).
 */
async function escalateLocked(db, id, row, { by, actorUserId = null }) {
  const level = Number(row.current_level);
  const ctx = await repo.routingContext(db, id);
  const routes = await repo.routesFor(db, ctx.kind, ctx.category, ctx.typeId);
  const route = routes.find((r) => r.level === level);
  const oldHolders = route ? (await repo.holdersFor(db, route, ctx)).filter((u) => u !== ctx.requesterUserId) : [];
  const summary = await repo.findSummary(db, id);

  if (!await hasApproverAbove(db, ctx, routes, level)) {
    // Highest available approver already has it: stop the timer, keep the request.
    await repo.stopEscalation(db, id);
    await repo.audit(db, actorUserId, 'REQUEST_ESCALATION_EXHAUSTED', id, { level, by });
    return { moved: false };
  }

  await repo.closeLevel(db, {
    requestId: id, level, status: 'escalated', escalated: true,
    remarks: by === 'requester' ? 'Escalated by the requester' : 'Escalated automatically (overdue)',
  });
  const next = await routeFrom(db, ctx, routes, level + 1, 'under_review');

  await repo.audit(db, actorUserId, 'REQUEST_ESCALATED', id, {
    by, fromLevel: level, toLevel: next.level, toRole: next.route.approver_role,
  });
  const message = `${summary.requester_name} — ${summary.subject}`;
  await repo.notify(db, oldHolders, {
    title: `Request escalated: ${summary.type_name}`,
    message: `${message} (moved to the ${next.route.approver_role})`,
    requestId: id,
  });
  await repo.notify(db, next.holders, {
    title: `Escalated request for your decision: ${summary.type_name}`, message, requestId: id,
  });
  await repo.notify(db, [ctx.requesterUserId], {
    title: 'Request escalated', message: `${label(summary)} is now with the ${next.route.approver_role}.`, requestId: id,
  });
  return { moved: true, from: level, to: next.level };
}

async function escalateNow(principal, requestId) {
  const id = Number(requestId);
  await assertVisible(principal, id);
  await withTransaction(async (db) => {
    const row = await repo.lockOpen(db, id);
    if (!row) throw stepNotAllowed('This request is already closed.');
    if (Number(row.requester_user_id) !== principal.userId) {
      throw new ApiError(403, 'Only the requester can escalate a request.', null, 'FORBIDDEN');
    }
    const since = await repo.levelStartedAt(db, id, Number(row.current_level));
    const waitedMs = since ? Date.now() - new Date(since).getTime() : 0;
    if (waitedMs < ESCALATE_NOW_AFTER_HOURS * 3600 * 1000) {
      throw stepNotAllowed(`You can escalate ${ESCALATE_NOW_AFTER_HOURS} hours after the request reached its current approver.`);
    }
    const result = await escalateLocked(db, id, row, { by: 'requester', actorUserId: principal.userId });
    if (!result.moved) throw stepNotAllowed('This request is already with the highest approver.');
  }, { actorUserId: principal.userId });
  return getRequest(principal, id);
}

/**
 * Escalate every overdue open request once. Safe to run concurrently: a
 * session advisory lock admits one runner, and each row is re-checked under
 * FOR UPDATE SKIP LOCKED inside its own transaction.
 */
async function runEscalations({ limit = 200 } = {}) {
  const client = await pool.connect();
  const result = { locked: false, escalated: 0, exhausted: 0, failed: 0 };
  try {
    const { rows } = await client.query(`SELECT pg_try_advisory_lock(${ESCALATION_LOCK_SQL}) AS ok`);
    if (!rows[0].ok) return { ...result, locked: true };
    try {
      const due = await repo.dueForEscalation(client, limit);
      for (const id of due) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await client.query('BEGIN');
          // eslint-disable-next-line no-await-in-loop
          const row = await repo.lockOpen(client, id, { skipLocked: true, dueOnly: true });
          if (row) {
            // eslint-disable-next-line no-await-in-loop
            const r = await escalateLocked(client, id, row, { by: 'system' });
            if (r.moved) result.escalated += 1; else result.exhausted += 1;
          }
          // eslint-disable-next-line no-await-in-loop
          await client.query('COMMIT');
        } catch (err) {
          // eslint-disable-next-line no-await-in-loop
          await client.query('ROLLBACK').catch(() => {});
          result.failed += 1;
          logger.error(`Request escalation failed for request ${id}: ${err.message}`);
        }
      }
    } finally {
      await client.query(`SELECT pg_advisory_unlock(${ESCALATION_LOCK_SQL})`);
    }
  } finally {
    client.release();
  }
  if (result.escalated || result.failed) logger.info(`Request escalation: ${JSON.stringify(result)}`);
  return result;
}

let timer = null;
function startEscalationJob(intervalMinutes) {
  if (timer || !intervalMinutes) return;
  timer = setInterval(() => {
    runEscalations().catch((err) => logger.error(`Request escalation run failed: ${err.message}`));
  }, intervalMinutes * 60 * 1000);
  if (timer.unref) timer.unref();
}
function stopEscalationJob() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = {
  toListItem,
  createRequest,
  getRequest,
  listMine,
  inbox,
  listTypes,
  decide,
  withdraw,
  escalateNow,
  runEscalations,
  startEscalationJob,
  stopEscalationJob,
  requesterKind,
};
