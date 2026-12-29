import {messageReport} from "./messageReport.mjs";
import UrlReport from "./UrlReport";
import ReportDownload from "./ReportDownload";

const riskLabels = {
  HIGH_RISK: { text: "High Risk", color: "high" },
  MEDIUM_RISK: { text: "Medium Risk", color: "medium" },
  LOW_RISK: { text: "Low Risk", color: "low" },
};

function getRisk(verdict) {
  return Object.hasOwn(riskLabels, verdict)
    ? riskLabels[verdict]
    : { text: "Uncertain", color: "neutral" };
}

export default function AnalysisContent({ result }) {
  const risk = getRisk(result.verdict);
  if (result.scanType === "URL") return <UrlReport key={result.scannedAt || result.scanInput} risk={risk} result={result} />;
  const report=messageReport(result);
  // Separate only the server's beta notice. Keep the original result intact for PDF export.
  const notice = /^\s*Academic beta:\s*AI results can be wrong\.\s*Verify independently\.?\s*/i;
  const showBeta = typeof report.why === "string" && notice.test(report.why);
  const explanation = showBeta ? report.why.replace(notice, "") : report.why;
  const score = result.ml_scam_score;

  const isHybrid =
    result.detection_type === "hybrid" &&
    Number.isFinite(score) &&
    score >= 0 &&
    score <= 100;

  return (
    <>
      {result.detection_type === "contextual" && (
        <span className="engine-badge">● Contextual AI · Groq</span>
      )}
      {result.detection_type === "local_fallback" && (
        <span className="engine-badge">● Limited local detection</span>
      )}
      {isHybrid && (
        <span className="engine-badge">
          ● Hybrid ML Detection
        </span>
      )}

      {result.demo && (
        <p className="prototype">
          Prototype analysis — not a verified verdict
        </p>
      )}

      <div className={`risk-card ${risk.color}`}>
        <small>Risk assessment</small>
        <h2>{report.title}</h2>
        {report.score!==null && <>
          <div className="model-score-heading">
            <span>{report.label}</span><strong>{report.score}%</strong>
          </div>
          <div className="model-score-track" role="meter" aria-label={report.label}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={report.score}>
            <div className="model-score-fill" style={{width:report.score+"%",background:"currentColor"}}/>
          </div>
          <p className="model-disclaimer">{report.note}</p>
        </>}
      </div>
      {showBeta && (
        <div className="nx-beta-badges" role="note" aria-label="AI safety reminders">
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6q6 4 12 0v-6M22 9v7"/>
            </svg>
            Academic beta
          </span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M10.3 4a2 2 0 0 1 3.4 0l8.1 14a2 2 0 0 1-1.7 3H3.9a2 2 0 0 1-1.7-3L10.3 4ZM12 9v5m0 3v.1"/>
            </svg>
            AI results can be wrong
          </span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m12 2 9 3v6q0 7-9 11-9-4-9-11V5l9-3Zm-4 10 3 3 5-6"/>
            </svg>
            Verify independently
          </span>
        </div>
      )}
      <h3 className="nx-rating-title">Why this rating?</h3>
      <p className="nx-rating-reason">{explanation}</p>

      <h3>Detected warning signs</h3>

      {report.signs.length > 0 ? (
        <ul className="indicators">
          {report.signs.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="muted">
          No specific warning signs detected.
        </p>
      )}

      <h3>What to do next</h3>
      <p>{report.action}</p>
      <p className="privacy-note">
        A low-risk result does not guarantee safety.
      </p>

      <ReportDownload result={result} />
    </>
  );
}