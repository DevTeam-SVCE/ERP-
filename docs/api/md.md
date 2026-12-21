# MD portal — `/api/md`

Access for every endpoint: role `md`. **Totals only.** No response contains a
name, USN, library id, phone, email or any single-student row; a Phase 3 test
scans every MD response for such fields. Built on `v_md_dashboard_summary` and
`v_md_admission_intake`.

| Method | Path | Notes |
|---|---|---|
| GET | `/md/dashboard?academicYear=` | one call (default: current year, plus the previous four for trends) |
| GET | `/md/admissions?academicYear=` | intake vs filled by program / branch / quota |
| GET | `/md/fees?academicYear=` | collected / outstanding by department and head |
| GET | `/md/results?academicYear=` | pass % by department |
| GET | `/md/placements?academicYear=` | offers, placed, highest / average package by department |

## GET /md/dashboard

```json
{
  "success": true,
  "data": {
    "academicYear": "2026-27",
    "headline": {
      "intake": { "sanctioned": 720, "filled": 684, "fillPercent": 95.0 },
      "fees": { "currency": "INR", "demanded": "48200000.00", "collected": "39150000.00", "outstanding": "9050000.00", "collectionPercent": 81.2 },
      "results": { "appeared": 2210, "passed": 1798, "passPercent": 81.4 },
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
