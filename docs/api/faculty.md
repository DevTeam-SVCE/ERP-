# Faculty portal — `/api/faculty-portal`

Base access: role `faculty` on a faculty-linked session (faculty or HOD
portal; a dean / principal / student session of the same person → 403). Each
group below adds a role and scope. The faculty member is taken from the
session; any class, section, student, lab, issue or request outside the scope
is **404**. Built in Phase 3 step 6. Every change is audited (`audit_logs`).
Frontend follow-ups: [FRONTEND_CHANGES.md](../FRONTEND_CHANGES.md).

## Own classes (scope: `classes.faculty_id` = me)

| Method | Path | Notes |
|---|---|---|
| GET | `/faculty-portal/dashboard` | one call |
| GET | `/faculty-portal/classes?year=` | my classes (default: my latest year) with periods conducted, attendance %, `belowMinCount`, workflow status and `returnedRemarks` |
| GET | `/faculty-portal/classes/:classId/roster` | students (Enrolled / On Leave): id, USN, name, status — no contact details |
| GET | `/faculty-portal/classes/:classId/attendance?date=` | the day's timetable periods, the roster, records per period, `locked` (default date: today, college time zone) |
| PUT | `/faculty-portal/classes/:classId/attendance` | ✎ `{ date, periods: [3,4], records: [{ studentId, status: Present|Absent }] }` — the same records saved for each period; every **Enrolled** student exactly once (400 lists `missing`); no future dates; re-saving changes, never duplicates; **423** after submission |
| GET | `/faculty-portal/classes/:classId/marks` | IA1–3, scaled IA / assignment, live CIE (from `v_cie_marks`), `belowMinimum`, `settings`, `locked` |
| PUT | `/faculty-portal/classes/:classId/marks` | ✎ `{ records: [{ studentId, ia1?, ia2?, ia3? }] }` — whole numbers 0..`ia_test_max_marks`; only the tests sent change (`null` clears one); **423** after submission |
| GET · POST | `/faculty-portal/classes/:classId/assignments` | list (submissions, graded counts) · ✎ create `{ title, description?, dueDate?, marks 1..100 }` |
| PUT | `…/assignments/:assignmentId` | ✎ `{ title?, description?, dueDate?, marks?, status? Open|Closed|Graded }` |
| PUT | `…/assignments/:assignmentId/grades` | ✎ `{ grades: [{ studentId, marks 0..max | null, remarks? }], markGraded? }` — `markGraded: true` sets the assignment to Graded (it then counts in CIE) |
| POST | `/faculty-portal/classes/:classId/submit` | ✎ `{ kind: "IA" | "ATTENDANCE", remarks? }` → class teacher. 409 when a student's marks are missing or there is no attendance |

## Class teacher (role `class_teacher`, scope: my section and year)

| Method | Path | Notes |
|---|---|---|
| GET | `/faculty-portal/class-teacher/section?sectionId=` | section overview: every subject's IA and attendance workflow status and remarks, section workflow per kind with `canForward`, CRs, `pendingRequests` |
| POST | `/faculty-portal/class-teacher/subjects/:classId/return` | ✎ `{ kind, remarks }` (remarks ≥ 3 chars) → back to the subject teacher, who is notified |
| POST | `/faculty-portal/class-teacher/forward` | ✎ `{ kind, remarks?, sectionId? }` — only when every subject is submitted (409 otherwise); goes to the HOD of the **section's** department, who is notified |
| PUT | `/faculty-portal/class-teacher/crs` | ✎ `{ studentIds: [..], sectionId? }` — the full list of CRs; others are revoked, new ones appointed (both notified). Enrolled students of the section only (400); more than `max_crs_per_section` → 409 `LIMIT_EXCEEDED` |
| GET | `/faculty-portal/class-teacher/students?sectionId=` | section roster with live attendance % and band, CIE subjects entered / below minimum, CR flag, mentor |

`sectionId` (query for GET, body otherwise) is optional for a class teacher
of one section. For a class teacher of **several** sections it is required:
without it every class-teacher endpoint returns

```json
{ "success": false, "message": "You are class teacher of more than one section: choose one with sectionId.",
  "error": { "code": "SECTION_REQUIRED",
             "details": { "field": "sectionId",
                          "sections": [ { "sectionId": 12, "section": "CSE 5A", "academicYear": "2026-27" },
                                        { "sectionId": 15, "section": "CSE 3B", "academicYear": "2026-27" } ] } } }
```

with status 400. A section that is not theirs → 404.

## Mentor (role `mentor`, scope: my active mentees)

| Method | Path | Notes |
|---|---|---|
| GET | `/faculty-portal/mentees` | with attendance %, CIE (HOD-approved subjects only: `subjectsFinal`, `subjectsTotal`, `belowMinimum`), open risk records, last meeting |
| GET | `/faculty-portal/mentees/:studentId` | the same plus meetings and risk records |
| POST | `/faculty-portal/mentees/:studentId/meetings` | ✎ `{ meetingDate, mode In-Person|Online|Phone, meetingTime?, durationMinutes?, status? (default completed), discussionSummary?, actionPoints?, nextMeetingDate? }` |
| POST | `/faculty-portal/mentees/:studentId/risks` | ✎ `{ riskCategory, riskLevel, reason ≥ 5 }` |
| PATCH | `/faculty-portal/mentees/:studentId/risks/:riskId` | ✎ `{ reviewStatus, resolutionNotes? }` — notes required to resolve or close |

## Lab in-charge (scope: labs where `faculty_incharge_id` = me)

| Method | Path | Notes |
|---|---|---|
| GET | `/faculty-portal/labs` | my labs with open issues and pending consumable requests (empty list when none) |
| POST | `/faculty-portal/labs/issues/:issueId/status` | ✎ `{ status: acknowledged|in_progress|resolved, notes? }` — notes required to resolve; only open / acknowledged / in-progress issues (escalated ones are with the HOD → 409); the reporter is notified |
| POST | `/faculty-portal/labs/issues/:issueId/escalate` | ✎ `{ reason }` (≥ 5 chars) → HOD of the lab's department (409 when there is none); HOD and reporter notified |
| POST | `/faculty-portal/labs/consumable-requests/:requestId/decision` | ✎ `{ decision: approve|reject, remarks? }` — remarks required to reject; pending only (409 otherwise); requester notified |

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
    "classTeacher": [ { "sectionId": 12, "section": "CSE 5A", "academicYear": "2026-27",
                        "subjectsSubmitted": 4, "subjectsTotal": 6, "iaSectionStatus": "open",
                        "attendanceSectionStatus": "open", "crs": ["Ananya R", "Rahul K"] } ],
    "mentees": { "count": 18, "atRisk": 2 },
    "labs": [ { "labCode": "CSL2", "openIssues": 1, "pendingConsumables": 0 } ],
    "pendingApprovals": 2,
    "unreadNotifications": 5
  }
}
```

Sections that do not apply to the user (no class-teacher role, no labs …) are `null`.
`classTeacher` is a list — one summary per section the user is class teacher of.
