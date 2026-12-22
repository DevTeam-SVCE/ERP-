// Demo data for the Lab Technician portal. Replace with API calls later.
const kinds = [
  ["Dell OptiPlex 7010", "Desktop"], ["HP ProDesk 400", "Desktop"], ["Epson EB-X49", "Projector"],
  ["Cisco Catalyst 2960", "Networking"], ["Lenovo ThinkCentre M70", "Desktop"], ["TP-Link TL-SG108", "Networking"],
  ["APC Back-UPS 650", "Power"], ["Logitech C270 Webcam", "Accessory"],
];

function genAssets() {
  const a = [
    { id: "CSE-L1-024", name: "Dell OptiPlex 7010", lab: "CSE Lab 1", cat: "Desktop", status: "Needs repair" },
    { id: "CSE-L2-011", name: "Dell OptiPlex 7010", lab: "CSE Lab 2", cat: "Desktop", status: "Available" },
    { id: "CSE-L1-018", name: "HP ProDesk 400", lab: "CSE Lab 1", cat: "Desktop", status: "Available" },
    { id: "CSE-L3-006", name: "Epson EB-X49", lab: "CSE Lab 3", cat: "Projector", status: "Issued" },
    { id: "CSE-L4-003", name: "Cisco Catalyst 2960", lab: "CSE Lab 4", cat: "Networking", status: "Available" },
  ];
  const repair = new Set([10, 40, 70, 100, 130, 160, 190]);
  const issued = new Set([20, 50, 80, 110, 140, 170, 200, 230]);
  for (let i = 0; i < 243; i++) {
    const lab = i < 70 ? 1 : i < 137 ? 2 : i < 192 ? 3 : 4;
    const [name, cat] = kinds[i % kinds.length];
    a.push({
      id: `CSE-L${lab}-${String(100 + i).padStart(3, "0")}`, name, lab: `CSE Lab ${lab}`, cat,
      status: repair.has(i) ? "Needs repair" : issued.has(i) ? "Issued" : "Available",
    });
  }
  return a;
}

const s = (time, title, place, faculty, status = "Upcoming") => ({ time, title, place, faculty, status });

export const labSeed = {
  profile: { name: "Arun Kumar", role: "Lab Technician", dept: "Computer Science and Engineering", empId: "SVCE-LT-001", email: "", contact: "" },
  assets: genAssets(),
  days: [
    { key: "mon", label: "Mon 30", long: "Monday, 30 November", also: ["CSE Lab 4 · Open lab", "CSE Lab 2 · Project work"], sessions: [
      s("09:00 – 10:00", "Data Structures", "CSE Lab 1 · III semester", "Dr. Ananya Rao", "Completed"),
      s("10:30 – 12:30", "Database Management Systems", "CSE Lab 2 · V semester", "Prof. Kiran S."),
      s("13:30 – 15:30", "Computer Networks", "CSE Lab 1 · V semester", "Dr. Neha M."),
      s("15:30 – 16:30", "Python Programming", "CSE Lab 3 · I semester", "Prof. Arun V."),
    ] },
    { key: "tue", label: "Tue 01", long: "Tuesday, 01 December", sessions: [
      s("10:30 – 12:30", "Database Management Systems", "CSE Lab 2 · V semester", "Prof. Kiran S."),
      s("14:00 – 16:00", "Data Structures", "CSE Lab 1 · III semester", "Dr. Ananya Rao"),
    ] },
    { key: "wed", label: "Wed 02", long: "Wednesday, 02 December", sessions: [
      s("13:30 – 15:30", "Computer Networks", "CSE Lab 1 · V semester", "Dr. Neha M."),
    ] },
    { key: "thu", label: "Thu 03", long: "Thursday, 03 December", sessions: [
      s("15:30 – 16:30", "Python Programming", "CSE Lab 3 · I semester", "Prof. Arun V."),
      s("09:00 – 11:00", "Python Programming", "CSE Lab 3 · I semester", "Prof. Arun V."),
    ] },
    { key: "fri", label: "Fri 04", long: "Friday, 04 December", sessions: [
      s("09:00 – 10:00", "Data Structures", "CSE Lab 1 · III semester", "Dr. Ananya Rao"),
      s("09:00 – 12:00", "DBMS Lab Examination", "CSE Lab 1 · V semester", "Prof. Kiran S."),
    ] },
    { key: "sat", label: "Sat 05", long: "Saturday, 05 December", sessions: [
      s("10:30 – 12:30", "Database Management Systems", "CSE Lab 2 · V semester", "Prof. Kiran S."),
    ] },
  ],
  checklist: ["MySQL server and client ready", "30 workstations powered on", "Projector and network checked"],
  tickets: [
    { id: "MT-2026-018", issue: "Display flickering · Dell OptiPlex 7010", lab: "CSE Lab 1", priority: "High", status: "Open", asset: "CSE-L1-024" },
    { id: "MT-2026-017", issue: "Keyboard not responding · HP ProDesk", lab: "CSE Lab 2", priority: "Medium", status: "In progress" },
    { id: "MT-2026-016", issue: "Network port offline · Cisco 2960", lab: "CSE Lab 4", priority: "High", status: "In progress" },
    { id: "MT-2026-015", issue: "Projector lamp replacement", lab: "CSE Lab 3", priority: "Medium", status: "In progress" },
    { id: "MT-2026-014", issue: "System overheating · HP ProDesk", lab: "CSE Lab 1", priority: "High", status: "Open" },
    { id: "MT-2026-013", issue: "Mouse not detected · HP ProDesk", lab: "CSE Lab 2", priority: "Low", status: "In progress" },
    { id: "MT-2026-012", issue: "UPS battery backup weak", lab: "CSE Lab 4", priority: "Medium", status: "In progress" },
    { id: "MT-2026-011", issue: "Monitor dead pixels · Dell P2219H", lab: "CSE Lab 3", priority: "Low", status: "Open" },
    { id: "MT-2026-010", issue: "Ethernet cable replaced", lab: "CSE Lab 2", priority: "Low", status: "Resolved" },
    { id: "MT-2026-009", issue: "Projector remote not pairing", lab: "CSE Lab 1", priority: "Medium", status: "Resolved" },
  ],
  loans: [
    { id: "IR-2026-041", item: "Epson EB-X49 · CSE-L3-006", to: "Prof. Kiran S.", on: "29 Nov 2026", due: "30 Nov 2026", status: "Due today" },
    { id: "IR-2026-040", item: "Logitech Presenter R400", to: "Dr. Neha M.", on: "28 Nov 2026", due: "30 Nov 2026", status: "Due today" },
    { id: "IR-2026-039", item: "Arduino Uno kit", to: "Prof. Arun V.", on: "26 Nov 2026", due: "29 Nov 2026", status: "Overdue" },
    { id: "IR-2026-038", item: "LAN cable tester", to: "Dr. Ananya Rao", on: "27 Nov 2026", due: "02 Dec 2026", status: "Active" },
    { id: "IR-2026-037", item: "HDMI adapter set", to: "Prof. Sahana P.", on: "26 Nov 2026", due: "03 Dec 2026", status: "Active" },
    { id: "IR-2026-036", item: "Wireless keyboard set", to: "Prof. Kiran S.", on: "25 Nov 2026", due: "04 Dec 2026", status: "Active" },
    { id: "IR-2026-035", item: "Digital multimeter", to: "Dr. Neha M.", on: "25 Nov 2026", due: "05 Dec 2026", status: "Active" },
    { id: "IR-2026-034", item: "Raspberry Pi 4 kit", to: "Prof. Arun V.", on: "24 Nov 2026", due: "06 Dec 2026", status: "Active" },
    { id: "IR-2026-033", item: "TP-Link TL-SG108 switch", to: "Dr. Ananya Rao", on: "24 Nov 2026", due: "07 Dec 2026", status: "Active" },
    { id: "IR-2026-032", item: "Epson EB-X49 · CSE-L3-006", to: "Prof. Sahana P.", on: "20 Nov 2026", due: "22 Nov 2026", status: "Returned" },
    { id: "IR-2026-031", item: "Logitech Presenter R400", to: "Prof. Kiran S.", on: "19 Nov 2026", due: "21 Nov 2026", status: "Returned" },
    { id: "IR-2026-030", item: "HDMI adapter set", to: "Dr. Neha M.", on: "18 Nov 2026", due: "20 Nov 2026", status: "Returned" },
  ],
  software: [
    { id: 1, name: "MySQL Community Server", ver: "8.0.39", labs: "CSE Lab 2", checked: "30 Nov 2026", status: "Update reminder" },
    { id: 2, name: "Python", ver: "3.12.7", labs: "CSE Lab 3", checked: "30 Nov 2026", status: "Update reminder" },
    { id: 3, name: "Visual Studio Code", ver: "1.95.3", labs: "All CSE labs", checked: "30 Nov 2026", status: "Update reminder" },
    { id: 4, name: "Cisco Packet Tracer", ver: "8.2.2", labs: "CSE Lab 4", checked: "29 Nov 2026", status: "Up to date" },
    { id: 5, name: "Ubuntu LTS", ver: "24.04", labs: "CSE Lab 1", checked: "29 Nov 2026", status: "Up to date" },
    ...[
      ["GCC Compiler", "13.2"], ["Java JDK", "21.0.5"], ["Eclipse IDE", "2024-09"], ["Node.js", "20.18"], ["Git", "2.43"],
      ["PostgreSQL", "16.4"], ["MongoDB", "7.0"], ["Wireshark", "4.2.6"], ["Oracle VirtualBox", "7.0.22"],
      ["Android Studio", "2024.2"], ["MATLAB", "R2024a"], ["Arduino IDE", "2.3.3"], ["LibreOffice", "24.2"],
    ].map(([name, ver], i) => ({ id: 6 + i, name, ver, labs: "All CSE labs", checked: "28 Nov 2026", status: "Up to date" })),
  ],
  requests: [
    { id: 1, title: "DBMS practical session", who: "Prof. Kiran S. · CSE Lab 2", when: "01 Dec 2026 · 10:30 AM – 12:30 PM", status: "New request" },
    { id: 2, title: "Computer Networks practice", who: "Dr. Neha M. · CSE Lab 1", when: "02 Dec 2026 · 01:30 PM – 03:30 PM", status: "New request" },
    { id: 3, title: "Python programming workshop", who: "Prof. Arun V. · CSE Lab 3", when: "03 Dec 2026 · 09:00 AM – 11:00 AM", status: "New request" },
  ],
  availability: [["CSE Lab 1", "2 open slots"], ["CSE Lab 2", "1 open slot"], ["CSE Lab 3", "2 open slots"], ["CSE Lab 4", "1 open slot"]],
  allocations: [
    { id: 1, exam: "DBMS Lab Examination", when: "04 Dec · 09:00 AM", lab: "CSE Lab 1", students: 48, seats: "01 – 48", status: "Allocated" },
    { id: 2, exam: "DBMS Lab Examination", when: "04 Dec · 09:00 AM", lab: "CSE Lab 2", students: 48, seats: "49 – 96", status: "Allocated" },
    { id: 3, exam: "Networks Lab Examination", when: "05 Dec · 01:30 PM", lab: "CSE Lab 3", students: 42, seats: "01 – 42", status: "Allocated" },
    { id: 4, exam: "Python Lab Examination", when: "05 Dec · 01:30 PM", lab: "CSE Lab 4", students: 42, seats: "01 – 42", status: "Allocated" },
  ],
  notifications: [
    { id: 1, title: "New Booking Requests", text: "3 requests await review across your CSE labs.", when: "5 minutes ago", to: "/lab/booking", unread: true },
    { id: 2, title: "Student Allocation Updates", text: "Exam lab seating allocations have been updated.", when: "25 minutes ago", to: "/lab/exam", unread: true },
    { id: 3, title: "Software Update Reminders", text: "3 software titles need your attention.", when: "1 hour ago", to: "/lab/software", unread: true },
    { id: 4, title: "Maintenance Alerts", text: "Display flickering reported · CSE-L1-024.", when: "2 hours ago", to: "/lab/maintenance", unread: true },
  ],
  prefs: { bookings: true, allocations: true, software: true, maintenance: true },
  chart: { months: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"], opened: [17, 23, 19, 25, 20, 26], resolved: [13, 19, 16, 21, 17, 22] },
};

export const PREF_LABELS = {
  bookings: "New Booking Requests", allocations: "Student Allocation Updates",
  software: "Software Update Reminders", maintenance: "Maintenance Alerts",
};

export function downloadCSV(filename, rows) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
