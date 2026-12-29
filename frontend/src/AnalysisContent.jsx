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
  const ruleRisk = getRisk(result.rule_verdict);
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
        <h2>{result.detection_type === "local_fallback" && result.verdict === "MEDIUM_RISK" ? "Verification needed" : risk.text}</h2>
      </div>

      {isHybrid && (
        <div className="model-insights">
          <div className="model-score-heading">
            <span>ML scam score</span>
            <strong>{score.toFixed(2)}/100</strong>
          </div>

          <div
            className="model-score-track"
            role="meter"
            aria-label="ML scam score"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={score}
          >
            <div
              className="model-score-fill"
              style={{ width: `${score}%` }}
            />
          </div>

          <div className="model-detail-row">
            <span>ML classifier</span>
            <strong>
              {result.ml_prediction === "scam"
                ? "Flagged"
                : result.ml_prediction === "legitimate"
                ? "Not flagged"
                : "Uncertain"}
            </strong>
          </div>

          <div className="model-detail-row">
            <span>Rule-based assessment</span>

            <span className={`model-risk ${ruleRisk.color}`}>
              {ruleRisk.text}
            </span>
          </div>

          <p className="model-disclaimer">
            Model score is not a verified scam probability.
          </p>
        </div>
      )}

      <p>{result.explanation}</p>

      <h3>Detected warning signs</h3>

      {Array.isArray(result.indicators) &&
      result.indicators.length > 0 ? (
        <ul className="indicators">
          {result.indicators.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="muted">
          No specific warning signs detected.
        </p>
      )}

      <p className="privacy-note">
        A low-risk result does not guarantee safety.
      </p>

      <ReportDownload result={result} />
    </>
  );
}