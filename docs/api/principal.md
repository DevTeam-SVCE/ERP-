# Principal portal — `/api/principal`

Access for every endpoint: role `principal`; scope = college. Department
summaries, fees and escalated requests. No editing of marks or attendance.

| Method | Path | Notes |
|---|---|---|
| GET | `/principal/dashboard` | one call |
| GET | `/principal/departments` | one row per department: students, faculty, attendance, CIE, eligibility, results, fees, open requests |
| GET | `/principal/departments/:departmentId` | department summary (same fields, plus per-section rows) |
| GET | `/principal/fees?academicYear=&departmentId=&groupBy=` | collection, outstanding, overdue by department / program / head |
| GET | `/principal/fees/defaulters?departmentId=&minOverdue=` | named list (Q3), paginated |
| GET | `/principal/labs/escalations` | lab issues escalated beyond the HOD |
| — | requests | `GET /requests/inbox` returns fee and administrative requests escalated to the principal |

## GET /principal/dashboard

```json
{
  "success": true,
  "data": {
    "academicYear": "2026-27",
    "counts": { "students": 2380, "faculty": 164, "staff": 72, "departments": 8 },
    "departments": [
      { "departmentId": 1, "code": "CSE", "students": 412, "faculty": 28,
        "attendancePercent": 86.2, "belowMinStudents": 37,
        "ciePercentApproved": 45.8, "eligibilityPercent": null,
        "resultsPassPercent": 81.4,
        "fees": { "outstanding": "1840000.00", "overdue": "220000.00" },
        "openRequests": 4 }
    ],
    "fees": { "currency": "INR", "demanded": "48200000.00", "collected": "39150000.00",
              "outstanding": "9050000.00", "overdue": "1310000.00", "collectionPercent": 81.2,
              "byHead": [ { "head": "Academic", "collected": "33000000.00", "outstanding": "7100000.00" } ] },
    "escalatedRequests": [ { "requestId": 77, "type": "Fee Waiver", "requester": "Student · CSE 7B", "daysOpen": 9 } ],
    "labEscalations": 0,
    "placements": { "offers": 214, "studentsPlaced": 188, "highestLpa": 24.0 }
  }
}
```
