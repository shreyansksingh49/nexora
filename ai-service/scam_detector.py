import re


def detect_scam(message: str) -> dict:
    """
    Rule-based scam detection prototype.
    This is a demo, not a trained machine-learning model.
    """

    text = message.lower()
    indicators = []

    rules = {
        "Urgency or pressure": [
            "immediately",
            "urgent",
            "act now",
            "limited time",
            "within 24 hours",
            "account will be blocked",
            "last warning",
        ],
        "Sensitive information request": [
            "share your otp",
            "send otp",
            "enter your otp",
            "share your pin",
            "share your password",
            "card details",
            "cvv",
        ],
        "Suspicious payment request": [
            "send money",
            "pay immediately",
            "transfer money",
            "processing fee",
            "claim your reward",
            "pay registration fee",
        ],
        "Suspicious link": [
            "bit.ly/",
            "tinyurl.com/",
            "verify-account",
            "login-verify",
            "claim-prize",
        ],
        "Prize or reward claim": [
            "you have won",
            "congratulations",
            "claim your prize",
            "free gift",
            "lucky winner",
        ],
    }

    for indicator, keywords in rules.items():
        if any(keyword in text for keyword in keywords):
            indicators.append(indicator)

    # Detect URLs containing an IP address instead of a domain name.
    ip_url_pattern = r"https?://(?:\d{1,3}\.){3}\d{1,3}(?:[:/]|$)"

    if re.search(ip_url_pattern, text):
        indicators.append("Link uses an IP address")

    # Assign a prototype verdict based on detected indicators.
    if len(indicators) >= 2:
        verdict = "HIGH_RISK"
        explanation = (
            "Multiple suspicious indicators were detected. "
            "Verify the message through an official channel."
        )
    elif len(indicators) == 1:
        verdict = "MEDIUM_RISK"
        explanation = (
            "A suspicious indicator was detected. "
            "Check the message carefully before taking action."
        )
    else:
        verdict = "LOW_RISK"
        explanation = (
            "No known warning patterns were detected. "
            "This does not guarantee that the message is safe."
        )

    return {
        "verdict": verdict,
        "indicators": indicators,
        "explanation": explanation,
        "demo": True,
    }


if __name__ == "__main__":
    sample_message = (
        "URGENT! Your account will be blocked. "
        "Share your OTP immediately."
    )

    result = detect_scam(sample_message)

    print("Input:", sample_message)
    print("Result:", result)