import { createContext, useCallback, useContext, useState } from "react";
import { labSeed } from "./labData";
import { sampleOnly } from "../ui/components";

const Ctx = createContext(null);
export const useLab = () => useContext(Ctx);

const today = () => new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const fmt = (v) => (v ? new Date(v).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—");

export function LabProvider({ children }) {
  const [d, setD] = useState(labSeed);
  const [modal, setModal] = useState(null);
  const [toastMsg, setToastMsg] = useState("");
  const [checks, setChecks] = useState(labSeed.checklist.map(() => true));

  const toast = useCallback((m) => {
    setToastMsg(m);
    setTimeout(() => setToastMsg(""), 2600);
  }, []);
  const openModal = useCallback((type, props = {}) => setModal({ type, props }), []);
  const closeModal = useCallback(() => setModal(null), []);

  const set = (key, fn) => setD((x) => ({ ...x, [key]: fn(x[key]) }));
  const patchIn = (key, id, p) => set(key, (l) => l.map((i) => (i.id === id ? { ...i, ...p } : i)));
  const notify = (title, text, to) =>
    set("notifications", (n) => [{ id: Date.now(), title, text, when: "Just now", to, unread: true }, ...n]);

  const actions = {
    addAsset: (v) => {
      const n = v.lab.replace("CSE Lab ", "");
      set("assets", (a) => [{ id: `CSE-L${n}-${300 + a.length}`, name: v.name, lab: v.lab, cat: v.cat, status: "Available" }, ...a]);
      toast(sampleOnly("Equipment added to the inventory."));
    },
    addTicket: (v) => {
      set("tickets", (t) => [{
        id: `MT-2026-0${19 + t.filter((x) => Number(x.id.slice(-3)) > 18).length}`, issue: v.issue, lab: v.lab,
        priority: v.priority, status: "Open",
      }, ...t]);
      notify("Maintenance Alerts", `${v.issue} · ${v.lab}`, "/lab/maintenance");
      toast(sampleOnly("Issue reported."));
    },
    patchTicket: (id, p) => patchIn("tickets", id, p),
    issueLoan: (v) => {
      set("loans", (l) => [{
        id: `IR-2026-0${42 + l.filter((x) => Number(x.id.slice(-3)) > 41).length}`, item: v.item, to: v.to,
        on: today(), due: fmt(v.due), status: "Active",
      }, ...l]);
      toast(sampleOnly("Equipment issued."));
    },
    returnLoan: (id) => {
      patchIn("loans", id, { status: "Returned" });
      toast(sampleOnly("Equipment marked as returned."));
    },
    patchSoftware: (id, p) => patchIn("software", id, p),
    decide: (id, status) => {
      patchIn("requests", id, { status });
      toast(sampleOnly(status === "Confirmed" ? "Booking confirmed." : "Request declined."));
    },
    addAllocation: (v) => {
      const n = Number(v.students) || 0;
      set("allocations", (a) => [...a, {
        id: Date.now(), exam: v.exam, when: `${fmt(v.date).slice(0, 6)} · ${v.session}`, lab: v.lab,
        students: n, seats: `01 – ${String(n).padStart(2, "0")}`, status: "Allocated",
      }]);
      notify("Student Allocation Updates", `${v.exam} allocated to ${v.lab}.`, "/lab/exam");
      toast(sampleOnly("Allocation created."));
    },
    markAllRead: () => set("notifications", (n) => n.map((x) => ({ ...x, unread: false }))),
    markRead: (id) => patchIn("notifications", id, { unread: false }),
    setPrefs: (p) => set("prefs", (x) => ({ ...x, ...p })),
    setProfile: (p) => set("profile", (x) => ({ ...x, ...p })),
  };

  return (
    <Ctx.Provider value={{ d, ...actions, modal, openModal, closeModal, toast, toastMsg, checks, setChecks, fmt }}>
      {children}
    </Ctx.Provider>
  );
}
