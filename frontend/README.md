# SVCE ERP – Student, CR, Faculty, Lab Technician, Dean, Principal and MD portals (React + Vite)

One login page opens the right portal for each user.

## Run
Windows: double-click `start-windows.bat`   (Mac/Linux: `./start-mac-linux.sh`)

Or manually (Node.js 18+ required):
    npm install
    npm run dev -- --force
Open the Local address shown in the terminal (usually http://localhost:5173).

## Login accounts (demo) – the email decides which portal opens
| Portal                  | Email                      | Password   | Opens   |
|-------------------------|----------------------------|------------|---------|
| Class Representative    | cr@svcengg.edu.in          | Cr@12345   | /       |
| Lab Technician          | labtech@svcengg.edu.in     | Lab@12345  | /lab    |
| Managing Director (MD)  | md@svcengg.edu.in          | Md@12345   | /md     |
| Dean                    | dean@svcengg.edu.in        | Dean@12345 | /dean   |
| Faculty                 | faculty@svcengg.edu.in     | Faculty@12345 | /faculty |
| Faculty (same user)     | ananya.rao@svce.ac.in      | Faculty@12345 | /faculty |
| Student                 | student@svcengg.edu.in     | Student@12345 | /student |
| Student (same user)     | nisarga.l@svce.ac.in       | Student@12345 | /student |
| Principal               | principal@svcengg.edu.in   | Principal@12345 | /principal |
| Principal (same user)   | principal@svce.edu.in      | Principal@12345 | /principal |

Accounts live in `src/accounts.js`. To add a user or role, add a line there and a route in `src/App.jsx`.
When your backend is ready, replace `authenticate()` / `handleLogin` in `src/App.jsx`; the server should return the role.
A signed-in user cannot open another role's portal: they are sent back to their own.

## Structure
src/
  App.jsx             all routes + role-based login/redirects
  accounts.js         demo accounts, role -> home route
  store.jsx           shared login state (role) + CR portal state
  LoginPage.*         login screen
  components/, pages.jsx          CR portal
  lab/                            Lab Technician portal
  faculty/                        Faculty portal (Dashboard, Workspaces, Schedule, Full Timetable,
                                  Attendance, IA Marks, Activity Log, Assignments, Profile, Password)
    facData.js  demo data  <-- replace with API calls;  FacContext.jsx  state;  FacShell.jsx  header/nav
    FacPages1/2/3.jsx  pages;  FacModals.jsx  dialogs;  fac.css  styles
  student/                        Student Portal (13 screens: Dashboard, Activity Log, Schedule, Attendance,
                                  Admission, Academics, Assignments, Exams, Results, Fees, Events,
                                  Facilities, Documents). Its tabs use the URL #hash (e.g. /student#/fees)
  principal/                      Principal Portal (Dashboard, Departments, Analytics, Schedules, Fees,
                                  Escalations, Approvals, Reports, Reminders). Data in principal/data.js
  md/MdPortal.jsx (+ assets)      MD portal   (original code, sign-out wired to the main login)
  dean/DeanPortal.jsx             Dean portal (original code, sign-out wired to the main login)
scope-css.js          build-time CSS scoping so the portals' styles never clash (see comments inside).
                      CR/Lab/Faculty/Login -> .erp, Student -> .sp, Principal -> .pp

## Notes
- MD and Dean keep their own page state inside the portal, so refreshing returns to their dashboard.
- Demo data resets on refresh; only the login (role), light/dark theme and any changed password are remembered.
- To restore the default passwords, clear this site's browser data (or run `localStorage.clear()` in the console).
- Faculty demo date is fixed to Monday 23 Nov 2026 so every screen matches the Figma designs.
- Student and Principal data (student/data.js, principal/data.js) is sample data. Downloads, payments,
  submissions and feedback in the Student portal are demos only and show a short message.
- Sign out: Student -> profile menu (top right) -> Sign out. Principal -> profile -> Logout.
- Passwords in accounts.js are visible to anyone who opens the site. Use a real server login for production.
