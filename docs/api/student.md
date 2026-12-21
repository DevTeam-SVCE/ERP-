# Student portal — `/api/student`

Access for every endpoint: role `student` on a **student-portal session**, own
record only (the student is taken from the session, never from the URL or
body). A student role held on another portal's session → 403. Built in Phase 3
step 3. CR extras: [cr.md](cr.md). Fees: [fees.md](fees.md). Requests:
[requests.md](requests.md).

"Current" = the student's section and the latest academic year with classes
for it; thresholds come from `academic_settings` for that year. "Today" uses
`COLLEGE_TIMEZONE` (default Asia/Kolkata).

### Marks before HOD approval (Q4)

| `academic_settings.show_provisional_marks` | IA not yet approved by the HOD | approved |
|---|---|---|
| `false` (default) | `status: "Pending"`, every number `null` (IA, assignment marks, CIE — also inside eligibility) | `"Final"`, numbers |
| `true` | `"Provisional"`, numbers | `"Final"`, numbers |

Individual graded assignments: marks and remarks are shown as soon as they
are graded (`marksStatus: "Graded"`) — `academic_settings.show_graded_assignment_marks`,
default on (z_034); off hides them until approval. The scaled assignment
component, CIE and eligibility always wait for HOD approval.

Eligibility is always the official `exam_feed` result (`Marks pending` until
IA is approved and attendance finalised) — the switch does not change it.
Attendance is live (per period) and shows `finalised: true` once the HOD
approves the section's attendance.

| Method | Path | Notes |
|---|---|---|
| GET | `/student/dashboard` | one call for the home screen |
| GET | `/student/profile` | |
| GET | `/student/timetable` | current section, current academic year |
| GET | `/student/attendance` | per subject; `?subjectCode=` adds the per-period log |
| GET | `/student/marks` | IA / assignments / CIE per subject; `status`: `Final` / `Pending` / `Provisional` / `Not entered` (Q4) |
| GET | `/student/assignments` | open and graded |
| GET | `/student/results` | published university results |
| GET | `/student/eligibility` | from `exam_feed.v_exam_eligibility` (only after approval) |
| GET | `/student/announcements` | section, department, college |
| GET | `/student/notifications?unread=true&page=` · POST `/student/notifications/read` `{ "ids": [..] }` or `{ "all": true }` | own only; returns `{ updated, unread }` |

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
      "outOf": 50, "minRequired": 20, "iaTestOutOf": 20, "iaTestsCounted": 2,
      "subjects": [
        { "subjectCode": "21CS51", "subject": "Automata Theory", "status": "Final", "final": true,
          "ia1": 18, "ia2": 16, "ia3": null, "iaMarks": 42.5, "assignmentMarks": 40, "iaScaled": 21.3,
          "assignmentScaled": 20.0, "cie": 41.3, "belowMinimum": false },
        { "subjectCode": "21CS52", "subject": "Computer Networks", "status": "Pending", "final": false,
          "ia1": null, "ia2": null, "ia3": null, "iaMarks": null, "assignmentMarks": null, "iaScaled": null,
          "assignmentScaled": null, "cie": null, "belowMinimum": null }
      ]
    },
    "fees": { "currency": "INR", "due": "45000.00", "overdue": "0.00", "nextDueDate": "2026-10-15", "cleared": false, "hasDemands": true },
    "eligibility": { "result": "Marks pending", "reasons": ["IA not approved for 21CS52"] },
    "openRequests": 1,
    "pendingAssignments": 2,
    "announcements": [ { "id": 9, "title": "Lab internals on 12 Oct", "scope": "Section", "createdAt": "2026-10-01T05:30:00Z" } ],
    "unreadNotifications": 3
  }
}
```

Attendance `status`: `OK` (≥ min), `Warning` (≥ warning, < min), `Condonation`
(≥ condonation, < warning), `Shortage`, `No classes yet` — all thresholds from
`academic_settings`. Announcements: own section, own department and
college-wide, active and not expired; the author is the faculty name or
"College office".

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
