# CR — `/api/cr`

CR is not a separate login: these endpoints are part of the student portal and
work only while the student holds an **active `cr` role for their section**
(max 2 per section and year, appointed by the class teacher or HOD). When the
role is revoked, the next call returns `403`.

Access for every endpoint: role `cr` on a student-portal session, active for
the student's **current** section (checked on every request; a CR moved to
another section, or whose appointment ends, gets 403 on the next call). The
section always comes from that role — never from the URL or body. Built in
Phase 3 step 4.

Section requests: only types with `request_types.allows_section_requests`
(z_035; set for "Class Request") — others → 400, also through
`POST /requests`. Both CRs of a section see the section's requests (list and
`GET /requests/:id`); only the requester withdraws. A CR's personal requests
are unaffected.

| Method | Path | Notes |
|---|---|---|
| GET | `/cr/dashboard` | one call |
| GET | `/cr/requests?status=&page=` | requests raised on behalf of the section (by either CR or the class teacher); items as in `/requests/mine` plus `currentApprover` |
| POST | `/cr/requests` | ✎ class request — same body as `POST /requests`, `onBehalfOfSectionId` filled by the server |
| GET | `/cr/timetable` | section timetable incl. room and faculty |
| GET | `/cr/announcements` | announcements for the section only (department / college ones are in `/student/announcements`) |

## GET /cr/dashboard

```json
{
  "success": true,
  "data": {
    "section": { "department": "CSE", "semester": 5, "section": "A", "academicYear": "2026-27",
                 "classTeacher": "Prof. Meera Singh", "hod": "Dr. Rajesh Kumar", "studentCount": 62,
                 "coCRs": ["Rahul K"] },
    "requests": { "open": 2, "approved": 5, "rejected": 1,
                  "recent": [ { "requestId": 57, "type": "Class Request", "subject": "Extra DBMS lab slot", "status": "under_review",
                                "currentApprover": "Class teacher", "createdAt": "2026-09-10T04:11:00Z" } ] },
    "todayTimetable": [ { "period": 1, "subjectCode": "21CS51", "subject": "Automata Theory", "faculty": "Dr. Priya Sharma", "room": "C-204" } ],
    "announcements": [ { "id": 9, "title": "Lab internals on 12 Oct", "createdAt": "2026-10-01T05:30:00Z" } ]
  }
}
```

No other student's marks, attendance or contact details are exposed to a CR.
