import { useState } from "react";

const API = "http://localhost:5000/api/reputation";

async function request(endpoint, method, body, token) {
  const headers = {};

  if (body) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      data.error || data.message || "Request failed."
    );

    error.status = response.status;
    throw error;
  }

  return data;
}

export default function CommunityPage() {
  const [session, setSession] = useState(null);
  const [authMode, setAuthMode] = useState("login");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [mode, setMode] = useState("lookup");
  const [upiId, setUpiId] = useState("");

  const [category, setCategory] = useState(
    "suspicious_request"
  );

  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function clearFeedback() {
    setError("");
    setNotice("");
    setResult(null);
  }

  async function handleAuth(e) {
    e.preventDefault();

    if (busy) return;

    setBusy(true);
    clearFeedback();

    try {
      const data = await request(
        `/${authMode}`,
        "POST",
        { username, password }
      );

      if (authMode === "register") {
        setAuthMode("login");
        setNotice("Account created. You can now log in.");
      } else {
        setSession({
          token: data.token,
          user: data.user,
        });

        setNotice("Logged in successfully.");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setPassword("");
      setBusy(false);
    }
  }

  async function handleAction(e) {
    e.preventDefault();

    if (busy || !session) return;

    setBusy(true);
    clearFeedback();

    try {
      const body =
        mode === "report"
          ? { upiId, category }
          : { upiId };

      const data = await request(
        `/${mode}`,
        "POST",
        body,
        session.token
      );

      setResult(data);

      if (mode === "report") {
        setConfirmed(false);
      }
    } catch (err) {
      if (err.status === 401) {
        setSession(null);
        setError("Session expired. Please log in again.");
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    clearFeedback();

    try {
      await request(
        "/logout",
        "POST",
        undefined,
        session.token
      );

      setNotice("Logged out successfully.");
    } catch {
      setNotice(
        "Signed out locally. The server session will expire automatically."
      );
    } finally {
      setSession(null);
      setUpiId("");
      setPassword("");
      setConfirmed(false);
      setBusy(false);
    }
  }

  function switchMode(value) {
    setMode(value);
    setUpiId("");
    setConfirmed(false);
    clearFeedback();
  }

  return (
    <section className="community-page-content">

      <div className="community-heading">
        <h1>
          Community <span>Intelligence.</span>
        </h1>

        <p>
          Check reviewed UPI reports and submit
          suspicious incidents for moderation.
        </p>
      </div>

      {!session ? (
        <form
          className="panel community-auth"
          onSubmit={handleAuth}
        >
          <div className="scanner-tabs">
            <button
              type="button"
              disabled={busy}
              className={authMode === "login" ? "active" : ""}
              onClick={() => {
                setAuthMode("login");
                clearFeedback();
              }}
            >
              Login
            </button>

            <button
              type="button"
              disabled={busy}
              className={authMode === "register" ? "active" : ""}
              onClick={() => {
                setAuthMode("register");
                clearFeedback();
              }}
            >
              Create Account
            </button>
          </div>

          <h2>
            {authMode === "login"
              ? "Welcome back"
              : "Create your account"}
          </h2>

          <label htmlFor="community-username">
            Username
          </label>

          <input
            id="community-username"
            className="community-input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            placeholder="Enter username"
            pattern="[a-zA-Z0-9_]{3,24}"
            disabled={busy}
            required
          />

          <label htmlFor="community-password">
            Password
          </label>

          <input
            id="community-password"
            className="community-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={
              authMode === "register"
                ? "new-password"
                : "current-password"
            }
            minLength={12}
            maxLength={128}
            placeholder="At least 12 characters"
            disabled={busy}
            required
          />

          <button
            className="primary-button"
            disabled={busy}
          >
            {busy
              ? "Please wait..."
              : authMode === "login"
              ? "Login →"
              : "Create Account →"}
          </button>
        </form>
      ) : (
        <>
          <div className="community-user">
            <div>
              <span className="muted">Signed in as</span>
              <strong>{session.user.username}</strong>
            </div>

            <button
              className="clear-history"
              disabled={busy}
              onClick={logout}
            >
              Logout
            </button>
          </div>

          <form
            className="panel community-auth"
            onSubmit={handleAction}
          >
            <div className="scanner-tabs">
              <button
                type="button"
                className={mode === "lookup" ? "active" : ""}
                disabled={busy}
                onClick={() => switchMode("lookup")}
              >
                Check UPI ID
              </button>

              <button
                type="button"
                className={mode === "report" ? "active" : ""}
                disabled={busy}
                onClick={() => switchMode("report")}
              >
                Report UPI ID
              </button>
            </div>

            <h2>
              {mode === "lookup"
                ? "UPI Reputation Check"
                : "Report Suspicious UPI ID"}
            </h2>

            <label htmlFor="community-upi">
              UPI ID
            </label>

            <input
              id="community-upi"
              className="community-input"
              value={upiId}
              maxLength={256}
              placeholder="example@upi"
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
              required
              onChange={(e) => {
                setUpiId(e.target.value);
                setConfirmed(false);
                clearFeedback();
              }}
            />

            {mode === "report" && (
              <>
                <label htmlFor="report-category">
                  Incident category
                </label>

                <select
                  id="report-category"
                  className="community-input"
                  value={category}
                  disabled={busy}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setConfirmed(false);
                    clearFeedback();
                  }}
                >
                  <option value="suspicious_request">
                    Suspicious payment request
                  </option>

                  <option value="payment_fraud">
                    Payment fraud
                  </option>

                  <option value="impersonation">
                    Impersonation
                  </option>

                  <option value="other">
                    Other incident
                  </option>
                </select>

                <label className="community-confirm">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    required
                    disabled={busy}
                    onChange={(e) =>
                      setConfirmed(e.target.checked)
                    }
                  />

                  I understand that reports are reviewed
                  and do not establish guilt.
                </label>
              </>
            )}

            <button
              className="primary-button"
              disabled={
                busy ||
                !upiId.trim() ||
                (mode === "report" && !confirmed)
              }
            >
              {busy
                ? "Processing..."
                : mode === "lookup"
                ? "Check Reputation →"
                : "Submit Report →"}
            </button>

            {result && (
              <div className="community-result">
                <h3>
                  {result.status === "pending"
                    ? "Report pending review"
                    : result.status === "REVIEWED_REPORTS_FOUND"
                    ? "Community reports found"
                    : "No reviewed reports"}
                </h3>

                {Number.isFinite(
                  result.reviewedReportCount
                ) && (
                  <strong className="community-count">
                    {result.reviewedReportCount}
                    {" "}reviewed reports
                  </strong>
                )}

                <p>{result.message}</p>
              </div>
            )}
          </form>
        </>
      )}

      {notice && (
        <p className="community-notice" role="status">
          {notice}
        </p>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <p className="privacy-note">
        Community reports are not official fraud
        verdicts. Always verify recipients independently.
      </p>
    </section>
  );
}