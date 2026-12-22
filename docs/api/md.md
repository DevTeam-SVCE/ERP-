# MD portal — `/api/md`

Built in Phase 3 step 12. Access for every endpoint: role `md` on an
**MD-portal** session (another session of the same person → 403). Scope:
college, read-only. **Totals only** (decision Q3): no response contains a
name, USN, library id, phone, email or any single-student row —
`tests/db/mdPortal.test.js` scans every MD response for personal keys and for
the seeded students' and applicants' actual values. The MD has no access to
named lists elsewhere (`/principal/*`, `/fees/*` → 403). Frontend
follow-ups: [FRONTEND_CHANGES.md](../FRONTEND_CHANGES.md).

Every endpoint takes `?academicYear=YYYY-YY` (default: the latest year with
classes). Money is a string with two decimals.

| Method | Path | Notes |
|---|---|---|
| GET | `/md/dashboard` | headline, five-year trend (the year and the four before), per department |
| GET | `/md/admissions` | totals + intake vs filled by program / branch / quota (`v_md_admission_intake`) |
| GET | `/md/fees` | demanded / collected / outstanding / overdue / collection %, by department and head |
| GET | `/md/results` | pass % by department |
| GET | `/md/placements` | offers, students placed, highest / average package by department |

Definitions:
- **Results**: published results only; latest attempt per student × subject
  (SEE, backlog, supplementary); a student passes the year when every such
  subject is a pass (`basis: "students passing every subject"`). Display
  label: **"Students who passed all subjects"** (`labels.passPercent` on the
  dashboard, `headline.results.label`, `label` on `/md/results`).
  (The dean / principal count subject attempts instead: "Subject pass rate".)
- **Placements**: offers not revoked, internships excluded;
  `studentsPlaced` = distinct students with an offered / accepted / joined
  job; average over those offers. Same rules as the principal portal.
- **Fill %**: filled / sanctioned seats (`admission_intake`; filled =
  students with that admission year, program, branch and quota).

## GET /md/dashboard

```json
{
  "success": true,
  "data": {
    "academicYear": "2026-27",
    "headline": {
      "intake": { "sanctioned": 720, "filled": 684, "fillPercent": 95.0, "applications": 1200, "admitted": 690 },
      "fees": { "currency": "INR", "demanded": "48200000.00", "collected": "39150000.00", "outstanding": "9050000.00",
                "overdue": "1200000.00", "collectionPercent": 81.2 },
      "results": { "label": "Students who passed all subjects", "basis": "students passing every subject", "appeared": 2210, "passed": 1798, "passPercent": 81.4 },
      "placements": { "offers": 214, "studentsPlaced": 188, "highestLpa": 24.0, "averageLpa": 6.8 }
    },
    "trend": [
      { "academicYear": "2022-23", "fillPercent": 91.3, "collectionPercent": 88.0, "passPercent": 78.9, "studentsPlaced": 161 },
      { "academicYear": "2026-27", "fillPercent": 95.0, "collectionPercent": 81.2, "passPercent": 81.4, "studentsPlaced": 188 }
    ],
    "byDepartment": [
      { "code": "CSE", "students": 412, "fillPercent": 100.0, "collectionPercent": 84.5, "passPercent": 83.0, "studentsPlaced": 71 }
    ]
  }
}
```

A percentage is `null` where there is nothing to divide by.
