import express from "express";
import cors from "cors";

const app = express();

app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json({ limit: "32kb" }));

app.get("/health", (req, res) => {
    res.json({
        success: true,
        message: "ScamShield backend is running"
    });
});

app.post("/api/scan/message", (req, res) => {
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

    res.json({
        verdict: "DEMO_ONLY",
        indicators: [],
        explanation: "Message received. Detection engine not connected yet.",
        demo: true
    });
});

app.listen(5000, () => {
    console.log("ScamShield backend running on port 5000");
});