import {readImage,bounded} from "./pickerImage.mjs";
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

  const active=useRef(false);
  async function handleImage(file) {
    if(active.current || disabled)return;
    active.current=true;
    let expired=false;
    let worker;

    setBusy(true);
    onBusyChange(true);
    setError("");
    setStatus("Checking screenshot…");

    try {
      const image = await readImage(file);
      setStatus("Image selected · Preparing text recognition…");
      const pending = createWorker(
        language === "mixed" ? ["eng", "hin"] : "eng",
        1,
        {
          logger: (progress) => {
            if (!expired && progress.status === "recognizing text") {
              setStatus(
                `Extracting text... ${Math.round(progress.progress * 100)}%`
              );
            }
          }
        }
      );

      pending.then(w=>{if(expired)return w.terminate()}).catch(()=>{});
      worker=await bounded(pending,60000,"Image opened, but OCR could not start. Check your connection or paste the text.");
      const { data } = await bounded(worker.recognize(image),60000,"Text detection timed out. Crop the image and retry.");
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
      expired=true;
      if (worker) {
        void Promise.resolve().then(()=>worker.terminate()).catch(()=>{});
      }

      active.current=false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  return (
    <div className="ocr-section" onDragOver={e=>e.preventDefault()}
      onDrop={e=>{e.preventDefault();handleImage(e.dataTransfer.files?.[0])}}
      onPaste={e=>{const f=e.clipboardData.files?.[0];if(f){e.preventDefault();handleImage(f)}}}>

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
        disabled={busy||disabled} aria-label="Screenshot file"
        onChange={e=>{const f=e.currentTarget.files?.[0];handleImage(f);e.currentTarget.value=""}}
        hidden
      />

      <button
        type="button"
        className="upload-button"
        disabled={busy || disabled}
        onClick={() => {setError("");setStatus("If no image opens, save it to Downloads and select it via Files.");inputRef.current.click()}}
      >
        {busy ? "Processing screenshot..." : "Upload Screenshot"}
      </button>

      <p className="ocr-status" aria-live="polite">
        {status || "PNG, JPG or WebP · 5 MB max · Drop here or paste on this button"}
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