import shield from "../assets/svce-shield.png";

const TONES = {
  Active: "ok", Confirmed: "ok", Scheduled: "ok", Completed: "ok", Resolved: "ok", Approved: "ok",
  "In review": "ok", Read: "ok", Sent: "ok", Upcoming: "ok", Posted: "ok",
  Pending: "warn", Open: "warn", New: "hot", Important: "hot",
};

export const Badge = ({ s }) => <span className={`badge ${TONES[s] || "ok"}`}>{s}</span>;

export const Brand = ({ large }) => (
  <span className={`brand ${large ? "brand-lg" : ""}`}>
    <img src={shield} alt="" />
    SVCE
  </span>
);

export const initials = (name) =>
  name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

export function PageHead({ title, sub, children }) {
  return (
    <div className="page-head">
      <h1>{title}</h1>
      <p className="muted">{sub}</p>
      {children && <div className="head-actions">{children}</div>}
    </div>
  );
}

export function Card({ title, sub, action, children, className = "" }) {
  return (
    <section className={`card ${className}`}>
      <div className="card-head">
        <div>
          <h2>{title}</h2>
          {sub && <p className="muted sm">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Aside({ glance, tip }) {
  return (
    <aside className="aside">
      <section className="card">
        <h3>At a glance</h3>
        <p className="muted">{glance}</p>
      </section>
      <section className="card">
        <h3>Quick tip</h3>
        <p className="muted">{tip}</p>
      </section>
    </aside>
  );
}

export const TIP = "Use search and filters to find the information you need. Select a record to view its details.";
