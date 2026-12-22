import { useState } from "react";
import { useTheme } from "./theme";
import { AtSign, Lock, LogIn, Moon, Sun, User, Users } from "lucide-react";
import { LOGIN_PORTALS } from "./accounts";
import "./LoginPage.css";

// Put the SVCE logo (black version, transparent background) in src/assets/
import svceLogo from "./assets/svce-logo.png";

export default function LoginPage({ onLogin, notice = "" }) {
  const [theme, toggleTheme] = useTheme();
  const [portal, setPortal] = useState(() => {
    try { return localStorage.getItem("erp-login-as") || "student"; } catch { return "student"; }
  });
  const hint = LOGIN_PORTALS.find((p) => p.value === portal)?.hint || "";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Enter your login and password.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await onLogin?.({ portal, username: username.trim(), password });
    } catch (err) {
      setError(err?.message || "Login failed. Check your credentials and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <button
        type="button"
        className="theme-toggle"
        onClick={toggleTheme}
        aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      >
        {theme === "dark" ? <Moon size={14} /> : <Sun size={14} />}
        {theme === "dark" ? "Light mode" : "Dark mode"}
      </button>

      <header className="login-logo">
        <img src={svceLogo} alt="SVCE – Sri Venkateshwara College of Engineering" />
      </header>

      <main className="login-panel">
        <form className="login-card" onSubmit={handleSubmit} noValidate>
          <h1 className="login-title">Log in</h1>
          <p className="login-subtitle">Welcome back — please enter your credentials</p>

          {notice && <p className="login-error" role="status">{notice}</p>}

          <div className="fields">
            <label className="field" htmlFor="portal">
              <span className="field-label">
                <Users size={12} /> Log in as
              </span>
              <span className="input-wrap">
                <Users size={15} className="input-icon" />
                <select id="portal" value={portal} onChange={(e) => setPortal(e.target.value)}>
                  {LOGIN_PORTALS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </span>
            </label>

            <label className="field" htmlFor="username">
              <span className="field-label">
                <User size={12} /> Login
              </span>
              <span className="input-wrap">
                <AtSign size={15} className="input-icon" />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  placeholder={hint}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </span>
            </label>

            <label className="field" htmlFor="password">
              <span className="field-label">
                <Lock size={12} /> Password
              </span>
              <span className="input-wrap">
                <Lock size={15} className="input-icon" />
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </span>
            </label>
          </div>

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="login-btn" disabled={loading}>
            <LogIn size={14} />
            {loading ? "Logging in…" : "Log in"}
          </button>
        </form>
      </main>
    </div>
  );
}
