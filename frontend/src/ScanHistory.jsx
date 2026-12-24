import { useState, useEffect } from "react";

const STORAGE_KEY = "scamshield_history";

const riskLabels = {
  HIGH_RISK: "High Risk",
  MEDIUM_RISK: "Medium Risk",
  LOW_RISK: "Low Risk",
  UNKNOWN: "Uncertain",
};

function readHistory() {
  try {
    const data = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    );

    if (!Array.isArray(data)) return [];

    return data
      .filter(
        (item) =>
          item &&
          typeof item.id === "string" &&
          ["Message", "URL"].includes(item.type) &&
          Object.hasOwn(riskLabels, item.verdict) &&
          Number.isFinite(item.timestamp) &&
          item.timestamp > 0 &&
          item.timestamp <= Date.now()
      )
      .map((item) => ({
        id: item.id,
        type: item.type,
        verdict: item.verdict,
        timestamp: item.timestamp,
      }))
      .slice(0, 50);
  } catch {
    return [];
  }
}

export function useScanHistory() {
  const [history, setHistory] = useState(readHistory);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(history)
      );
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [history]);

  function addScan(type, verdict) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      type,
      verdict: Object.hasOwn(riskLabels, verdict)
        ? verdict
        : "UNKNOWN",
      timestamp: Date.now(),
    };

    setHistory((previous) =>
      [entry, ...previous].slice(0, 50)
    );
  }

  function clearHistory() {
    setHistory([]);
  }

  return {
    history,
    addScan,
    clearHistory,
    storageError,
  };
}

export default function ScanHistory({
  history,
  clearHistory,
  storageError,
}) {
  const suspicious = history.filter(
    (item) =>
      item.verdict === "HIGH_RISK" ||
      item.verdict === "MEDIUM_RISK"
  ).length;

  const lowRisk = history.filter(
    (item) => item.verdict === "LOW_RISK"
  ).length;

  return (
    <section id="history" className="history-section">
      <div className="history-heading">
        <div>
          <h2>Scan Overview</h2>
          <p className="muted">
            Your latest 50 scans
          </p>
        </div>

        <button
          className="clear-history"
          disabled={!history.length}
          onClick={() => {
            if (window.confirm("Clear your scan history?")) {
              clearHistory();
            }
          }}
        >
          Clear history
        </button>
      </div>

      <div className="history-stats">
        <article className="stat-card">
          <p>Total scans</p>
          <h2>{history.length}</h2>
        </article>

        <article className="stat-card suspicious-stat">
          <p>Suspicious</p>
          <h2>{suspicious}</h2>
        </article>

        <article className="stat-card safe-stat">
          <p>Low risk</p>
          <h2>{lowRisk}</h2>
        </article>
      </div>

      <div className="history-panel">
        <h3>Recent scans</h3>

        {history.length === 0 ? (
          <div className="history-empty">
            <h3>No scans yet</h3>
            <p>Your scan history will appear here.</p>
          </div>
        ) : (
          <div className="history-list">
            {history.map((item) => (
              <div className="history-row" key={item.id}>
                <div>
                  <h4>{item.type} scan</h4>
                  <small>
                    {new Date(
                      item.timestamp
                    ).toLocaleString()}
                  </small>
                </div>

                <span
                  className={`history-badge ${item.verdict}`}
                >
                  {riskLabels[item.verdict]}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="privacy-note">
        Only scan type, risk assessment and time are stored
        locally. Original messages and URLs are not saved.
      </p>

      {storageError && (
        <p className="error" role="alert">
          Browser storage is unavailable. History may not
          be saved after refresh.
        </p>
      )}
    </section>
  );
}