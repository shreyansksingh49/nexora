import { ReportButton } from "./NexoraFlow";
import { useState } from "react";
let jsPDF;
async function prepareNexoraPdf(){
  if(!jsPDF) ({jsPDF}=await import("jspdf"));
}

const risks = {
  HIGH_RISK: {
    label: "High Risk",
    color: [185, 28, 28],
    background: [254, 242, 242],
    action: "Pause and verify before taking action.",
  },
  MEDIUM_RISK: {
    label: "Medium Risk",
    color: [180, 83, 9],
    background: [255, 247, 237],
    action: "Investigate suspicious indicators.",
  },
  LOW_RISK: {
    label: "Low Risk",
    color: [4, 120, 87],
    background: [236, 253, 245],
    action: "Remain cautious and verify unexpected requests.",
  },
};

export default function ReportDownload({ result }) {
  const [error, setError] = useState("");
  const [includeInput, setIncludeInput] = useState(true);

  async function downloadReport() {
    setError("");

    try {
      await document.fonts.ready;

      const doc = new jsPDF();
      const W = doc.internal.pageSize.getWidth();
      const M = 16;
      const CW = W - M * 2;

      const risk = risks[result.verdict] || {
        label: "Uncertain",
        color: [71, 85, 105],
        background: [241, 245, 249],
        action: "Verify the information independently.",
      };

      let y = 40;

      function header() {
        doc.setFillColor(11, 23, 40);
        doc.rect(0, 0, W, 30, "F");

        doc.setFillColor(56, 189, 248);
        doc.rect(0, 29, W, 1.5, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(23);
        doc.setTextColor(56, 189, 248);
        doc.text("ScamShield", M, 13);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(203, 213, 225);

        doc.text("Digital Fraud Prevention", M, 22);

        y = 38;
      }

      function newPage() {
        doc.addPage();
        header();
      }

      function ensureSpace(height) {
        if (y + height > 275) {
          newPage();
        }
      }

      function paragraph(
        value,
        size = 11,
        color = [51, 65, 85],
        bold = false
      ) {
        const font = bold ? "bold" : "normal";

        doc.setFont("helvetica", font);
        doc.setFontSize(size);

        const lines = doc.splitTextToSize(
          String(value),
          CW
        );

        for (const line of lines) {
          ensureSpace(7);

          doc.setFont("helvetica", font);
          doc.setFontSize(size);
          doc.setTextColor(...color);

          doc.text(line, M, y);

          y += size * 0.42;
        }

        y += 2;
      }

      function section(title) {
        ensureSpace(15);

        y += 2;

        paragraph(
          title,
          14,
          [15, 23, 42],
          true
        );
      }

      // Original input rendering, including Hindi

      function drawScannedInput(input) {
        const scale = 6;
        const lineHeight = 32;
        const canvasWidth = Math.floor((CW - 12) * scale);

        const font =
          '23px "Nirmala UI", Mangal, Arial, sans-serif';

        const measuringCanvas = document.createElement("canvas");
        const measuringContext = measuringCanvas.getContext("2d");

        measuringContext.font = font;

        const lines = [];

        const segmenter =
          typeof Intl.Segmenter === "function"
            ? new Intl.Segmenter(undefined, {
                granularity: "grapheme",
              })
            : null;

        const text = String(input)
          .replace(/\r\n?/g, "\n")
          .replace(/\t/g, "    ");

        for (const paragraph of text.split("\n")) {
          const characters = segmenter
            ? Array.from(
                segmenter.segment(paragraph),
                (part) => part.segment
              )
            : Array.from(paragraph);

          let currentLine = "";

          for (const character of characters) {
            const candidate = currentLine + character;

            if (
              measuringContext.measureText(candidate).width >
                canvasWidth - 4 &&
              currentLine
            ) {
              lines.push(currentLine);
              currentLine = character;
            } else {
              currentLine = candidate;
            }
          }

          lines.push(currentLine);
        }

        let index = 0;

        while (index < lines.length) {
          ensureSpace(20);

          const availableLines = Math.max(
            1,
            Math.floor(
              ((275 - y - 14) * scale) / lineHeight
            )
          );

          const chunk = lines.slice(
            index,
            index + availableLines
          );

          const canvas = document.createElement("canvas");

          canvas.width = canvasWidth;
          canvas.height = chunk.length * lineHeight + 4;

          const ctx = canvas.getContext("2d");

          ctx.fillStyle = "#f1f5f9";
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          ctx.font = font;
          ctx.fillStyle = "#0f172a";
          ctx.textBaseline = "top";

          chunk.forEach((line, i) => {
            ctx.fillText(line, 2, i * lineHeight + 2);
          });

          const height = canvas.height / scale;

          doc.setFillColor(241, 245, 249);
          doc.setDrawColor(203, 213, 225);

          doc.roundedRect(
            M, y, CW, height + 10, 3, 3, "FD"
          );

          doc.addImage(
            canvas,
            "PNG",
            M + 6,
            y + 5,
            CW - 12,
            height
          );

          y += height + 12;
          index += chunk.length;

          if (index < lines.length) {
            newPage();
            section("Scanned input (continued)");
          }
        }
      }

      header();

      // Report title and metadata

      paragraph(
        "Scam Analysis Report",
        21,
        [15, 23, 42],
        true
      );

      paragraph(
        `Scan type: ${result.scanType || "Unknown"}`,
        10
      );

      paragraph(
        `Analysed: ${new Date(
          result.scannedAt || Date.now()
        ).toLocaleString("en-IN")}`,
        10
      );

      // Dynamic risk card

      ensureSpace(35);

      doc.setFillColor(...risk.background);
      doc.roundedRect(M, y, CW, 29, 3, 3, "F");

      doc.setFillColor(...risk.color);
      doc.rect(M, y, 2, 29, "F");

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);

      doc.text("RISK ASSESSMENT", M + 7, y + 7);

      doc.setFontSize(20);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...risk.color);

      doc.text(risk.label, M + 7, y + 17);

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(risk.action, M + 7, y + 25);

      y += 33;

      if (result.detection_type === "contextual") {
        paragraph("Detection engine: Contextual AI (Groq)", 10);
      } else if (result.detection_type === "local_fallback") {
        paragraph("Detection engine: Limited local detection. Independent verification required.", 10);
      }

      // ML classification card

      const score = result.ml_scam_score;

      if (
        result.detection_type === "hybrid" &&
        Number.isFinite(score) &&
        score >= 0 &&
        score <= 100
      ) {
        ensureSpace(43);

        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);

        doc.roundedRect(M, y, CW, 35, 3, 3, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);

        doc.text("ML scam score", M + 5, y + 8);

        doc.setTextColor(2, 132, 199);
        doc.text(
          `${score.toFixed(2)}/100`,
          W - M - 5,
          y + 8,
          { align: "right" }
        );

        doc.setFillColor(226, 232, 240);
        doc.roundedRect(
          M + 5, y + 13, CW - 10, 4, 2, 2, "F"
        );

        if (score > 0) {
          doc.setFillColor(2, 132, 199);
          doc.rect(
            M + 5,
            y + 13,
            ((CW - 10) * score) / 100,
            4,
            "F"
          );
        }

        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(51, 65, 85);

        const ruleRisk =
          risks[result.rule_verdict]?.label || "Uncertain";

        doc.text(
          `Rule-based assessment: ${ruleRisk}`,
          M + 5,
          y + 25
        );

        doc.setFontSize(9);
        doc.text(
          "Model score is not a verified scam probability.",
          M + 5,
          y + 31
        );

        y += 39;
      }

      // Scanned input

      section("Scanned Input");

      if (includeInput && result.scanInput) {
        drawScannedInput(result.scanInput);
      } else {
        paragraph("Original input omitted from report.");
      }

      // Analysis details

      section("Analysis Summary");

      paragraph(
        result.explanation || "No explanation available."
      );

      section("Detected Warning Signs");

      if (result.indicators?.length) {
        result.indicators.forEach((item) => {
          paragraph(`- ${item}`);
        });
      } else {
        paragraph("No specific warning signs detected.");
      }

      // Dynamic safety recommendations

      section("Recommended Actions");

      

      if (result.scanType === "URL") {
        paragraph("- Avoid visiting untrusted links.");
      }

      [
        "Verify the sender through official channels.",
        "Never share OTPs, passwords or UPI PINs.",
        "Do not make payments under pressure.",
      ].forEach((item) => {
        paragraph(`- ${item}`);
      });

      section("Important Notice");

      paragraph(
        "Prototype analysis only. This report is not a verified fraud verdict. A low-risk result does not guarantee safety.",
        10,
        [100, 116, 139]
      );

      // Footers

      const pageCount = doc.getNumberOfPages();

      for (let page = 1; page <= pageCount; page++) {
        doc.setPage(page);

        doc.setDrawColor(226, 232, 240);
        doc.line(M, 281, W - M, 281);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);

        doc.text("ScamShield | Prototype report", M, 287);

        doc.text(
          `${page} / ${pageCount}`,
          W - M,
          287,
          { align: "right" }
        );
      }

      doc.save(`ScamShield-Report-${Date.now()}.pdf`);
    } catch {
      setError("Unable to generate report. Please try again.");
    }
  }

  return (
    <div className="report-download-settings">
      {result.scanInput && (
        <label className="include-input-option">
          <input
            type="checkbox"
            checked={includeInput}
            onChange={(e) => setIncludeInput(e.target.checked)}
          />

          Include original message or URL
        </label>
      )}

      {includeInput && result.scanInput && (
        <small className="privacy-note">
          The PDF will contain the scanned text.
          Avoid sharing reports with private information.
        </small>
      )}

      <ReportButton prepare={prepareNexoraPdf}
        type="button"
        className="report-download-button"
        onClick={downloadReport}
      >
        ↓ Download PDF Report
      </ReportButton>

      {error && (
        <p className="error" role="alert">{error}</p>
      )}
    </div>
  );
}