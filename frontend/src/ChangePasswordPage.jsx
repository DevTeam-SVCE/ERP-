import { useState } from "react";
import { KeyRound, Lock, LogOut } from "lucide-react";
import { changePassword } from "./accounts";
import "./LoginPage.css";
import svceLogo from "./assets/svce-logo.png";

// Shown when the server says the password must be changed (first login or
// after an admin reset: mustChangePassword / 403 PASSWORD_CHANGE_REQUIRED).
// The server checks the current password and the policy; field errors come
// back as 400 with details.
export default function ChangePasswordPage({ forced = true, onDone, onLogout }) {
  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!cur || !nw) return setError("Enter your current and new password.");
    if (nw !== again) return setError("The new passwords do not match.");
    setError("");
    setLoading(true);
    try {
      await changePassword(cur, nw);
      await onDone?.();
    } catch (err) {
      setError(err?.message || "Could not change the password.");
    } finally {
      setLoading(false);
    }
  };

  const field = (id, label, value, set, auto) => (
    <label className="field" htmlFor={id}>
      <span className="field-label"><Lock size={12} /> {label}</span>
      <span className="input-wrap">
        <Lock size={15} className="input-icon" />
        <input id={id} type="password" autoComplete={auto} value={value} onChange={(e) => set(e.target.value)} />
      </span>
    </label>
  );

  return (
    <div className="login-page">
      <header className="login-logo"><img src={svceLogo} alt="SVCE – Sri Venkateshwara College of Engineering" /></header>
      <main className="login-panel">
        <form className="login-card" onSubmit={submit} noValidate>
          <h1 className="login-title">Change password</h1>
          <p className="login-subtitle">
            {forced ? "You must set a new password before you continue." : "Set a new password for your account."}
            {" "}8–100 characters, with a letter and a digit; not your username or current password.
          </p>
          <div className="fields">
            {field("cur", "Current password", cur, setCur, "current-password")}
            {field("nw", "New password", nw, setNw, "new-password")}
            {field("again", "New password again", again, setAgain, "new-password")}
          </div>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button type="submit" className="login-btn" disabled={loading}>
            <KeyRound size={14} /> {loading ? "Saving…" : "Change password"}
          </button>
          {onLogout && (
            <button type="button" className="login-btn" style={{ marginTop: 8, opacity: 0.85 }} onClick={onLogout}>
              <LogOut size={14} /> Log out
            </button>
          )}
        </form>
      </main>
    </div>
  );
}
