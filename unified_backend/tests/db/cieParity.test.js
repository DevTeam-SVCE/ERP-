/**
 * D6 — CIE parity with the exam module.
 *
 * The exam module (SVCE-EXAM-ERP backend/src/routes/academics.js, evaluate())
 * receives ia_marks and assignment_marks out of 50 and computes:
 *   half(v) = Math.round(v * 5) / 10                 // /50 → /25, one decimal
 *   cie     = Math.round((ia25 + cca25) * 10) / 10   // null part counts as 0
 * This test feeds every possible (IA1, IA2) pair and a range of assignment
 * scores through v_cie_marks (SVCE settings: 2 tests × 20, sum of graded
 * assignments) and checks that the ERP's ia_scaled / assignment_scaled / cie
 * equal what the exam module would compute from the ia_marks /
 * assignment_marks the ERP feeds it. IA3 never changes anything.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withRollback, closePool } = require('./_db');
const { makeSection } = require('./fixtures');

// Port of the exam module's evaluate() arithmetic.
const half = (v) => (v === null ? null : Math.round(v * 5) / 10);
const examCie = (ia, asg) => {
  const ia25 = half(ia);
  const cca25 = half(asg);
  return ia25 === null && cca25 === null ? null : Math.round(((ia25 ?? 0) + (cca25 ?? 0)) * 10) / 10;
};
const num = (v) => (v === null ? null : Number(v));

test.after(closePool);

test('v_cie_marks matches the exam module evaluate() arithmetic', { skip: SKIP }, async (t) => {
  await withRollback(async ({ sql }) => {
    const fx = await makeSection(sql, { tag: 'CP' });
    await sql(
      `UPDATE academic_settings SET ia_tests_counted = 2, ia_test_max_marks = 20, ia_feed_out_of = 50,
              ia_scaled_max = 25, assignment_feed_out_of = 50, assignment_scaled_max = 25,
              assignment_combine_method = 'sum', cie_max = 50, min_cie = 20,
              component_decimals = 2, cie_decimals = 1
        WHERE academic_year = $1`, [fx.year],
    );
    const sid = fx.students[0];
    await sql('INSERT INTO ia_marks (student_id, class_id, ia1, ia2) VALUES ($1, $2, 0, 0)', [sid, fx.classId]);
    const read = async () => (await sql(
      `SELECT ia_marks, assignment_marks, ia_scaled, assignment_scaled, cie
         FROM v_cie_marks WHERE student_id = $1 AND class_id = $2`, [sid, fx.classId],
    )).rows[0];

    await t.test('no graded assignment: every IA1 × IA2 pair (441 cases)', async () => {
      const mismatches = [];
      for (let ia1 = 0; ia1 <= 20; ia1 += 1) {
        for (let ia2 = 0; ia2 <= 20; ia2 += 1) {
          await sql('UPDATE ia_marks SET ia1 = $1, ia2 = $2 WHERE student_id = $3 AND class_id = $4',
            [ia1, ia2, sid, fx.classId]);
          const r = await read();
          const ia = num(r.ia_marks);
          assert.equal(r.assignment_marks, null);
          const want = { ia_scaled: half(ia), cie: examCie(ia, null) };
          const got = { ia_scaled: num(r.ia_scaled), cie: num(r.cie) };
          if (want.ia_scaled !== got.ia_scaled || want.cie !== got.cie) {
            mismatches.push({ ia1, ia2, ia_marks: ia, want, got });
          }
          // ia_marks is IA1+IA2 out of 40, scaled to 50 — never divided by 3
          assert.equal(ia, Math.round(((ia1 + ia2) / 40) * 50 * 100) / 100);
        }
      }
      assert.deepEqual(mismatches, []);
    });

    await t.test('IA3 is ignored', async () => {
      await sql('UPDATE ia_marks SET ia1 = 17, ia2 = 13, ia3 = NULL WHERE student_id = $1 AND class_id = $2', [sid, fx.classId]);
      const before = await read();
      await sql('UPDATE ia_marks SET ia3 = 2 WHERE student_id = $1 AND class_id = $2', [sid, fx.classId]);
      assert.deepEqual(await read(), before);
    });

    await t.test('graded assignments: two assignments of 10 and 15, every score pair', async () => {
      const a1 = (await sql(
        `INSERT INTO assignments (class_id, title, marks, status) VALUES ($1, 'A1', 10, 'Graded') RETURNING assignment_id`,
        [fx.classId],
      )).rows[0].assignment_id;
      const a2 = (await sql(
        `INSERT INTO assignments (class_id, title, marks, status) VALUES ($1, 'A2', 15, 'Graded') RETURNING assignment_id`,
        [fx.classId],
      )).rows[0].assignment_id;
      await sql('INSERT INTO assignment_submissions (assignment_id, student_id, marks) VALUES ($1, $3, 0), ($2, $3, 0)',
        [a1, a2, sid]);

      const mismatches = [];
      for (let m1 = 0; m1 <= 10; m1 += 1) {
        for (let m2 = 0; m2 <= 15; m2 += 1) {
          await sql('UPDATE assignment_submissions SET marks = $1 WHERE assignment_id = $2 AND student_id = $3', [m1, a1, sid]);
          await sql('UPDATE assignment_submissions SET marks = $1 WHERE assignment_id = $2 AND student_id = $3', [m2, a2, sid]);
          const r = await read();
          const ia = num(r.ia_marks);
          const asg = num(r.assignment_marks);
          assert.equal(asg, Math.round(((m1 + m2) / 25) * 50 * 100) / 100, 'sum of graded assignments, out of 50');
          const want = { ia_scaled: half(ia), assignment_scaled: half(asg), cie: examCie(ia, asg) };
          const got = { ia_scaled: num(r.ia_scaled), assignment_scaled: num(r.assignment_scaled), cie: num(r.cie) };
          if (JSON.stringify(want) !== JSON.stringify(got)) mismatches.push({ m1, m2, ia, asg, want, got });
        }
      }
      assert.deepEqual(mismatches, []);
    });

    await t.test('numbers come from academic_settings (assignment average method)', async () => {
      await sql(`UPDATE academic_settings SET assignment_combine_method = 'average' WHERE academic_year = $1`, [fx.year]);
      await sql('UPDATE assignment_submissions SET marks = 10 WHERE student_id = $1 AND marks <= 10', [sid]);
      await sql('UPDATE assignment_submissions sub SET marks = 0 FROM assignments a WHERE a.assignment_id = sub.assignment_id AND a.marks = 15 AND sub.student_id = $1', [sid]);
      const r = await read();
      // average of 10/10 and 0/15 = 50 % → 25.00 / 50
      assert.equal(num(r.assignment_marks), 25);
    });
  });
});
