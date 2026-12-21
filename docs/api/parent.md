# Parent portal — `/api/parent`

Access for every endpoint: role `parent` on a parent-portal session (other
sessions of the same account → 403). `:studentId` must be a child linked in
`student_parents` **and** Enrolled / On Leave — otherwise `404` (an unlinked
student is never revealed). Checked on every request: unlinking a child or the
child leaving removes access at once; with no linked child left, or the parent
record inactive, the session ends (401). Built in Phase 3 step 5.

Child views are the student portal's own functions, so the same rules hold:
Q4 marks gate (IA / CIE / eligibility "Pending" until HOD approval), published
results only, graded assignment marks setting. No CR data; staff phone numbers
and e-mails are never included.

| Method | Path | Notes |
|---|---|---|
| GET | `/parent/dashboard` | all linked children in one call |
| GET | `/parent/children/:studentId/summary` | the student dashboard for that child (same shape as `GET /student/dashboard`, without CR data) |
| GET | `/parent/children/:studentId/attendance` | as `/student/attendance` |
| GET | `/parent/children/:studentId/marks` | as `/student/marks` |
| GET | `/parent/children/:studentId/results` | as `/student/results` |
| GET | `/parent/children/:studentId/eligibility` | as `/student/eligibility` |
| GET | `/parent/notifications` · POST `/parent/notifications/read` | the parent's own notifications (as `/student/notifications`) |
| GET | `/parent/children/:studentId/fees` | dues, payments, receipts — see [fees.md](fees.md) (**step 9**) |
| POST | `/parent/children/:studentId/fees/orders` | ✎ pay online — see fees.md (**step 9**) |
| POST | `/requests` with `aboutStudentId` | ✎ parent concern / leave for the child — see requests.md |

## GET /parent/dashboard

```json
{
  "success": true,
  "data": {
    "parent": { "name": "R. Sharma", "phone": "98xxxxxx21" },
    "unreadNotifications": 1,
    "children": [
      {
        "studentId": "56676", "name": "Ananya R", "usn": "1SV22CS004",
        "department": "CSE", "semester": 5, "section": "A",
        "classTeacher": { "name": "Prof. Meera Singh" },
        "relationship": "Father", "status": "Enrolled",
        "attendance": { "overallPercent": 87.4, "status": "OK", "lowSubjects": [ { "subjectCode": "21CS52", "percent": 77.5, "status": "Warning" } ] },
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

`openRequests` counts open requests raised by the child or about the child;
`recentAnnouncements` counts the child's section / department / college
announcements of the last 7 days. `lowSubjects` in `cie` lists only approved
subjects below the minimum.
