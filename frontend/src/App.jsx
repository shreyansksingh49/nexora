import { useState } from "react";

function App() {
  const [message, setMessage] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();

    setLoading(true);
    setResult(null);
    setError("");

    try {
      const response = await fetch(
        "http://localhost:5000/api/scan/message",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ message }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Analysis failed");
      }

      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <nav className="navbar">
        <h2>ScamShield</h2>
        <span>Digital Fraud Prevention</span>
      </nav>

      <main className="container">
        <h1>Think before you trust.</h1>

        <p className="subtitle">
          Analyse suspicious messages before taking action.
        </p>

        <form className="scanner" onSubmit={handleSubmit}>
          <h2>Message Scanner</h2>

          <label htmlFor="message">
            Enter suspicious message
          </label>

          <textarea
            id="message"
            placeholder="Paste your suspicious message here..."
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setResult(null);
              setError("");
            }}
            maxLength={5000}
            disabled={loading}
            required
          />

          <button disabled={!message.trim() || loading}>
            {loading ? "Analysing..." : "Analyse Message"}
          </button>
        </form>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {result && (
          <section className="result" role="status">
            <h3>Analysis Result</h3>

            {result.demo && <p>Prototype mode — not a verified fraud verdict</p>}

            <h4>{result.verdict.replaceAll("_", " ")}</h4>

            <p>{result.explanation}</p>

            {result.indicators?.length > 0 && (
              <ul>
                {result.indicators.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </>
  );
}

export default App;