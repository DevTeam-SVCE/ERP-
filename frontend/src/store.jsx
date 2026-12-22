import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { logout as serverLogout, me as fetchMe, restoreSession } from "./accounts";
import { on } from "./api/client";
import { clearApiCache } from "./api/live";
import { seed } from "./data";
import { sampleOnly } from "./ui/components";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export const metaOf = (i) => i.meta ?? [i.sub, i.time].filter(Boolean).join(" · ");
const shortDate = (v) =>
  (v ? new Date(v) : new Date()).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const clip = (s, n = 42) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export function AppProvider({ children }) {
  // The session comes from the server (accounts.js): user = GET /auth/me,
  // role = the portal the server opened. Nothing about the role is read
  // from localStorage; only the "log in as" choice (student vs CR) is kept
  // there as a UI preference, and the server's roles are checked again.
  const [session, setSession] = useState({ ready: false, user: null, role: null });
  const role = session.role;
  const user = session.user;
  const email = user?.email || "";
  const auth = !!role;

  useEffect(() => {
    let alive = true;
    const wanted = (() => { try { return localStorage.getItem("erp-login-as"); } catch { return null; } })();
    restoreSession(wanted).then((r) => {
      if (alive) setSession({ ready: true, user: r?.user || null, role: r?.role || null });
    });
    const offEnded = on("session-ended", () => setSession({ ready: true, user: null, role: null, ended: true }));
    const offPw = on("password-change-required", () => setSession((s) => (s.user ? { ...s, user: { ...s.user, mustChangePassword: true } } : s)));
    return () => { alive = false; offEnded(); offPw(); };
  }, []);

  const [data, setData] = useState(seed);
  const [profile, setProfile] = useState(seed.profile);
  // The CR profile comes from the signed-in account, not the sample seed.
  const sessionUser = session.user;
  useEffect(() => {
    if (!sessionUser) return;
    const cr = sessionUser.roles?.find((r) => r.role === "cr");
    setProfile((p) => ({
      ...p,
      name: sessionUser.name || sessionUser.username || p.name,
      email: sessionUser.email || "–",
      cls: cr ? `${cr.departmentCode} · AY ${cr.academicYear}` : p.cls,
    }));
  }, [sessionUser]);
  const [prefs, setPrefs] = useState(seed.prefs);
  const [modal, setModal] = useState(null);
  const [toastMsg, setToastMsg] = useState("");

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 2600);
  }, []);
  const openModal = useCallback((type, props = {}) => setModal({ type, props }), []);
  const closeModal = useCallback(() => setModal(null), []);

  // Called by the login screen with what the server returned.
  const login = (u, r, loginAs) => {
    try { localStorage.setItem("erp-login-as", loginAs || r); } catch { /* ignore */ }
    setSession({ ready: true, user: u, role: r });
  };
  const logout = async () => {
    clearApiCache();
    await serverLogout();
    setSession({ ready: true, user: null, role: null });
  };
  const refreshUser = async () => {
    const u = await fetchMe();
    setSession((s) => ({ ...s, user: u }));
    return u;
  };

  const add = (key, item, act) =>
    setData((d) => ({
      ...d,
      [key]: [{ id: Date.now(), age: 0, ...item }, ...d[key]],
      activity: act
        ? [{ id: Date.now() + 1, time: "Just now", ...act }, ...d.activity].slice(0, 4)
        : d.activity,
    }));
  const patch = (key, id, p) =>
    setData((d) => ({ ...d, [key]: d[key].map((i) => (i.id === id ? { ...i, ...p } : i)) }));
  const markAllRead = () =>
    setData((d) => ({ ...d, notifications: d.notifications.map((n) => ({ ...n, status: "Read" })) }));

  const F = (title, sub, fields, submit, onSubmit) =>
    openModal("form", { title, sub, fields, submit, onSubmit });

  const forms = {
    addStudent: () =>
      F("Add student", "Add a student to the CSE · 5th Semester roster.", [
        { name: "name", label: "Full name", placeholder: "Enter student name", required: true },
        { name: "roll", label: "Roll number", placeholder: "Enter college roll number", required: true },
        { name: "email", label: "Email", type: "email", placeholder: "Enter college email" },
      ], "Add student", (v) => {
        add("students", {
          title: v.name, meta: `${v.roll} · CSE`, status: "Active",
          details: { "Roll number": v.roll, Class: "CSE · 5th Semester", Email: v.email || "—" },
        }, { title: `Student added: ${v.name}`, sub: "Class roster updated", status: "Active" });
        toast(sampleOnly("Student added to the roster."));
      }),

    newRequest: () =>
      F("New request", "Share a class requirement with your faculty coordinator.", [
        { name: "title", label: "Request title", placeholder: "Enter a request title", required: true },
        { name: "category", label: "Category", type: "select", options: ["Class requirement", "Infrastructure", "Academic", "Other"] },
        { name: "description", label: "Description", placeholder: "Describe what your class needs" },
      ], "Submit request", (v) => {
        const id = `REQ-2026-0${15 + data.requests.length - 3}`;
        add("requests", {
          title: v.title, meta: `${id} · ${shortDate()}`, status: "Pending",
          details: { Category: v.category, Description: v.description || "—" },
        }, { title: v.title, sub: "Request awaiting teacher review", status: "Pending" });
        toast(sampleOnly("Request submitted."));
      }),

    submitComplaint: () =>
      F("Submit a Complaint / Feedback", "Share a class concern with the appropriate team.", [
        { name: "category", label: "Category", type: "select", options: ["Classroom facilities", "Infrastructure", "Campus facilities", "Academics", "Other"] },
        { name: "subject", label: "Subject", placeholder: "Briefly describe the issue", required: true },
        { name: "description", label: "Description", type: "textarea", placeholder: "Provide details and any relevant context." },
        { name: "followup", label: "Preferred follow-up", type: "select", options: ["Email", "In-person"] },
      ], "Submit complaint", (v) => {
        add("complaints", {
          title: v.subject, meta: `${v.category} · just now`, status: "Open",
          details: { Category: v.category, "Follow-up": v.followup, Description: v.description || "—" },
        }, { title: v.subject, sub: "Complaint submitted by you", status: "Open" });
        toast(sampleOnly("Complaint submitted."));
      }),

    sendReport: () =>
      F("Send Report to Teacher", "Prepare a concise class update for faculty.", [
        { name: "to", label: "Recipient", type: "select", options: ["Class Teacher", "HOD · CSE", "Prof. Ramesh · DBMS"] },
        { name: "subject", label: "Report subject", placeholder: "Weekly class update", required: true },
        { name: "summary", label: "Report summary", type: "textarea", placeholder: "Attendance, concerns and key updates." },
        { name: "file", label: "Attachments", type: "file" },
      ], "Send report", (v) => {
        add("teacher", { title: v.to, sub: v.subject, time: "Just now", status: "Sent" },
          { title: v.subject, sub: `Report sent to ${v.to}`, status: "Sent" });
        toast(sampleOnly(`Report sent to ${v.to}.`));
      }),

    shareAnnouncement: () =>
      F("Share Announcement", "Publish an update for your class.", [
        { name: "title", label: "Announcement title", placeholder: "Enter announcement title", required: true },
        { name: "description", label: "Description", type: "textarea", placeholder: "Write the details students should know." },
        { name: "priority", label: "Priority", type: "select", options: ["Normal", "Important"] },
        { name: "date", label: "Event date", type: "date" },
      ], "Publish announcement", (v) => {
        add("announcements", {
          title: v.title, sub: clip(v.description || "Class announcement"), time: shortDate(v.date),
          status: v.priority === "Important" ? "Important" : "Posted",
        }, { title: v.title, sub: "Announcement shared with class", status: "Sent" });
        toast(sampleOnly("Announcement published."));
      }),

    createCollection: () =>
      F("Create Information Collection", "Build a form for your class to complete.", [
        { name: "title", label: "Collection title", placeholder: "e.g. Workshop participation", required: true },
        { name: "description", label: "Description", type: "textarea", placeholder: "Explain what students need to submit." },
        { name: "question", label: "Question 1 · Short answer", placeholder: "Enter your question" },
        { name: "type", label: "Response type", type: "select", options: ["Short answer", "Paragraph", "Multiple choice", "Number"] },
        { name: "due", label: "Due date", type: "date" },
      ], "Publish collection", (v) => {
        add("collections", {
          title: v.title, meta: "0 of 60 responses", status: "Active",
          details: { Question: v.question || "—", "Response type": v.type, Due: v.due ? shortDate(v.due) : "No due date" },
        }, { title: `${v.title} form`, sub: "Information collection · 0 responses", status: "Active" });
        toast(sampleOnly("Collection published."));
      }),

    editProfile: () =>
      F("Edit profile", "Review your class representative details.", [
        { name: "name", label: "Display name", value: profile.name, required: true },
        { name: "email", label: "College email", type: "email", value: profile.email, required: true },
        { name: "cls", label: "Class", value: profile.cls },
      ], "Save profile", (v) => {
        setProfile((p) => ({ ...p, ...v }));
        openModal("saved");
      }),

    filters: ({ statuses, current, apply }) =>
      F("Filters and search", "Narrow the records shown in this module.", [
        { name: "search", label: "Search", placeholder: "Search by name or subject", value: current.search },
        { name: "status", label: "Status", type: "select", options: ["All statuses", ...statuses], value: current.status },
        { name: "range", label: "Date range", type: "select", options: ["All dates", "Last 7 days", "Last 30 days"], value: current.range },
      ], "Apply filters", apply),
  };

  const unread = data.notifications.filter((n) => n.status === "New").length;

  return (
    <Ctx.Provider
      value={{
        auth, role, email, user, session, login, logout, refreshUser, data, profile, setProfile, prefs, setPrefs,
        modal, openModal, closeModal, toast, toastMsg, patch, markAllRead, forms, unread,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
