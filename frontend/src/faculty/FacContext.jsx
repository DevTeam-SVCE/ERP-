import { createContext, useCallback, useContext, useState } from "react";
import { ACTIVITY_SEED, ALLOC, ANNOUNCEMENTS, PROFILE_SEED } from "./facData";

const Ctx = createContext(null);
export const useFac = () => useContext(Ctx);

const now = () => {
  const d = new Date();
  let h = d.getHours(); const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12;
  return `${String(h).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} ${ap}`;
};
export const attKey = (sem, sec, date) => `${sem}${sec}|${date}`;

function initialAtt() {
  const out = {};
  ALLOC.forEach((a) => { out[attKey(a.sem, a.sec, a.date)] = { marks: a.students.map((s) => s[2]), saved: null, submitted: null }; });
  return out;
}
function initialIA() {
  const out = {};
  ALLOC.forEach((a) => { out[`${a.sem}${a.sec}|IA1`] = { marks: [...a.ia], state: "draft" }; });
  return out;
}
const ASSIGN_SEED = [
  { id: 1, title: "Data Structures – Unit 3", subject: "BCS304 – Data Structures", sem: "III Semester", sec: "CSE A", desc: "Solve the assigned problems on trees and graph traversal. Submit your solutions with clear explanations and diagrams.", issue: "2026-11-27", due: "2026-12-04", marks: 20, status: "Active", file: "DS_Assignment_Unit3.pdf · 1.8 MB" },
  { id: 2, title: "Stacks & Queues — Problem Set 04", subject: "BCS304 – Data Structures", sem: "III Semester", sec: "CSE A", desc: "Implement stack and queue operations. Submit source code and a brief report.", issue: "2026-11-23", due: "2026-11-30", marks: 20, status: "Active", file: "" },
  { id: 3, title: "Process Scheduling Worksheet", subject: "BCS303 – Operating Systems", sem: "IV Semester", sec: "CSE B", desc: "Solve the CPU scheduling problems for FCFS, SJF and Round Robin.", issue: "2026-11-24", due: "2026-12-02", marks: 25, status: "Active", file: "" },
  { id: 4, title: "ER Diagram Case Study", subject: "BCS403 – Database Management", sem: "V Semester", sec: "CSE A", desc: "Design an ER diagram for the hospital management case study.", issue: "2026-11-25", due: "2026-12-05", marks: 20, status: "Active", file: "" },
  { id: 5, title: "Inheritance Lab Record", subject: "BCS306A – Object Oriented Programming", sem: "VI Semester", sec: "CSE C", desc: "Submit the lab record for the inheritance programs.", issue: "2026-11-12", due: "2026-11-20", marks: 10, status: "Active", file: "" },
];

export function FacProvider({ children }) {
  const [att, setAtt] = useState(initialAtt);
  const [ia, setIa] = useState(initialIA);
  const [activity, setActivity] = useState(ACTIVITY_SEED);
  const [profile, setProfile] = useState(PROFILE_SEED);
  const [assignments, setAssignments] = useState(ASSIGN_SEED);
  const [evals, setEvals] = useState({}); // `${assignmentId}|${reg}` -> marks
  const [annRead, setAnnRead] = useState(false);
  const [modal, setModal] = useState(null);
  const [toastMsg, setToastMsg] = useState("");

  const toast = useCallback((m) => { setToastMsg(m); setTimeout(() => setToastMsg(""), 2600); }, []);
  const openModal = useCallback((type, props = {}) => setModal({ type, props }), []);
  const closeModal = useCallback(() => setModal(null), []);

  const log = (text, cat, mod) =>
    setActivity((a) => [{ id: Date.now() + Math.random(), date: "23 Nov", time: now(), text, cat, mod, ts: Date.now() }, ...a]);

  return (
    <Ctx.Provider value={{
      att, setAtt, ia, setIa, activity, log, profile, setProfile, assignments, setAssignments, evals, setEvals,
      annRead, setAnnRead, announcements: ANNOUNCEMENTS, modal, openModal, closeModal, toast, toastMsg, now,
    }}>
      {children}
    </Ctx.Provider>
  );
}
