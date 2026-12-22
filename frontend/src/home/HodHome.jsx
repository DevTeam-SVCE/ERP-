// HOD portal home. Menu = the old unified-frontend HOD screens plus the
// /hod-portal APIs the backend already has (docs/FRONTEND_INVENTORY.md); all phase 3.
import { Activity, BarChart3, CalendarDays, CheckSquare, ClipboardList, FlaskConical, GraduationCap, LayoutGrid, Trophy, UserCheck, Users, Wallet } from "lucide-react";
import PortalHome from "./PortalHome";

const SECTIONS = [
  { title: "Department", items: [
    ["faculty", "Faculty", Users],
    ["students", "Students", GraduationCap],
    ["sections", "Sections", LayoutGrid],
    ["appointments", "Class teachers, CRs, coordinators", UserCheck],
    ["allocation", "Faculty allocation", ClipboardList],
  ] },
  { title: "Reviews", items: [
    ["approvals", "IA and attendance approvals", CheckSquare],
    ["fees", "Department fees and defaulters", Wallet],
    ["lab", "Lab escalations", FlaskConical],
  ] },
  { title: "Activities", items: [["activities", "Hackathons, sports, projects", Trophy]] },
  { title: "Insight", items: [
    ["analytics", "Analytics", BarChart3],
    ["activity", "Activity log", Activity],
    ["schedules", "My schedules and meetings", CalendarDays],
  ] },
];

export default function HodHome() {
  return <PortalHome portal="HOD" sections={SECTIONS} />;
}
