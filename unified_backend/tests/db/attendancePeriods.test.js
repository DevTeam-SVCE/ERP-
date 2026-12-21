/**
 * D4 — attendance per period, through the real controllers.
 *
 *  - period is required (1–8) on single and bulk saves
 *  - the same student / class / date can hold one record per period (labs)
 *  - re-saving the same period updates it (ON CONFLICT on the new key)
 *  - listing filters by period; class statistics report periods conducted
 *  - once the class's attendance is submitted to the class teacher, the DB lock
 *    (z_022) rejects any change and the route answers 423 LOCKED
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, srcRequire, withRollback, mockRes, closePool } = require('./_db');
const { makeSection } = require('./fixtures');

test.after(closePool);

test('attendance is recorded and locked per period', { skip: SKIP }, async (t) => {
  const ctrl = srcRequire('controllers/attendanceController');

  await withRollback(async ({ sql }) => {
    const fx = await makeSection(sql, { tag: 'AP' });
    const user = { id: fx.teacher.employee_id, departmentCode: 'TAP', isAdmin: false };
    const call = async (fn, { body = {}, query = {} } = {}) => {
      const res = mockRes();
      await fn({ body, query, params: {}, user }, res);
      return res;
    };
    const day = '2026-08-03';
    const [s1, s2, s3] = fx.students;

    await t.test('single save without a period → 400', async () => {
      const res = await call(ctrl.saveAttendance, {
        body: { student_id: s1, class_id: fx.classId, attendance_date: day, status: 'Present' },
      });
      assert.equal(res.statusCode, 400);
      assert.match(res.body.message, /period/);
    });

    await t.test('period outside 1–8 → 400', async () => {
      for (const period of [0, 9, 2.5, 'x']) {
        const res = await call(ctrl.saveAttendance, {
          body: { student_id: s1, class_id: fx.classId, attendance_date: day, status: 'Present', period },
        });
        assert.equal(res.statusCode, 400, `period ${period}`);
      }
    });

    await t.test('a two-period lab is two records on the same day', async () => {
      const records = [];
      for (const period of [3, 4]) {
        for (const sid of fx.students) {
          records.push({ student_id: sid, class_id: fx.classId, attendance_date: day, period,
            status: sid === s3 && period === 4 ? 'Absent' : 'Present' });
        }
      }
      const res = await call(ctrl.saveAttendanceBulk, { body: { records } });
      assert.equal(res.statusCode, 200, JSON.stringify(res.body));
      const { rows } = await sql(
        'SELECT period, COUNT(*)::int AS n FROM attendance WHERE class_id = $1 GROUP BY period ORDER BY period',
        [fx.classId],
      );
      assert.deepEqual(rows, [{ period: 3, n: 3 }, { period: 4, n: 3 }]);
    });

    await t.test('bulk save rejects a record without a period', async () => {
      const res = await call(ctrl.saveAttendanceBulk, {
        body: { records: [{ student_id: s1, class_id: fx.classId, attendance_date: day, status: 'Present' }] },
      });
      assert.equal(res.statusCode, 400);
    });

    await t.test('re-saving the same period updates that period only', async () => {
      const res = await call(ctrl.saveAttendance, {
        body: { student_id: s3, class_id: fx.classId, attendance_date: day, period: 3, status: 'Absent' },
      });
      assert.equal(res.statusCode, 200);
      const { rows } = await sql(
        'SELECT period, status FROM attendance WHERE class_id = $1 AND student_id = $2 ORDER BY period',
        [fx.classId, s3],
      );
      assert.deepEqual(rows, [{ period: 3, status: 'Absent' }, { period: 4, status: 'Absent' }]);
    });

    await t.test('listing filters by period and returns the period', async () => {
      const res = await call(ctrl.getAttendance, { query: { class_id: String(fx.classId), period: '4' } });
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.length, 3);
      assert.ok(res.body.every((r) => r.period === 4));
    });

    await t.test('class statistics: periods conducted and period-weighted %', async () => {
      const res = await call(ctrl.getClassStatistics);
      const mine = res.body.find((r) => Number(r.class_id) === Number(fx.classId));
      assert.ok(mine, 'class present in statistics');
      assert.equal(mine.periodsConducted, 2);
      assert.equal(mine.studentCount, 3);
      // 6 student-periods, 2 absent (s3 in both periods) → 4/6 = 67 %
      assert.equal(mine.attendancePercent, 67);
    });

    await t.test('per-student % = periods attended / periods conducted (view)', async () => {
      const { rows } = await sql(
        `SELECT student_id, periods_conducted, periods_attended, attendance_percent
           FROM v_attendance_period_summary WHERE class_id = $1 ORDER BY student_id`,
        [fx.classId],
      );
      assert.deepEqual(rows.map((r) => [r.student_id, Number(r.periods_conducted), Number(r.periods_attended), r.attendance_percent]), [
        [s1, 2, 2, '100.00'], [s2, 2, 2, '100.00'], [s3, 2, 0, '0.00'],
      ]);
    });

    await t.test('after submission the route answers 423 LOCKED', async () => {
      await sql(`SELECT fn_wf_submit_class('ATTENDANCE', $1, $2, 'end of semester')`, [fx.classId, fx.teacher.user_id]);
      const res = await call(ctrl.saveAttendance, {
        body: { student_id: s1, class_id: fx.classId, attendance_date: day, period: 3, status: 'Absent' },
      });
      assert.equal(res.statusCode, 423);
      assert.equal(res.body.error.code, 'LOCKED');
      const bulk = await call(ctrl.saveAttendanceBulk, {
        body: { records: [{ student_id: s1, class_id: fx.classId, attendance_date: '2026-08-04', period: 1, status: 'Present' }] },
      });
      assert.equal(bulk.statusCode, 423);
      const { rows } = await sql(
        'SELECT status FROM attendance WHERE class_id = $1 AND student_id = $2 AND period = 3', [fx.classId, s1],
      );
      assert.equal(rows[0].status, 'Present', 'locked row unchanged');
    });
  });
});
