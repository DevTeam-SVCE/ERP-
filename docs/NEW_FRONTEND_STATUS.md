# New frontend (`frontend/`) — how to run it, and what is connected

Branch `new-frontend`. `frontend/` is a copy of the `svce-erp` app from the
`erp-frontend-new` clone (2026-12-22). The old `unified-frontend/` is frozen.

## Run both servers (Windows, Git Bash or PowerShell)

```bash
# 1. Backend (port 5000; database education_erp from the config defaults)
cd unified_backend
npm install            # first time only
npm run dev

# 2. Frontend (port 5174), in a second terminal
cd frontend
npm install            # first time only
npm run dev
```

Open **http://localhost:5174**. The Vite dev server forwards `/api` to the
backend, so no CORS setup is needed. Optional settings in
`frontend/.env.local` (see `.env.example`):
- `API_TARGET`: backend address (default `http://localhost:5000`);
- `FRONTEND_PORT`: dev port (default 5174; 5173 is left free for the original clone).

Test logins for `education_erp` are in
`ERP main/TEST_LOGINS_education_erp.txt`, outside the repo and never committed.
They are one per role: student, principal, dean, md. Choose the matching
**Log in as** option. A first login asks for a new password.

## Login and session

| What | How |
|---|---|
| Login | `POST /api/auth/login` with the portal chosen under **Log in as**; the backend requires a portal and checks the role. The portal opened and the roles come from the server (`user.portal`, `GET /auth/me`). |
| Wrong password / wrong portal | the same message for both: "Wrong login or password, or this account cannot open this portal". Lockout (429) has its own message. |
| Session | access token in memory only; the refresh token is an httpOnly cookie (`/api/auth`), so a reload keeps you logged in |
| Expired / ended session | 401 `TOKEN_EXPIRED` → one refresh and a retry; `SESSION_INVALID` → login screen with "Your session has ended" |
| Forced password change | `mustChangePassword` or 403 `PASSWORD_CHANGE_REQUIRED` → change-password screen until the server clears it |
| Logout | `POST /api/auth/logout`; the cookie is cleared |
| Class Representative | "Log in as: Class Representative" = student portal + the server role `cr` |

## Per portal

### Student — connected (read-only)

| Screen | Backend | Notes |
|---|---|---|
| Dashboard | `GET /student/dashboard` | attendance, pending assignments, fees due, eligibility, today's classes, subject attendance, announcements. "Upcoming events" and "Semester performance" are **sample data** (tagged). |
| Attendance | `GET /student/attendance`, `?subjectCode=` log | "Monthly trend" is **sample data** |
| Results | `GET /student/results` | SGPA / CGPA panel is **sample data** |
| Fees | `GET /fees/me` | demands, payments, receipt list, totals. Pay Now is disabled; receipt download is not connected. |
| Timetable | `GET /student/timetable` | weekly grid and today's classes; academic calendar and "schedule updates" are **sample data** |
| Header, breadcrumbs | `GET /student/profile` | the notifications bell is **sample data** |
| Activity log, Admission, Academics, Assignments, Exams, Events, Facilities, Documents | — | **Sample data** banner on each screen |

Endpoints already on the backend but not connected yet: `/student/marks`,
`/student/assignments`, `/student/eligibility`, `/student/announcements`,
`/student/notifications` (+ read), `/fees/orders` (pay online),
`/fees/receipts/:receiptNumber`, `/requests`.

Missing on the backend (needed by screens here):
- SGPA / CGPA, and subject **credits** in `/student/results`.
- Attendance by month (monthly trend).
- Timetable **period times** (slots have period numbers only).
- Academic calendar, events and event registration.
- Assignment **submission** by the student (no POST under `/student`).
- Hall ticket and exam registration (exam module, step 14).
- Documents, facilities and library booking.
- Profile fields the Admission screen shows: date of birth and parents' phone
  numbers (`/student/profile` has guardians' names and relationships only).

### CR, Faculty, Lab Technician, Principal, Dean, MD — not connected yet

Login and routing work: the server's role opens the right portal, and the
faculty Change Password screen uses the server. **Every screen is still
sample data.** The backend endpoints that exist for each are listed in
`docs/api/cr.md`, `faculty.md`, `lab.md`, `principal.md`, `dean.md` and `md.md`.

Screens with no backend endpoint, found so far (to be confirmed while connecting):
- **CR:** money collection, complaints, meetings and the teacher contact list
  (the backend has dashboard, requests, timetable and announcements).
- **Lab:** exam allocation, software, issue / return and reports (the backend
  has labs, equipment, maintenance, issues, consumables and bookings).
- **Principal:** schedules, reminders, reports and analytics (the backend has
  dashboard, departments, fees, defaulters and lab escalations, plus
  `/requests` for approvals).
- **Faculty:** activity log and profile editing.

### HOD, Admin, Parent — no screens in the new frontend

The backend has these portals (`docs/api/hod.md`, `admin.md`, `parent.md`);
the new frontend has no screens for them, so they are not offered under **Log in as**.
