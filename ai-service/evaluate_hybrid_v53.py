import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
    classification_report
)

from main import predict, PredictionRequest
from scam_detector import detect_scam

path = "Data/independent_benchmark_v2_clean.csv"
df = pd.read_csv(path, encoding="utf-8-sig")

if df["text"].isna().any() or df["label"].isna().any():
    raise ValueError("Benchmark contains missing text or labels.")

y_true = df["label"].tolist()

ml_predictions = []
hybrid_predictions = []
risk_tiers = []

for message in df["text"]:
    result = predict(PredictionRequest(message=message))
    prediction = result["ml_prediction"]
    verdict = result["verdict"]

    ml_predictions.append(prediction)
    hybrid_predictions.append(
        "scam" if verdict != "LOW_RISK" else "legitimate"
    )
    risk_tiers.append(verdict)

def report(name, predictions):
    print("\n" + "=" * 55)
    print(name)
    print("=" * 55)
    print("Accuracy :", round(accuracy_score(y_true, predictions), 4))
    print("Precision:", round(precision_score(
        y_true, predictions, pos_label="scam", zero_division=0
    ), 4))
    print("Recall   :", round(recall_score(
        y_true, predictions, pos_label="scam", zero_division=0
    ), 4))
    print("F1 Score :", round(f1_score(
        y_true, predictions, pos_label="scam", zero_division=0
    ), 4))
    print("\nConfusion Matrix [legitimate, scam]:")
    print(confusion_matrix(
        y_true, predictions, labels=["legitimate", "scam"]
    ))
    print("\nClassification Report:")
    print(classification_report(
        y_true, predictions, labels=["legitimate", "scam"],
        zero_division=0
    ))

print("BENCHMARK:", path)
print("TOTAL MESSAGES:", len(df))
print("DATASET MODIFIED: NO")

report("V5 ML-ONLY", ml_predictions)
report("V5.3 HYBRID - ANY ALERT", hybrid_predictions)

print("\n" + "=" * 55)
print("HYBRID RISK TIER DISTRIBUTION")
print("=" * 55)
print(pd.Series(risk_tiers).value_counts().reindex(
    ["HIGH_RISK", "MEDIUM_RISK", "LOW_RISK"], fill_value=0
))

strict_predictions = [
    "scam" if verdict == "HIGH_RISK" else "legitimate"
    for verdict in risk_tiers
]
report("V5.3 HYBRID - HIGH RISK ONLY", strict_predictions)
