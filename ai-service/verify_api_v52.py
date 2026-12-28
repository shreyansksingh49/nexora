from main import home, predict, PredictionRequest

expected_keys = {
    "verdict",
    "ml_prediction",
    "ml_scam_score",
    "ml_legitimate_score",
    "rule_verdict",
    "detection_type",
    "runtime",
    "indicators",
    "explanation",
    "demo",
}

health = home()
print("HEALTH:", health)

cases = [
    ("Hindi OTP scam", "आपका बैंक खाता बंद हो जाएगा तुरंत ओटीपी बताइए।", "HIGH_RISK"),
    ("Digital arrest scam", "आप डिजिटल अरेस्ट में हैं। तुरंत पैसे ट्रांसफर करो।", "HIGH_RISK"),
    ("Legitimate message", "Kal college mein project meeting hai.", "LOW_RISK"),
]

for name, message, expected in cases:
    result = predict(PredictionRequest(message=message))

    assert result["verdict"] == expected, (
        f"{name}: expected {expected}, got {result['verdict']}"
    )
    assert set(result.keys()) == expected_keys, (
        f"{name}: response schema changed"
    )
    assert result["demo"] is True

    print(f"\nPASS: {name}")
    print("VERDICT:", result["verdict"])
    print("DEMO:", result["demo"])
    print("RESPONSE KEYS:", sorted(result.keys()))

assert health["model_loaded"] is True
assert health["detection_type"] == "hybrid"

print("\nALL API CHECKS PASSED")
