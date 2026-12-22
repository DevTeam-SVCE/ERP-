/**
 * Database error → HTTP mapping.
 *
 * The Phase 1B migrations enforce business rules in PostgreSQL and raise
 * these custom SQLSTATEs (see database/migrations/z_017 … z_029):
 *
 *   EL423  record is locked (IA / attendance submitted or approved)   → 423
 *   EWF01  workflow step not allowed in the current state             → 409
 *   EFN01  financial record is immutable / would be over-allocated    → 409
 *   EPR03  not permitted (wrong actor, read-only cache, guarded table)→ 403
 *   ELIM1  limit exceeded (e.g. max CRs per section)                  → 409
 *   EVAL1  invalid value (marks above max, missing remarks …)         → 400
 *   ESEC1  student's section is not in the student's department (z_039) → 400
 *   EPRG1  program not offered by the student's department (z_040)   → 400
 *
 * The DB message is written for users ("IA marks of class 3 are locked …")
 * and never contains secrets, so it is passed through as the message.
 */

const CUSTOM = {
  EL423: { status: 423, code: 'LOCKED' },
  EWF01: { status: 409, code: 'WORKFLOW_STEP_NOT_ALLOWED' },
  EFN01: { status: 409, code: 'FINANCIAL_RECORD_IMMUTABLE' },
  EPR03: { status: 403, code: 'NOT_PERMITTED' },
  ELIM1: { status: 409, code: 'LIMIT_EXCEEDED' },
  EVAL1: { status: 400, code: 'INVALID_VALUE' },
  ESEC1: { status: 400, code: 'SECTION_DEPARTMENT_MISMATCH' },
  EPRG1: { status: 400, code: 'PROGRAM_NOT_IN_DEPARTMENT' },
};

const STANDARD = {
  23505: { status: 409, code: 'DUPLICATE', message: 'A record with the same unique value already exists' },
  23503: { status: 409, code: 'REFERENCE_CONFLICT', message: 'The record is referenced by, or references, another record' },
  23502: { status: 400, code: 'REQUIRED_FIELD_MISSING', message: 'Required field is missing' },
  23514: { status: 400, code: 'CONSTRAINT_VIOLATION', message: 'The value breaks a data rule' },
  '22P02': { status: 400, code: 'INVALID_FORMAT', message: 'Invalid data format' },
};

// Named constraints with a message of their own.
const BY_CONSTRAINT = {
  chk_students_academic_year_format: {
    status: 400, code: 'ACADEMIC_YEAR_INVALID', field: 'academicYear',
    message: 'The student\'s academic year must look like 2026-27: send academicYear with this change',
  },
};

/**
 * @param {Error & {code?: string, constraint?: string, column?: string}} err
 * @returns {{status:number, code:string, message:string, details:object|null}|null}
 *          null when err is not a recognised database error.
 */
function mapDbError(err) {
  if (!err || typeof err.code !== 'string') return null;

  const custom = CUSTOM[err.code];
  if (custom) {
    return { status: custom.status, code: custom.code, message: err.message, details: null };
  }

  const named = err.constraint && BY_CONSTRAINT[err.constraint];
  if (named) {
    return { status: named.status, code: named.code, message: named.message, details: { field: named.field } };
  }

  const std = STANDARD[err.code];
  if (std) {
    const details = {};
    if (err.constraint) details.constraint = err.constraint;
    if (err.column) details.field = err.column;
    return {
      status: std.status,
      code: std.code,
      message: std.message,
      details: Object.keys(details).length ? details : null,
    };
  }
  return null;
}

/**
 * For legacy controllers that answer with res.status(...).json({ message }):
 * sends the mapped error and returns true, or returns false so the caller
 * falls back to its own 500 handling.
 */
function sendDbError(res, err) {
  const mapped = mapDbError(err);
  if (!mapped) return false;
  res.status(mapped.status).json({
    success: false,
    message: mapped.message,
    error: { code: mapped.code, message: mapped.message, details: mapped.details },
  });
  return true;
}

module.exports = { mapDbError, sendDbError, CUSTOM_DB_ERRORS: CUSTOM };
