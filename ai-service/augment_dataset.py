
import pandas as pd

FILE = "Data/cleaned_messages.csv"

new_data = [
    # Suspicious job payment messages
    ("A work-from-home job is guaranteed. Pay a registration fee before joining.", "scam"),
    ("Naukri pakki karne ke liye pehle registration fee jama karein.", "scam"),
    ("Job mil jayegi, bas interview se pehle processing fee bhej do.", "scam"),
    ("Congratulations! You are selected. Pay a document fee to confirm your job.", "scam"),
    ("Pay a joining fee to activate your work from home job.", "scam"),
    ("Your job offer will expire unless you pay the placement fee today.", "scam"),

    # Suspicious parcel payment messages
    ("Your parcel is held. Pay an extra clearance fee to release it.", "scam"),
    ("Aapka parcel rok diya gaya hai. Use chhudane ke liye extra payment karein.", "scam"),
    ("Parcel deliver karwana hai toh abhi clearance payment karo.", "scam"),
    ("Your delivery is pending. Send payment to release your parcel.", "scam"),

    # Suspicious online task messages
    ("Earn daily income from online tasks. Pay a joining fee first.", "scam"),
    ("Online task shuru karne ke liye pehle training fees jama karein.", "scam"),
    ("Work from home task start karne ke liye training fee bhejo.", "scam"),
    ("You are selected for an online task role. Pay a fee to activate it.", "scam"),

    # Legitimate job messages
    ("Your job interview is scheduled for Monday. No payment is required.", "legitimate"),
    ("Kal naukri ke liye interview subah 10 baje scheduled hai.", "legitimate"),
    ("Job application received. Our HR team will contact you.", "legitimate"),
    ("Your training session starts tomorrow. Please check your email.", "legitimate"),
    ("Thank you for attending the interview. We will share the result by email.", "legitimate"),
    ("Your resume has been shortlisted. Please attend the interview next week.", "legitimate"),
    ("The company has shared the job description and interview schedule.", "legitimate"),
    ("HR will contact you regarding the next stage of recruitment.", "legitimate"),
    ("Aapka job application receive ho gaya hai. HR team aapse contact karegi.", "legitimate"),
    ("Interview ke liye Monday ko office aana hai. Please bring your resume.", "legitimate"),
    ("There is no application fee for this job. Apply through the official careers page.", "legitimate"),

    # Legitimate parcel messages
    ("Your parcel has been shipped. Track it using the official app.", "legitimate"),
    ("Aapka parcel bhej diya gaya hai. Official app par status dekhein.", "legitimate"),
    ("Your delivery is scheduled for tomorrow.", "legitimate"),
    ("Parcel received at the local delivery centre.", "legitimate"),

    # Legitimate online task messages
    ("Complete the assigned online task and submit it by Friday.", "legitimate"),
    ("Aaj online training session dopahar 2 baje shuru hoga.", "legitimate"),
    ("Your project task has been assigned on the college portal.", "legitimate"),
    ("The online training material is available on the official website.", "legitimate"),
    
          # Legitimate scam-awareness and safety advice
    ("A genuine employer should explain the role and selection process. Be cautious of unexpected payment demands.", "legitimate"),
    ("Never pay an unknown person who promises a guaranteed job.", "legitimate"),
    ("Be careful of job scams that ask for registration fees.", "legitimate"),
    ("Do not trust messages promising free rewards in exchange for payment.", "legitimate"),
    ("Never share your OTP or banking password with anyone.", "legitimate"),
    ("Stay alert and report suspicious payment requests.", "legitimate"),
    ("A parcel delivery message should be verified through the official courier website.", "legitimate"),
    ("Learn to identify fake job offers before applying.", "legitimate"),
    ("Scammers may use urgency to pressure people into sending money.", "legitimate"),
    ("Do not click suspicious links claiming that you have won a prize.", "legitimate"),
]

df = pd.read_csv(FILE, encoding="utf-8-sig")

df["text"] = df["text"].astype(str).str.strip()
df["label"] = df["label"].astype(str).str.strip().str.lower()

existing = set(df["text"].str.casefold())

rows_to_add = [
    {"text": message, "label": label}
    for message, label in new_data
    if message.casefold() not in existing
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
