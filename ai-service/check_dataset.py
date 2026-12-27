
import pandas as pd

df = pd.read_csv("Data/cleaned_messages.csv")

print("Total messages:", len(df))
print("\nLabel distribution:")
print(df["label"].value_counts())

categories = {
    "Job fees": r"job|registration fee|interview fee|training fee|नौकरी|रजिस्ट्रेशन फीस",
    "Parcel fees": r"parcel|delivery|clearance|customs|कूरियर|पार्सल",
    "Task fees": r"online task|work from home|daily earnings|task fee|ऑनलाइन टास्क"
}

for name, pattern in categories.items():
    matches = df[df["text"].astype(str).str.contains(
        pattern, case=False, regex=True, na=False
    )]
    print(f"\n{name}: {len(matches)} matching messages")
    print(matches[["text", "label"]].head(5).to_string(index=False))
