
import pandas as pd

FILE = "Data/cleaned_messages.csv"

new_data = [
    # Job fee scams
    ("A work-from-home job is guaranteed. Pay a registration fee before joining.", "scam"),
    ("नौकरी पक्की करने के लिए पहले रजिस्ट्रेशन फीस जमा करें।", "scam"),
    ("Job mil jayegi, bas interview se pehle processing fee bhej do.", "scam"),
    ("Congratulations! You are selected. Pay a document fee to confirm your job.", "scam"),

    # Parcel fee scams
    ("Your parcel is held. Pay an extra clearance fee to release it.", "scam"),
    ("आपका पार्सल रोक दिया गया है। उसे छुड़ाने के लिए अतिरिक्त शुल्क भेजें।", "scam"),
    ("Parcel deliver karwana hai toh abhi clearance payment karo.", "scam"),
    ("Your delivery is pending. Send payment to release your parcel.", "scam"),

    # Online task scams
    ("Earn daily income from online tasks. Pay a joining fee first.", "scam"),
    ("ऑनलाइन टास्क शुरू करने के लिए पहले ट्रेनिंग फीस जमा करें।", "scam"),
    ("Work from home task start karne ke liye training fee bhejo.", "scam"),
    ("You are selected for an online task role. Pay a fee to activate it.", "scam"),

    # Legitimate job messages
    ("Your job interview is scheduled for Monday. No payment is required.", "legitimate"),
    ("कल नौकरी के लिए इंटरव्यू सुबह 10 बजे निर्धारित है।", "legitimate"),
    ("Job application received. Our HR team will contact you.", "legitimate"),
    ("Your training session starts tomorrow. Please check your email.", "legitimate"),

    # Legitimate parcel messages
    ("Your parcel has been shipped. Track it using the official app.", "legitimate"),
    ("आपका पार्सल भेज दिया गया है। आधिकारिक ऐप पर स्थिति देखें।", "legitimate"),
    ("Your delivery is scheduled for tomorrow.", "legitimate"),
    ("Parcel received at the local delivery centre.", "legitimate"),

    # Legitimate online task messages
    ("Complete the assigned online task and submit it by Friday.", "legitimate"),
    ("आज ऑनलाइन ट्रेनिंग सेशन दोपहर 2 बजे शुरू होगा।", "legitimate"),
    ("Your project task has been assigned on the college portal.", "legitimate"),
    ("The online training material is available on the official website.", "legitimate"),
]

df = pd.read_csv(FILE)

df["text"] = df["text"].astype(str).str.strip()
df["label"] = df["label"].astype(str).str.strip().str.lower()

existing = set(df["text"].str.casefold())

rows_to_add = [
    {"text": text, "label": label}
    for text, label in new_data
    if text.casefold() not in existing
]

updated = pd.concat(
    [df, pd.DataFrame(rows_to_add)],
    ignore_index=True
)

updated.to_csv(FILE, index=False, encoding="utf-8-sig")

print("Dataset augmentation completed!")
print("Previous rows:", len(df))
print("New rows added:", len(rows_to_add))
print("Updated total:", len(updated))
print("\nUpdated label distribution:")
print(updated["label"].value_counts())
