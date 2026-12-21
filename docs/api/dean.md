# Dean portal — `/api/dean`

Access for every endpoint: role `dean`; scope = academics, college-wide.
Read-only on marks and attendance (approval belongs to HODs). No fee detail
beyond exam-eligibility clearance counts.

| Method | Path | Notes |
|---|---|---|
| GET | `/dean/dashboard` | one call |
| GET | `/dean/departments/:departmentId/academics` | per section: attendance, CIE, workflow status, eligibility |
| GET | `/dean/sections/:sectionId/academics` | per subject and student (names included — dean is an academic authority) |
| GET | `/dean/workflows?status=&kind=` | every section's IA / attendance workflow — find bottlenecks |
| GET | `/dean/eligibility?departmentId=` | counts and lists from `exam_feed.v_exam_eligibility` |
| GET | `/dean/results?academicYear=&departmentId=` | pass % by department / semester / subject |
| — | requests | `GET /requests/inbox` returns academic requests escalated to the dean |

## GET /dean/dashboard

```json
{
  "success": true,
  "data": {
    "academicYear": "2026-27",
    "college": { "attendancePercent": 85.7, "belowMinStudents": 214, "ciePercentApproved": 46.0, "belowMinCie": 63 },
    "departments": [
      { "departmentId": 1, "code": "CSE", "attendancePercent": 86.2, "belowMinStudents": 37,
        "iaApprovedSections": 3, "sections": 8, "attendanceFinalisedSections": 0,
        "eligibility": { "eligible": 0, "condonation": 0, "notEligible": 0, "marksPending": 412 },
        "lastResultsPassPercent": 81.4 }
    ],
    "workflowBottlenecks": [ { "sectionId": 14, "label": "CSE 5A", "kind": "IA", "status": "submitted_to_hod", "waitingDays": 6, "waitingOn": "Dr. Rajesh Kumar" } ],
    "requests": { "pending": 2, "overdue": 0 }
  }
}
```
