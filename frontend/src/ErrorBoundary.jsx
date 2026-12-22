import { Component } from "react";

// Shows the real error on screen instead of a blank page.
export default class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ padding: 24, fontFamily: "system-ui, sans-serif" }}>
        <h2>Something went wrong</h2>
        <pre style={{ whiteSpace: "pre-wrap", color: "#b3261e" }}>
          {String(this.state.error?.stack || this.state.error)}
        </pre>
        <button onClick={() => { try { localStorage.clear(); } catch {} location.href = "/login"; }}>
          Clear saved data and go to login
        </button>
      </div>
    );
  }
}
