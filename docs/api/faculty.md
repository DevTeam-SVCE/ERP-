# Faculty portal — `/api/faculty-portal`

Base access: role `faculty`. Each group below adds a role and scope. The
faculty member is taken from the session.

## Own classes (scope: `classes.faculty_id` = me)

| Method | Path | Notes |
|---|---|---|
| GET | `/faculty-portal/dashboard` | one call |
| GET | `/faculty-portal/classes` | my classes this year |
| GET | `/faculty-portal/classes/:classId/roster` | enrolled students |
| GET | `/faculty-portal/classes/:classId/attendance?date=` | per period for the day |
| PUT | `/faculty-portal/classes/:classId/attendance` | ✎ `{ date, periods: [3,4], records: [{ studentId, status }] }` — one record per student per period; **423** after submission |
| GET | `/faculty-portal/classes/:classId/marks` | IA1, IA2, assignments, live CIE (from `v_cie_marks`) |
| PUT | `/faculty-portal/classes/:classId/marks` | ✎ `{ records: [{ studentId, ia1, ia2 }] }` — whole numbers 0..`ia_test_max_marks`; **423** after submission |
| POST | `/faculty-portal/classes/:classId/assignments` · PUT `…/assignments/:id` · PUT `…/assignments/:id/grades` | ✎ |
| POST | `/faculty-portal/classes/:classId/submit` | ✎ `{ kind: "IA" | "ATTENDANCE", remarks }` → class teacher. 409 when a student's marks are missing |

## Class teacher (role `class_teacher`, scope: my section and year)

| Method | Path | Notes |
|---|---|---|
| GET | `/faculty-portal/class-teacher/section` | section overview: every subject's IA and attendance workflow status |
| POST | `/faculty-portal/class-teacher/subjects/:classId/return` | ✎ `{ kind, remarks }` (remarks required) |
| POST | `/faculty-portal/class-teacher/forward` | ✎ `{ kind, remarks }` — only when every subject is submitted; goes to the HOD of the **section's** department |
| PUT | `/faculty-portal/class-teacher/crs` | ✎ appoint / revoke CRs (max 2 → 409 `LIMIT_EXCEEDED`) |
| GET | `/faculty-portal/class-teacher/students` | section roster with attendance % and CIE status |

## Mentor (role `mentor`, scope: my active mentees)

| Method | Path | Notes |
|---|---|---|
| GET | `/faculty-portal/mentees` | with attendance, CIE status, open risk records |
| POST | `/faculty-portal/mentees/:studentId/meetings` · `/risks` | ✎ |

## Lab in-charge (scope: labs where `faculty_incharge_id` = me)

| Method | Path | Notes |
|---|---|---|
| GET | `/faculty-portal/labs` | my labs with open issues and pending consumable requests |
| POST | `/faculty-portal/labs/issues/:issueId/status` | ✎ acknowledge / in_progress / resolved |
| POST | `/faculty-portal/labs/issues/:issueId/escalate` | ✎ `{ reason }` (≥ 5 chars) → HOD of the lab's department |
| POST | `/faculty-portal/labs/consumable-requests/:id/decision` | ✎ approve / reject |

## GET /faculty-portal/dashboard

```json
{
  "success": true,
  "data": {
    "faculty": { "name": "Dr. Priya Sharma", "employeeId": "FAC002", "department": "CSE",
                 "roles": ["faculty", "class_teacher", "mentor", "exam_coordinator"] },
    "today": [ { "period": 1, "classId": 31, "subjectCode": "21CS51", "section": "CSE 5A", "room": "C-204", "attendanceTaken": true } ],
    "classes": [
      { "classId": 31, "subjectCode": "21CS51", "section": "CSE 5A", "students": 62,
        "periodsConducted": 42, "attendancePercent": 84.1, "belowMinCount": 9,
        "iaStatus": "draft", "attendanceStatus": "draft", "returnedRemarks": null }
    ],
    "classTeacher": { "section": "CSE 5A", "subjectsSubmitted": 4, "subjectsTotal": 6,
                      "iaSectionStatus": "open", "pendingRequests": 2, "crs": ["Ananya R", "Rahul K"] },
    "mentees": { "count": 18, "atRisk": 2 },
    "labs": [ { "labCode": "CSL2", "openIssues": 1, "pendingConsumables": 0 } ],
    "pendingApprovals": 2,
    "unreadNotifications": 5
  }
}
```

Sections that do not apply to the user (no class-teacher role, no labs …) are `null`.
