import { useState, useRef } from "react";
async function createWorker(...args) {
  const ocr = await import("tesseract.js");
  return ocr.createWorker(...args);
}

function ScreenshotScanner({
  onExtract,
  onBusyChange,
  disabled
}) {
  const inputRef = useRef(null);

  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [language, setLanguage] = useState("eng");

  async function handleImage(e) {
    const file = e.target.files[0];
    e.target.value = "";

    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Please select a PNG, JPG or WebP image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must be below 5 MB.");
      return;
    }

    let worker;

    setBusy(true);
    onBusyChange(true);
    setError("");
    setStatus("Preparing OCR engine...");

    try {
      worker = await createWorker(
        language === "mixed" ? ["eng", "hin"] : "eng",
        1,
        {
          logger: (progress) => {
            if (progress.status === "recognizing text") {
              setStatus(
                `Extracting text... ${Math.round(progress.progress * 100)}%`
              );
            }
          }
        }
      );

      const { data } = await worker.recognize(file);
      const text = data.text.trim();

      if (!text) {
        throw new Error("No readable text found.");
      }

      onExtract(text.slice(0, 5000));

      setStatus(
        text.length > 5000
          ? "Text shortened to 5000 characters. Please review."
          : "Text extracted successfully. Review before analysing."
      );

    } catch (err) {
      setStatus("");
      setError(err.message || "Text extraction failed.");

    } finally {
      if (worker) {
        await worker.terminate().catch(() => {});
      }

      setBusy(false);
      onBusyChange(false);
    }
  }

  return (
    <div className="ocr-section">

      <select
        className="language-select"
        aria-label="OCR language"
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        disabled={busy || disabled}
      >
        <option value="eng">English / Hinglish</option>
        <option value="mixed">Hindi + English</option>
      </select>

      <input
        type="file"
        ref={inputRef}
        accept="image/png,image/jpeg,image/webp"
        onChange={handleImage}
        hidden
      />

      <button
        type="button"
        className="upload-button"
        disabled={busy || disabled}
        onClick={() => inputRef.current.click()}
      >
        {busy ? "Processing screenshot..." : "Upload Screenshot"}
      </button>

      <p className="ocr-status" aria-live="polite">
        {status || "PNG, JPG or WebP • Max 5 MB"}
      </p>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

    </div>
  );
}

export default ScreenshotScanner;