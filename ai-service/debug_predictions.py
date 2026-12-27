
import joblib

model = joblib.load("scamshield_model.pkl")

messages = [
    "A work-from-home job is guaranteed. Pay a registration fee before joining.",
    "Your parcel is held. Pay an extra clearance fee to release it.",
    "Earn daily income from online tasks. Pay a joining fee first.",
    "Your job interview is scheduled for Monday. No payment is required."
]

for message in messages:
    probabilities = model.predict_proba([message])[0]
    prediction = model.predict([message])[0]

    print("\nMessage:", message)
    print("ML Prediction:", prediction)
    print("Legitimate probability:", round(probabilities[0] * 100, 2), "%")
    print("Scam probability:", round(probabilities[1] * 100, 2), "%")
