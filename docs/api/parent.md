# Parent portal — `/api/parent`

Access for every endpoint: role `parent`; `:studentId` must be a child linked in
`student_parents` — otherwise `404`. Unlinking a child removes access on the
next request.

| Method | Path | Notes |
|---|---|---|
| GET | `/parent/dashboard` | all linked children in one call |
| GET | `/parent/children/:studentId/summary` | the student dashboard for that child (same shape as `GET /student/dashboard`, without CR data) |
| GET | `/parent/children/:studentId/attendance` | as `/student/attendance` |
| GET | `/parent/children/:studentId/marks` | as `/student/marks` |
| GET | `/parent/children/:studentId/results` | as `/student/results` |
| GET | `/parent/children/:studentId/fees` | dues, payments, receipts — see [fees.md](fees.md) |
| POST | `/parent/children/:studentId/fees/orders` | ✎ pay online — see fees.md |
| POST | `/requests` with `aboutStudentId` | ✎ parent concern / leave for the child — see requests.md |

## GET /parent/dashboard

```json
{
  "success": true,
  "data": {
    "parent": { "name": "R. Sharma", "phone": "98xxxxxx21" },
    "children": [
      {
        "studentId": "56676", "name": "Ananya R", "usn": "1SV22CS004",
        "department": "CSE", "semester": 5, "section": "A",
        "classTeacher": { "name": "Prof. Meera Singh" },
        "attendance": { "overallPercent": 87.4, "status": "OK", "lowSubjects": [ { "subjectCode": "21CS52", "percent": 77.5 } ] },
        "cie": { "subjectsFinal": 4, "subjectsTotal": 6, "lowSubjects": [] },
        "fees": { "currency": "INR", "due": "45000.00", "overdue": "0.00", "nextDueDate": "2026-10-15" },
        "eligibility": { "result": "Marks pending" },
        "openRequests": 0,
        "recentAnnouncements": 2
      }
    ]
  }
}
```

The class teacher's name is shown; staff phone numbers and emails are not.
