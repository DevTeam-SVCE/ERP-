# Phase 1 inventory: Admin, Faculty and HOD screens in `unified-frontend/`

Read-only survey, 2026-12-22. `unified-frontend/` is not changed by this work.
Source: the navigators in `unified-frontend/src/portals/{admin,faculty,hod}/*Portal.tsx`,
every screen under `src/screens/{admin,faculty,hod}/`, and the hooks, services and
contexts they import.

## How "works with the current backend" was checked

The old app is React Native / Expo (react-native-paper, react-query, axios). It cannot be
run inside the new Vite app, so the check is static and covers routes and roles only:

1. Every `/api` route of `unified_backend` was listed with its access rules (331 routes).
2. Every axios call in the old services, hooks, contexts and screens was extracted. For each
   screen, a service call is counted when the screen, or a hook or component it imports,
   names that service function.
3. A call is **OK** when the backend has the route with that method, and the portal's roles
   pass every access rule on it. The roles are: admin portal = `admin` / `super_admin`,
   faculty portal = `faculty`, HOD portal = `hod` + `faculty`.

Result: **every call matches a route its portal may use, except one**, the HOD
"remove role" call (`DELETE /roles/faculty/:id/roles/:roleId`), which has no route. Roles
are now changed with `PATCH /roles/faculty/:id/roles/sync`, and for HOD coordinators with
`PUT /hod-portal/faculty/:facultyId/coordinator-roles`.

**Not checked:** payloads and response shapes. The old screens were not run against this
backend, because there are no admin, HOD or faculty test logins yet. The known shape
changes are listed in `docs/FRONTEND_CHANGES.md` and summarised under "Known gaps" per
portal below.

**Important:** most old screens use **legacy routes** (`/students`, `/faculty`,
`/attendance`, `/ia-marks`, `/assignments`, `/dashboard/*`, `/settings/*`, `/admin-users`,
`/hod/academic/*`). These still work, but the backend now has newer portal APIs for the
same jobs (`/admin/*`: 49 routes, `/faculty-portal/*`: 26, `/hod-portal/*`: 18). The old
screens also log in through the legacy 8-hour logins (`/auth/admin/login`,
`/auth/faculty/login`, `/hod/auth/login`). The new frontend already uses
`POST /auth/login {portal}` with refresh. The phase 3 plan says which API each moved
screen should use.

The full call-by-call table is in the appendix.

---

## Admin portal (31 screens, stack navigator, sidebar menu)

Menu: Dashboard · Registry · Transfer Student · Fee Management · Analytics · Activity Log ·
Settings · My Schedules.

| Screen (navigator route) | What it does | APIs (services) | Works now? |
|---|---|---|---|
| DashboardScreen (`Dashboard`) | Counts, today's meetings, schedules, recent audit, admin users, global search | `/dashboard/stats`, `/meetings*`, `/schedules*`, `/audit-logs`, `/admin-users`, `/students?search=` | OK (legacy). Newer: `GET /admin/dashboard` |
| RegistryScreen (`Registry`) | Menu: students / faculty / non-teaching staff | none | n/a |
| StudentListScreen (`StudentList`) | Paged list, filters, reassign section, delete, export | `/students/list`, `/students/:id`, `/dropdown/*`, `/export/*` | OK. Gap: section filter by department (z_039) |
| AddStudentScreen / EditStudentScreen (`AddStudent`, `EditStudent`) + StudentForm | Create / edit a student | `POST /students`, `PUT /students/:id`, `/dropdown/*` | OK. Gaps: `ACADEMIC_YEAR_INVALID`, `LIBRARY_ID_IMMUTABLE`, `SECTION_DEPARTMENT_MISMATCH`, `PROGRAM_NOT_IN_DEPARTMENT` messages; Library ID read-only on edit |
| StudentDetailsScreen (`StudentDetails`) | Profile and transfer history | `/students/:id`, `/transfer*` | OK. Gap: reads `transferredAt`, which doesn't exist (the field is `transferDate`), so it shows "Invalid Date" |
| TransferStudentScreen (`TransferStudent`) | Section / department transfer with document | `/students/*`, `/dropdown/*`, `POST /transfer` | OK. Gaps: sections of the target department only; open `documentDownloadUrl` |
| TransferredStudentsScreen (`TransferredStudents`) | Transfer list and export | `/transfer`, `/transfer/:id`, `/transfer/export` | OK. Gap: `transferDate` parsing |
| FacultyListScreen / Add / Edit / Details + FacultyForm | Faculty registry | `/admin/faculty*`, `/dropdown/*`, `/export/*` | OK. Gap: `joiningDate` parsing |
| NonTeachingStaffList / Add / Edit / Details + Form | Staff registry | `/admin/non-teaching-staff*`, `/dropdown/*`, `/export/*` | OK. Gap: `joiningDate` parsing |
| FeeScreen, AcademicFeeScreen, FeeStubScreen (`Fee`, `AcademicFee`, `TuitionFee`, `ExamFee`, `TransportFee`, `HostelFee`) | Fee menu; the rest are stubs ("Coming soon") | none | **Stubs**: the fee API (`/fees/*`) is not used anywhere |
| AnalyticsScreen (`Analytics`) | Attendance and overview analytics | `/analytics/overview`, `/analytics/attendance/admin` | OK |
| ActivityLogScreen (`ActivityLog`) | Audit log | `GET /audit-logs` | OK (legacy). Newer: `GET /admin/audit-logs` with filters |
| AdminUsersScreen (`AdminUsers`) | Admin users: create, activate / deactivate | `/admin-users*` | OK (legacy). Replaced by `/admin/accounts*` and `/admin/roles*` (step 13) |
| SettingsAndUsersScreen (`Settings`) → SettingsScreen | Academic year, departments | `/settings/academic-year`, `/settings/departments*` | OK (legacy). Newer: `/admin/academic-settings/:year`, `/admin/master/:kind` |
| MyProfileScreen (`MyProfile`) | Own admin profile | `/admin-users*` | OK |
| SchedulesAndMeetingsScreen (`MySchedules`) → MySchedulesScreen | Personal schedules (CRUD) | `/schedules*` | OK |
| MeetingManagement / Create / Edit / Details | Meetings: create, invite, documents, notifications | `/meetings*` | OK. Gap: open `download_url` for documents |
| LoginScreen | Old admin login | legacy `/auth/admin/login` | Not moved: the new unified login replaces it |

**Not in the old Admin portal, though the backend has it (step 13):** accounts and temporary
passwords, roles hand-over, parents, labs and lab issues, academic settings, master data
(including programs: semesters and departments), request settings, admissions intake,
imports with dry run, and fees.

## Faculty portal (12 screens, drawer)

| Screen (navigator route) | What it does | APIs (services) | Works now? |
|---|---|---|---|
| Dashboard (`FacultyDashboard`) | Stats, weekly attendance, class statistics, today's meetings, schedules, recent activity | `/dashboard/stats`, `/dashboard/weekly-attendance`, `/attendance/class-statistics`, `/meetings*`, `/schedules*`, `/audit-logs/me`, `/faculty/:id` | OK (legacy). Newer: `GET /faculty-portal/dashboard` |
| Attendance (`Attendance`, plus `MarkAttendance`) | Pick class, mark / bulk mark, history | `/attendance`, `/attendance/bulk`, `/students/by-section/*`, `/faculty/me` | OK (legacy). Newer: `/faculty-portal/classes/:classId/attendance` (all periods at once, one record per student, 423 when locked) |
| IAMarks (`IAMarks`, `AddIAMarks`) | Enter / edit IA marks | `/ia-marks*`, `/students/by-section/*` | OK (legacy). Newer: `/faculty-portal/classes/:classId/marks` and `/submit` |
| Assignments (`Assignments`, detail / add / edit) | CRUD assignments | `/assignments*` | OK (legacy). Newer: `/faculty-portal/classes/:classId/assignments[/:id/grades]` |
| MyProfile (`MyProfile`) | Profile, documents upload / delete | `/faculty/me`, `/faculty/me/documents*`, `/faculty/:id` | OK. Gap: open `downloadUrl` for documents |
| SchedulesAndMeetings (`MySchedules`) → MySchedules | Personal schedules | `/schedules*` | OK |
| Meetings + Create / Edit / Details | Meetings | `/meetings*` | OK |
| ActivityLog (`ActivityLog`) | Own audit trail | `/audit-logs/me` | OK |
| Analytics (`FacultyAnalytics`) | Attendance analytics for own classes | `/analytics/overview`, `/analytics/attendance/*`, `/faculty/me` | OK |

### Faculty: old vs new

The new frontend's Faculty portal (`frontend/src/faculty/`) has the new design, but runs
on sample data (`facData.js`). Only Change Password is connected.

| Feature | Old (`unified-frontend`) | New (`frontend/`) | Plan |
|---|---|---|---|
| Dashboard | real data (legacy APIs) | sample | new design + `/faculty-portal/dashboard` |
| Attendance | real | sample | new design; old logic for class pick and list, but send to `/faculty-portal` |
| IA marks | real | sample | same |
| Assignments | real | sample (list / new / edit / detail) | same |
| Activity log | real (`/audit-logs/me`) | sample | reuse the old call |
| Profile | real, with **document upload / delete** | Edit Profile (sample, no documents) | reuse old service; add the documents block |
| Schedule / timetable | personal schedules (`/schedules`) | teaching timetable and full timetable (sample) | timetable from `/faculty-portal`; personal schedules from old logic |
| Workspaces (class teacher, mentor, teacher) | — | sample | `/faculty-portal/class-teacher/*`, `/mentees/*`, `/labs/*` |
| Change password | — | **connected** | done |

**Only in the old one:** Meetings (list / create / edit / details, documents, meeting
notifications), Analytics, personal Schedules CRUD, and profile documents.

**Only in the new one:** Workspaces (class teacher / mentor / teaching), Full Timetable,
Change Password.

## HOD portal (19 screens, drawer: permanent on wide screens)

Menu: Dashboard · Data & Management (faculty, students, coordinators) · Faculty Allocation ·
Activities · Analytics · My Schedules (+ meetings) · Activity Log.

| Screen (navigator route) | What it does | APIs (services) | Works now? |
|---|---|---|---|
| HODDashboard (`HODDashboard`) | Department stats, faculty, activities, meetings, schedules, audit | `/dashboard/hod`, `/faculty`, `/activities/*`, `/hod/student-list/*`, `/meetings*`, `/schedules*`, `/audit-logs/department` | OK (legacy). Newer: `GET /hod-portal/dashboard` |
| DataAndManagement (`FacultyManagement`) | Tabs: faculty / students / coordinators | as below | OK, except role remove |
| FacultyManagement, FacultyProfile, AddEditFaculty (`FacultyProfile`, `FacultyAdd`, `FacultyEdit`) | Department faculty CRUD, documents, roles | `/faculty*`, `/roles*`, `/faculty/:id/documents` | **Partly**: `DELETE /roles/faculty/:id/roles/:roleId` is MISSING. Gaps: `joiningDate` / `assignedAt` parsing, `downloadUrl` |
| StudentManagement (`StudentManagement`) | Students by semester / section, academic data | `/hod/student-list/*`, `/hod/academic/*` | OK (legacy) |
| CoordinatorManagement (`CoordinatorManagement`) | Coordinator roles | `/roles*`, `/dashboard/hod` | **Partly** (role remove MISSING). Newer: `PUT /hod-portal/faculty/:id/coordinator-roles` (full set) |
| FacultyAllocation (`FacultyAllocation`) | Subject allocation and timetable | `/hod/academic/*`, `/faculty` | OK (legacy). Newer: `/hod-portal/timetable` (409 `TIMETABLE_CLASH`) |
| ActivitiesPage + Hackathons / Sports / OtherCurricular / RealTimeIndustryProjects (`Activities`) | Student activities CRUD (technical, cultural, sports, hackathons, industry projects, other) | `/activities/*`, `/students/search` | OK |
| Analytics (`HODAnalytics`) | Department analytics | `/analytics/*` | OK |
| ActivityLog (`ActivityLog`) | Department audit | `/audit-logs/department` | OK |
| SchedulesAndMeetings (`MySchedules`) → MySchedules, MeetingManagement + meeting Create / Edit / Details | Schedules and meetings | `/schedules*`, `/meetings*` | OK |

**Not in the old HOD portal, though the backend has it (step 7):** approvals (IA /
attendance review, approve / return / reopen), sections and section detail, class teacher
and CR appointment, department fees and defaulters, lab escalations, and a department
picker for an HOD of several departments.

---

## Appendix: every call, its backend rule and the static result

Generated by a one-off script from the old sources and the backend route table (2026-12-22).
"Function" is the service function (or `—` for an inline call).

### A. Service modules: every call, its backend rule, and the static result

Rule = the access rules on the matched backend route (all must pass). OK = the route exists with this method and the portal's roles pass every rule. Payloads and response shapes are not checked here.

**admin/AdminUsers/AdminUsersScreen.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**admin/Dashboard/DashboardScreen.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**admin/Login/LoginScreen.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**admin/MeetingManagement/MeetingDetailsScreen.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**admin/MeetingManagement/MeetingManagementScreen.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**admin/MyProfile/MyProfileScreen.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**faculty/Dashboard.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /attendance/class-statistics` | faculty|admin|super_admin | OK |
| — | `GET /auth/me` | public | OK |
| — | `GET /dashboard/weekly-attendance` | faculty|admin|super_admin | OK |

**faculty/Meetings.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**faculty/MyProfile.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**faculty/SchedulesAndMeetings.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**faculty/meeting/MeetingDetailsScreen.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**hod/HODDashboard.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**hod/MeetingManagement.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**hod/SchedulesAndMeetings.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**hod/meeting/MeetingDetailsScreen.tsx (inline call)**

| Function | Call | Rule | Result |
|---|---|---|---|
| — | `GET /auth/me` | public | OK |

**services/admin/adminUserService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| fetchAdminUsers | `GET /admin-users` | admin|super_admin | OK |
| setAdminUserStatus | `PATCH /admin-users/:p/status` | admin|super_admin | OK |
| createAdminUser | `POST /admin-users` | admin|super_admin | OK |

**services/admin/analyticsService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| fetchAnalyticsOverview | `GET /analytics/overview` | faculty|admin|super_admin | OK |

**services/admin/attendanceAnalyticsService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| fetchAdminAttendanceSummary | `GET /analytics/attendance/admin` | faculty|admin|super_admin | OK |

**services/admin/auditService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| fetchAuditLogs | `GET /audit-logs` | faculty|admin|super_admin | OK |

**services/admin/authService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| loginRequest | `POST /auth/login` | public | OK |

**services/admin/dashboardService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| fetchDashboardStats | `GET /dashboard/stats` | faculty|admin|super_admin | OK |

**services/admin/dropdownService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| fetchDropdown | `GET /dropdown/:p` | faculty|admin|super_admin | OK |
| fetchSectionsByDepartmentAndSemester | `GET /dropdown/sections/:p` | faculty|admin|super_admin | OK |

**services/admin/exportService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| previewExport | `GET /export/:p/preview` | admin|super_admin | OK |
| downloadExport | `POST /export/:p` | admin|super_admin | OK |

**services/admin/facultyService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| deleteFaculty | `DELETE /admin/faculty/:p` | admin|super_admin | OK |
| fetchFacultyById | `GET /admin/faculty/:p` | admin|super_admin | OK |
| fetchFaculty | `GET /admin/faculty` | admin|super_admin | OK |
| createFaculty | `POST /admin/faculty` | admin|super_admin | OK |
| updateFaculty | `PUT /admin/faculty/:p` | admin|super_admin | OK |

**services/admin/nonTeachingStaffService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| deleteNonTeachingStaff | `DELETE /admin/non-teaching-staff/:p` | admin|super_admin | OK |
| fetchNonTeachingStaffById | `GET /admin/non-teaching-staff/:p` | admin|super_admin | OK |
| fetchNonTeachingStaff | `GET /admin/non-teaching-staff` | admin|super_admin | OK |
| createNonTeachingStaff | `POST /admin/non-teaching-staff` | admin|super_admin | OK |
| updateNonTeachingStaff | `PUT /admin/non-teaching-staff/:p` | admin|super_admin | OK |

**services/admin/settingsService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| fetchAcademicYear | `GET /settings/academic-year` | admin|super_admin | OK |
| fetchDepartments | `GET /settings/departments` | admin|super_admin | OK |
| setDepartmentActive | `PATCH /settings/departments/:p/status` | admin|super_admin | OK |
| createDepartment | `POST /settings/departments` | admin|super_admin | OK |
| updateAcademicYear | `PUT /settings/academic-year` | admin|super_admin | OK |

**services/admin/studentService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| deleteStudent | `DELETE /students/:p` | faculty|admin|super_admin + admin|super_admin | OK |
| fetchStudentById | `GET /students/:p` | faculty|admin|super_admin + admin|super_admin | OK |
| fetchStudents | `GET /students/list` | faculty|admin|super_admin + admin|super_admin | OK |
| searchStudents | `GET /students` | faculty|admin|super_admin + admin|super_admin | OK |
| createStudent | `POST /students` | faculty|admin|super_admin + admin|super_admin | OK |
| updateStudent | `PUT /students/:p` | faculty|admin|super_admin + admin|super_admin | OK |

**services/admin/transferService.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| fetchTransferHistory | `GET /transfer/:p/history` | admin|super_admin | OK |
| downloadTransferExport | `GET /transfer/export` | admin|super_admin | OK |
| fetchAllTransfers | `GET /transfer` | admin|super_admin | OK |
| transferStudent | `POST /transfer` | admin|super_admin | OK |

**services/faculty/academic.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| delete | `DELETE /assignments/:p` | faculty|admin|super_admin | OK |
| delete | `DELETE /ia-marks/:p` | faculty|admin|super_admin | OK |
| getAll | `GET /assignments` | faculty|admin|super_admin | OK |
| getAll | `GET /attendance` | faculty|admin|super_admin | OK |
| getAll | `GET /ia-marks` | faculty|admin|super_admin | OK |
| create | `POST /assignments` | faculty|admin|super_admin | OK |
| saveBulk | `POST /attendance/bulk` | faculty|admin|super_admin | OK |
| save | `POST /attendance` | faculty|admin|super_admin | OK |
| create | `POST /ia-marks` | faculty|admin|super_admin | OK |
| update | `PUT /assignments/:p` | faculty|admin|super_admin | OK |
| update | `PUT /ia-marks/:p` | faculty|admin|super_admin | OK |

**services/faculty/activityLog.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| getMyLogs | `GET /audit-logs/me` | faculty|admin|super_admin | OK |

**services/faculty/analytics.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| getOverview | `GET /analytics/overview` | faculty|admin|super_admin | OK |

**services/faculty/attendanceAnalytics.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| getFreshness | `GET /analytics/attendance/freshness` | faculty|admin|super_admin | OK |
| getRecovery | `GET /analytics/attendance/recovery` | faculty|admin|super_admin | OK |
| getRisks | `GET /analytics/attendance/risks` | faculty|admin|super_admin | OK |
| getSummary | `GET /analytics/attendance/summary` | faculty|admin|super_admin | OK |
| getTrends | `GET /analytics/attendance/trends` | faculty|admin|super_admin | OK |

**services/faculty/class.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| getMyClasses | `GET /faculty/me/classes` | faculty|admin|super_admin | OK |

**services/faculty/document.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| remove | `DELETE /faculty/me/documents/:p` | faculty|admin|super_admin | OK |
| getMine | `GET /faculty/me/documents` | faculty|admin|super_admin | OK |
| upload | `POST /faculty/me/documents` | faculty|admin|super_admin | OK |

**services/faculty/faculty.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| getStats | `GET /dashboard/stats` | faculty|admin|super_admin | OK |
| getById | `GET /faculty/:p` | faculty|admin|super_admin | OK |

**services/faculty/student.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| getBySemesterSection | `GET /students/by-section/:p/:p` | faculty|admin|super_admin | OK |

**services/hod/academic.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| deleteClass | `DELETE /hod/academic/classes/:p` | hod | OK |
| deleteTimetable | `DELETE /hod/academic/timetable/:p` | hod | OK |
| getClasses | `GET /hod/academic/classes` | hod | OK |
| getOptions | `GET /hod/academic/options/:p` | hod | OK |
| getTimetable | `GET /hod/academic/timetable` | hod | OK |
| createClass | `POST /hod/academic/classes` | hod | OK |
| createSubject | `POST /hod/academic/subjects` | hod | OK |
| createTimetable | `POST /hod/academic/timetable` | hod | OK |

**services/hod/activities.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| delete | `DELETE /activities/cultural/:p` | faculty|admin|super_admin | OK |
| delete | `DELETE /activities/hackathons/:p` | faculty|admin|super_admin | OK |
| removeStudent | `DELETE /activities/industry-projects/:p/students/:p` | faculty|admin|super_admin | OK |
| delete | `DELETE /activities/industry-projects/:p` | faculty|admin|super_admin | OK |
| delete | `DELETE /activities/other-curricular/:p` | faculty|admin|super_admin | OK |
| delete | `DELETE /activities/sports/:p` | faculty|admin|super_admin | OK |
| delete | `DELETE /activities/technical/:p` | faculty|admin|super_admin | OK |
| getAll | `GET /activities/cultural` | faculty|admin|super_admin | OK |
| getAll | `GET /activities/hackathons` | faculty|admin|super_admin | OK |
| getAll | `GET /activities/industry-projects` | faculty|admin|super_admin | OK |
| getAll | `GET /activities/other-curricular` | faculty|admin|super_admin | OK |
| getAll | `GET /activities/sports` | faculty|admin|super_admin | OK |
| getAll | `GET /activities/technical` | faculty|admin|super_admin | OK |
| create | `POST /activities/cultural` | faculty|admin|super_admin | OK |
| create | `POST /activities/hackathons` | faculty|admin|super_admin | OK |
| addStudent | `POST /activities/industry-projects/:p/students` | faculty|admin|super_admin | OK |
| create | `POST /activities/industry-projects` | faculty|admin|super_admin | OK |
| create | `POST /activities/other-curricular` | faculty|admin|super_admin | OK |
| create | `POST /activities/sports` | faculty|admin|super_admin | OK |
| create | `POST /activities/technical` | faculty|admin|super_admin | OK |
| update | `PUT /activities/cultural/:p` | faculty|admin|super_admin | OK |
| update | `PUT /activities/hackathons/:p` | faculty|admin|super_admin | OK |
| update | `PUT /activities/industry-projects/:p` | faculty|admin|super_admin | OK |
| update | `PUT /activities/other-curricular/:p` | faculty|admin|super_admin | OK |
| update | `PUT /activities/sports/:p` | faculty|admin|super_admin | OK |
| update | `PUT /activities/technical/:p` | faculty|admin|super_admin | OK |

**services/hod/analytics.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| getOverview | `GET /analytics/overview` | faculty|admin|super_admin | OK |

**services/hod/attendanceAnalytics.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| getDeptSummary | `GET /analytics/attendance/hod` | faculty|admin|super_admin | OK |

**services/hod/audit.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| getDepartmentLogs | `GET /audit-logs/department` | faculty|admin|super_admin | OK |

**services/hod/document.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| getForFaculty | `GET /faculty/:p/documents` | faculty|admin|super_admin | OK |

**services/hod/faculty.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| delete | `DELETE /faculty/:p` | faculty|admin|super_admin | OK |
| remove | `DELETE /roles/faculty/:p/roles/:p` | — | MISSING |
| get | `GET /dashboard/hod` | faculty|admin|super_admin | OK |
| getById | `GET /faculty/:p` | faculty|admin|super_admin | OK |
| getAll | `GET /faculty` | faculty|admin|super_admin | OK |
| getAll | `GET /roles` | faculty|admin|super_admin | OK |
| sync | `PATCH /roles/faculty/:p/roles/sync` | faculty|admin|super_admin | OK |
| create | `POST /faculty` | faculty|admin|super_admin | OK |
| update | `PUT /faculty/:p` | faculty|admin|super_admin | OK |

**services/hod/studentList.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| getSectionDashboard | `GET /hod/student-list/:p/:p` | hod | OK |
| getSections | `GET /hod/student-list/:p/sections` | hod | OK |
| getSemesters | `GET /hod/student-list/semesters` | hod | OK |

**services/hod/studentSearch.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| searchStudentsByName | `GET /students/search` | faculty|admin|super_admin + hod|admin|super_admin | OK |

**services/meeting.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| deleteDocument | `DELETE /meetings/:p/documents/:p` | faculty|admin|super_admin | OK |
| removeParticipant | `DELETE /meetings/:p/participants/:p` | faculty|admin|super_admin | OK |
| deleteMeeting | `DELETE /meetings/:p` | faculty|admin|super_admin | OK |
| getActionItems | `GET /meetings/:p/action-items` | faculty|admin|super_admin | OK |
| getMeetingDocuments | `GET /meetings/:p/documents` | faculty|admin|super_admin | OK |
| getMeetingMinutes | `GET /meetings/:p/minutes` | faculty|admin|super_admin | OK |
| getMeetingParticipants | `GET /meetings/:p/participants` | faculty|admin|super_admin | OK |
| getMeetingById | `GET /meetings/:p` | faculty|admin|super_admin | OK |
| getFacultyForInvitation | `GET /meetings/faculty` | faculty|admin|super_admin | OK |
| getMeetingNotifications | `GET /meetings/notifications` | faculty|admin|super_admin | OK |
| getTodayMeetings | `GET /meetings/today` | faculty|admin|super_admin | OK |
| getMeetings | `GET /meetings` | faculty|admin|super_admin | OK |
| markMeetingNotificationRead | `PATCH /meetings/notifications/:p/read` | faculty|admin|super_admin | OK |
| createActionItem | `POST /meetings/:p/action-items` | faculty|admin|super_admin | OK |
| approveMeeting | `POST /meetings/:p/approve` | faculty|admin|super_admin | OK |
| updateAvailability | `POST /meetings/:p/availability` | faculty|admin|super_admin | OK |
| completeMeeting | `POST /meetings/:p/complete` | faculty|admin|super_admin | OK |
| uploadDocument | `POST /meetings/:p/documents` | faculty|admin|super_admin | OK |
| saveMeetingMinutes | `POST /meetings/:p/minutes` | faculty|admin|super_admin | OK |
| addParticipant | `POST /meetings/:p/participants` | faculty|admin|super_admin | OK |
| startMeeting | `POST /meetings/:p/start` | faculty|admin|super_admin | OK |
| createMeeting | `POST /meetings` | faculty|admin|super_admin | OK |
| updateActionItem | `PUT /meetings/:p/action-items/:p` | faculty|admin|super_admin | OK |
| updateMeeting | `PUT /meetings/:p` | faculty|admin|super_admin | OK |

**services/schedule.service.ts**

| Function | Call | Rule | Result |
|---|---|---|---|
| deleteSchedule | `DELETE /schedules/:p` | faculty|admin|super_admin | OK |
| getSchedules | `GET /schedules` | faculty|admin|super_admin | OK |
| completeSchedule | `PATCH /schedules/:p/complete` | faculty|admin|super_admin | OK |
| markPendingSchedule | `PATCH /schedules/:p/pending` | faculty|admin|super_admin | OK |
| createSchedule | `POST /schedules` | faculty|admin|super_admin | OK |
| updateSchedule | `PUT /schedules/:p` | faculty|admin|super_admin | OK |
