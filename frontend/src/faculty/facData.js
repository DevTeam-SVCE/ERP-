// Demo data for the Faculty portal (illustrative records, not live student data).
export const TODAY_ISO = "2026-11-23";
export const TODAY_LABEL = "Monday, November 23, 2026";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fmtLong = (isoStr) => { const d = new Date(isoStr + "T00:00:00"); return `${d.getDate()} ${["January","February","March","April","May","June","July","August","September","October","November","December"][d.getMonth()]} ${d.getFullYear()}`; };
export const fmtShort = (isoStr) => { const d = new Date(isoStr + "T00:00:00"); return `${String(d.getDate()).padStart(2, "0")} ${MON[d.getMonth()]} ${d.getFullYear()}`; };

export const WEEKS = ["2026-11-16", "2026-11-23", "2026-11-30"].map((start) => {
  const s = new Date(start + "T00:00:00");
  const days = DAYN.map((name, i) => {
    const d = new Date(s); d.setDate(s.getDate() + i);
    return { name, short: name.slice(0, 3), day: d.getDate(), mon: MON[d.getMonth()], iso: iso(d), date: `${d.getDate()} ${MON[d.getMonth()]}` };
  });
  const a = days[0], b = days[5];
  const label = a.mon === b.mon ? `${a.day}–${b.day} November 2026` : `${a.day} November–${b.day} December 2026`;
  const short = a.mon === b.mon ? `${a.day}–${b.day} Nov 2026` : `${a.day} Nov–${b.day} Dec 2026`;
  return { start, days, label, short };
});

/* ---------- class timetables (Full Timetable / dashboard) ---------- */
export const PERIODS = [
  { id: "P1", time: "08:30–09:20" }, { id: "P2", time: "09:20–10:10" }, { id: "P3", time: "10:20–11:10" },
  { id: "P4", time: "11:10–12:00" }, { id: "P5", time: "12:45–13:35" }, { id: "P6", time: "13:35–14:25" }, { id: "P7", time: "14:35–15:25" },
];
const GRID = [ // P1..P7 x Mon..Sat ; a/b = theory, l = lab
  ["", "l", "", "a", "", ""], ["l", "", "a", "l", "", "a"], ["", "", "", "", "", ""],
  ["a", "l", "", "a", "l", ""], ["b", "a", "l", "b", "a", "l"], ["a", "l", "b", "a", "l", "b"], ["l", "b", "a", "l", "b", "a"],
];
const SUBJ = {
  odd: {
    "3A": { a: ["Data Structures", "BCS304", "C-204"], b: ["Discrete Mathematics", "BCS302", "C-206"], l: ["Data Structures LAB", "BCS305", "Lab 2"] },
    "3B": { a: ["Operating Systems", "BCS303", "C-224"], b: ["Computer Networks", "BCS306", "C-220"], l: ["OS LAB", "BCS307", "Lab 1"] },
    "3C": { a: ["Python Programming", "BCS308", "C-218"], b: ["Digital Design", "BCS301", "C-212"], l: ["Python LAB", "BCS309", "Lab 3"] },
  },
  even: {
    "3A": { a: ["Java Programming", "BCS405", "C-305"], b: ["Database Systems", "BCS404", "C-301"], l: ["DBMS LAB", "BCS406", "Lab 2"] },
    "3B": { a: ["Software Engineering", "BCS407", "C-312"], b: ["Computer Graphics", "BCS402", "C-314"], l: ["CG LAB", "BCS408", "Lab 4"] },
    "3C": { a: ["Web Technology", "BCS409", "C-318"], b: ["Theory of Computation", "BCS401", "C-320"], l: ["Web LAB", "BCS410", "Lab 3"] },
  },
};
const TEACH = new Set(["BCS304", "BCS305", "BCS303", "BCS308", "BCS405", "BCS406", "BCS407", "BCS409"]);
export const CLASSES = ["3A", "3B", "3C"];
export function cell(term, cls, p, d) {
  const k = GRID[p][d]; if (!k) return null;
  const [name, code, room] = SUBJ[term][cls][k];
  return { name, code, room, cls, term, lab: k === "l", mine: TEACH.has(code) };
}
export const subjectsOf = (term) => [...new Set(CLASSES.flatMap((c) => Object.values(SUBJ[term][c]).map((s) => s[0])))];

/* ---------- my teaching schedule (My Schedule page) ---------- */
export const SCHED_PERIODS = [
  { id: "P1", time: "09:00–09:50" }, { id: "P2", time: "09:50–10:40" }, { id: "P3", time: "10:55–11:45" },
  { id: "P4", time: "11:45–12:35" }, { id: "P5", time: "13:20–14:10" }, { id: "P6", time: "14:10–15:00" },
];
const DS = (d, p) => ({ d, p: p - 1, subj: "Data Structures", code: "BCS304", cls: "3A", label: "III A", room: "C-203", span: 1 });
const OOP = (d, p) => ({ d, p: p - 1, subj: "Object Oriented Programming", short: "Object Oriented Prog.", code: "BCS306A", cls: "3B", label: "III B", room: "C-204", span: 1 });
const LAB = (d, p) => ({ d, p: p - 1, subj: "Data Structures Lab", code: "BCSL305", cls: "3A", label: "III A", room: "CS Lab 02", span: 2, lab: true });
export const MY_SCHEDULE = {
  odd: [DS(0, 1), OOP(0, 3), OOP(0, 4), LAB(0, 5), DS(1, 2), OOP(1, 4), OOP(2, 1), DS(2, 3), LAB(2, 5), DS(3, 1), OOP(3, 3), DS(4, 2), OOP(4, 4), DS(5, 1)],
  even: [
    { d: 0, p: 1, subj: "Database Management", code: "BCS404", cls: "3A", label: "III A", room: "C-301", span: 1 },
    { d: 1, p: 2, subj: "Operating Systems", code: "BCS303", cls: "3B", label: "III B", room: "C-224", span: 1 },
    { d: 2, p: 1, subj: "Database Management", code: "BCS404", cls: "3A", label: "III A", room: "C-301", span: 1 },
    { d: 3, p: 3, subj: "Operating Systems", code: "BCS303", cls: "3B", label: "III B", room: "C-224", span: 1 },
    { d: 4, p: 0, subj: "Database Management", code: "BCS404", cls: "3A", label: "III A", room: "C-301", span: 1 },
    { d: 5, p: 1, subj: "Operating Systems", code: "BCS303", cls: "3B", label: "III B", room: "C-224", span: 1 },
  ],
};
export const SCHED_SUBJECTS = ["All Subjects", "Data Structures", "Operating Systems", "Object Oriented Programming", "Database Management", "Data Structures Lab"];
export const SEMESTERS_ROMAN = ["I Semester", "II Semester", "III Semester", "IV Semester", "V Semester", "VI Semester", "VII Semester", "VIII Semester"];

/* ---------- attendance / IA allocation ---------- */
const mk = (reg, from, names, init) => names.map((n, i) => [`${reg}${String(from + i).padStart(3, "0")}`, n, init[i]]);
export const ALLOC = [
  { sem: 3, sec: "A", code: "BCS304", name: "Data Structures", date: "2026-11-23", ia: [46, 42, 44, 31, 48, 37, 41, 35],
    students: mk("3SV26CS", 1, ["Aarav Sharma", "Diya Rao", "Ishaan Nair", "Kavya Shetty", "Manav Reddy", "Nisha Gowda", "Rohan Das", "Tara Menon"], "PPPAPPPA") },
  { sem: 4, sec: "B", code: "BCS303", name: "Operating Systems", date: "2026-11-27", ia: [38, 44, 29, 47, 35, 41, 33, 45],
    students: mk("4SV26CS", 41, ["Aditi Kulkarni", "Bhavesh Rao", "Charvi Hegde", "Darshan Kumar", "Esha Nair", "Girish Patil", "Harini Reddy", "Kiran Shetty"], "APPAPPAP") },
  { sem: 5, sec: "A", code: "BCS403", name: "Database Management", date: "2026-11-25", ia: [40, 36, 48, 32, 43, 39, 45, 37],
    students: mk("5SV26CS", 81, ["Anika Rao", "Chirag Gowda", "Deepa Menon", "Eshan Bhat", "Ira Sharma", "Jayant Nair", "Mira Kulkarni", "Neel Reddy"], "PAPPAPAP") },
  { sem: 6, sec: "C", code: "BCS306A", name: "Object Oriented Programming", date: "2026-11-26", ia: [42, 34, 46, 38, 31, 49, 36, 44],
    students: mk("6SV26CS", 121, ["Aarushi Rao", "Bharath Kumar", "Chandana Shetty", "Dhanush Reddy", "Gagana Nair", "Harshith Gowda", "Ishita Menon", "Kushal Bhat"], "PPAPAPPA") },
];
export const IA_3A_ROSTER = [
  ["DEMO-CSE-001", "Adhya Sharma"], ["DEMO-CSE-002", "Aditya Nair"], ["DEMO-CSE-003", "Ananya Reddy"], ["DEMO-CSE-004", "Arjun Kumar"],
  ["DEMO-CSE-005", "Diya Menon"], ["DEMO-CSE-006", "Karthik Gowda"], ["DEMO-CSE-007", "Meera Iyer"], ["DEMO-CSE-008", "Rohan Shetty"],
];
export const ATT_SUBJECTS = [["BCS304", "Data Structures"], ["BCS303", "Operating Systems"], ["BCS306A", "Object Oriented Programming"], ["BCS403", "Database Management"], ["BCS305", "Data Structures Lab"]];
export const ORD = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"];
export const findAlloc = (sem, sec) => ALLOC.find((a) => a.sem === sem && a.sec === sec);

/* ---------- announcements, activity, workspaces ---------- */
export const ANNOUNCEMENTS = [
  { id: 1, title: "IA 1 Marks Submission", line: "Friday, 27 November 2026 · 5:00 PM · Assigned classes only", text: "Submit IA 1 marks for your assigned classes before the submission window closes.", date: "Friday, 27 November 2026", time: "5:00 PM", to: "Assigned classes only", info: "Review marks for accuracy, complete all required entries, and submit the IA 1 marks through the faculty portal before the deadline." },
  { id: 2, title: "Attendance Submission", line: "Date to be confirmed · Assigned classes", text: "Faculty should complete attendance updates for their assigned classes.", date: "To be confirmed by the department", time: "To be announced", to: "Assigned classes", info: "Review attendance registers, update pending class sessions, and check student records for accuracy. The final submission date will be shared by the department." },
  { id: 3, title: "Assignment Evaluation", line: "Date to be confirmed · Assigned courses", text: "Complete pending assignment evaluations and update student records.", date: "To be confirmed by the department", time: "To be announced", to: "Assigned courses and classes", info: "Evaluate pending submissions, enter marks or feedback in the portal, and verify that each assigned class is up to date." },
  { id: 4, title: "Faculty Meeting", line: "Date to be confirmed · CSE faculty", text: "Important departmental faculty meeting. Please review the agenda when shared.", date: "To be confirmed by the department", time: "To be announced", to: "Computer Science & Engineering faculty", info: "Meeting agenda, venue and confirmed time will be circulated by the department. Please check the official notice for updates." },
];
export const CATEGORIES = ["All Activities", "Academic Activities", "Attendance Activities", "IA Marks Activities", "Schedule Activities", "Assignment Activities", "Profile & Account Activities"];
export const CAT_OF = { Academic: "Academic Activities", Attendance: "Attendance Activities", "IA Marks": "IA Marks Activities", Schedule: "Schedule Activities", Assignments: "Assignment Activities", "Profile & Account": "Profile & Account Activities" };
const A = (id, date, time, text, cat, mod) => ({ id, date, time, text, cat, mod, ts: Date.parse(`2026-11-${date.slice(0, 2)}`) });
export const ACTIVITY_SEED = [
  A(1, "27 Nov", "11:32 AM", "Viewed Weekly Timetable", "Academic", "Schedule · Weekly timetable"),
  A(2, "27 Nov", "10:58 AM", "Reviewed student attendance records", "Attendance", "Attendance · Class 3A"),
  A(3, "27 Nov", "10:20 AM", "Opened IA Marks module", "IA Marks", "IA Marks · Class 3A"),
  A(4, "26 Nov", "04:15 PM", "Reviewed submitted assignments", "Assignments", "Assignments · Data Structures"),
  A(5, "26 Nov", "02:05 PM", "Changed semester from Odd to Even", "Academic", "Schedule · Term selection"),
  A(6, "26 Nov", "10:45 AM", "Updated attendance for 3A", "Attendance", "Attendance · Class 3A"),
  A(7, "25 Nov", "03:30 PM", "Entered IA 1 marks for 3A", "IA Marks", "IA Marks · Class 3A"),
  A(8, "25 Nov", "11:10 AM", "Viewed weekly schedule", "Schedule", "Schedule · Weekly timetable"),
  A(9, "24 Nov", "04:40 PM", "Opened Assignments", "Assignments", "Assignments"),
  A(10, "24 Nov", "12:20 PM", "Opened faculty profile", "Profile & Account", "Profile"),
  A(11, "23 Nov", "03:05 PM", "Opened Full Timetable", "Academic", "Schedule · Full timetable"),
  A(12, "23 Nov", "10:15 AM", "Submitted attendance for 3B", "Attendance", "Attendance · Class 3B"),
  A(13, "22 Nov", "02:30 PM", "Updated profile information", "Profile & Account", "Profile"),
  A(14, "21 Nov", "03:45 PM", "Reviewed IA marks summary", "IA Marks", "IA Marks · Class 3A"),
  A(15, "20 Nov", "11:20 AM", "Saved an assignment draft", "Assignments", "Assignments"),
  A(16, "19 Nov", "02:10 PM", "Viewed weekly schedule", "Schedule", "Schedule · Weekly timetable"),
  A(17, "18 Nov", "10:05 AM", "Reviewed account security", "Profile & Account", "Account · Security"),
  A(18, "18 Nov", "09:20 AM", "Opened subject details for Data Structures", "Academic", "Schedule · Subject details"),
];

export const PROFILE_SEED = { name: "Dr. Ananya Rao", designation: "Assistant Professor", facId: "CSE-FAC-024", dept: "Computer Science & Engineering", email: "ananya.rao@svce.ac.in", phone: "+91 98XX XXX 210", empId: "SVCE-EMP-024", acadDept: "Computer Science & Engineering", joined: "15 June 2021" };

export const WORKSPACES = {
  class: { title: "Class Teacher", icon: "class", sub: "III Semester · CSE A · Batch 2025–29", desc: "Coordinate your assigned class, student requests and academic activities.", stats: [["60", "Students"], ["3", "Pending requests"]], items: ["Student information", "Class-related requests", "Class activities"], path: "class" },
  mentor: { title: "Mentor", icon: "mentor", sub: "12 assigned mentees · III & V Semesters", desc: "Keep mentoring records and follow the academic progress of your mentees.", stats: [["12", "Assigned mentees"], ["9", "On track"]], items: ["Assigned mentee list", "Mentoring activity records", "Student progress"], path: "mentor" },
  teaching: { title: "Teaching Faculty", icon: "teach", sub: "Assigned subjects · III & V Semesters", desc: "Manage assigned subjects, classes and student learning progress.", stats: [["3", "Subjects"], ["5", "Classes"], ["184", "Students"]], items: ["BCS304 · Data Structures", "BCS305 · Database Management Systems", "BCS306 · Computer Networks"], path: "teaching" },
};
export const TILE_DATA = {
  "Student information": { cols: ["Reg. no.", "Name", "Status"], rows: [["3SV26CS001", "Aarav Sharma", "Active"], ["3SV26CS002", "Diya Rao", "Active"], ["3SV26CS003", "Ishaan Nair", "Active"], ["3SV26CS004", "Kavya Shetty", "Active"]], note: "60 students in III Semester · CSE A" },
  "Class-related requests": { cols: ["Student", "Request", "Status"], rows: [["Aditi Sharma", "Address correction request", "Pending"], ["Rohan Das", "Bonafide certificate", "Pending"], ["Nisha Gowda", "Attendance condonation", "Pending"]], note: "3 pending requests" },
  "Class activities": { cols: ["Activity", "Date", "Status"], rows: [["Class representative meeting", "25 Nov 2026", "Upcoming"], ["Guest lecture · Cloud Computing", "30 Nov 2026", "Upcoming"]], note: "2 upcoming this week" },
  "Student Attendance": { cols: ["Class", "Subject", "Attendance"], rows: [["3A", "Data Structures", "75%"], ["4B", "Operating Systems", "62.5%"], ["5A", "Database Management", "62.5%"], ["6C", "Object Oriented Programming", "62.5%"]], note: "Latest recorded attendance" },
  "Assigned mentee list": { cols: ["Mentee", "Semester", "Progress"], rows: [["Akash Kumar", "V", "On track"], ["Ira Sharma", "V", "On track"], ["Tara Menon", "III", "Need follow-up"], ["Rohan Das", "III", "On track"]], note: "12 assigned mentees" },
  "Mentoring activity records": { cols: ["Mentee", "Activity", "Date"], rows: [["Akash Kumar", "Academic progress review saved", "21 Nov 2026"], ["Tara Menon", "Goal setting meeting", "18 Nov 2026"]], note: "Last updated 21 Nov 2026" },
  "Student progress": { cols: ["Mentee", "CGPA", "Status"], rows: [["Akash Kumar", "8.4", "On track"], ["Ira Sharma", "7.9", "On track"], ["Tara Menon", "6.8", "Need follow-up"]], note: "9 on track · 3 need follow-up" },
  "Follow-up Records": { cols: ["Mentee", "Next action", "Due"], rows: [["Tara Menon", "Attendance counselling", "27 Nov 2026"], ["Rohan Das", "Backlog planning", "30 Nov 2026"], ["Kavya Shetty", "Lab record review", "02 Dec 2026"]], note: "3 follow-ups pending" },
  "Class Timetable": { go: "/faculty/schedule" },
  "Subject-wise Students": { cols: ["Subject", "Class", "Students"], rows: [["BCS304 · Data Structures", "III A", "62"], ["BCS305 · Database Management Systems", "III A", "62"], ["BCS306 · Computer Networks", "V B", "60"]], note: "184 students across assigned classes" },
  "Academic Progress": { cols: ["Class", "Subject", "IA 1 average"], rows: [["III A", "Data Structures", "40.5 / 50"], ["IV B", "Operating Systems", "38.9 / 50"], ["V A", "Database Management", "40.0 / 50"]], note: "Marks and learning progress" },
};
