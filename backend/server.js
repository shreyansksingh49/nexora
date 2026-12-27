import {startReputation} from "./urlReputation.js";
import { scanURL } from "./urlScanner.js";
import {recordAlert} from "./family.js";
import {dashboard} from "./moderation/page.js";
import reputationRouter from "./reputationRoutes.js";
import express from "express";
import {secure,host,port} from "./security.js";
import "dotenv/config";

const app = express();

const AI_SERVICE_URL =
    process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";

secure(app);

app.get("/health", (req, res) => {
    res.json({
        success: true,
        message: "ScamShield backend is running"
    });
});

// Message scanner
app.post("/api/scan/message", async (req, res) => {
    if(!req.is("application/json"))return res.status(415).json({error:"Send JSON."});
    const { message } = req.body ?? {};

    if (typeof message !== "string" || !message.trim()) {
        return res.status(400).json({
            error: "Message is required"
        });
    }

    if (message.length > 5000) {
        return res.status(400).json({
            error: "Message is too long"
        });
    }

    try {
        const response = await fetch(
            `${AI_SERVICE_URL}/predict`,
            {
                method: "POST",
                redirect: "error",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ message }),
                signal: AbortSignal.timeout(10000)
            }
        );

        if (!response.ok) {
            return res.status(502).json({
                error: "AI analysis failed"
            });
        }

        const result = await response.json();
        if (!["LOW_RISK","MEDIUM_RISK","HIGH_RISK"].includes(result?.verdict)) {
            return res.status(502).json({ error: "Unexpected AI response" });
        }

        try { recordAlert(req,result.verdict); } catch { console.warn("Family alert unavailable"); }
        res.json(result);

    } catch (error) {
        console.error("AI service unavailable:", error.name);

        res.status(503).json({
            error: "Detection engine unavailable. Please try again."
        });
    }
});

// URL scanner
if (process.env.NODE_ENV !== "test") startReputation();
app.post("/api/scan/url", scanURL);

app.use("/admin", dashboard);
app.use("/api/reputation", reputationRouter);

export const server=app.listen(port,host, () => {
    console.log("NEXORA backend listening on",host,server.address().port);
});