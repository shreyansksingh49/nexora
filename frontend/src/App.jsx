import {jsonRequest} from "./request.mjs";
import ScanIssue from "./ScanIssue";
import InstallApp from "./InstallApp";
import {Policies} from "./Privacy";
import VoiceClip from "./VoiceClip";
import { ScanProgress } from "./NexoraFlow";
import NexoraOrb from "./NexoraOrb";
import "./Nexora.css";
import "./MobileAccess.css";
import {lazy, Suspense} from "react";
const CommunityPage=lazy(()=>import("./CommunityPage"));
import AnalysisContent from "./AnalysisContent";
import { useState, useEffect, useRef } from "react";
import ScreenshotScanner from "./ScreenshotScanner";
import ScanHistory, { useScanHistory } from "./ScanHistory";

import { apiBase as API_URL } from "./apiBase";

function App() {
  const [familySession,setFamilySession]=useState(null);
  const [route, setRoute] = useState(
    () => window.location.hash
  );

  const [mode, setMode] = useState("message");
  const [message, setMessage] = useState("");
  const [contextualConsent, setContextualConsent] = useState(false);
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [error, setError] = useState("");

  const {
    history,
    addScan,
    clearHistory,
    storageError,
  } = useScanHistory();

  const dialogRef = useRef(null);

  const section = ({"#history":"history-page","#community":"community-page","#guidance":"guidance"})[route] || "scanner";
  const shell=useRef(null);
  useEffect(()=>{
    const node=shell.current;
    const header=node.querySelector(".navbar");
    const resize=()=>node.style.setProperty("--nx-top", (header.offsetHeight+12)+"px");
    resize();
    const observer=new ResizeObserver(resize);
    observer.observe(header);
    return ()=>observer.disconnect();
  },[]);
  const isHistoryPage = route === "#history";
  const isCommunityPage = route === "#community";
  const [seenCommunity,setSeenCommunity]=useState(isCommunityPage);
  useEffect(()=>{if(isCommunityPage)setSeenCommunity(true);},[isCommunityPage]);
  const isMessageMode = mode === "message";
  const [voiceBusy,setVoiceBusy]=useState(false);
  const [clipSelected,setClipSelected]=useState(false);
  const busy = loading || ocrBusy || voiceBusy;

  useEffect(() => {
    function handleNavigation() {
      setRoute(window.location.hash);
    }

    window.addEventListener("hashchange", handleNavigation);

    return () => {
      window.removeEventListener(
        "hashchange",
        handleNavigation
      );
    };
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (route === "#home" || !route) return;
      document.getElementById(section)?.focus({preventScroll:true});
      if (route === "#history" || route === "#community" || route === "") {
        window.scrollTo({
          top: route ? (document.querySelector(".nx-app")?.getBoundingClientRect().top ?? -window.scrollY) + window.scrollY : 0,
          behavior: "instant",
        });
      } else {
        document
          .getElementById(route.slice(1))
          ?.scrollIntoView({
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
            block: "start",
          });
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [route,section]);

  useEffect(() => {
    if ((isHistoryPage || isCommunityPage) && dialogRef.current?.open) {
      dialogRef.current.close();
    }
  }, [isHistoryPage, isCommunityPage]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const mobile = window.matchMedia("(max-width: 768px)");

    function syncDialog() {
      if (!dialog) return;

      if (
        result && window.location.hash !== "#home" && mobile.matches &&
        !["#history", "#community"].includes(window.location.hash)
      ) {
        if (!dialog.open) dialog.showModal();
      } else if (dialog.open) {
        dialog.close();
      }
    }

    syncDialog();

    mobile.addEventListener("change", syncDialog);

    return () => {
      mobile.removeEventListener("change", syncDialog);
    };
  }, [result]);

  useEffect(()=>{
    if(familySession && error?.status===401)setError("");
  },[familySession,error]);
  function clearResult() {
    setResult(null);
    setError("");
  }

  const [voiceKey,setVoiceKey]=useState(0);
  const [voice,setVoice]=useState(false);
  function updateMessage(value,fromVoice=false) {
    setVoice(fromVoice===true);
    setContextualConsent(false);
    setMessage(value);
    clearResult();
  }

  function updateUrl(value) {
    setUrl(value);
    clearResult();
  }

  function finishScan() {
    if (busy || !result) return;
    if (dialogRef.current?.open) dialogRef.current.close();
    if (isMessageMode) {
      setClipSelected(false);
      setVoiceKey(key=>key+1);
      updateMessage("");
    } else {
      updateUrl("");
    }
    requestAnimationFrame(()=>{
      const field=shell.current?.querySelector(isMessageMode?"#message-text":"#scanner .url-input");
      field?.focus({preventScroll:true});
      field?.scrollIntoView({block:"center",behavior:"instant"});
    });
  }

  function changeMode(value) {
    if(value===mode)return;
    setClipSelected(false);
    setMode(value);
    setContextualConsent(false);
    clearResult();
  }

  const needsReview=isMessageMode && voice && !contextualConsent;
  async function handleSubmit(e) {
    e.preventDefault();

    const value = isMessageMode ? message : url;

    if (busy || needsReview || !value.trim()) return;

    const nxScanStart = performance.now();
    setLoading(true);
    clearResult();

    const endpoint = isMessageMode
      ? "/api/scan/message"
      : "/api/scan/url";

    const body = isMessageMode ? { message,source:voice?"voice":"message",contextualConsent } : { url };
    setContextualConsent(false);

    try {
      const data = await jsonRequest(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
          ...(familySession?.token ? {Authorization:"Bearer "+familySession.token}:{}),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },{kind:isMessageMode?"message":"url",signed:Boolean(familySession?.token)});

      await new Promise(resolve => setTimeout(resolve, Math.max(0, 2000 - (performance.now() - nxScanStart))));
      setResult({
        ...data,
        scanInput: value,
        scanType: isMessageMode ? "Message" : "URL",
        scannedAt: new Date().toISOString(),
      });

      addScan(
        isMessageMode ? "Message" : "URL",
        data.verdict
      );
    } catch (err) {
      if(err.status===401 && familySession)setFamilySession(prev=>prev?.token===familySession?.token?null:prev);
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="nx-shell" ref={shell}>
      <a className="nx-skip" href={"#"+section} onClick={e=>{
        e.preventDefault();
        const target=document.getElementById(section);
        target?.focus({preventScroll:true});
        target?.scrollIntoView({block:"start",behavior:"instant"});
      }}>Skip navigation</a>
      {loading && route !== "#home" && !isHistoryPage && !isCommunityPage && <ScanProgress />}
      <header className="navbar">
        <a className="brand" href="#home">
          NEXORA
        </a>

        <a className="nf-home" href="#home">← Home</a>
        <nav aria-label="Main">
          <a
            href="#scanner"
            aria-current={section==="scanner"?"page":undefined}
            className={
              !isHistoryPage && !isCommunityPage && route !== "#guidance"
                ? "active-nav"
                : ""
            }
          >
            Scanner
          </a>

          <a
            href="#history"
            className={isHistoryPage ? "active-nav" : ""}
            aria-current={isHistoryPage ? "page" : undefined}
          >
            History
          </a>

          <a
            href="#guidance" aria-current={section==="guidance"?"page":undefined}
            className={
              route === "#guidance" ? "active-nav" : ""
            }
          >
            Safety Tips
          </a>
        <a
  href="#community"
  className={isCommunityPage ? "active-nav" : ""}
  aria-current={isCommunityPage ? "page" : undefined}
>
  Community
</a>
</nav>
      </header>

      <main className="container">
        <div
          className="scanner-page"
          hidden={isHistoryPage || isCommunityPage}
        >
          <section className="hero">
            <h1>
              Think before <br />
              <span>you trust.</span>
            </h1>

            <p>
              Analyse suspicious messages and links before
              you click, reply or pay.
            </p>
            <p role="note">Academic beta: AI results may be incorrect. Verify independently and never submit passwords, actual OTPs or sensitive personal data.</p>
          </section>

          <div className="workspace" id="scanner" aria-label="Scanner" role="region" tabIndex={-1}>
            <form className="panel" onSubmit={handleSubmit}>
              <div className="scanner-tabs">
                <button
                  type="button"
                  className={isMessageMode ? "active" : ""}
                  aria-pressed={isMessageMode}
                  disabled={busy}
                  onClick={() => changeMode("message")}
                >
                  Message
                </button>

                <button
                  type="button"
                  className={!isMessageMode ? "active" : ""}
                  aria-pressed={!isMessageMode}
                  disabled={busy}
                  onClick={() => changeMode("url")}
                >
                  URL / Link
                </button>
              </div>

              <h2>
                {isMessageMode
                  ? "Message Scanner"
                  : "URL Scanner"}
              </h2>

              {isMessageMode ? (
                <>
                  <p className="muted">
                    Check suspicious SMS and WhatsApp messages.
                  </p>

                  <VoiceClip key={voiceKey} disabled={busy} onUse={text=>updateMessage(text,true)}
                    hasText={!!message.trim()} reviewing={voice} onBusy={setVoiceBusy}
                    onChangeClip={selected=>{setClipSelected(selected);updateMessage("");}} />
                  {!clipSelected && !voice && <ScreenshotScanner key={voiceKey}
                    onExtract={updateMessage}
                    onBusyChange={setOcrBusy}
                    disabled={loading}
                  />}
                  {voice && <label className="voice-review" htmlFor="message-text">Review transcript</label>}
                  {clipSelected && !voice && <button className="text-button" type="button" disabled={busy}
                    onClick={()=>{setClipSelected(false);setVoiceKey(k=>k+1);updateMessage("");}}>Remove clip</button>}
                  {(!clipSelected || voice) && <>
                  <textarea id="message-text" readOnly={voice && contextualConsent}
                    aria-label={voice?"Review transcript":"Suspicious message"}
                    placeholder="Paste your message here..."
                    value={message}
                    onChange={(e) =>
                      updateMessage(e.target.value,voice)
                    }
                    maxLength={5000}
                    disabled={busy}
                    required
                  />

                  <div className="input-tools">
                    {voice || clipSelected ? <button type="button" className="text-button" disabled={busy}
                      onClick={()=>{setClipSelected(false);updateMessage("");setVoiceKey(k=>k+1)}}>Clear transcript</button> : <button
                      type="button"
                      className="text-button"
                      disabled={busy}
                      onClick={() =>
                        updateMessage(
                          "Your bank account will be blocked. Update KYC immediately."
                        )
                      }
                    >
                      Try an example
                    </button>}

                    <span>{message.length}/5000</span>
                  </div>

                  <label className="nx-cloud-choice">
                    <input type="checkbox" checked={contextualConsent} disabled={busy}
                      onChange={e=>setContextualConsent(e.target.checked)} />
                    <span>
                      <strong>{voice?"Yes, use this text for analysis":"Use contextual AI (recommended)"}</strong>
                      {voice ? <small>Uncheck to edit. Analyse sends the reviewed text to Groq with basic masking. Remove sensitive details first.</small> : <small>Allow this message's text, with basic masking, to be sent to Groq for analysis. Remove names, private details and secrets first. Without consent, only limited local analysis is available.</small>}
                    </span>
                  </label>
                  </>}
                </>
              ) : (
                <>
                  <p className="muted">
                    Check a suspicious link for warning signs
                    without opening the website.
                  </p>

                  <input
                    type="url"
                    className="url-input"
                    aria-label="Suspicious URL"
                    placeholder="https://example.com"
                    value={url}
                    maxLength={2048}
                    disabled={busy}
                    onChange={(e) =>
                      updateUrl(e.target.value)
                    }
                    required
                  />

                  <div className="input-tools">
                    <button
                      type="button"
                      className="text-button"
                      disabled={busy}
                      onClick={() =>
                        updateUrl("http://192.0.2.1/verify")
                      }
                    >
                      Try an example
                    </button>
                  </div>
                </>
              )}

              {error && <ScanIssue error={error} disabled={needsReview || busy}/>}
              <button
                hidden={(isMessageMode && clipSelected && !voice) || Boolean(error && (error.retry || error.status===401))}
                className="primary-button"
                disabled={
                  busy || needsReview || Boolean(error && (error.retry || error.status===401)) ||
                  !(isMessageMode ? message : url).trim()
                }
              >
                {loading
                  ? "Analysing..."
                  : isMessageMode
                  ? "Analyse Message →"
                  : "Analyse URL →"}
              </button>

              {result && (
                <button
                  type="button"
                  className="view-result"
                  onClick={() =>
                    dialogRef.current.showModal()
                  }
                >
                  View last result
                </button>
              )}

              <p className="privacy-note">
                Never enter real passwords, OTPs or bank details.
              </p>

            </form>

            <section
              className="panel desktop-report"
              aria-live="polite"
            >
              <h2>Analysis Report</h2>

              {!result ? (
                <div className="empty-state">
                  <NexoraOrb busy={loading} />

                  <h3>
                    {loading
                      ? "Analysing..."
                      : error ? "No verdict available" : "Ready to scan"}
                  </h3>

                  <p className="muted">
                    {error ? "Check the scanner for next steps." : "Your risk assessment will appear here."}
                  </p>
                </div>
              ) : (
                <>
                  <AnalysisContent result={result} />
                  <button type="button" className="primary-button" style={{marginTop:16}}
                    disabled={busy} onClick={finishScan}>
                    Okay, understood
                  </button>
                </>
              )}
            </section>
          </div>

          <section id="guidance" aria-label="Safety tips" tabIndex={-1} className="guidance">
            <h2>Stay protected.</h2>

            <div className="tips">
              <article>
                <h3>Never share OTPs</h3>
                <p>
                  Keep verification codes and passwords private.
                </p>
              </article>

              <article>
                <h3>Verify the sender</h3>
                <p>
                  Use official websites and contact numbers.
                </p>
              </article>

              <article>
                <h3>Pause before paying</h3>
                <p>
                  Be careful when someone pressures you to pay.
                </p>
              </article>
            </div>
          </section>
        </div>

        {isHistoryPage && (
          <div className="history-page" id="history-page" role="region" aria-label="History" tabIndex={-1}>
            <a className="back-link" href="#scanner">
              ← Back to Scanner
            </a>

            <ScanHistory
              history={history}
              clearHistory={clearHistory}
              storageError={storageError}
            />
          </div>
        )}
      <div className="community-route" id="community-page" role="region" aria-label="Community" tabIndex={-1} hidden={!isCommunityPage}>
  {(isCommunityPage || seenCommunity) && <Suspense fallback={<p role="status">Opening Community…</p>}>
  <CommunityPage active={isCommunityPage} session={familySession} setSession={setFamilySession}/>
  </Suspense>}
</div>
</main>

      <dialog
        ref={dialogRef}
        className="result-dialog"
        aria-labelledby="dialog-title"
      >
        <div className="nx-mobile-report-body" tabIndex={0} role="region" aria-label="Report details">
        <h2 id="dialog-title">Analysis Report</h2>

        {result && <AnalysisContent result={result} />}
        </div>
        <button
          type="button"
          className="primary-button"
          disabled={busy} onClick={finishScan}
        >
          Okay, understood
        </button>
      </dialog>

      <footer>
        NEXORA · Digital Fraud Prevention
        <Policies/>
        <InstallApp/>
      </footer>
    </div>
  );
}

export default App;