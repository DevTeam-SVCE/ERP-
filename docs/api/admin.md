# Admin — `/api/admin`

Access for every endpoint: role `admin` or `super_admin`. Role assignment for
`super_admin` / `admin` itself needs `super_admin`. Everything here is ✎ audited.

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/dashboard` | one call |
| GET · POST · PATCH | `/admin/accounts` | ✎ list / create logins for faculty, students, staff (lab technicians), parents, college officers; temp password + `must_change_password` |
| POST | `/admin/accounts/:userId/reset-password` | ✎ temporary password (shown once), sessions revoked |
| PATCH | `/admin/accounts/:userId/status` | ✎ active / inactive — effective on the next request |
| GET | `/admin/roles/assignments?role=&departmentId=` | current holders |
| PUT | `/admin/roles/college/:role` | ✎ `role` ∈ `md`, `principal`, `dean` — `{ userId }` hands over (old holder revoked in the same transaction) |
| PUT | `/admin/roles/hod/:departmentId` | ✎ `{ facultyId }` hand-over |
| POST · DELETE | `/admin/roles/grants` | ✎ other roles with scope (`lab_technician`, coordinators …); exclusive roles → 409 |
| GET · POST · PUT | `/admin/parents` · `/admin/parents/:parentId/children` | ✎ parent records and links |
| GET · POST · PUT | `/admin/labs` · `/admin/labs/:labId/staff` | ✎ labs, in-charge, technicians |
| GET · PUT | `/admin/academic-settings/:academicYear` | ✎ every IA / CIE / attendance / fee number (validated by the DB CHECK) |
| GET · POST · PUT | `/admin/master/{departments,programs,sections,subjects}` | ✎ |
| POST | `/admin/imports/{students,faculty,parents}` | ✎ CSV / XLSX; dry-run first (`?dryRun=true`) |
| POST | `/admin/imports/exam-results` | ✎ controlled import (`source = admin_import`) |
| GET | `/admin/audit-logs` | filter by user, module, action, date |
| GET · POST | `/admin/admissions/intake` | ✎ seat matrix |

Existing admin routes (`/api/students`, `/api/admin/faculty`,
`/api/admin/non-teaching-staff`, `/api/admin-users`, `/api/export`,
`/api/transfer`, `/api/settings`, `/api/audit-logs`) stay for the current
frontend, behind the new access checks.

## GET /admin/dashboard

```json
{
  "success": true,
  "data": {
    "accounts": { "active": 2614, "inactive": 31, "mustChangePassword": 120, "lockedNow": 2,
                  "withoutLogin": { "faculty": 0, "students": 14, "parents": 210 } },
    "roles": { "md": "Dr. … ", "principal": "Dr. …", "dean": "Dr. …",
               "hodsMissing": ["CIVIL"], "sectionsWithoutClassTeacher": 3 },
    "academicSettings": { "academicYear": "2026-27", "semesterType": "ODD", "minAttendance": 85, "minCie": 20 },
    "imports": [ { "kind": "students", "at": "2026-08-01T05:00:00Z", "rows": 640, "errors": 0 } ],
    "recentAudit": [ { "at": "2026-10-01T06:00:00Z", "user": "admin", "action": "ROLE_HANDOVER", "module": "roles", "summary": "HOD CSE → FAC001" } ]
  }
}
```
