import express from "express";
import cors from "cors";
import "dotenv/config";

const app = express();

const AI_SERVICE_URL =
    process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";

app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json({ limit: "32kb" }));

app.get("/health", (req, res) => {
    res.json({
        success: true,
        message: "ScamShield backend is running"
    });
});

app.post("/api/scan/message", async (req, res) => {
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

        res.json(result);

    } catch (error) {
        console.error("AI service unavailable:", error.name);

        res.status(503).json({
            error: "Detection engine unavailable. Please try again."
        });
    }
});

app.listen(5000, () => {
    console.log("ScamShield backend running on port 5000");
});