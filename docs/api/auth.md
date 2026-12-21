# Auth — `/api/auth`

All portals log in here. A valid password alone never opens a portal: the user
must **actively** hold the portal's role (BACKEND_PLAN §2.2). Failures return the
same `401 INVALID_CREDENTIALS` whatever the reason.

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/auth/login` | public (rate-limited) | ✎ success / failure audited |
| POST | `/auth/refresh` | refresh token | rotates; reuse revokes the family |
| POST | `/auth/logout` | any session | ✎ revokes the refresh family |
| GET | `/auth/me` | any session | allowed while a password change is pending |
| POST | `/auth/change-password` | any session | ✎ allowed while a password change is pending |
| POST | `/auth/admin/login`, `/auth/faculty/login`, `/hod/auth/login` | public | **legacy**, unchanged response shapes; mapped to portals `admin`, `faculty` / `hod` (when `departmentCode` sent), `hod` |

## POST /auth/login

```json
{ "identifier": "rajesh.kumar", "password": "…", "portal": "hod" }
```

`portal` ∈ `admin | md | principal | dean | hod | faculty | lab | student | parent`.
`identifier`: username or email; students also by USN; parents also by phone (Q2).

| Portal | Active role required |
|---|---|
| admin | `admin` or `super_admin` |
| md / principal / dean | `md` / `principal` / `dean` |
| hod | `hod` |
| faculty | `faculty` (linked faculty row ACTIVE) |
| lab | `lab_technician` (≥ 1 active lab assignment) |
| student | `student` (linked student enrolled) |
| parent | `parent` (≥ 1 linked child) |

**200**

```json
{
  "success": true,
  "data": {
    "accessToken": "eyJ…",
    "expiresIn": 900,
    "refreshToken": "…",
    "user": {
      "userId": 12, "name": "Dr. Rajesh Kumar", "portal": "hod",
      "mustChangePassword": false,
      "roles": [
        { "role": "faculty", "departmentId": 1, "departmentCode": "CSE" },
        { "role": "hod", "departmentId": 1, "departmentCode": "CSE" },
        { "role": "timetable_coordinator", "departmentId": 1, "departmentCode": "CSE" }
      ],
      "portals": ["faculty", "hod"]
    }
  }
}
```

`portals` lists every portal the user may switch to without re-entering the
password (`POST /auth/switch-portal { portal }` issues a new access token after
the same role check).

**Errors:** `401 INVALID_CREDENTIALS`, `429 ACCOUNT_LOCKED` (5 failures → 15 min),
`429 RATE_LIMITED`.

## POST /auth/refresh

Body `{ "refreshToken": "…" }` (mobile) or the `refresh_token` httpOnly cookie
(web). Returns a new pair. The user's status and portal role are re-checked;
if either is gone → `401 SESSION_INVALID` and the family is revoked.

## GET /auth/me

```json
{
  "success": true,
  "data": {
    "userId": 12, "username": "rajesh.kumar", "name": "Dr. Rajesh Kumar",
    "email": "rajesh.kumar@svce.edu", "portal": "hod", "portals": ["faculty", "hod"],
    "mustChangePassword": false,
    "roles": [ { "role": "hod", "departmentId": 1, "departmentCode": "CSE", "sectionId": null, "academicYear": null } ],
    "faculty": { "facultyId": 1, "employeeId": "FAC001", "departmentCode": "CSE", "designation": "Professor" },
    "student": null, "parent": null, "staff": null
  }
}
```

## POST /auth/change-password

`{ "currentPassword": "…", "newPassword": "…" }`. Policy: ≥ 8 chars, letters
and digits, not equal to the username. Revokes every other session. ✎
