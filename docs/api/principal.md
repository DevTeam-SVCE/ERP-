# Principal portal — `/api/principal`

Built in Phase 3 step 11. Access for every endpoint: role `principal` on a
**principal-portal** session (another session of the same person → 403).
Scope = college, **read-only**: no editing of marks or attendance. Requests
waiting on the principal are decided through `/api/requests`. Frontend
follow-ups: [FRONTEND_CHANGES.md](../FRONTEND_CHANGES.md).

Fees: college-wide, including **named defaulters** (decision Q3). Eligibility
here is the **official** exam_feed result, fee clearance included (unlike the
dean's academic view). Every endpoint takes `?academicYear=` (default: the
latest year with classes); money is a string with two decimals.

| Method | Path | Notes |
|---|---|---|
| GET | `/principal/dashboard` | one call (below) |
| GET | `/principal/departments` | one row per department (fields as in the dashboard) |
| GET | `/principal/departments/:departmentId` | the department row, its fees by head, and per section: students, subjects, class teacher, attendance %, IA / attendance status, eligible / total, fees outstanding. 404 if unknown |
| GET | `/principal/fees?departmentId=&groupBy=department\|program\|head` | demanded, collected, outstanding, overdue, collection % — totals and per group (`byDepartment` / `byProgram` / `byHead`) |
| GET | `/principal/fees/defaulters?departmentId=&minOverdue=&page=&pageSize=` | named list: libraryId, usn, name, department, section, due, overdue, oldestDueDate; most overdue first. Without `academicYear` all years count |
| GET | `/principal/labs/escalations` | lab issues escalated to a HOD and still open after **3 days** (Q6), or whose department has no HOD account; `daysWithHod` |
| — | requests | `GET /requests/inbox` — requests waiting on the principal (TC, Branch Change, fee / administrative ones per the decision rules) |

## GET /principal/dashboard

```json
{
  "success": true,
  "data": {
    "academicYear": "2026-27",
    "labels": { "resultsPassPercent": "Subject pass rate" },
    "counts": { "students": 2380, "faculty": 164, "staff": 72, "departments": 8 },
    "departments": [
      { "departmentId": 1, "code": "CSE", "name": "Computer Science", "students": 412, "faculty": 28, "sections": 8,
        "attendancePercent": 86.2, "belowMinStudents": 37, "ciePercentApproved": 45.8, "belowMinCie": 12,
        "iaApprovedSections": 3, "attendanceFinalisedSections": 0,
        "eligibilityPercent": null,
        "eligibility": { "eligible": 0, "marksPending": 412, "total": 412 },
        "resultsPassPercent": 81.4,
        "fees": { "outstanding": "1840000.00", "overdue": "220000.00" },
        "openRequests": 4 }
    ],
    "fees": { "currency": "INR", "academicYear": "2026-27", "demanded": "…", "collected": "…", "outstanding": "…",
              "overdue": "…", "collectionPercent": 71.2,
              "byHead": [ { "head": "Tuition", "students": 2380, "demanded": "…", "collected": "…", "outstanding": "…", "overdue": "…" } ] },
    "requests": { "pending": 3, "overdue": 1 },
    "escalatedRequests": [ { "requestId": 91, "type": "Transfer Certificate", "…": "same shape as /requests/inbox" } ],
    "labs": { "openIssues": 14, "escalationsBeyondHod": 2 },
    "placements": { "offers": 212, "studentsPlaced": 198, "highestLpa": 24.0 }
  }
}
```

- `eligibilityPercent`: eligible / all students in exam_feed; `null` while
  every result is still "Marks pending".
- `resultsPassPercent` (display label **"Subject pass rate"**, `labels` on the
  dashboard, `/departments` and `/departments/:id`): latest year with published results (pass / pass +
  fail + absent, latest attempt).
- `openRequests`: open requests currently scoped to the department.
- `placements` (year of `academicYear`): `offers` = not revoked, internships
  excluded; `studentsPlaced` = distinct students with an offered / accepted /
  joined job; `highestLpa` over those offers.
