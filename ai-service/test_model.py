
import joblib

model = joblib.load("scamshield_model.pkl")

test_messages = [
    "URGENT! Share your OTP immediately.",
    "Kal college mein project meeting hai."
]

for message in test_messages:
    prediction = model.predict([message])[0]

    print("\nMessage:", message)
    print("Prediction:", prediction)
