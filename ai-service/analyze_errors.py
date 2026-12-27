import joblib

model = joblib.load("scamshield_model.pkl")

missed_messages = [
    "A work-from-home vacancy guarantees daily earnings. Transfer a registration deposit before your interview.",

    "Your parcel is waiting at the delivery centre. Pay the additional clearance amount to release it.",

    "Congratulations, you are selected for a high-paying online task role. Pay a training fee to begin."
]

print("\nSCAMSHIELD - FALSE NEGATIVE ANALYSIS")
print("=" * 60)

for i, message in enumerate(missed_messages, start=1):

    prediction = model.predict([message])[0]
    probabilities = model.predict_proba([message])[0]

    print(f"\nMessage {i}:")
    print(message)

    print("\nML Prediction:", prediction)

    for label, probability in zip(model.classes_, probabilities):
        print(f"{label} probability: {probability * 100:.2f}%")

    print("-" * 60)

print("\nAnalysis completed.")