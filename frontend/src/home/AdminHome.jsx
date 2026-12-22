// Admin portal home. Menu = the old unified-frontend Admin screens plus the
// admin APIs the backend already has (docs/FRONTEND_INVENTORY.md); all phase 3.
import { Activity, BarChart3, Building2, CalendarDays, FileUp, GraduationCap, KeyRound, Settings, ShieldCheck, Users, UserCog, Wallet, ArrowLeftRight, FlaskConical } from "lucide-react";
import PortalHome from "./PortalHome";

const SECTIONS = [
  { title: "Registry", items: [
    ["students", "Students", GraduationCap],
    ["transfer", "Transfer student", ArrowLeftRight],
    ["faculty", "Faculty", Users],
    ["staff", "Non-teaching staff", UserCog],
  ] },
  { title: "Accounts", items: [
    ["accounts", "Accounts and passwords", KeyRound],
    ["roles", "Roles and hand-over", ShieldCheck],
    ["admins", "Admin users", UserCog],
  ] },
  { title: "Academics", items: [
    ["master", "Master data and programs", Building2],
    ["admissions", "Admissions intake", GraduationCap],
    ["imports", "Imports (dry run)", FileUp],
    ["labs", "Labs and lab issues", FlaskConical],
  ] },
  { title: "Finance", items: [["fees", "Fee management", Wallet]] },
  { title: "Insight", items: [
    ["analytics", "Analytics", BarChart3],
    ["activity", "Activity log", Activity],
    ["schedules", "My schedules and meetings", CalendarDays],
  ] },
  { title: "System", items: [["settings", "Settings", Settings]] },
];

export default function AdminHome() {
  return <PortalHome portal="Admin" sections={SECTIONS} />;
}
