# HOD portal — `/api/hod-portal`

Access for every endpoint: role `hod`; scope = the HOD's department. A section
belongs to the department in `sections.department_id` — an ECE teacher's CSE
class is the **CSE** HOD's business. Records outside the department → `404`.

| Method | Path | Notes |
|---|---|---|
| GET | `/hod-portal/dashboard` | one call |
| GET | `/hod-portal/sections` | per section: students, class teacher, attendance %, IA / attendance workflow status |
| GET | `/hod-portal/sections/:sectionId` | subjects, faculty, attendance, CIE distribution, low-attendance list |
| GET | `/hod-portal/approvals` | sections waiting for the HOD (`submitted_to_hod`), kind IA / ATTENDANCE |
| GET | `/hod-portal/approvals/:sectionId/:kind` | the full section list (every subject, every student) to review |
| POST | `/hod-portal/approvals/:sectionId/:kind/decision` | ✎ `{ decision: "approve" | "return", remarks }` — remarks required for return; approve locks (DB) |
| POST | `/hod-portal/approvals/:sectionId/:kind/reopen` | ✎ `{ reason }` (≥ 10 chars) |
| GET | `/hod-portal/faculty` | department faculty: load, classes, roles |
| PUT | `/hod-portal/sections/:sectionId/class-teacher` | ✎ `{ facultyId }` (one per section and year) |
| PUT | `/hod-portal/sections/:sectionId/crs` | ✎ appoint / revoke CRs (max 2) |
| PUT | `/hod-portal/faculty/:facultyId/coordinator-roles` | ✎ |
| GET · POST · PUT | `/hod-portal/timetable` | ✎ department timetable |
| GET | `/hod-portal/fees` | department dues summary + defaulters (Q3) |
| GET | `/hod-portal/labs` | department labs, escalated issues |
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
