import {jsonRequest} from "./request.mjs";
import AccountSecurity from "./AccountSecurity";
import {AccountPrivacy,Policies} from "./Privacy";
import Family from "./Family";
import {ReportFields,MyReports,reportFields} from "./ReportFields";
import "./NexoraPages.css";
import { useCallback, memo, useState, useEffect, useRef } from "react";

import { apiBase } from "./apiBase";
const API = apiBase + "/api/reputation";

async function send(endpoint, method, body, token) {
  const headers = {};

  if (body) {
    headers["Content-Type"] = endpoint==="/report" ? "application/vnd.nexora-report+json" : "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return jsonRequest(`${API}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  },{kind:endpoint.slice(1),signed:Boolean(token),timeout:endpoint==="/report"?35000:16000});
}

function Feedback({api,token}){
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState("");
 async function vote(answer){
  if(busy)return;
  setBusy(true);
  try{
   await api("/feedback","POST",{answer},token);
   setStatus(answer==="clear"?"Vote removed.":"Saved your vote ("+answer+"). Thank you.");
  }catch(e){setStatus(e.message);}
  finally{setBusy(false);}
 }
 return <section className="np-card">
  <h3>Was NEXORA helpful?</h3>
  <p>Optional. Your latest vote replaces your previous one. Moderators see totals.</p>
  <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
   {["Yes","No","Clear"].map(x=><button type="button" key={x} disabled={busy} className="np-secondary" onClick={()=>vote(x.toLowerCase())}>{x}</button>)}
  </div><p role="status">{status}</p>
 </section>;
}

export default function CommunityPage({session,setSession,active}) {
  const current=useRef(session?.token);
  useEffect(()=>{current.current=session?.token;},[session]);
  const request=useCallback(async(endpoint,method,body,token)=>{
    try{return await send(endpoint,method,body,token);}
    catch(error){
      if(error.status===401 && token && current.current===token){
        setSession(prev=>prev?.token===token?null:prev);
        setError("Session expired. Please sign in again.");
        setNotice("");
      }
      throw error;
    }
  },[setSession]);
  const [authMode, setAuthMode] = useState("login");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [mode, setMode] = useState("lookup");
  const [upiId, setUpiId] = useState("");

  const [category, setCategory] = useState(
    "suspicious_request"
  );

  const [revision,setRevision]=useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(()=>{
    if(!session){
      setUpiId("");setResult(null);setConfirmed(false);setPassword("");
    }
  },[session]);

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
          ? { upiId, category, ...await reportFields(e.currentTarget) }
          : { upiId };

      const data = await request(
        `/${mode}`,
        "POST",
        body,
        session.token
      );

      setResult(data);
      if(mode==="report")setRevision(n=>n+1);

      if (mode === "report") {
        setConfirmed(false);
      }
    } catch (err) {
      if (err.status === 401) {
        setSession(prev=>prev?.token===session?.token?null:prev);
        setUpiId(""); setConfirmed(false);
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
      setSession(prev=>prev?.token===session?.token?null:prev);
      setUpiId("");
      setPassword("");
      setConfirmed(false);
      setBusy(false);
    }
  }

  function endSession(text){
    setSession(prev=>prev?.token===session?.token?null:prev);
    setPassword("");
    setUsername("");
    setUpiId("");
    setConfirmed(false);
    setAuthMode("login");
    clearFeedback();
    setNotice(text);
  }

  function switchMode(value) {
    setMode(value);
    setUpiId("");
    setConfirmed(false);
    clearFeedback();
  }

  return (
        <section className="nx-pages nx-community" aria-label="Community reports">
      <aside className="np-info">
        <span className="np-eyebrow">Community</span>
        <h1>UPI reports</h1>
        <p>Check a UPI ID before you pay, or report a suspicious request.</p>
        {active && <Wave/>}
        <h3>What counts as a report?</h3>
        <p>New submissions wait for review. Only reviewed reports appear in search results.</p>
        <p>Zero reports cannot guarantee safety. Verify the recipient independently before sending money.</p>
      </aside>
      <div className="np-card np-console">
{!session ? (
        <>
        <form
          className="panel community-auth"
          onSubmit={handleAuth}
        >
          <div className="scanner-tabs">
            <button
              type="button"
              disabled={busy}
              aria-pressed={authMode === "login"} className={authMode === "login" ? "active" : ""}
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
              aria-pressed={authMode === "register"} className={authMode === "register" ? "active" : ""}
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

          <Policies/>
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
        {active && authMode==="login" && <AccountSecurity api={request} locked={busy} setLocked={setBusy} finish={endSession}/>}
        </>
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

          {active && <>
            <AccountSecurity key={"security"+session.token} api={request} session={session} locked={busy} setLocked={setBusy} finish={endSession}/>
            <AccountPrivacy key={session.token} api={request} session={session} locked={busy} setLocked={setBusy} finish={endSession}/>
          </>}
          <Family key={session.token} token={session.token} api={request}/>
          <Feedback key={"feedback"+session.token} api={request} token={session.token}/>
          <MyReports api={request} token={session.token} revision={revision}/>
          <form
            className="panel community-auth"
            onSubmit={handleAction}
          >
            <div className="scanner-tabs">
              <button
                type="button"
                aria-pressed={mode === "lookup"} className={mode === "lookup" ? "active" : ""}
                disabled={busy}
                onClick={() => switchMode("lookup")}
              >
                Check UPI ID
              </button>

              <button
                type="button"
                aria-pressed={mode === "report"} className={mode === "report" ? "active" : ""}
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

                <ReportFields key={revision} busy={busy} edited={()=>{setConfirmed(false);clearFeedback()}}/>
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
              <div className="community-result" role="status" data-state={result.status}>
                <h3>
                  {result.status === "pending"
                    ? "Report pending review"
                    : result.status === "REVIEWED_REPORTS_FOUND"
                    ? "Community reports found"
                    : result.status === "NO_REVIEWED_REPORTS" ? "No reviewed reports" : "Review status unavailable"}
                </h3>

                {Number.isFinite(
                  result.reviewedReportCount
                ) && (
                  <strong className="community-count">
                    {result.reviewedReportCount}
                    {" "}reviewed reports
                  </strong>
                )}

                <p>{result.message}</p>{result.status === "pending" && <p>This submission will only count after review.</p>}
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
    </div>
    </section>
  );
}
const Wave=memo(function Wave(){
  const art=useRef(null);
  const [enabled,setEnabled]=useState(false);
  useEffect(()=>{
    const svg=art.current;
    const mode=new URLSearchParams(location.search).get("motion");
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    let visible=false;
    const update=()=>{
      const motion=mode==="on" || (mode!=="off" && !media.matches);
      setEnabled(motion);
      if(visible && !document.hidden && motion) svg.unpauseAnimations?.();
      else svg.pauseAnimations?.();
    };
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting; update();});
    observer.observe(svg);
    media.addEventListener("change",update);
    document.addEventListener("visibilitychange",update);
    update();
    return ()=>{
      observer.disconnect();
      media.removeEventListener("change",update);
      document.removeEventListener("visibilitychange",update);
    };
  },[]);
  return (<svg ref={art}
  className="np-art"
  viewBox="0 0 360 130"
  aria-hidden="true"
  fill="none"
>
  {Array.from({ length: 28 }, (_, i) => {

    const offset = (i - 13.5) * 2.8;

    const wave = (phase) => {
      const a = Math.sin(phase) * 18;
      const b = Math.cos(phase) * 14;

      return `
        M -20 ${65 + offset * 0.35 + a}
        C 50 ${65 - offset * 1.8 + b}
          110 ${65 + offset * 1.8 - a}
          180 ${65 + b * 0.4}
        C 250 ${65 - offset * 1.8 + a}
          310 ${65 + offset * 1.8 - b}
          380 ${65 - offset * 0.35 - a}
      `;
    };

    const frames = Array.from(
      { length: enabled ? 33 : 1 },
      (_, k) => wave((k / 32) * Math.PI * 2)
    );

    return (
      <path
        key={i}
        d={frames[0]}
        stroke="#c3d3dc"
        strokeWidth="0.75"
        opacity={0.22 + Math.sin(i / 28 * Math.PI) * 0.58}
        strokeLinecap="round"
      >
        {enabled && (
          <animate
            attributeName="d"
            values={frames.join(";")}
            dur="6s"
            begin={`${-i * 0.085}s`}
            repeatCount="indefinite"
            calcMode="linear"
          />
        )}
      </path>
    );
  })}
</svg>);
});
