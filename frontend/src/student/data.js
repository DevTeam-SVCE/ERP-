// All sample data lives here. Replace with API responses when a backend exists.
export const student = {
  name: 'Nisarga L', initial: 'N', branch: 'CSE', semester: '5th Semester', section: 'Section A',
  usn: '1SV23CS021', dob: '14 Aug 2007', email: 'nisarga.l@svce.ac.in', phone: '+91 98765 43210',
  father: 'Laxman L', mother: 'Shobha L', parentPhone: '+91 94812 56789',
}

export const subjects = [
  { code: '22CS301', short: 'DBMS', name: 'DBMS', credits: 4, type: 'Core', marks: 86, grade: 'A', attendance: 95 },
  { code: '22CS302', short: 'ADA', name: 'ADA', credits: 4, type: 'Core', marks: 81, grade: 'A', attendance: 90 },
  { code: '22CS503', short: 'CN', name: 'Computer Networks (CN)', credits: 4, type: 'Core', marks: 78, grade: 'A', attendance: 88 },
  { code: '22CS504', short: 'SE', name: 'Software Engineering (SE)', credits: 3, type: 'Core', marks: 85, grade: 'A', attendance: 92 },
  { code: '22CS505', short: 'AI', name: 'Artificial Intelligence (AI)', credits: 3, type: 'Elective', marks: 62, grade: 'B+', attendance: 89 },
  { code: '22CS506', short: 'WT', name: 'Web Technologies (WT)', credits: 3, type: 'Elective', marks: 60, grade: 'B+', attendance: 90 },
]

export const sgpa = [7.8, 8.1, 8.3, 8.4, 8.7]

export const assignments = [
  { subject: 'DBMS', title: 'SQL Case Study', due: '24 Nov', status: 'Pending' },
  { subject: 'ADA', title: 'Knapsack Problem', due: '25 Nov', status: 'Pending' },
  { subject: 'CN', title: 'Network Types Report', due: '27 Nov', status: 'Pending' },
  { subject: 'SE', title: 'Use Case Diagram', due: '20 Nov', status: 'Submitted' },
  { subject: 'AI', title: 'Mini Project Update', due: '19 Nov', status: 'Submitted' },
]

export const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
// Each row: time, then one class per day. null = lunch break.
export const timetable = [
  ['9:00 - 10:00', ['CN', 'CN', '–', 'CN', 'DBMS']],
  ['10:00 - 11:00', ['DBMS', 'ADA', 'ADA', 'DBMS', 'ADA']],
  ['11:15 - 12:15', ['SE', 'SE', 'CN', 'SE', '–']],
  ['12:15 - 1:15', null],
  ['2:00 - 3:00', ['AI', 'WT', 'WT', 'AI', 'Project']],
  ['3:00 - 4:00', ['Lab (AI)', 'Lab (WT)', '–', 'Lab (AI)', 'Project']],
]

export const calendar = [
  ['Odd Sem Classes', '1 Aug - 30 Nov'],
  ['IA - 2', '24 - 29 Nov'],
  ['Project Review', '30 Nov'],
  ['SEE (Tentative)', '15 - 30 Dec'],
]

export const events = [
  { title: 'SVCE Technical Fest 2026', date: '4 – 6 Dec 2026', place: 'SVCE Main Campus', about: 'A two-day tech & innovation fest', icon: 'star' },
  { title: 'AI & ML Workshop', date: '23 Nov 2026', place: 'Project Room 3', about: 'Hands-on session with industry experts', icon: 'users' },
  { title: 'Hackathon 2026', date: '5 – 6 Dec 2026', place: 'CSE Block', about: 'Build and demo a project', icon: 'code' },
]

export const notifications = [
  ['IA-2 schedule released', 'Today, 11:20 AM'],
  ['PPTs & notes uploaded', 'Today, 10:53 AM'],
  ['Hackathon registrations open', 'Yesterday, 6:30 PM'],
]

export const payments = [
  { date: '10 Aug 2026', item: 'Tuition Fee (Part – 1)', amount: '₹1,00,000', status: 'Paid' },
  { date: '15 Sep 2026', item: 'Lab & Other Fee', amount: '₹40,000', status: 'Paid' },
  { date: '05 Nov 2026', item: 'Exam Fee', amount: '₹30,000', status: 'Pending' },
]
