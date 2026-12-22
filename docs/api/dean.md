# Dean portal — `/api/dean`

Built in Phase 3 step 10. Access for every endpoint: role `dean` on a
**dean-portal** session (a faculty member who is dean uses the dean portal
for this; their faculty session → 403). Scope: academics, college-wide,
**read-only** (approval belongs to HODs). Frontend follow-ups:
[FRONTEND_CHANGES.md](../FRONTEND_CHANGES.md).

**No fee data (decision Q3).** The dean gets no fee API (`/api/fees` → 403)
and no amounts anywhere. Eligibility is shown on an **academic basis**:
exam_feed's reasons without the fee ones ("Fee balance …", "No fee record
…"), and the result recomputed from what is left — a student blocked only by
fees shows as `Eligible` here (`basis: "academic"`). The official result,
fee clearance included, stays with exam_feed, the principal and the student.

Per-student marks are the **approved** CIE only (both workflow levels, as
exam_feed); unapproved marks are visible only as per-subject progress
(entered / average / below minimum). Every endpoint takes `?academicYear=`
(default: the latest year with classes).

| Method | Path | Notes |
|---|---|---|
| GET | `/dean/dashboard` | one call (below) |
| GET | `/dean/departments/:departmentId/academics` | department row + per section: students, subjects, class teacher, attendance %, IA / attendance workflow status, academic eligibility counts |
| GET | `/dean/sections/:sectionId/academics` | per subject (teacher, periods, attendance %, workflow status, CIE progress) and per student (attendance %, approved CIE by subject, academic eligibility with reasons) — names included |
| GET | `/dean/workflows?status=&kind=&departmentId=&page=&pageSize=` | every section's IA / attendance workflow; waiting ones first, with `waitingOn` (HOD or class teacher) and `waitingDays` |
| GET | `/dean/eligibility?departmentId=&sectionId=&result=&page=&pageSize=` | academic counts + list (`result`: Eligible, Condonation, Not Eligible, Marks pending) |
| GET | `/dean/results?academicYear=&departmentId=&groupBy=department|semester|subject` | published results only; latest attempt per student × subject × exam; pass % = pass / (pass + fail + absent) |
| — | requests | `GET /requests/inbox` — academic requests escalated to the dean |

404 for an unknown department or section.

## GET /dean/dashboard

```json
{
  "success": true,
  "data": {
    "academicYear": "2026-27",
    "thresholds": { "minAttendance": 85, "minCie": 20 },
    "college": { "attendancePercent": 85.7, "belowMinStudents": 214, "ciePercentApproved": 46.0, "belowMinCie": 63,
                 "sectionsWaitingOnHod": 5 },
    "departments": [
      { "departmentId": 1, "code": "CSE", "name": "Computer Science", "students": 412, "sections": 8,
        "attendancePercent": 86.2, "belowMinStudents": 37, "iaApprovedSections": 3, "attendanceFinalisedSections": 0,
        "waitingOnHod": 2, "subjects": 48, "ciePercentApproved": 37.5, "belowMinCie": 12,
        "eligibility": { "eligible": 0, "condonation": 0, "notEligible": 0, "marksPending": 412 },
        "lastResultsPassPercent": 81.4 }
    ],
    "workflowBottlenecks": [
      { "sectionWorkflowId": 9, "sectionId": 14, "label": "CSE 5A", "departmentId": 1, "department": "CSE",
        "kind": "IA", "status": "submitted_to_hod", "academicYear": "2026-27", "submittedAt": "…",
        "decidedAt": null, "waitingOn": "Dr. Rajesh Kumar", "waitingDays": 6, "lastRemarks": null }
    ],
    "requests": { "pending": 2, "overdue": 0 }
  }
}
```

`belowMinStudents`: overall attendance in the year's classes below the
minimum. `ciePercentApproved`: subjects whose IA is approved at both levels.
`lastResultsPassPercent`: latest year with published results.
