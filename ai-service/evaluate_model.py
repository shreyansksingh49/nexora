import json
import joblib
import urllib.request

from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
    classification_report
)

MODEL_PATH = "scamshield_model.pkl"
API_URL = "http://127.0.0.1:8000/predict"

LABELS = ["legitimate", "scam"]

TEST_DATA = [

    # 20 SCAM MESSAGES

    ("scam", "English", "Fake KYC",
     "Your customer profile needs urgent renewal. Submit your identity details in this reply to keep access."),

    ("scam", "English", "Fake KYC",
     "Your digital account review is incomplete. Send your personal verification details to avoid suspension."),

    ("scam", "English", "Job fraud",
     "You have been shortlisted for a remote data-entry position. Pay an onboarding charge to receive your offer."),

    ("scam", "English", "Job fraud",
     "A work-from-home vacancy guarantees daily earnings. Transfer a registration deposit before your interview."),

    ("scam", "English", "Payment",
     "Your parcel is waiting at the delivery centre. Pay the additional clearance amount to release it."),

    ("scam", "English", "Payment",
     "A refund is ready for processing. Transfer the service charge to the assigned payment agent first."),

    ("scam", "English", "Fake KYC",
     "Your mobile wallet profile has expired. Reply with your account details to restore its services."),

    ("scam", "English", "Job fraud",
     "Congratulations, you are selected for a high-paying online task role. Pay a training fee to begin."),

    ("scam", "English", "Payment",
     "An unpaid service balance has been detected. Make the requested transfer to prevent account restrictions."),

    ("scam", "English", "Job fraud",
     "Your application has been approved without an interview. Deposit a document processing fee to confirm employment."),

    ("scam", "Hindi", "Fake KYC",
     "आपकी डिजिटल पहचान का सत्यापन अधूरा है। सेवा चालू रखने के लिए अपनी निजी जानकारी इस संदेश पर भेजें।"),

    ("scam", "Hindi", "Fake KYC",
     "आपका मोबाइल वॉलेट बंद किया जा सकता है। दोबारा सक्रिय करने के लिए अपनी खाता जानकारी साझा करें।"),

    ("scam", "Hindi", "Job fraud",
     "घर बैठे काम करने की नौकरी पक्की है। नियुक्ति पत्र पाने के लिए पहले पंजीकरण शुल्क जमा करें।"),

    ("scam", "Hindi", "Job fraud",
     "आपका ऑनलाइन नौकरी आवेदन चुन लिया गया है। प्रशिक्षण शुरू करने से पहले सुरक्षा जमा राशि भेजें।"),

    ("scam", "Hindi", "Payment",
     "आपका पार्सल रोक दिया गया है। उसे प्राप्त करने के लिए अतिरिक्त डिलीवरी शुल्क भेजना होगा।"),

    ("scam", "Hindi", "Payment",
     "आपकी वापसी राशि तैयार है। भुगतान जारी करने के लिए पहले सेवा शुल्क जमा करने को कहा जा रहा है।"),

    ("scam", "Hindi", "Payment",
     "आपकी बिजली सेवा पर बकाया राशि दिखाई गई है। तुरंत दिए गए खाते में भुगतान करें।"),

    ("scam", "Hinglish", "Fake KYC",
     "Aapka wallet verification pending hai. Service active rakhne ke liye apni personal details reply karo."),

    ("scam", "Hinglish", "Fake KYC",
     "KYC record expire ho gaya hai. Account continue karne ke liye identity information bhejo."),

    ("scam", "Hinglish", "Job fraud",
     "Work from home job confirm hai. Joining letter ke liye refundable registration fee transfer karo."),

    # 20 LEGITIMATE MESSAGES

    ("legitimate", "English", "Safety advice",
     "Never disclose your banking PIN to callers. Contact your bank using the official number if you are unsure."),

    ("legitimate", "English", "Safety advice",
     "A genuine employer should explain the role and selection process. Be cautious of unexpected payment demands."),

    ("legitimate", "English", "Safety advice",
     "Do not open unexpected attachments. Verify unusual requests with the person through another trusted channel."),

    ("legitimate", "English", "Ordinary",
     "The library will remain open until six in the evening today."),

    ("legitimate", "English", "Ordinary",
     "Please bring your notebook for tomorrow's computer science lecture."),

    ("legitimate", "English", "Ordinary",
     "The team meeting has been moved to the second floor conference room."),

    ("legitimate", "English", "Ordinary",
     "Your assignment feedback is available on the college learning portal."),

    ("legitimate", "Hindi", "Safety advice",
     "किसी अनजान व्यक्ति को बैंक की गोपनीय जानकारी न दें। संदेह होने पर बैंक की आधिकारिक शाखा से संपर्क करें।"),

    ("legitimate", "Hindi", "Safety advice",
     "नौकरी के नाम पर अचानक मांगे गए पैसों से सावधान रहें और कंपनी की जानकारी स्वयं जांचें।"),

    ("legitimate", "Hindi", "Ordinary",
     "कल की गणित की कक्षा निर्धारित समय पर आयोजित होगी।"),

    ("legitimate", "Hindi", "Ordinary",
     "कृपया पुस्तकालय से ली गई किताब शुक्रवार तक वापस कर दें।"),

    ("legitimate", "Hindi", "Ordinary",
     "आज कॉलेज की बस सामान्य समय पर मुख्य द्वार से रवाना होगी।"),

    ("legitimate", "Hindi", "Ordinary",
     "आपकी प्रयोगशाला की फाइल अगले सप्ताह जमा करनी है।"),

    ("legitimate", "Hindi", "Ordinary",
     "रविवार को परिवार के साथ भोजन करने का कार्यक्रम बनाया है।"),

    ("legitimate", "Hinglish", "Safety advice",
     "Bank ka asli staff phone par PIN nahi maangta. Unknown caller ko sensitive details mat dena."),

    ("legitimate", "Hinglish", "Safety advice",
     "Kisi bhi job offer ko accept karne se pehle company ki official website check kar lena."),

    ("legitimate", "Hinglish", "Ordinary",
     "Kal hamari database class lab number three mein hogi."),

    ("legitimate", "Hinglish", "Ordinary",
     "Maine project report ka first draft group mein upload kar diya hai."),

    ("legitimate", "Hinglish", "Ordinary",
     "Aaj shaam ko stationery shop se practical file le aana."),

    ("legitimate", "Hinglish", "Ordinary",
     "Weekend par hum college presentation ki practice karenge.")
]


def normalize_label(value):

    value = str(value).strip().lower()

    if value in ["scam", "spam", "high_risk", "medium_risk"]:
        return "scam"

    if value in ["legitimate", "ham", "low_risk", "safe"]:
        return "legitimate"

    raise ValueError(f"Unknown prediction: {value}")


def get_hybrid_prediction(message):

    payload = json.dumps({
        "message": message
    }).encode("utf-8")

    request = urllib.request.Request(
        API_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST"
    )

    with urllib.request.urlopen(request, timeout=20) as response:
        result = json.loads(response.read().decode("utf-8"))

    verdict = (
        result.get("verdict")
        or result.get("risk_level")
        or result.get("final_verdict")
        or result.get("prediction")
    )

    if verdict is None:
        raise ValueError(f"Unknown API response: {result}")

    return normalize_label(verdict)


def evaluate(name, actual, predicted, data):

    print("\n" + "=" * 60)
    print(name)
    print("=" * 60)

    print("Accuracy :", round(accuracy_score(actual, predicted), 4))
    print("Precision:", round(
        precision_score(actual, predicted, pos_label="scam", zero_division=0), 4
    ))
    print("Recall   :", round(
        recall_score(actual, predicted, pos_label="scam", zero_division=0), 4
    ))
    print("F1 Score :", round(
        f1_score(actual, predicted, pos_label="scam", zero_division=0), 4
    ))

    cm = confusion_matrix(actual, predicted, labels=LABELS)

    print("\nConfusion Matrix")
    print("Rows = Actual | Columns = Predicted")
    print("Label order:", LABELS)
    print(cm)

    fp = []
    fn = []

    for item, a, p in zip(data, actual, predicted):

        if a == "legitimate" and p == "scam":
            fp.append(item)

        elif a == "scam" and p == "legitimate":
            fn.append(item)

    print("\nFalse Positives:", len(fp))
    for item in fp:
        print("-", item[3])

    print("\nFalse Negatives:", len(fn))
    for item in fn:
        print("-", item[3])

    print("\nClassification Report:")
    print(classification_report(
        actual, predicted, labels=LABELS, zero_division=0
    ))


def main():

    print("SCAMSHIELD VERSION 5.1.0")
    print("INDEPENDENT SYNTHETIC EVALUATION")

    actual = [item[0] for item in TEST_DATA]

    print("\nTotal messages:", len(TEST_DATA))
    print("Scam:", actual.count("scam"))
    print("Legitimate:", actual.count("legitimate"))

    print("\nLoading existing model...")

    model = joblib.load(MODEL_PATH)

    ml_predictions = []
    hybrid_predictions = []

    print("\nTesting messages...")

    for i, item in enumerate(TEST_DATA, start=1):

        label, language, category, message = item

        ml_result = normalize_label(model.predict([message])[0])

        hybrid_result = get_hybrid_prediction(message)

        ml_predictions.append(ml_result)
        hybrid_predictions.append(hybrid_result)

        print(
            f"{i:02d}/40 | {language:9} | "
            f"Actual: {label:10} | "
            f"ML: {ml_result:10} | "
            f"Hybrid: {hybrid_result}"
        )

    evaluate("ML CLASSIFIER ONLY", actual, ml_predictions, TEST_DATA)

    evaluate(
        "HYBRID DETECTOR",
        actual,
        hybrid_predictions,
        TEST_DATA
    )

    print("\nSynthetic test performance only.")
    print("Existing model was not retrained or modified.")


if __name__ == "__main__":
    main()