import db from "./db.js";
import { createContextualScanner, groqClient } from "./contextual.js";
import { voiceRouter, groqVoiceProvider } from "./voice.js";
import { prediction, readiness, allowsEngineMode } from "../engine.js";
import { countScan } from "./analytics.js";
import { startReputation } from "../urlReputation.js";
import { scanURL } from "../urlScanner.js";
import { recordAlert } from "./family.js";
import { dashboard } from "../moderation/page.js";
import reputationRouter, { requireAuth } from "./reputationRoutes.js";
import express from "express";
import { secure, host, port } from "../security.js";
import "dotenv/config";

const app = express();

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";

secure(app);
const production = process.env.NODE_ENV === "production";
const preview = production && process.env.NEXORA_PREVIEW_MODE === "1";
// Only development/test or an explicitly enabled academic beta can use V6.
const contextualEnabled = (!production || preview) && process.env.NEXORA_CONTEXTUAL_MODE === "1";
const key = process.env.GROQ_API_KEY?.trim();
const contextualScan = createContextualScanner({
  enabled: contextualEnabled,
  provider: contextualEnabled && key ? groqClient(key) : undefined,
});
const voiceEnabled = (!production || preview) && process.env.NEXORA_CLOUD_VOICE === "1";
app.use("/api/scan/voice", voiceRouter({
  enabled: voiceEnabled,
  provider: voiceEnabled && key ? groqVoiceProvider(key) : undefined,
}));
const probe = readiness(AI_SERVICE_URL, production, preview);
app.get("/ready", async (req, res) => {
  try {
    await db.health();
    return await probe(req, res);
  } catch {
    return res.status(503).json({ ready: false });
  }
});

app.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "ScamShield backend is running",
  });
});

// Message scanner
function checkSession(req, res, next) {
  if (req.get("Authorization")) return requireAuth(req, res, next);
  next();
}
app.post("/api/scan/message", checkSession, async (req, res) => {
  if (!req.is("application/json"))
    return res.status(415).json({ error: "Send JSON." });
  const { message, contextualConsent } = req.body ?? {};
  if (contextualConsent !== undefined && typeof contextualConsent !== "boolean")
    return res.status(400).json({ error: "Invalid cloud analysis choice." });

  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({
      error: "Message is required",
    });
  }

  if (message.length > 5000) {
    return res.status(400).json({
      error: "Message is too long",
    });
  }

  try {
    const result = prediction(await contextualScan(message, contextualConsent, async (timeout) => {
      const response = await fetch(`${AI_SERVICE_URL}/predict`, {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
        signal: AbortSignal.timeout(timeout),
      });
      if (!response.ok) throw Object.assign(new Error("AI analysis failed"), { status: 502 });
      const local = prediction(await response.json());
      if (!local || !allowsEngineMode(local.demo, production, preview))
        throw Object.assign(new Error("Unexpected AI response"), { status: 502 });
      return local;
    }));
    if (!result || !allowsEngineMode(result.demo, production, preview))
      return res.status(502).json({ error: "Unexpected AI response" });

    await countScan(req, result, "message");
    try {
      await recordAlert(req, result.verdict);
    } catch {
      console.warn("Family alert unavailable");
    }
    if (preview && result.demo === true) {
      result.explanation = "Academic beta: AI results can be wrong. Verify independently. " + result.explanation;
    }
    res.json(result);
  } catch (error) {
    console.error("AI service unavailable:", error.name);

    if (error.status === 502)
      return res.status(502).json({ error: "AI analysis failed" });
    if (error.name === "TimeoutError")
      return res.status(504).json({ error: "Message scan timed out." });
    if (error.name === "SyntaxError")
      return res.status(502).json({ error: "Invalid AI response." });
    res.status(503).json({
      code: "ENGINE_UNAVAILABLE",
      error: "Detection engine unavailable. Please try again.",
    });
  }
});

// URL scanner
if (process.env.NODE_ENV !== "test") startReputation();
app.post("/api/scan/url", checkSession, (req, res) =>
  scanURL(
    req,
    res,
    undefined,
    async (result) => void (await countScan(req, result, "url")),
  ),
);

app.use("/admin", dashboard);
app.use("/api/reputation", reputationRouter);

export const server = app.listen(port, host, () => {
  console.log("NEXORA backend listening on", host, server.address().port);
});
