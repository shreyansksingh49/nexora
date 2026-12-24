
import pandas as pd

# Load existing ScamShield dataset
existing_df = pd.read_csv("Data/message.csv")

# Load UCI SMS Spam Collection dataset
uci_df = pd.read_csv(
    "Data/SMSSpamCollection",
    sep="\t",
    header=None,
    names=["label", "text"],
    encoding="utf-8"
)

# Convert UCI labels
uci_df["label"] = uci_df["label"].map({
    "ham": "legitimate",
    "spam": "scam"
})

# Keep only required columns
uci_df = uci_df[["text", "label"]]

# Merge both datasets
df = pd.concat(
    [existing_df, uci_df],
    ignore_index=True
)

# Clean data
df = df.dropna(subset=["text", "label"])
df["text"] = df["text"].astype(str).str.strip()
df["label"] = df["label"].astype(str).str.strip().str.lower()

df = df[df["text"] != ""]
df = df[df["label"].isin(["scam", "legitimate"])]
df = df.drop_duplicates(subset=["text"])

# Save merged dataset
df.to_csv(
    "Data/cleaned_messages.csv",
    index=False,
    encoding="utf-8-sig"
)

print("Dataset merging completed!")
print("\nFinal dataset shape:", df.shape)
print("\nLabel distribution:")
print(df["label"].value_counts())
