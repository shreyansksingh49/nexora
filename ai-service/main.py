from fastapi import FastAPI
from pydantic import BaseModel

from scam_detector import detect_scam

app = FastAPI(
    title="ScamShield AI Engine",
    description="Rule-based scam detection prototype",
    version="1.0.0"
)


class PredictionRequest(BaseModel):
    message: str


@app.get("/")
def home():
    return {
        "message": "ScamShield AI Engine is running!"
    }


@app.post("/predict")
def predict(request: PredictionRequest):
    result = detect_scam(request.message)
    return result