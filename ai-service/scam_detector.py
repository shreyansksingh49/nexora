import re


CREDENTIAL = (
    r"(?:otp|one[- ]time password|upi\s+pin|password|"
    r"pin|cvv|verification\s+code|card\s+details)"
)

ACTION = (
    r"(?:share|send|provide|tell|disclose|give|enter|"
    r"bhejo|bhej\s+do|batao|bata\s+do|"
    r"bataiye|batayein|bata\s+den)"
)

FORWARD = re.compile(
    rf"\b(?P<action>{ACTION})\b"
    rf"(?:\s+[\w'-]+){{0,5}}\s+\b{CREDENTIAL}\b"
)

REVERSE = re.compile(
    rf"\b{CREDENTIAL}\b"
    rf"(?:\s+[\w'-]+){{0,5}}\s+\b(?P<action>{ACTION})\b"
)

NEG_BEFORE = re.compile(
    r"\b(?:never(?:\s+ever)?|do\s+not|don't|"
    r"not\s+to|mat|nahi|nahin)\s*$"
)

NEG_AFTER = re.compile(
    r"^\s+(?:mat|nahi|nahin)\b"
)


def detect_sensitive_request(text):
    text = text.casefold().replace("’", "'")

    clauses = re.split(
        r"[.!?;,:\n]+|\b(?:but|however|lekin)\b",
        text
    )

    for clause in clauses:
        for pattern in (FORWARD, REVERSE):
            for match in pattern.finditer(clause):
                before = clause[:match.start("action")]
                after = clause[match.end("action"):]

                if NEG_BEFORE.search(before):
                    continue

                if NEG_AFTER.search(after):
                    continue

                return True

    return False


def detect_scam(message: str) -> dict:

    text = message.casefold()
    indicators = []

    sensitive_request = detect_sensitive_request(text)

    if sensitive_request:
        indicators.append(
            "Request to share sensitive credentials"
        )

    rules = {
        "Urgency or pressure": [
            "immediately",
            "urgent",
            "act now",
            "limited time",
            "within 24 hours",
            "account will be blocked",
            "last warning",
            "turant",
            "bank account band hone wala hai",
        ],

        "Suspicious payment request": [
            "send money",
            "pay immediately",
            "transfer money",
            "processing fee",
            "pay registration fee",
            "registration fee",
            "joining fee",
            "clearance fee",
            "release fee",
            "pay a fee",
            "payment required",
            "paise bhejo",
            "pahle paise do",
            "fees jama karo",
            "paise transfer karo",
            "paise transfer kar do",
        ],

        "Suspicious job offer": [
            "work-from-home job",
            "work from home job",
            "guaranteed job",
            "earn daily income",
            "job registration",
            "online task",
            "joining fee",
            "registration fee",
        ],

        "Suspicious parcel request": [
            "parcel is held",
            "parcel held",
            "parcel clearance",
            "customs clearance fee",
            "pay to release your parcel",
            "uw pakket is verzonden",
            "volg uw zending",
            "votre colis est au centre",
            "suivre votre colis",
            "appuyez sur le lien",
        ],

        "Suspicious link pattern": [
            "bit.ly/",
            "tinyurl.com/",
            "verify-account",
            "login-verify",
            "claim-prize",
            "bpostsorteercentrum",
            "bpostibezorging",
            "bpost/bezorging",
            "bpost:sorteercentrum",
        ],

        "Prize or reward claim": [
            "you have won",
            "claim your prize",
            "claim your reward",
            "lucky winner",
        ],
    }

    for indicator, keywords in rules.items():
        if any(keyword in text for keyword in keywords):
            indicators.append(indicator)

    ip_url_pattern = (
        r"https?://(?:\d{1,3}\.){3}\d{1,3}(?:[:/]|$)"
    )

    if re.search(ip_url_pattern, text):
        indicators.append("Link uses an IP address")

    if sensitive_request or len(indicators) >= 2:
        verdict = "HIGH_RISK"

    elif len(indicators) == 1:
        verdict = "MEDIUM_RISK"

    else:
        verdict = "LOW_RISK"

    return {
        "verdict": verdict,
        "indicators": indicators,
        "sensitive_request": sensitive_request,
        "demo": True,
    }