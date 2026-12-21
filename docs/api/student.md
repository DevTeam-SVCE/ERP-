# Student portal — `/api/student`

Access for every endpoint: role `student`, **own record only** (the student is
taken from the session, never from the URL). CR extras: [cr.md](cr.md).
Fees: [fees.md](fees.md). Requests: [requests.md](requests.md).

| Method | Path | Notes |
|---|---|---|
| GET | `/student/dashboard` | one call for the home screen |
| GET | `/student/profile` | |
| GET | `/student/timetable` | current section, current academic year |
| GET | `/student/attendance` | per subject; `?subjectCode=` adds the per-period log |
| GET | `/student/marks` | IA / assignments / CIE per subject (Q4: provisional until HOD-approved) |
| GET | `/student/assignments` | open and graded |
| GET | `/student/results` | published university results |
| GET | `/student/eligibility` | from `exam_feed.v_exam_eligibility` (only after approval) |
| GET | `/student/announcements` | section, department, college |
| GET | `/student/notifications` · POST `/student/notifications/read` | own |

## GET /student/dashboard

```json
{
  "success": true,
  "data": {
    "student": { "name": "Ananya R", "usn": "1SV22CS004", "department": "CSE", "semester": 5, "section": "A",
                 "academicYear": "2026-27", "isCR": true, "mentor": "Prof. Amit Patel", "classTeacher": "Prof. Meera Singh" },
    "today": [
      { "period": 1, "subjectCode": "21CS51", "subject": "Automata Theory", "faculty": "Dr. Priya Sharma", "room": "C-204", "attendance": "Present" },
      { "period": 3, "subjectCode": "21CSL57", "subject": "DBMS Lab", "faculty": "Prof. Amit Patel", "room": "Lab 2", "attendance": null }
    ],
    "attendance": {
      "overallPercent": 87.4, "minRequiredPercent": 85, "warningPercent": 80,
      "status": "OK",
      "subjects": [
        { "subjectCode": "21CS51", "subject": "Automata Theory", "conducted": 42, "attended": 38, "percent": 90.5, "status": "OK" },
        { "subjectCode": "21CS52", "subject": "Computer Networks", "conducted": 40, "attended": 31, "percent": 77.5, "status": "Condonation" }
      ]
    },
    "cie": {
      "outOf": 50, "minRequired": 20,
      "subjects": [
        { "subjectCode": "21CS51", "ia1": 18, "ia2": 16, "iaScaled": 21.3, "assignmentScaled": 20.0, "cie": 41.3, "final": true },
        { "subjectCode": "21CS52", "ia1": 12, "ia2": null, "iaScaled": null, "assignmentScaled": 18.5, "cie": null, "final": false }
      ]
    },
    "fees": { "currency": "INR", "due": "45000.00", "overdue": "0.00", "nextDueDate": "2026-10-15", "cleared": false },
    "eligibility": { "result": "Marks pending", "reasons": ["IA not approved for 21CS52"] },
    "openRequests": 1,
    "pendingAssignments": 2,
    "announcements": [ { "id": 9, "title": "Lab internals on 12 Oct", "scope": "Section", "createdAt": "2026-10-01T05:30:00Z" } ],
    "unreadNotifications": 3
  }
}
```

Attendance `status`: `OK` (≥ min), `Warning` (≥ warning, < min), `Condonation`
(≥ condonation, < warning), `Shortage` — all thresholds from `academic_settings`.
Before HOD approval `final` is `false`; `cie` is `null` and eligibility shows
`Marks pending` (Q4).

## GET /student/attendance?subjectCode=21CS51

```json
{
  "success": true,
  "data": {
    "subjectCode": "21CS51", "subject": "Automata Theory", "conducted": 42, "attended": 38, "percent": 90.5,
    "finalised": false,
    "log": [ { "date": "2026-09-02", "period": 1, "status": "Present" }, { "date": "2026-09-02", "period": 2, "status": "Absent" } ]
  },
  "meta": { "page": 1, "pageSize": 50, "total": 42 }
}
```

## GET /student/results

```json
{
  "success": true,
  "data": [
    { "academicYear": "2025-26", "semester": 4, "subjectCode": "21CS42", "subject": "Design and Analysis of Algorithms",
      "examType": "SEE", "attempt": 1, "marks": 71, "maxMarks": 100, "grade": "A", "result": "pass", "publishedAt": "2026-07-20" }
  ]
}
```
