import {recordAlert} from "./family.js";
import {dashboard} from "./moderation/page.js";
import reputationRouter from "./reputationRoutes.js";
import express from "express";
import {secure,host,port} from "./security.js";
import "dotenv/config";
import { isIP } from "node:net";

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
app.post("/api/scan/url", (req, res) => {
    if(!req.is("application/json"))return res.status(415).json({error:"Send JSON."});
    const { url } = req.body ?? {};

    if (typeof url !== "string" || !url.trim()) {
        return res.status(400).json({
            error: "URL is required"
        });
    }

    if (url.length > 2048) {
        return res.status(400).json({
            error: "URL is too long"
        });
    }

    try {
        const parsed = new URL(url.trim());

        if (!["http:", "https:"].includes(parsed.protocol)) {
            return res.status(400).json({
                error: "Enter a valid HTTP or HTTPS URL"
            });
        }

        const hostname = parsed.hostname
            .toLowerCase()
            .replace(/\.$/, "");

        const indicators = [];

        const shorteners = [
            "bit.ly",
            "tinyurl.com",
            "t.co",
            "is.gd",
            "cutt.ly"
        ];

        if (parsed.protocol === "http:") {
            indicators.push("Insecure HTTP connection");
        }

        if (isIP(hostname.replace(/^\[|\]$/g, ""))) {
            indicators.push("URL uses an IP address instead of a domain");
        }

        if (parsed.username || parsed.password) {
            indicators.push("URL contains embedded credentials");
        }

        if (shorteners.includes(hostname)) {
            indicators.push("Shortened URL hides the final destination");
        }

        if (hostname.split(".").some(part => part.startsWith("xn--"))) {
            indicators.push("Internationalized domain requires verification");
        }

        if (parsed.port) {
            indicators.push("URL uses a non-standard port");
        }

        res.json({
            verdict: indicators.length > 0
                ? "MEDIUM_RISK"
                : "LOW_RISK",

            indicators,

            explanation: indicators.length > 0
                ? "Potential URL warning signs detected. Verify the destination independently."
                : "No configured URL warning signs were detected. This does not guarantee safety.",

            demo: true
        });

    } catch {
        res.status(400).json({
            error: "Invalid URL format"
        });
    }
});

app.use("/admin", dashboard);
app.use("/api/reputation", reputationRouter);

export const server=app.listen(port,host, () => {
    console.log("NEXORA backend listening on",host,server.address().port);
});