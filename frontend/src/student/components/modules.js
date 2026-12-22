import { User, GraduationCap, FileText, CalendarDays, Bed, Download, BarChart3, Plus, Megaphone, BookOpen, MessageSquare, Files } from 'lucide-react'

export const modules = [
  { label: 'Admission', path: 'admission', icon: User },
  { label: 'Academics', path: 'academics', icon: GraduationCap },
  { label: 'Assignments', path: 'assignments', icon: FileText },
  { label: 'Timetable', path: 'schedule', icon: CalendarDays },
  { label: 'Examinations', path: 'exams/overview', icon: Bed },
  { label: 'Hall Tickets', path: 'exams/hall-ticket', icon: Download },
  { label: 'Results', path: 'results', icon: BarChart3 },
  { label: 'Fees', path: 'fees', icon: Plus },
  { label: 'Events', path: 'events', icon: Megaphone },
  { label: 'Facilities', path: 'facilities', icon: BookOpen },
  { label: 'Feedback', path: 'events/feedback', icon: MessageSquare },
  { label: 'Documents', path: 'documents', icon: Files },
]
