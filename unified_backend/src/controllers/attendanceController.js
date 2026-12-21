/**
 * Attendance Controller
 * Attendance is taken PER PERIOD (z_021, D4):
 *   attendance(attendance_id, student_id, class_id, attendance_date, period 1–8,
 *              status CHECK('Present','Absent'), remarks, created_at, updated_at)
 *   UNIQUE (student_id, class_id, attendance_date, period)
 * A multi-period lab is one record per period. Attendance % = periods attended /
 * periods conducted. Once a class's attendance is submitted / finalised the DB
 * lock (z_022) rejects changes with EL423 → HTTP 423.
 *
 * No standalone subject column — subject is derived via class_id JOIN
 *
 * Every endpoint here is reached with nothing more than `authenticate` — no
 * role or ownership check — so every one of them is scoped to the requesting
 * faculty's own classes (isOwnClass), except an actual admin token.
 */

const pool = require('../config/db').pool;
const { isOwnClass, ownsAllClasses } = require('../utils/classOwnership');
const { logActivity } = require('../services/activityAudit.helper');
const { sendDbError } = require('../utils/dbErrors');

const MAX_PERIOD = 8;   // matches attendance.period CHECK and timetable.period

/** Integer 1..MAX_PERIOD, or null when invalid. */
function parsePeriod(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= MAX_PERIOD ? n : null;
}

// GET /attendance?class_id=X&date=YYYY-MM-DD[&period=N]
// class_id is optional: when omitted, the result is scoped to the
// requesting faculty's own classes (or, for an admin token, to every
// class) instead of being rejected — the faculty portal's "All Classes"
// filter relies on this to load its default view.
const getAttendance = async (req, res) => {
  const { class_id, date, student_id, period } = req.query;
  if (period !== undefined && parsePeriod(period) === null) {
    return res.status(400).json({ message: `period must be an integer from 1 to ${MAX_PERIOD}.` });
  }

  if (class_id && !req.user.isAdmin && !(await isOwnClass(class_id, req.user.id))) {
    return res.status(403).json({ message: 'Access denied. That class is not assigned to you.' });
  }

  try {
    const conditions = [];
    const params = [];
    let idx = 1;

    if (class_id) {
      conditions.push(`a.class_id = $${idx++}`);
      params.push(class_id);
    } else if (!req.user.isAdmin) {
      conditions.push(
        `a.class_id IN (SELECT c.class_id FROM classes c JOIN faculty f ON f.faculty_id = c.faculty_id WHERE f.employee_id = $${idx++})`,
      );
      params.push(req.user.id);
    }

    if (date)       { conditions.push(`a.attendance_date = $${idx++}`); params.push(date); }
    if (student_id) { conditions.push(`a.student_id  = $${idx++}`); params.push(student_id); }
    if (period !== undefined) { conditions.push(`a.period = $${idx++}`); params.push(parsePeriod(period)); }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await pool.query(
      `SELECT a.*,
              s.name  AS student_name,
              s.usn   AS student_usn,
              sub.subject_name, sub.subject_code
       FROM attendance a
       JOIN students s   ON s.library_id  = a.student_id
       JOIN classes c    ON c.class_id    = a.class_id
       JOIN subjects sub ON sub.subject_id = c.subject_id
       ${where}
       ORDER BY a.attendance_date DESC, a.period, s.name`,
      params,
    );
    res.json(result.rows);
  } catch (err) {
    if (sendDbError(res, err)) return;
    res.status(500).json({ message: err.message });
  }
};

// POST /attendance  — single record UPSERT
const saveAttendance = async (req, res) => {
  const { student_id, class_id, attendance_date, status, remarks } = req.body;
  const period = parsePeriod(req.body.period);

  if (!student_id || !class_id || !attendance_date || !status) {
    return res.status(400).json({ message: 'student_id, class_id, attendance_date, period and status are required.' });
  }
  if (period === null) {
    return res.status(400).json({ message: `period is required and must be an integer from 1 to ${MAX_PERIOD}.` });
  }
  if (!['Present', 'Absent'].includes(status)) {
    return res.status(400).json({ message: 'status must be Present or Absent.' });
  }
  if (!req.user.isAdmin && !(await isOwnClass(class_id, req.user.id))) {
    return res.status(403).json({ message: 'Access denied. That class is not assigned to you.' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO attendance (student_id, class_id, attendance_date, period, status, remarks)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (student_id, class_id, attendance_date, period)
       DO UPDATE SET status = EXCLUDED.status, remarks = EXCLUDED.remarks
       RETURNING *`,
      [student_id, class_id, attendance_date, period, status, remarks || null],
    );
    res.json(result.rows[0]);
  } catch (err) {
    if (sendDbError(res, err)) return;
    res.status(500).json({ message: err.message });
  }
};

// POST /attendance/bulk  — array of records
const saveAttendanceBulk = async (req, res) => {
  const { records } = req.body;

  if (!Array.isArray(records) || !records.length) {
    return res.status(400).json({ message: 'records array is required.' });
  }
  const badIndex = records.findIndex((r) => !r || !r.student_id || !r.class_id || !r.attendance_date
    || !['Present', 'Absent'].includes(r.status) || parsePeriod(r.period) === null);
  if (badIndex !== -1) {
    return res.status(400).json({
      message: `records[${badIndex}] needs student_id, class_id, attendance_date, status (Present/Absent) and period 1–${MAX_PERIOD}.`,
    });
  }

  if (!req.user.isAdmin) {
    const classIds = records.map((r) => r.class_id);
    if (!(await ownsAllClasses(classIds, req.user.id))) {
      return res.status(403).json({ message: 'Access denied. One or more classes are not assigned to you.' });
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const r of records) {
      await client.query(
        `INSERT INTO attendance (student_id, class_id, attendance_date, period, status, remarks)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (student_id, class_id, attendance_date, period)
         DO UPDATE SET status = EXCLUDED.status, remarks = EXCLUDED.remarks`,
        [r.student_id, r.class_id, r.attendance_date, parsePeriod(r.period), r.status, r.remarks || null],
      );
    }
    await client.query('COMMIT');
    res.json({ message: `${records.length} attendance records saved.` });
    // Best-effort audit — one log entry per bulk save (not per student row)
    logActivity({
      performedBy: req.user.id,
      departmentCode: req.user.departmentCode,
      action: 'MARK_ATTENDANCE',
      module: 'attendance',
      recordId: null,
      details: {
        class_id: records[0]?.class_id,
        date: records[0]?.attendance_date,
        periods: [...new Set(records.map((r) => parsePeriod(r.period)))].sort(),
        count: records.length,
      },
    }).catch(() => {});
  } catch (err) {
    await client.query('ROLLBACK');
    if (sendDbError(res, err)) return;
    res.status(500).json({ message: err.message });
  } finally {
    client.release();
  }
};

// GET /attendance/class-statistics  — attendance % for each class of the requesting faculty
const getClassStatistics = async (req, res) => {
  try {
    // Get all classes for this faculty
    const classesResult = await pool.query(
      `SELECT c.class_id, sub.subject_name, sub.subject_code,
              sec.section_name AS section_name, sem.semester_number
       FROM classes c
       JOIN faculty f    ON f.faculty_id = c.faculty_id
       JOIN subjects sub ON sub.subject_id = c.subject_id
       JOIN sections sec ON sec.section_id = c.section_id
       JOIN semesters sem ON sem.semester_id = c.semester_id
       WHERE f.employee_id = $1`,
      [req.user.id]
    );

    const classes = classesResult.rows;

    // For each class, calculate attendance percentage
    const statistics = await Promise.all(
      classes.map(async (cls) => {
        // One row = one student in one period, so present / total rows is the
        // class's period-weighted attendance %.
        const attendanceResult = await pool.query(
          `SELECT
             COUNT(*) FILTER (WHERE status = 'Present')     AS present_count,
             COUNT(*)                                       AS total_count,
             COUNT(DISTINCT student_id)                     AS student_count,
             COUNT(DISTINCT (attendance_date, period))      AS periods_conducted
           FROM attendance
           WHERE class_id = $1`,
          [cls.class_id]
        );

        const stats = attendanceResult.rows[0];
        const totalCount = parseInt(stats.total_count) || 0;
        const presentCount = parseInt(stats.present_count) || 0;
        const studentCount = parseInt(stats.student_count) || 0;
        const periodsConducted = parseInt(stats.periods_conducted) || 0;

        const attendancePercent = totalCount > 0
          ? Math.round((presentCount / totalCount) * 100)
          : null;

        return {
          class_id: cls.class_id,
          subject_name: cls.subject_name,
          subject_code: cls.subject_code,
          semester: cls.semester_number,
          section: cls.section_name,
          attendancePercent,
          studentCount,
          periodsConducted,
        };
      })
    );

    res.json(statistics);
  } catch (err) {
    console.error('Error fetching class statistics:', err);
    res.status(500).json({ message: err.message });
  }
};

module.exports = { getAttendance, saveAttendance, saveAttendanceBulk, getClassStatistics };
