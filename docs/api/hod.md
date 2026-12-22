# HOD portal — `/api/hod-portal`

Access for every endpoint: role `hod` on a **HOD-portal** session (the same
person's faculty session → 403); scope = the HOD's department. A section
belongs to the department in `sections.department_id` — an ECE teacher's CSE
class is the **CSE** HOD's business. Faculty belong by `faculty.department_id`,
labs by `laboratories.department_id`. Records outside the department → `404`.
Built in Phase 3 step 7; every change is audited. Frontend follow-ups:
[FRONTEND_CHANGES.md](../FRONTEND_CHANGES.md).

Every endpoint takes `?year=YYYY-YY` (default: the department's latest year
with classes) and `?departmentId=`. `departmentId` is needed only by someone
who is HOD of several departments; without it they get `400
DEPARTMENT_REQUIRED` with `error.details.departments` (same pattern as a class
teacher of several sections).

| Method | Path | Notes |
|---|---|---|
| GET | `/hod-portal/dashboard` | one call |
| GET | `/hod-portal/sections` | per section: students, class teacher, attendance %, IA / attendance workflow status |
| GET | `/hod-portal/sections/:sectionId` | subjects, faculty, attendance, CIE distribution, low-attendance list |
| GET | `/hod-portal/approvals?view=waiting|all` | sections waiting for the HOD (`submitted_to_hod`); `all` adds returned / approved / reopened |
| GET | `/hod-portal/approvals/:sectionId/:kind` | the full section list to review: scheme, subjects, every student (IA: marks per subject code; ATTENDANCE: conducted / attended / % / band per subject), workflow history |
| POST | `/hod-portal/approvals/:sectionId/:kind/decision` | ✎ `{ decision: "approve" | "return", remarks }` — remarks required for return; only while `submitted_to_hod` (409 otherwise); approve locks and (ATTENDANCE) freezes the summary (DB) |
| POST | `/hod-portal/approvals/:sectionId/:kind/reopen` | ✎ `{ reason }` (≥ 10 chars); approved sections only (409) |
| GET | `/hod-portal/faculty` | department faculty: classes, periods / week, subjects taught, class teacher of, mentees, coordinator roles |
| PUT | `/hod-portal/sections/:sectionId/class-teacher` | ✎ `{ facultyId }` — an active faculty member of the department (400 otherwise); replaces the current one (both notified); `changed: false` when already theirs |
| PUT | `/hod-portal/sections/:sectionId/crs` | ✎ `{ studentIds }` — the full list, same rules as the class teacher's endpoint (409 `LIMIT_EXCEEDED`) |
| PUT | `/hod-portal/faculty/:facultyId/coordinator-roles` | ✎ `{ roles: [timetable_coordinator | exam_coordinator | cultural_coordinator | placement_coordinator] }` — the full set for this department; roles follow at once |
| GET | `/hod-portal/timetable?sectionId=` | the section's slots |
| POST · PUT · DELETE | `/hod-portal/timetable` · `/hod-portal/timetable/:timetableId` | ✎ `{ classId, dayOfWeek, period 1..8, roomNumber? }` (PUT: any of them) — classes of the department only; **409 `TIMETABLE_CLASH`** when the section or the teacher already has a class then |
| GET | `/hod-portal/fees?sectionId=&overdueOnly=&page=&pageSize=` | department dues summary + named defaulters (Q3: own department only); no contact details |
| GET | `/hod-portal/labs` | department labs (in-charge, open / escalated issues, pending consumables) and the escalated issues |
| POST | `/hod-portal/labs/issues/:issueId/status` | ✎ escalated issues only (409 otherwise): `{ status: resolved | closed | in_progress, notes }` — `in_progress` sends it back to the in-charge; reporter and in-charge notified |
| — | requests | `GET /requests/inbox` returns the HOD-level requests of the department |

## GET /hod-portal/dashboard

```json
{
  "success": true,
  "data": {
    "department": { "code": "CSE", "name": "Computer Science and Engineering", "academicYear": "2026-27" },
    "counts": { "students": 412, "faculty": 28, "sections": 8, "labs": 6 },
    "attendance": { "departmentPercent": 86.2, "belowMinStudents": 37,
                    "bySection": [ { "sectionId": 14, "label": "5A", "percent": 84.1 } ] },
    "cie": { "subjectsApproved": 22, "subjectsTotal": 48, "belowMinCie": 11 },
    "approvals": {
      "waitingForMe": [ { "sectionId": 14, "label": "5A", "kind": "IA", "submittedAt": "2026-11-20T06:12:00Z", "classTeacher": "Prof. Meera Singh" } ],
      "returned": 1, "approved": 3
    },
    "requests": { "pending": 4, "overdue": 1 },
    "unreadNotifications": 3,
    "labs": { "escalatedIssues": 1 },
    "fees": { "currency": "INR", "outstanding": "1840000.00", "studentsWithDues": 58 },
    "eligibility": { "eligible": 0, "condonation": 0, "notEligible": 0, "marksPending": 412 }
  }
}
```

## GET /hod-portal/approvals/:sectionId/IA

```json
{
  "success": true,
  "data": {
    "section": { "label": "CSE 5A", "classTeacher": "Prof. Meera Singh", "status": "submitted_to_hod", "submittedAt": "2026-11-20T06:12:00Z" },
    "scheme": { "iaTestsCounted": 2, "iaTestMax": 20, "iaScaledMax": 25, "assignmentScaledMax": 25, "cieMax": 50, "minCie": 20 },
    "subjects": [ { "classId": 31, "subjectCode": "21CS51", "faculty": "Dr. Priya Sharma", "status": "submitted_to_hod" } ],
    "students": [
      { "studentId": "56676", "usn": "1SV22CS004", "name": "Ananya R",
        "marks": { "21CS51": { "ia1": 18, "ia2": 16, "iaScaled": 21.3, "assignmentScaled": 20.0, "cie": 41.3 } } }
    ],
    "history": [ { "action": "forward_to_hod", "by": "Prof. Meera Singh", "remarks": "All subjects checked", "at": "2026-11-20T06:12:00Z" } ]
  }
}
```
