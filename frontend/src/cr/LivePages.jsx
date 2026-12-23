// CR screens on the backend: GET /cr/dashboard, /cr/requests, /cr/timetable,
// /cr/announcements and POST /cr/requests (a class request; the server fills
// the section from the CR role). The other CR screens (directory,
// collections, complaints, teacher messages, meetings) have no endpoint and
// stay sample data. Notifications: GET /student/notifications (a CR is a student).
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, ClipboardList, Megaphone, Plus, Users } from "lucide-react";
import { useApp } from "../store";
import { Card, PageHead } from "../components/ui";
import { Live, fmtDate, num, useApi } from "../api/live";
import { api } from "../api/client";
import { Button, Modal, SampleTag, Select, Input, Textarea } from "../ui/components";
import { useNotifications, NotificationList } from "../api/notifications";

const STATUS = { pending: "Pending", under_review: "Under review", approved: "Approved", rejected: "Rejected", withdrawn: "Withdrawn", escalated: "Escalated", forwarded: "Forwarded" };
const label = (s) => STATUS[s] || String(s || "").replace(/_/g, " ");
const tone = (s) => (s === "approved" ? "ok" : s === "rejected" ? "bad" : "warn");
const St = ({ s }) => <span className={`badge ${tone(s)}`}>{label(s)}</span>;

function RequestForm({ onClose, onDone }) {
  const types = useApi("/requests/types");
  const [v, setV] = useState({ requestTypeId: "", subject: "", description: "", fromDate: "", toDate: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const list = (types.data || []).filter((t) => /class/i.test(t.name));
  const typeId = v.requestTypeId || list[0]?.requestTypeId || "";
  const type = list.find((t) => String(t.requestTypeId) === String(typeId));
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const send = async () => {
    if (!typeId || !v.subject.trim()) { setErr("Choose a type and add a subject."); return; }
    if (type?.requiresDates && (!v.fromDate || !v.toDate)) { setErr("This type needs a from and to date."); return; }
    setBusy(true); setErr("");
    try {
      await api.post("/cr/requests", {
        requestTypeId: Number(typeId), subject: v.subject.trim(), description: v.description.trim() || undefined,
        ...(v.fromDate ? { fromDate: v.fromDate } : {}), ...(v.toDate ? { toDate: v.toDate } : {}),
      });
      onDone();
    } catch (e) { setErr(e.message || "Could not send the request."); } finally { setBusy(false); }
  };
  return (
    <Modal title="New class request" onClose={onClose} actions={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={busy || !list.length} onClick={send}>{busy ? "Sending…" : "Send request"}</Button>
    </>}>
      <Live q={types} what="Loading request types…">
        {() => !list.length ? <p className="muted">No class request type is available for your section.</p> : (
          <div className="stack-form">
            <Select label="Type" value={typeId} onChange={set("requestTypeId")} options={list.map((t) => ({ value: t.requestTypeId, label: t.name }))} />
            <Input label="Subject" value={v.subject} onChange={set("subject")} maxLength={200} required />
            <Textarea label="Details" rows={4} value={v.description} onChange={set("description")} />
            {type?.requiresDates && <>
              <Input label="From" type="date" value={v.fromDate} onChange={set("fromDate")} />
              <Input label="To" type="date" value={v.toDate} onChange={set("toDate")} />
            </>}
            <p className="muted sm">Sent on behalf of your section. Your class teacher or HOD decides.</p>
          </div>
        )}
      </Live>
      {err && <p className="bad" role="alert">{err}</p>}
    </Modal>
  );
}

export function CrDashboard() {
  const { user, toast } = useApp();
  const nav = useNavigate();
  const q = useApi("/cr/dashboard");
  const [form, setForm] = useState(false);
  const h = new Date().getHours();
  const greet = h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening";
  const dateLabel = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", year: "numeric" }).replace(",", " ·").toUpperCase();
  const first = (user?.name || "").split(" ")[0] || "there";

  return (
    <>
      <div className="greet">
        <div>
          <h1>Good {greet}, {first}!</h1>
          <p className="muted">Here's what's happening in your class today.</p>
        </div>
        <span className="date-pill">{dateLabel}</span>
      </div>
      <Live q={q} what="Loading your class…">
        {(d) => {
          const s = d.section || {};
          const r = d.requests || {};
          const stats = [
            [Users, "Students", num(s.studentCount), `${s.department} · ${s.semester} sem · Section ${s.section}`],
            [ClipboardList, "Open requests", num(r.open), "Waiting for a decision"],
            [ClipboardList, "Approved", num(r.approved), `${num(r.rejected)} rejected`],
            [Megaphone, "Announcements", num((d.announcements || []).length), "For your section"],
          ];
          return (
            <>
              <div className="stats">
                {stats.map(([Icon, l, n, note]) => (
                  <div className="card stat" key={l}><p className="muted sm"><Icon size={13} /> {l}</p><strong>{n}</strong><p className="muted sm">{note}</p></div>
                ))}
              </div>
              <div className="qa-head"><h2>Quick Actions</h2><small className="muted">AY {s.academicYear}</small></div>
              <div className="qa">
                <button className="qa-btn primary" onClick={() => setForm(true)}><Plus size={14} />New class request</button>
                <button className="qa-btn" onClick={() => nav("/requests")}><ClipboardList size={14} />Section requests</button>
                <button className="qa-btn" onClick={() => nav("/timetable")}><CalendarDays size={14} />Timetable</button>
                <button className="qa-btn" onClick={() => nav("/announcements")}><Megaphone size={14} />Announcements</button>
              </div>
              <div className="triple">
                <Card title="Your class" sub="From the college records">
                  <ul className="mini">
                    {[["Class teacher", s.classTeacher], ["HOD", s.hod], ["Co-CR", (s.coCRs || []).join(", ")]].map(([k, val]) => (
                      <li key={k}><div><strong>{k}</strong><small>{val || "Not assigned"}</small></div></li>
                    ))}
                  </ul>
                </Card>
                <Card title="Recent requests" sub="Raised for your section">
                  <ul className="mini">
                    {(r.recent || []).map((x) => (
                      <li key={x.requestId}><div><strong>{x.subject || x.type}</strong><small>{x.currentApprover ? `With ${x.currentApprover}` : x.type}</small></div><div className="mini-r"><small>{fmtDate(x.createdAt)}</small><St s={x.status} /></div></li>
                    ))}
                    {!(r.recent || []).length && <li className="muted">No requests yet.</li>}
                  </ul>
                </Card>
                <Card title="Today's timetable" sub="Your section">
                  <ul className="mini">
                    {(d.todayTimetable || []).map((t) => (
                      <li key={t.period}><div><strong>P{t.period} · {t.subject}</strong><small>{t.faculty || "–"}{t.room ? ` · ${t.room}` : ""}</small></div></li>
                    ))}
                    {!(d.todayTimetable || []).length && <li className="muted">No classes today.</li>}
                  </ul>
                </Card>
              </div>
            </>
          );
        }}
      </Live>
      {form && <RequestForm onClose={() => setForm(false)} onDone={() => { setForm(false); q.reload(); toast("Class request sent."); }} />}
    </>
  );
}

export function CrRequests() {
  const { toast } = useApp();
  const [status, setStatus] = useState("");
  const q = useApi("/cr/requests", status ? { status } : undefined);
  const [form, setForm] = useState(false);
  return (
    <>
      <PageHead title="Section Requests" sub="Requests raised for your section by you, your co-CR or the class teacher.">
        <button className="btn btn-primary" onClick={() => setForm(true)}><Plus size={13} />New class request</button>
        <select className="btn" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          {["pending", "under_review", "approved", "rejected", "withdrawn"].map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </PageHead>
      <Card title="Requests" sub="Newest first">
        <Live q={q} what="Loading requests…">
          {(rows) => (
            <ul className="rows">
              {(rows || []).map((x) => (
                <li key={x.requestId}>
                  <div className="row">
                    <span><strong>{x.subject || x.type}</strong><small>{x.type} · raised {fmtDate(x.createdAt)}{x.currentApprover ? ` · with ${x.currentApprover}` : ""}</small></span>
                    <St s={x.status} />
                  </div>
                </li>
              ))}
              {!(rows || []).length && <li className="muted pad">No requests for your section yet.</li>}
            </ul>
          )}
        </Live>
      </Card>
      {form && <RequestForm onClose={() => setForm(false)} onDone={() => { setForm(false); q.reload(); toast("Class request sent."); }} />}
    </>
  );
}

export function CrAnnouncements() {
  const q = useApi("/cr/announcements");
  return (
    <>
      <PageHead title="Class Announcements" sub="Announcements for your section. Department and college notices are in the student portal." />
      <Card title="Announcements" sub="Newest first">
        <Live q={q} what="Loading announcements…">
          {(rows) => (
            <ul className="rows">
              {(rows || []).map((a) => (
                <li key={a.id}><div className="row"><span><strong>{a.title}</strong><small>{a.body || ""}{a.author ? ` · ${a.author}` : ""} · {fmtDate(a.createdAt)}</small></span></div></li>
              ))}
              {!(rows || []).length && <li className="muted pad">No announcements for your section.</li>}
            </ul>
          )}
        </Live>
        <p className="muted sm">Posting announcements is done by your class teacher. <SampleTag /> CR posting is not connected yet.</p>
      </Card>
    </>
  );
}

const DAY = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export function CrTimetable() {
  const q = useApi("/cr/timetable");
  return (
    <>
      <PageHead title="Timetable" sub="Your section's weekly timetable with rooms and faculty." />
      <Card title="Weekly timetable" sub={q.data ? `AY ${q.data.academicYear} · Section ${q.data.section}` : ""}>
        <Live q={q} what="Loading timetable…">
          {(t) => !(t.slots || []).length ? <p className="muted">No timetable published for your section yet.</p> : (
            <div className="table-wrap">
              <table className="tbl">
                <thead><tr><th>Day</th><th>Period</th><th>Time</th><th>Subject</th><th>Faculty</th><th>Room</th></tr></thead>
                <tbody>
                  {t.slots.map((s, i) => (
                    <tr key={i}><td>{typeof s.day === "number" ? DAY[s.day] : s.day || "–"}</td><td>{s.period ?? "–"}</td><td>{s.startTime ? `${String(s.startTime).slice(0, 5)}–${String(s.endTime || "").slice(0, 5)}` : "–"}</td><td>{s.subject || s.subjectCode}</td><td>{s.faculty || "–"}</td><td>{s.room || "–"}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Live>
      </Card>
    </>
  );
}

export function CrNotifications() {
  const n = useNotifications(100);
  return (
    <>
      <PageHead title="Notifications" sub="Updates for you from the college, your HOD and your teachers." />
      <Card title="All notifications" sub="Newest first">
        <NotificationList n={n} />
      </Card>
    </>
  );
}
