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
      <h3 className="nx-rating-title">Why this rating?</h3>
      <p className="nx-rating-reason">{report.why}</p>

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