from pathlib import Path

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from portable_model_v5 import PortableModel
from scam_detector import detect_scam


BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "scamshield_model_hindi_v5.json"


if not MODEL_PATH.is_file():
    raise RuntimeError(
        "V5 portable model missing. Run portable_model_v5.py first."
    )


model = PortableModel.load(MODEL_PATH)

classes = list(model.classes_)

if set(classes) != {"scam", "legitimate"}:
    raise RuntimeError("Unexpected model classes.")

scam_index = classes.index("scam")
legitimate_index = classes.index("legitimate")


app = FastAPI(
    title="ScamShield AI Engine",
    description="Portable hybrid ML scam detection",
    version="5.3.0"
)


ML_ALERT_THRESHOLD = 55.0


def hybrid_verdict(prediction, scam_score, rule_result):
    rule_count = len(rule_result["indicators"])
    ml_flagged = prediction == "scam"

    if (
        rule_result["verdict"] == "HIGH_RISK"
        or rule_result["sensitive_request"]
        or rule_count >= 2
        or (ml_flagged and rule_count >= 1)
    ):
        return "HIGH_RISK"

    if rule_count >= 1 or (
        ml_flagged and scam_score >= ML_ALERT_THRESHOLD
    ):
        return "MEDIUM_RISK"

    return "LOW_RISK"


class PredictionRequest(BaseModel):
    message: str = Field(
        min_length=1,
        max_length=5000
    )


@app.get("/")
def home():

    return {
        "message": "ScamShield AI Engine is running!",
        "version": "5.3.0",
        "model_loaded": True,
        "runtime": "portable-python",
        "detection_type": "hybrid",
        "demo": True,
    }


@app.post("/predict")
def predict(request: PredictionRequest):

    message = request.message.strip()

    if not message:
        raise HTTPException(
            status_code=400,
            detail="Message cannot be empty"
        )

    # ML analysis

    prediction = model.predict([message])[0]

    probabilities = model.predict_proba([message])[0]

    scam_score = round(
        probabilities[scam_index] * 100,
        2
    )

    legitimate_score = round(
        probabilities[legitimate_index] * 100,
        2
    )

    # Rule-based analysis

    rule_result = detect_scam(message)

    indicators = list(rule_result["indicators"])

    verdict = hybrid_verdict(
        prediction, scam_score, rule_result
    )

    if prediction == "scam" and verdict != "LOW_RISK":
        indicators.append("ML classifier flagged the message")

    if verdict == "HIGH_RISK":
        explanation = (
            "Strong suspicious indicators were detected. "
            "Avoid sharing sensitive information and verify "
            "the sender through an official channel."
        )
    elif verdict == "MEDIUM_RISK":
        explanation = (
            "Potential warning signs were detected. "
            "Verify the message before clicking, replying "
            "or making a payment."
        )
    else:
        explanation = (
            "No strong suspicious indicators were detected. "
            "This does not guarantee that the message is safe."
        )

    return {
        "verdict": verdict,
        "ml_prediction": prediction,
        "ml_scam_score": scam_score,
        "ml_legitimate_score": legitimate_score,
        "rule_verdict": rule_result["verdict"],
        "detection_type": "hybrid",
        "runtime": "portable-python",
        "indicators": indicators,
        "explanation": explanation,
        "demo": True,
    }
