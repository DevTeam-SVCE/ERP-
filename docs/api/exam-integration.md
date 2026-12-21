# Exam module integration — `/api/integration/exam`

The exam module (SVCE-EXAM-ERP, separate database) is a separate system. The ERP
only **feeds** it: students, HOD-approved IA / CIE, finalised attendance, fee
clearance and eligibility; and **receives** published results. No timetables,
hall tickets, seating or evaluation here.

**Auth:** `X-Integration-Key: <key>` — an `integration_clients` row (z_030)
with a hashed key, allowed scopes and optional IP allow-list. User tokens are
refused on these routes and integration keys are refused everywhere else.

| Method | Path | Scope | Source |
|---|---|---|---|
| GET | `/integration/exam/rules?academicYear=` | `exam_feed:read` | `exam_feed.v_rules` |
| GET | `/integration/exam/students?academicYear=&deptCode=&semester=` | `exam_feed:read` | `exam_feed.v_students` |
| GET | `/integration/exam/ia-marks?academicYear=&deptCode=&semester=&section=` | `exam_feed:read` | `exam_feed.v_final_ia_marks` — **HOD-approved only** |
| GET | `/integration/exam/attendance?…` | `exam_feed:read` | `exam_feed.v_attendance_summary` — **finalised only** |
| GET | `/integration/exam/fee-clearance?academicYear=` | `exam_feed:read` | `exam_feed.v_fee_clearance` |
| GET | `/integration/exam/eligibility?academicYear=&deptCode=&semester=` | `exam_feed:read` | `exam_feed.v_exam_eligibility` |
| POST | `/integration/exam/results` | `exam_results:write` | ✎ batch upsert via `withExamResultsWriter('exam_module')` |

Lists are paginated (`pageSize` up to 1000 here) and accept `updatedSince`
(ISO timestamp) for incremental sync.

Field names match the exam module's `academics.js`: `ia_marks`,
`assignment_marks` (out of 50), `ia_scaled`, `assignment_scaled`, `cie`
(out of 50), `attendance_pct`, `min_attendance`, `condonation_min`, `min_cie`,
`require_fee_paid`; result strings `Eligible`, `Condonation`, `Not Eligible`,
`Marks pending`. Students are keyed by `usn` and `admission_no` (= ERP
`library_id`), subjects by `subject_code`.

## GET /integration/exam/ia-marks

```json
{
  "success": true,
  "data": [
    { "usn": "1SV22CS004", "admission_no": "56676", "subject_code": "21CS51", "dept_code": "CSE", "semester": 5, "section": "A",
      "academic_year": "2026-27", "ia_marks": 42.5, "assignment_marks": 40.0, "ia_scaled": 21.3, "assignment_scaled": 20.0,
      "cie": 41.3, "cie_out_of": 50, "approved_at": "2026-11-24T07:00:00Z" }
  ],
  "meta": { "page": 1, "pageSize": 1000, "total": 2412 }
}
```

## POST /integration/exam/results

```json
{
  "batchId": "SEE-2026-ODD-01",
  "results": [
    { "usn": "1SV22CS004", "subject_code": "21CS51", "academic_year": "2026-27", "exam_type": "SEE", "attempt": 1,
      "marks_obtained": 71, "max_marks": 100, "grade": "A", "result_status": "pass", "published_at": "2026-07-20" }
  ]
}
```

**200** `{ inserted, updated, rejected: [ { index, usn, subject_code, reason } ] }`.
The whole batch is one transaction; unknown USN / subject rows are rejected and
listed, not silently skipped. Rows are stamped `source = exam_module`,
`import_batch_id = batchId`.
