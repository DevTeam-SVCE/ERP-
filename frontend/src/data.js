// Demo data. Replace with API calls when your backend is ready.
export const ENROLLED_BASE = 56; // students not listed individually in the demo

export const seed = {
  profile: {
    name: "Kavana N.",
    email: "1ve24cs080@svcengg.edu.in",
    cls: "CSE · 5th Semester",
    role: "Class Representative",
    college: "Sri Venkateshwara College of Engineering",
  },
  prefs: { faculty: true, collections: true, meetings: true, announcements: true },
  students: [
    { id: 1, title: "Aarav Sharma", meta: "1SV23CS001 · CSE", status: "Active", age: 90, details: { "Roll number": "1SV23CS001", Class: "CSE · 5th Semester", Email: "1sv23cs001@svcengg.edu.in" } },
    { id: 2, title: "Ananya Rao", meta: "1SV23CS002 · CSE", status: "Active", age: 90, details: { "Roll number": "1SV23CS002", Class: "CSE · 5th Semester", Email: "1sv23cs002@svcengg.edu.in" } },
    { id: 3, title: "Ishaan Kumar", meta: "1SV23CS003 · CSE", status: "Active", age: 90, details: { "Roll number": "1SV23CS003", Class: "CSE · 5th Semester", Email: "1sv23cs003@svcengg.edu.in" } },
    { id: 4, title: "Meera Nair", meta: "1SV23CS004 · CSE", status: "Active", age: 90, details: { "Roll number": "1SV23CS004", Class: "CSE · 5th Semester", Email: "1sv23cs004@svcengg.edu.in" } },
  ],
  collections: [
    { id: 1, title: "Workshop participation", meta: "42 of 60 responses", status: "Active", age: 3, details: { Responses: "42 of 60", Due: "30 Nov" } },
    { id: 2, title: "Transport preference survey", meta: "60 of 60 responses", status: "Completed", age: 12, details: { Responses: "60 of 60", Due: "15 Nov" } },
    { id: 3, title: "Lab equipment requirement", meta: "18 of 60 responses", status: "Pending", age: 5, details: { Responses: "18 of 60", Due: "2 Dec" } },
  ],
  complaints: [
    { id: 1, title: "Classroom projector issue", meta: "Classroom facilities · 9:18 AM", status: "Open", age: 0, details: { Category: "Classroom facilities", "Follow-up": "Email" } },
    { id: 2, title: "Lab network connectivity", meta: "Infrastructure · yesterday", status: "In review", age: 1, details: { Category: "Infrastructure", "Follow-up": "In-person" } },
    { id: 3, title: "Drinking water facility", meta: "Campus facilities · 20 Nov", status: "Resolved", age: 5, details: { Category: "Campus facilities", "Follow-up": "Email" } },
  ],
  teacher: [
    { id: 1, title: "Class Teacher", sub: "Please confirm IA-II seating plan", time: "11:20 AM", status: "New", age: 0 },
    { id: 2, title: "Prof. Ramesh · DBMS", sub: "Unit 4 notes have been shared", time: "Yesterday", status: "Read", age: 1 },
    { id: 3, title: "Class Teacher", sub: "Updated timetable for Friday", time: "Monday", status: "Read", age: 4 },
  ],
  announcements: [
    { id: 1, title: "Internal Assessment – II", sub: "Exam schedule and instructions", time: "27 Nov", status: "Important", age: 1 },
    { id: 2, title: "Guest Lecture · Cloud Computing", sub: "Industry session for CSE", time: "30 Nov", status: "Upcoming", age: 2 },
  ],
  meetings: [
    {
      id: 1, title: "CR Representatives Meeting", meta: "25 Nov · 10:30–11:30 AM · Principal's Office", status: "Confirmed", age: 0, attending: false,
      organiser: "Principal · Principal Meeting", date: "25 November 2026", time: "10:30 AM – 11:30 AM", venue: "Principal's Office",
      agenda: "Academic progress, student concerns and upcoming college activities.",
    },
    {
      id: 2, title: "Department CR Review", meta: "28 Nov · 2:00 PM · CSE Seminar Hall", status: "Scheduled", age: 0, attending: false,
      organiser: "HOD · CSE Department", date: "28 November 2026", time: "2:00 PM – 3:00 PM", venue: "CSE Seminar Hall",
      agenda: "Review of class representative activities this semester.",
    },
    {
      id: 3, title: "Class Teacher Check-in", meta: "20 Nov · 11:00 AM · Staff Room", status: "Completed", age: 5, attending: true,
      organiser: "Class Teacher · CSE", date: "20 November 2026", time: "11:00 AM – 11:30 AM", venue: "Staff Room",
      agenda: "Timetable changes and attendance concerns.",
    },
  ],
  requests: [
    { id: 1, title: "Lab equipment requirement", meta: "REQ-2026-014 · 24 Nov", status: "Pending", age: 1, details: { Category: "Class requirement" } },
    { id: 2, title: "Projector replacement", meta: "REQ-2026-011 · 21 Nov", status: "In review", age: 4, details: { Category: "Infrastructure" } },
    { id: 3, title: "Extra tutorial session", meta: "REQ-2026-008 · 18 Nov", status: "Approved", age: 7, details: { Category: "Academic" } },
  ],
  notifications: [
    { id: 1, title: "Principal meeting scheduled", meta: "CR Representatives Meeting · 25 Nov, 10:30 AM", when: "2 min ago", status: "New", age: 0 },
    { id: 2, title: "Teacher timetable update", meta: "Updated timetable for Friday", when: "1 hour ago", status: "New", age: 0 },
    { id: 3, title: "Workshop response received", meta: "A student submitted a response", when: "3 hours ago", status: "New", age: 0 },
    { id: 4, title: "Complaint status changed", meta: "Projector issue is now in review", when: "Yesterday", status: "New", age: 1 },
  ],
  activity: [
    { id: 1, title: "Workshop participation form", sub: "Information collection · 42 responses", time: "10:42 AM", status: "Active" },
    { id: 2, title: "Classroom projector issue", sub: "Complaint submitted by student", time: "09:18 AM", status: "Open" },
    { id: 3, title: "Assignment submission reminder", sub: "Announcement shared with class", time: "Yesterday", status: "Sent" },
    { id: 4, title: "Lab equipment requirement", sub: "Request awaiting teacher review", time: "Yesterday", status: "Pending" },
  ],
};
