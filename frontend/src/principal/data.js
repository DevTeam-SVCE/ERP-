// All sample data for the Principal Portal prototype lives here.
// Figures are illustrative and mirror the design PDF (laptop version).

export const INSTITUTION = {
  name: 'Sri Venkateshwara College of Engineering',
  year: 'AY 2026–27 · Odd semester',
  dateLabel: 'Monday, November 2, 2026',
  passRate: 86.4,
  attendance: 89.6,
  feeCollection: 86.1,
  totalFeeDemand: '₹5.60 Cr',
  feeCollected: '₹4.82 Cr',
  outstanding: '₹78.4 L',
  newAdmissions: 310,
  placedPct: 72,
  recruiters: 46,
  semesterTrend: [
    { label: 'Sem V', value: 78 },
    { label: 'Sem VI', value: 82 },
    { label: 'Sem VII', value: 86 },
  ],
};

export const profile = {
  name: 'Dr. B. M. Satish',
  initials: 'BS',
  role: 'Principal',
  empId: 'SVCE-PR-001',
  department: 'Institutional Administration',
  email: 'principal@svce.edu.in',
  contact: 'SVCE Main Office • Bengaluru',
};

export const upcomingEvents = [
  { title: 'Governing Council Review', sub: 'Today, 3:30 PM • Board Room • Next: Budget Committee tomorrow at 10:00 AM' },
  { title: 'Budget Committee', sub: 'Tomorrow, 10:00 AM • Finance Office • Next: Research Council at 11:00 AM' },
];

export const weekDays = ['MON 02', 'TUE 03', 'WED 04', 'THU 05', 'FRI 06'];
export const weekly = [
  { time: '09:30', cells: [['Academic Council', 'Board Room'], ['Admissions Review', 'Main Block'], ['Governing Council', 'Board Room'], ['Accreditation', 'Board Room'], ['Weekly Review', 'Board Room']] },
  { time: '11:00', cells: [['Budget Review', 'Finance Office'], ['Research Council', 'VC Office'], ['Faculty Review', 'VC Office'], ['Student Welfare', 'VC Office'], ['Trust Meeting', 'VC Office']] },
  { time: '14:00', cells: [['HOD Roundtable', 'Senate Hall'], ['Placement Review', 'Board Room'], ['Finance Committee', 'Board Room'], ['Infrastructure', 'Site Office'], ['Strategy Review', 'Board Room']] },
  { time: '15:30', cells: [['NAAC Steering', 'Conf. Room 1'], null, null, null, null] },
];

/* ───────────────────────── Departments ───────────────────────── */
export const departments = [
  { id: 'cse', short: 'CSE', name: 'Computer Science & Engineering', students: 720, faculty: 42, attendance: 92, pass: 88, report: true, items: 2, itemsText: '2 items to review', priorityDesc: 'Open academic and operational follow-ups', priorityTag: 'Review', focus: 'Semester results and placement readiness', next: 'Next HOD review • 04 Dec 2026', nextTag: 'Scheduled' },
  { id: 'ece', short: 'ECE', name: 'Electronics & Communication Engineering', students: 540, faculty: 36, attendance: 90, pass: 84, report: true, items: 1, itemsText: '1 item to review', priorityDesc: 'Open academic and operational follow-ups', priorityTag: 'Review', focus: 'Embedded systems and lab utilisation', next: 'Next HOD review • 05 Dec 2026', nextTag: 'Scheduled' },
  { id: 'ise', short: 'ISE', name: 'Information Science & Engineering', students: 610, faculty: 38, attendance: 93, pass: 89, report: true, items: 0, itemsText: 'On track', priorityDesc: 'No open academic or operational follow-ups', priorityTag: 'Clear', focus: 'Software projects and internship progress', next: 'Next HOD review • 08 Dec 2026', nextTag: 'Scheduled' },
  { id: 'ai', short: 'CSE–AI', name: 'Computer Science & Engineering (Artificial Intelligence)', students: 240, faculty: 18, attendance: 88, pass: 86, report: false, items: 1, itemsText: 'Follow up required', priorityDesc: 'Follow-up required on open departmental items', priorityTag: 'Follow-up', focus: 'AI lab access and project evaluation', next: 'HOD report due • 02 Dec 2026', nextTag: 'Due' },
  { id: 'cyber', short: 'CSE–Cybersecurity', name: 'Computer Science & Engineering (Cyber Security)', students: 180, faculty: 16, attendance: 91, pass: 90, report: true, items: 0, itemsText: 'On track', priorityDesc: 'No open academic or operational follow-ups', priorityTag: 'Clear', focus: 'Security lab exercises and certification', next: 'Next HOD review • 09 Dec 2026', nextTag: 'Scheduled' },
  { id: 'ds', short: 'CSE–Data Science', name: 'Computer Science & Engineering (Data Science)', students: 210, faculty: 17, attendance: 89, pass: 87, report: true, items: 1, itemsText: '1 item to review', priorityDesc: 'One open academic or operational follow-up', priorityTag: 'Review', focus: 'Data engineering projects and analytics', next: 'Next HOD review • 06 Dec 2026', nextTag: 'Scheduled' },
  { id: 'me', short: 'ME', name: 'Mechanical Engineering', students: 480, faculty: 32, attendance: 86, pass: 82, report: false, items: 2, itemsText: '2 escalated items', priorityDesc: 'Escalated workshop and assessment follow-ups', priorityTag: 'Escalated', focus: 'Workshop capacity and practical assessment', next: 'HOD report due • 03 Dec 2026', nextTag: 'Due' },
  { id: 'ce', short: 'CE', name: 'Civil Engineering', students: 430, faculty: 29, attendance: 90, pass: 85, report: true, items: 0, itemsText: 'On track', priorityDesc: 'No open academic or operational follow-ups', priorityTag: 'Clear', focus: 'Surveying practice and project submissions', next: 'Next HOD review • 10 Dec 2026', nextTag: 'Scheduled' },
];
export const totalStudents = departments.reduce((s, d) => s + d.students, 0);

/* ───────────────────────── Activity log ───────────────────────── */
export const activities = [
  {
    date: 'Monday, 2 November 2026',
    items: [
      { time: '11:45 AM', title: 'Reviewed institutional performance', desc: 'Reviewed consolidated academic, attendance and assignment reports across departments.', tags: [{ label: 'Institutional performance review', page: 'analytics' }, { label: 'Institutional review' }] },
      { time: '10:30 AM', title: 'Reviewed fee collection status', desc: 'Reviewed outstanding fee summaries and department wise collection trends.', tags: [{ label: 'Fee details', page: 'fees' }, { label: 'Finance' }] },
      { time: '09:15 AM', title: 'Approved escalated request', desc: 'Reviewed and approved a request escalated for principal level decision.', tags: [{ label: 'Principal approval', page: 'approvals' }, { label: 'Approval' }] },
    ],
  },
  {
    date: 'Friday, 30 October 2026',
    items: [
      { time: '04:20 PM', title: 'Reviewed department updates', desc: 'Reviewed submissions and follow up notes received from department heads.', tags: [{ label: 'Department oversight', page: 'departments' }, { label: 'Oversight' }] },
      { time: '02:10 PM', title: 'Reviewed institutional analytics', desc: 'Reviewed semester performance, attendance and assignment completion trends.', tags: [{ label: 'Institutional analytics', page: 'analytics' }, { label: 'Analytics' }] },
      { time: '11:00 AM', title: 'Reviewed institutional report', desc: 'Reviewed the consolidated institutional report prepared for administrative review.', tags: [{ label: 'Institutional reports', page: 'reports' }, { label: 'Reports' }] },
    ],
  },
];

/* ───────────────────────── Schedules & meetings ───────────────────────── */
export const schedules = [
  { id: 's1', title: 'Internal assessment review', desc: 'Review semester III, V and VII assessment results with the examination team.', date: '2026-11-03', start: '10:00', end: '11:00', status: 'Pending', remind: '15 minutes before', channel: 'In-app notification' },
  { id: 's2', title: 'Faculty workload review', desc: 'Verify teaching hours, workload balance and faculty allocation across departments.', date: '2026-11-04', start: '14:00', end: '15:00', status: 'Scheduled', remind: '30 minutes before', channel: 'In-app & email' },
  { id: 's3', title: 'Monthly institutional report', desc: 'Review the October academic, finance and administration performance report.', date: '2026-11-02', start: '09:00', end: '09:30', status: 'Completed', remind: '15 minutes before', channel: 'In-app notification' },
];

export const meetings = [
  { id: 'm1', title: 'Institutional Review Committee', mode: 'In-person', status: 'Confirmed', participants: 'Principal, Deans, IQAC Coordinator and Department Heads', agenda: 'Review academic progress, accreditation readiness and institutional action items.', date: '2026-11-02', start: '15:30', end: '16:30', location: 'Board Room', remind: '30 minutes before', channel: 'In-app & email', previous: false },
  { id: 'm2', title: 'Finance and Budget Committee', mode: 'Online', status: 'Confirmed', participants: 'Principal, Finance Officer and Department Heads', agenda: 'Review budget utilisation, fee collection and planned institutional expenditure.', date: '2026-11-03', start: '11:30', end: '12:15', location: 'meet.google.com/svce-finance', remind: '30 minutes before', channel: 'In-app & email', previous: false },
  { id: 'm3', title: 'Academic Council Review', mode: 'In-person', status: 'Completed', participants: 'Principal, Deans and Academic Council Members', agenda: 'Semester review, curriculum progress and approved academic action points.', date: '2026-10-30', start: '14:00', end: '15:00', location: 'Conference Room', remind: '15 minutes before', channel: 'In-app & email', previous: true, note: 'Minutes shared · 30 Oct, 16:00' },
];

/* ───────────────────────── Reminders ───────────────────────── */
export const reminders = [
  { id: 'r1', title: 'Department meeting', sub: 'Today, 15:30 · CSE seminar hall', desc: 'Review academic progress, assessment readiness and department priorities with faculty', date: '2026-11-02', time: '15:30', priority: 'Medium', status: 'open' },
  { id: 'r2', title: 'Internal assessment marks', sub: 'Sem III / V / VII · due tomorrow, 17:00', desc: 'Verify section wise entries and submit the consolidated internal assessment marks', date: '2026-11-03', time: '17:00', priority: 'High', status: 'open' },
  { id: 'r3', title: 'Attendance below threshold', sub: '65 students below 75% · follow-up needed', desc: 'Coordinate with class advisers and record counselling actions for the identified students', date: '2026-10-30', time: '16:00', priority: 'High', status: 'open' },
  { id: 'r4', title: 'Faculty workload review', sub: 'Allocation verified by all 36 faculty', desc: 'Reviewed teaching allocation and faculty acknowledgements for the odd semester', date: '2026-11-01', time: '17:00', priority: 'Medium', status: 'completed', completedAt: '01 Nov 16:45' },
];

/* ───────────────────────── Notifications ───────────────────────── */
export const notifications = [
  { id: 'n1', group: 'Today · 02 November', title: 'Department review awaiting sign-off', body: 'CSE, ECE and ISE submitted monthly performance summaries for principal review.', meta: '09:45 · Institutional review', read: false },
  { id: 'n2', group: 'Today · 02 November', title: 'Budget variance needs review', body: 'Finance flagged 4 department expenditure entries above the quarterly allocation.', meta: '09:20 · Finance', read: false },
  { id: 'n3', group: 'Today · 02 November', title: 'Accreditation evidence pending', body: '6 department files are awaiting principal sign-off for the NBA / NAAC review.', meta: '08:55 · Accreditation', read: false },
  { id: 'n4', group: 'Yesterday · 01 November', title: 'Faculty workload approval requested', body: 'HODs submitted revised Semester V and VI workload plans; 2 departments need approval.', meta: '16:30 · Faculty allocation', read: true },
  { id: 'n5', group: 'Yesterday · 01 November', title: 'Governing body agenda is ready', body: 'Agenda prepared for finance, admissions, academic progress and infrastructure.', meta: '14:10 · Governance', read: true },
  { id: 'n6', group: 'Earlier · 30 October', title: 'Institutional attendance report ready', body: 'Monthly summary is ready; 3 departments are below the 75% attendance threshold.', meta: '30 Oct · 17:00 · Attendance', read: true },
];

/* ───────────────────────── Fees ───────────────────────── */
export const deptFees = [
  { name: 'Computer Science & Engineering', demand: '₹1.18 Cr', collected: '₹1.05 Cr', outstanding: '₹13.0 L', pct: '89.0%' },
  { name: 'Electronics & Communication', demand: '₹0.74 Cr', collected: '₹0.64 Cr', outstanding: '₹10.4 L', pct: '86.0%' },
  { name: 'Information Science & Engineering', demand: '₹0.69 Cr', collected: '₹0.61 Cr', outstanding: '₹8.3 L', pct: '88.0%' },
  { name: 'CSE – Artificial Intelligence', demand: '₹0.62 Cr', collected: '₹0.54 Cr', outstanding: '₹8.1 L', pct: '87.0%' },
  { name: 'CSE – Cybersecurity', demand: '₹0.48 Cr', collected: '₹0.40 Cr', outstanding: '₹7.7 L', pct: '84.0%' },
  { name: 'CSE – Data Science', demand: '₹0.46 Cr', collected: '₹0.39 Cr', outstanding: '₹6.9 L', pct: '85.0%' },
  { name: 'Mechanical Engineering', demand: '₹0.78 Cr', collected: '₹0.64 Cr', outstanding: '₹14.0 L', pct: '82.1%' },
  { name: 'Civil Engineering', demand: '₹0.65 Cr', collected: '₹0.55 Cr', outstanding: '₹10.0 L', pct: '84.6%' },
];
export const feeTrend = [
  { label: 'Aug', value: '₹1.12 Cr', pct: 75 },
  { label: 'Sep', value: '₹1.36 Cr', pct: 92 },
  { label: 'Oct', value: '₹1.48 Cr', pct: 100 },
];

/* ───────────────────────── Escalations ───────────────────────── */
export const deptEscalations = [
  { name: 'Computer Science & Engineering', open: 3, high: 1, sla: 1, latest: 'Lab infrastructure' },
  { name: 'Electronics & Communication', open: 1, high: 0, sla: 0, latest: 'Equipment procurement' },
  { name: 'Information Science & Engineering', open: 2, high: 1, sla: 1, latest: 'Faculty workload' },
  { name: 'CSE – Artificial Intelligence', open: 1, high: 0, sla: 0, latest: 'Lab capacity' },
  { name: 'CSE – Cybersecurity', open: 1, high: 1, sla: 0, latest: 'Network security' },
  { name: 'CSE – Data Science', open: 1, high: 0, sla: 0, latest: 'Project allocation' },
  { name: 'Mechanical Engineering', open: 2, high: 1, sla: 1, latest: 'Workshop safety' },
  { name: 'Civil Engineering', open: 1, high: 0, sla: 0, latest: 'Classroom repairs' },
];
export const escalationTrend = [
  { label: 'Aug', cases: 9, pct: 50 },
  { label: 'Sep', cases: 13, pct: 72 },
  { label: 'Oct', cases: 18, pct: 100 },
];
export const decisionQueuePreview = [
  { title: 'Faculty shortage • Civil Engineering', sub: 'Dean recommendation pending', tag: 'High' },
  { title: 'Laboratory upgrade • CSE', sub: 'Budget and safety sign-off', tag: 'High' },
  { title: 'Examination timetable exception', sub: 'Awaiting principal decision', tag: 'Medium' },
];
export const escalationActivity = [
  '09:42 • Dean, Civil Engineering • Faculty shortage forwarded for principal review',
  'Yesterday • HOD, CSE • Laboratory infrastructure request marked high priority',
  '31 Oct • Administration • Classroom maintenance case resolved and assigned',
];

/* ───────────────────────── Approvals ───────────────────────── */
const defaultChecklist = [
  'Budget provision and finance concurrence – pending final review',
  'Department recommendation – received',
  'Supporting documents – attached',
];
export const approvals = [
  {
    id: 'a1', title: 'Central laboratory equipment procurement', type: 'Capital expenditure', dept: 'CSE', category: 'Finance', priority: 'High', by: 'Dr. S. Kumar', date: '21 Nov 2026', amount: '₹ 12,80,000', status: 'pending',
    summary: 'Procurement covers upgraded testing equipment for the central laboratory, with shared access for CSE, ECE and Mechanical Engineering.',
    checklist: ['Budget provision and finance concurrence – pending final review', 'Procurement committee recommendation – received', 'Department utilisation plan – attached', 'Comparative quotations – 3 vendors submitted'],
    budget: {
      heading: 'Proposed allocation', total: '₹ 12,80,000',
      lines: [['Equipment package (3 vendor quotes)', '₹ 9,60,000'], ['Installation & calibration', '₹ 1,40,000'], ['3-year warranty / service', '₹ 1,00,000'], ['Contingency (6.25%)', '₹ 80,000']],
      funding: ['Funding source: Capital equipment allocation – FY 2026–27', 'Cost centre: Central Laboratory Modernisation • CAP-26-041', 'Release plan: 30% on order • 60% on delivery • 10% after commissioning'],
      note: 'Finance concurrence is pending final principal authorization. Purchase order release remains on hold until finance sign-off and vendor due diligence are complete.',
    },
  },
  { id: 'a2', title: 'Faculty recruitment', badge: '4 positions', type: 'Staffing authorization', dept: 'ECE / ISE', category: 'Academic', priority: 'High', by: 'Dean – Academics', date: '20 Nov 2026', amount: 'Sanctioned scale', status: 'pending', summary: 'Authorization requested to recruit four faculty positions across ECE and ISE at the sanctioned pay scale.', checklist: ['Vacancy statement and workload analysis – attached', 'Academic Council recommendation – received', 'Budget head concurrence – pending final review'] },
  { id: 'a3', title: 'Inter collegiate technical symposium', type: 'Institutional event approval', dept: 'CSE & ECE', category: 'Academic', priority: 'Medium', by: 'Dr. A. Nithya', date: '19 Nov 2026', amount: '₹ 2,40,000', status: 'pending', summary: 'Two-day inter-collegiate technical symposium organised jointly by CSE and ECE with external participation.', checklist: ['Event plan and schedule – attached', 'Budget estimate – attached', 'Safety and venue clearance – pending final review'] },
  { id: 'a4', title: 'Library digital subscription renewal', type: 'Recurring expenditure', dept: 'Library', category: 'Finance', priority: 'Medium', by: 'Librarian', date: '18 Nov 2026', amount: '₹ 3,20,000', status: 'pending', summary: 'Annual renewal of digital journal and e-book subscriptions used across all departments.', checklist: defaultChecklist },
  { id: 'a5', title: 'Sports complex flooring repair', type: 'Capital expenditure', dept: 'Administration', category: 'Finance', priority: 'Medium', by: 'Estate Officer', date: '18 Nov 2026', amount: '₹ 4,50,000', status: 'pending', summary: 'Repair and resurfacing of the indoor sports complex flooring following the safety inspection.', checklist: defaultChecklist },
  { id: 'a6', title: 'Revised attendance and leave policy', type: 'Policy approval', dept: 'Institution-wide', category: 'Administration', priority: 'Medium', by: 'Registrar', date: '17 Nov 2026', amount: 'Policy decision', status: 'pending', summary: 'Updated attendance and leave rules aligned with university regulations for AY 2026–27.', checklist: ['Statutory / policy compliance – 1 review', 'Academic Council recommendation – clear', 'Governing Body notification – scheduled'] },
];
export const approvalFilters = ['All requests', 'High priority', 'Finance', 'Academic', 'Administration'];
export const reviewDesk = [
  { label: 'Financial authority & budget head', value: '2 pending' },
  { label: 'Statutory / policy compliance', value: '1 review' },
  { label: 'Academic Council recommendation', value: 'Clear' },
  { label: 'Governing Body / Trust approvals', value: '1 scheduled' },
];
export const decisions = [
  { id: 'd1', date: '20 NOV 2026', status: 'APPROVED', title: 'Hostel safety upgrade', sub: '₹ 6,75,000 • Facilities & Administration', budget: { heading: 'Approved allocation', total: '₹ 6,75,000', lines: [['Fire safety systems', '₹ 3,10,000'], ['CCTV and access control', '₹ 1,95,000'], ['Electrical rewiring', '₹ 1,70,000']], funding: ['Funding source: Facilities maintenance allocation – FY 2026–27'], note: 'Illustrative breakdown for the portal prototype.' } },
  { id: 'd2', date: '19 NOV 2026', status: 'RETURNED', title: 'Research seed grant proposal', sub: 'Clarification requested on outcomes and matching funds.' },
  { id: 'd3', date: '18 NOV 2026', status: 'APPROVED WITH CONDITIONS', title: 'Campus network renewal', sub: '₹ 4,20,000 • IT Infrastructure' },
];

/* ───────────────────────── Reports ───────────────────────── */
export const reportCards = [
  { id: 'academic', title: 'Academic Performance Report', sub: 'Semester-wise VTU results and department comparisons' },
  { id: 'finance', title: 'Financial Summary', sub: 'Fee collection, outstanding dues and budget utilization' },
  { id: 'admissions', title: 'Admissions & Enrolment', sub: 'Admissions trends and student strength' },
  { id: 'placement', title: 'Placement Report', sub: 'Placement outcomes, recruiters and department insights' },
];
export const reportDefaults = {
  title: 'Institutional performance review – Nov 2026',
  category: 'Academic performance',
  year: '2026–27',
  period: '01 Nov 2026 – 30 Nov 2026',
  departments: 'All departments',
  prepared: 'Governing Council / Management',
  measures: {
    'Semester results & pass percentage': true,
    'Attendance and student progression': true,
    'Faculty strength & workload': false,
    'Placements and higher studies': true,
    'Fee collection & budget utilisation': true,
    'Accreditation / compliance status': false,
  },
  format: 'PDF + Excel',
  confidentiality: 'Internal – Management review',
  notes: '',
};
export const reportSnapshot = [
  { name: 'CSE', depts: ['cse'], offers: 128 },
  { name: 'ECE', depts: ['ece'], offers: 84 },
  { name: 'ISE', depts: ['ise'], offers: 102 },
  { name: 'CSE – AI / Cyber / DS', depts: ['ai', 'cyber', 'ds'], offers: 156 },
  { name: 'Mechanical / Civil', depts: ['me', 'ce'], offers: 172 },
];

/* ───────────────────────── Generic detail modals ───────────────────────── */
export const DETAILS = {
  feeCollection: {
    title: 'Department Collection Report', subtitle: 'Institution-wide fee demand, receipts and outstanding balances.',
    stats: [{ label: 'Total demand', value: '₹5.60 Cr', sub: 'AY 2026–27' }, { label: 'Collected', value: '₹4.82 Cr', sub: '86.1% of demand' }, { label: 'Outstanding', value: '₹78.4 L', sub: 'Across 8 departments' }],
    heading: 'Department collection summary',
    rows: [
      { title: 'Computer Science & Engineering', sub: 'Demand ₹1.18 Cr • 89.0% collected', amount: '₹13.0 L', tag: 'On track' },
      { title: 'Electronics & Communication', sub: 'Demand ₹0.74 Cr • 86.0% collected', amount: '₹10.4 L', tag: 'On track' },
      { title: 'Information Science & Engineering', sub: 'Demand ₹0.69 Cr • 88.0% collected', amount: '₹8.3 L', tag: 'On track' },
      { title: 'CSE specialisations', sub: 'AI, Cybersecurity and Data Science combined', amount: '₹22.7 L', tag: 'Follow-up' },
      { title: 'Mechanical & Civil Engineering', sub: 'Combined demand ₹1.43 Cr • 83.3% collected', amount: '₹24.0 L', tag: 'Follow-up' },
    ],
    footnote: 'Illustrative institutional figures for the portal prototype. All amounts in INR • AY 2026–27',
  },
  feeDues: {
    title: 'Outstanding Fee Dues', subtitle: 'Ageing analysis and principal-level follow-up priorities.',
    stats: [{ label: 'Total outstanding', value: '₹78.4 L', sub: 'Across 8 departments' }, { label: 'Over 30 days', value: '₹21.6 L', sub: 'Requires follow-up' }, { label: 'Students pending', value: '1,898', sub: 'All fee categories' }],
    heading: 'Ageing and follow-up queue',
    rows: [
      { title: '0–30 days overdue', sub: '1,046 students • routine reminders issued', amount: '₹41.2 L', tag: 'Reminder sent' },
      { title: '31–60 days overdue', sub: '412 students • HOD follow-up required', amount: '₹21.6 L', tag: 'Priority' },
      { title: '61–90 days overdue', sub: '188 students • parent communication pending', amount: '₹10.8 L', tag: 'Escalated' },
      { title: 'Above 90 days', sub: '64 students • individual review required', amount: '₹4.8 L', tag: 'High priority' },
    ],
    footnote: 'Sample ageing buckets; student-level records are represented for prototype review. All amounts in INR • AY 2026–27',
  },
  feeApprovals: {
    title: 'Principal Finance Approvals', subtitle: 'Review concessions, fee adjustments and institutional finance requests.',
    stats: [{ label: 'Pending requests', value: '14', sub: 'Across departments' }, { label: 'Value requested', value: '₹8.4 L', sub: 'Awaiting sign-off' }, { label: 'Ready for review', value: '5', sub: 'HOD recommendations received' }],
    heading: 'Approval register',
    rows: [
      { title: 'Merit scholarship concessions', sub: '8 student cases • merit list verified by HODs', amount: '₹2.1 L', tag: 'Ready to review' },
      { title: 'Need-based fee concessions', sub: '4 student cases • supporting documents attached', amount: '₹3.8 L', tag: 'Ready to review' },
      { title: 'Sports and cultural concessions', sub: '2 student cases • committee recommendation', amount: '₹2.5 L', tag: 'Ready to review' },
      { title: 'Fee adjustment requests', sub: '3 ledger corrections • finance office verification pending', amount: '₹0.9 L', tag: 'Verification' },
    ],
    footnote: 'Approval examples are illustrative; actions are not connected to a live finance system. All amounts in INR • AY 2026–27',
  },
  scholarships: {
    title: 'Scholarships & Concessions', subtitle: 'Sanctioned support, student coverage and requests requiring institutional review.',
    stats: [{ label: 'Sanctioned amount', value: '₹24.6 L', sub: 'Current academic year' }, { label: 'Students covered', value: '312', sub: 'Across all departments' }, { label: 'New requests', value: '14', sub: 'Under review' }],
    heading: 'Scholarship programme summary',
    rows: [
      { title: 'Merit scholarship', sub: 'Academic performance-based support • 126 students', amount: '₹10.8 L', tag: 'Sanctioned' },
      { title: 'Need-based concession', sub: 'Financial assistance • 118 students', amount: '₹8.2 L', tag: 'Sanctioned' },
      { title: 'Sports and cultural support', sub: 'Institutional representation • 68 students', amount: '₹5.6 L', tag: 'Sanctioned' },
      { title: 'New applications', sub: '14 applications • document verification in progress', amount: '₹2.4 L', tag: 'Under review' },
    ],
    footnote: 'Illustrative scholarship register for the portal prototype. All amounts in INR • AY 2026–27',
  },
  payments: {
    title: 'Payment Channels & Bank Reconciliation', subtitle: 'Monitor payment mix, settlement batches and finance-office reconciliation.',
    stats: [{ label: 'UPI receipts', value: '48%', sub: 'Digital collections' }, { label: 'Bank transfer', value: '32%', sub: 'NEFT / RTGS' }, { label: 'Card & cash', value: '20%', sub: '12% card • 8% cash' }],
    heading: 'Settlement and reconciliation register',
    rows: [
      { title: 'UPI settlement batch', sub: 'Gateway settlement • 01–02 Nov 2026', amount: '₹18.4 L', tag: 'Reconciled' },
      { title: 'Bank transfer batch', sub: 'Bank statement matching • 02 Nov 2026', amount: '₹12.6 L', tag: 'Reconciled' },
      { title: 'Card settlement batch', sub: 'Merchant settlement confirmation awaited', amount: '₹4.2 L', tag: 'Pending' },
      { title: 'Unmatched receipt references', sub: '5 transactions require student-ledger matching', amount: '₹0.8 L', tag: 'Needs review' },
    ],
    footnote: 'Illustrative payment records; connect to the institution finance system for live reconciliation. All amounts in INR • AY 2026–27',
  },
  caseRegister: {
    title: 'Escalation Case Register', subtitle: 'Institution-wide view of open, pending and resolved escalations.',
    stats: [{ label: 'Open cases', value: '12', sub: 'Across 8 departments' }, { label: 'High priority', value: '4', sub: '2 nearing SLA' }, { label: 'Overdue', value: '2', sub: 'Immediate follow-up' }],
    heading: 'Escalation records and next actions',
    rows: [
      { title: 'Laboratory infrastructure', sub: 'CSE • Raised by HOD', note: '2 days pending', tag: 'High priority' },
      { title: 'Faculty shortage', sub: 'Civil • Forwarded by Dean', note: '1 day pending', tag: 'High priority' },
      { title: 'Examination schedule exception', sub: 'CSE • HOD recommendation', tag: 'Awaiting principal decision' },
      { title: 'Workshop safety inspection', sub: 'Mechanical • Administration', tag: 'SLA follow up required' },
    ],
    footnote: 'Illustrative institutional sample data for the portal prototype. All dates shown in IST',
  },
  highPriority: {
    title: 'High-Priority Escalations', subtitle: 'Cases requiring principal attention and a documented decision.',
    stats: [{ label: 'High priority', value: '4', sub: 'Open cases' }, { label: 'SLA at risk', value: '2', sub: 'Due within 24 hours' }, { label: 'Assigned owners', value: '4', sub: 'Dean / HOD / Admin' }],
    heading: 'Escalation records and next actions',
    rows: [
      { title: 'Laboratory infrastructure', sub: 'CSE • Owner: Dean, Engineering', note: 'Decision: approve interim lab access', tag: 'High priority' },
      { title: 'Faculty shortage', sub: 'Civil • Owner: Dean, Academics', note: 'Decision: temporary faculty deployment', tag: 'High priority' },
      { title: 'Cybersecurity network issue', sub: 'CSE – Cybersecurity • IT Head', note: 'Decision: approve urgent containment', tag: 'High priority' },
      { title: 'Workshop safety inspection', sub: 'Mechanical • Estate Officer', note: 'Decision: hold workshop until clearance', tag: 'High priority' },
    ],
    footnote: 'Illustrative institutional sample data for the portal prototype. All dates shown in IST',
  },
  decisionQueue: {
    title: 'Principal Decision Queue', subtitle: 'Review recommendations, record decisions and assign follow-up owners.',
    stats: [{ label: 'Pending decisions', value: '5', sub: '3 approvals • 2 policy' }, { label: 'Recommended approval', value: '3', sub: 'Reviewed by Dean' }, { label: 'Need clarification', value: '2', sub: 'Returned for details' }],
    heading: 'Escalation records and next actions',
    rows: [
      { title: 'Faculty shortage • Civil', sub: 'Dean recommends temporary deployment', tag: 'Awaiting principal sign-off' },
      { title: 'Laboratory upgrade • CSE', sub: 'Budget and safety review complete', tag: 'Awaiting principal sign-off' },
      { title: 'Examination timetable exception', sub: 'Academic Council recommendation', tag: 'Policy decision required' },
      { title: 'Cybersecurity incident response', sub: 'IT Head submitted action plan', tag: 'Principal review required' },
    ],
    footnote: 'Illustrative institutional sample data for the portal prototype. All dates shown in IST',
  },
  slaReport: {
    title: 'Escalation SLA & Resolution Report', subtitle: 'Monitor response times, overdue cases and institutional closure performance.',
    stats: [{ label: 'Within SLA', value: '7 / 12', sub: '58% of open cases' }, { label: 'Follow-up due', value: '3', sub: 'Owner action pending' }, { label: 'Overdue', value: '2', sub: 'Principal intervention' }],
    heading: 'Escalation records and next actions',
    rows: [
      { title: 'CSE • Laboratory infrastructure', sub: 'Raised 20 Oct • 2 days pending', note: 'Owner: Dean, Engineering', tag: 'Overdue' },
      { title: 'Civil • Faculty shortage', sub: 'Raised 21 Oct • 1 day pending', note: 'Owner: Dean, Academics', tag: 'Overdue' },
      { title: 'Mechanical • Safety inspection', sub: 'Raised 30 Oct • Follow-up today', note: 'Owner: Estate Officer', tag: 'Follow-up due' },
      { title: 'ECE • Equipment procurement', sub: 'Resolved 01 Nov • 6 hours', note: 'Closed by Administration', tag: 'Resolved' },
    ],
    footnote: 'Illustrative institutional sample data for the portal prototype. All dates shown in IST',
  },
  reportFinance: {
    title: 'Financial Summary', subtitle: 'Fee collection, outstanding dues and budget utilization.',
    stats: [{ label: 'Total demand', value: '₹5.60 Cr', sub: 'AY 2026–27' }, { label: 'Collected', value: '₹4.82 Cr', sub: '86.1% of demand' }, { label: 'Outstanding', value: '₹78.4 L', sub: '₹21.6 L over 30 days' }],
    heading: 'Department-wise collection',
    rows: deptFees.map((d) => ({ title: d.name, sub: `Demand ${d.demand} • Collected ${d.collected}`, amount: d.outstanding, tag: parseFloat(d.pct) >= 85 ? 'On track' : 'Follow-up' })),
    footnote: 'Illustrative prototype figures. Reports require source verification and Principal review before circulation.',
  },
  reportAdmissions: {
    title: 'Admissions & Enrolment', subtitle: 'Admissions trends and student strength.',
    stats: [{ label: 'Total enrolled', value: totalStudents.toLocaleString('en-IN'), sub: 'All departments' }, { label: 'New admissions', value: '310', sub: 'AY 2026–27' }, { label: 'Departments', value: '8', sub: 'Across the institution' }],
    heading: 'Student strength by department',
    rows: departments.map((d) => ({ title: d.name, sub: `${d.short} • ${d.faculty} teaching faculty`, amount: `${d.students}`, tag: 'Enrolled' })),
    footnote: 'Illustrative prototype figures. Reports require source verification and Principal review before circulation.',
  },
  reportPlacement: {
    title: 'Placement Report', subtitle: 'Placement outcomes, recruiters and department insights.',
    stats: [{ label: 'Placement offers', value: '642', sub: 'As of 22 Nov 2026' }, { label: 'Eligible students placed', value: '72%', sub: 'Institution-wide' }, { label: 'Recruiters engaged', value: '46', sub: 'Placement network' }],
    heading: 'Offers by department',
    rows: reportSnapshot.map((r) => ({ title: r.name, sub: 'Placement offers received', amount: `${r.offers} offers`, tag: 'Recorded' })),
    footnote: 'Illustrative prototype figures. Reports require source verification and Principal review before circulation.',
  },
};
