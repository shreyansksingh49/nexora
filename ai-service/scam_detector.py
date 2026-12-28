import re
import unicodedata


CREDENTIAL = (
    r"(?:otp|one[- ]time password|upi\s*pin|password|"
    r"pin|cvv|verification\s*code|card\s*details|"
    r"\u0913\s*\u091f\u0940\s*\u092a\u0940|"
    r"\u0913\u091f\u0940\u092a\u0940|"
    r"\u092a\u093e\u0938\u0935\u0930\u094d\u0921|"
    r"\u092a\u093f\u0928|\u0938\u0940\u0935\u0940\u0935\u0940)"
)

ACTION = (
    r"(?:share|send|provide|tell|disclose|give|enter|"
    r"bhejo|bhej\s*do|batao|bata\s*do|bataiye|batayein|"
    r"bata\s*den|"
    r"\u092c\u0924\u093e\u0913|\u092c\u0924\u093e\u0907\u090f|\u092c\u0924\u093e\u0907\u092f\u0947|"
    r"\u092c\u0924\u093e\u090f\u0902|\u092d\u0947\u091c\u094b|"
    r"\u092d\u0947\u091c\u093f\u090f|\u092d\u0947\u091c\u0947\u0902|"
    r"\u0926\u0947\u0902|\u0926\u0940\u091c\u093f\u090f)"
)

FORWARD = re.compile(
    rf"(?<![A-Za-z0-9_])(?P<action>{ACTION})(?![A-Za-z0-9_])"
    rf"[\s\w\u0900-\u097F'-]{{0,50}}?"
    rf"(?<![A-Za-z0-9_]){CREDENTIAL}(?![A-Za-z0-9_])",
    re.IGNORECASE
)

REVERSE = re.compile(
    rf"(?<![A-Za-z0-9_]){CREDENTIAL}(?![A-Za-z0-9_])"
    rf"[\s\w\u0900-\u097F'-]{{0,50}}?"
    rf"(?<![A-Za-z0-9_])(?P<action>{ACTION})(?![A-Za-z0-9_])",
    re.IGNORECASE
)

NEG_BEFORE = re.compile(
    r"(?:never(?:\s+ever)?|do\s+not|don't|not\s+to|"
    r"mat|nahi|nahin|\u0928\u0939\u0940\u0902|\u092e\u0924)\s*$",
    re.IGNORECASE
)

NEG_AFTER = re.compile(
    r"^\s*(?:mat|nahi|nahin|\u0928\u0939\u0940\u0902|\u092e\u0924)\b",
    re.IGNORECASE
)


def normalize_text(text):
    text = unicodedata.normalize("NFKC", str(text)).casefold()
    text = text.replace("\u2019", "'")

    for pattern, replacement in [
        (r"(?<!\w)o[\s.\-_]+t[\s.\-_]+p(?!\w)", " otp "),
        (r"(?<!\w)u[\s.\-_]+p[\s.\-_]+i(?!\w)", " upi "),
        (r"(?<!\w)p[\s.\-_]+i[\s.\-_]+n(?!\w)", " pin "),
        (r"(?<!\w)c[\s.\-_]+v[\s.\-_]+v(?!\w)", " cvv "),
    ]:
        text = re.sub(pattern, replacement, text)

    text = re.sub(
        r"\u0913\s*\u091f\u0940\s*\u092a\u0940",
        "\u0913\u091f\u0940\u092a\u0940",
        text
    )

    return text


def detect_sensitive_request(text):
    text = normalize_text(text)

    clauses = re.split(
        r"[.!?;,:\n]+|\b(?:but|however|lekin)\b|"
        r"\u0932\u0947\u0915\u093f\u0928|\u092a\u0930\u0902\u0924\u0941",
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
    text = normalize_text(message)
    indicators = []

    sensitive_request = detect_sensitive_request(text)

    if sensitive_request:
        indicators.append("Request to share sensitive credentials")

    # Account suspension and blocking threats.
    account_threat = bool(re.search(
        r"(?:account|bank account|"
        r"\u0916\u093e\u0924\u093e|\u092c\u0948\u0902\u0915\s*\u0916\u093e\u0924\u093e)"
        r".{0,60}(?:blocked|block|suspended|"
        r"\u092c\u0902\u0926|\u0928\u093f\u0932\u0902\u092c\u093f\u0924)"
        r"|(?:blocked|block|suspended|"
        r"\u092c\u0902\u0926|\u0928\u093f\u0932\u0902\u092c\u093f\u0924)"
        r".{0,60}(?:account|"
        r"\u0916\u093e\u0924\u093e)",
        text
    ))

    if account_threat:
        indicators.append("Urgency or pressure")

    # Job, recruitment and appointment fee fraud.
    job_context = bool(re.search(
        r"(?:job|\u0928\u094c\u0915\u0930\u0940|"
        r"\u0930\u094b\u091c\u0917\u093e\u0930|"
        r"\u092d\u0930\u094d\u0924\u0940|"
        r"\u091a\u092f\u0928|joining|work from home|"
        r"appointment letter|government job|"
        r"recruitment|selected for a job)",
        text
    ))

    fee_context = bool(re.search(
        r"(?:registration fee|joining fee|processing fee|"
        r"registration charge|document verification fee|"
        r"verification fee|appointment fee|"
        r"pay.{0,35}fee|send.{0,35}fee|"
        r"transfer.{0,35}fee|deposit.{0,35}fee|"
        r"registration payment|processing charge|"
        r"\u092b\u0940\u0938|\u0936\u0941\u0932\u094d\u0915|"
        r"\u0930\u091c\u093f\u0938\u094d\u091f\u094d\u0930\u0947\u0936\u0928\s*\u092b\u0940\u0938|"
        r"\u092a\u0902\u091c\u0940\u0915\u0930\u0923\s*\u0936\u0941\u0932\u094d\u0915|"
        r"\u092a\u0948\u0938\u0947\s*\u091c\u092e\u093e|"
        r"\u0930\u0941\u092a\u092f\u0947\s*\u091c\u092e\u093e|"
        r"\u0926\u0938\u094d\u0924\u093e\u0935\u0947\u091c\s*\u0938\u0924\u094d\u092f\u093e\u092a\u0928\s*\u0936\u0941\u0932\u094d\u0915)",
        text
    ))

    if job_context and fee_context:
        indicators.append("Suspicious job registration payment")

    # Digital arrest, police and authority impersonation.
    authority_context = bool(re.search(
        r"(?:digital arrest|"
        r"\u0921\u093f\u091c\u093f\u091f\u0932\s*\u0905\u0930\u0947\u0938\u094d\u091f|"
        r"\u0921\u093f\u091c\u093f\u091f\u0932\s*\u0917\u093f\u0930\u092b\u094d\u0924\u093e\u0930\u0940|"
        r"police|\u092a\u0941\u0932\u093f\u0938|cbi|crime branch|"
        r"\u0938\u0940\u092c\u0940\u0906\u0908|customs officer)",
        text
    ))

    threat_context = bool(re.search(
        r"(?:arrest|\u0905\u0930\u0947\u0938\u094d\u091f|legal action|case|"
        r"\u0917\u093f\u0930\u092b\u094d\u0924\u093e\u0930|"
        r"\u092e\u0941\u0915\u0926\u092e\u093e|"
        r"\u0915\u093e\u0928\u0942\u0928\u0940\s*\u0915\u093e\u0930\u094d\u0930\u0935\u093e\u0908|"
        r"\u091c\u0947\u0932)",
        text
    ))

    transfer_context = bool(re.search(
        r"(?:transfer|send money|pay|payment|money|"
        r"\u092a\u0948\u0938\u0947|\u0930\u0941\u092a\u092f\u0947|"
        r"\u0927\u0928\u0930\u093e\u0936\u093f|\u092d\u0941\u0917\u0924\u093e\u0928|"
        r"\u091f\u094d\u0930\u093e\u0902\u0938\u092b\u0930|"
        r"\u091c\u092e\u093e\s*\u0915\u0930\u094b|"
        r"\u092d\u0947\u091c\u094b|\u092d\u0947\u091c\u0947\u0902)",
        text
    ))

    if authority_context and transfer_context and (
        threat_context or re.search(r"officer|\u0905\u0927\u093f\u0915\u093e\u0930\u0940", text)
    ):
        indicators.append("Possible authority impersonation and payment coercion")

    # SIM suspension threat combined with identity-document demand.
    sim_context = bool(re.search(
        r"(?:sim card|sim services|mobile services|"
        r"\u0938\u093f\u092e\s*\u0915\u093e\u0930\u094d\u0921|"
        r"\u0938\u093f\u092e\s*\u0938\u0947\u0935\u093e\u090f\u0902)",
        text
    ))

    service_threat = bool(re.search(
        r"(?:will be stopped|will be suspended|will be disconnected|"
        r"services? (?:will|may) (?:stop|be suspended)|"
        r"continue your service|"
        r"\u0938\u0947\u0935\u093e\u090f\u0902?\s*\u092c\u0902\u0926|"
        r"\u0938\u0947\u0935\u093e(?:\u090f\u0902)?\s*\u091c\u093e\u0930\u0940\s*\u0930\u0916\u0928\u0947|"
        r"\u092c\u0902\u0926\s*\u0939\u094b\s*\u091c\u093e\u090f\u0917\u0940)",
        text
    ))

    identity_document = bool(re.search(
        r"(?:identity document|identity proof|identity card|"
        r"identity verification|id proof|id card|"
        r"document photo|photo of your (?:id|identity)|"
        r"upload.{0,30}(?:identity|document)|"
        r"send.{0,30}(?:identity|document|photo)|"
        r"\u092a\u0939\u091a\u093e\u0928\s*\u092a\u0924\u094d\u0930|"
        r"\u0906\u0927\u093e\u0930|"
        r"\u0926\u0938\u094d\u0924\u093e\u0935\u0947\u091c|"
        r"\u0924\u0938\u094d\u0935\u0940\u0930|\u092b\u094b\u091f\u094b)",
        text
    ))

    document_send_action = bool(re.search(
        r"(?:send|share|submit|upload|provide|bhejo|bhej do|"
        r"\u092d\u0947\u091c\u094b|\u092d\u0947\u091c\u093f\u090f|"
        r"\u092d\u0947\u091c\u0947\u0902|\u092d\u0947\u091c\u0928\u093e|"
        r"\u092d\u0947\u091c\s*\u0926\u0947\u0902)",
        text
    ))

    if sim_context and service_threat and identity_document and document_send_action:
        indicators.append("SIM service threat with identity document request")

    rules = {
        "Urgency or pressure": [
            "immediately", "urgent", "act now", "limited time",
            "within 24 hours", "account will be blocked",
            "last warning", "turant",
            "\u0924\u0941\u0930\u0902\u0924 \u0915\u093e\u0930\u094d\u0930\u0935\u093e\u0908",
            "\u0905\u092d\u0940 \u0924\u0941\u0930\u0902\u0924",
        ],

        "Suspicious payment request": [
            "send money", "pay immediately", "transfer money",
            "processing fee", "pay registration fee",
            "registration fee", "joining fee", "clearance fee",
            "release fee", "pay a fee", "payment required",
            "paise bhejo", "pahle paise do", "fees jama karo",
            "paise transfer karo", "paise transfer kar do",
            "\u092a\u0948\u0938\u0947 \u091f\u094d\u0930\u093e\u0902\u0938\u092b\u0930 \u0915\u0930\u094b",
            "\u0930\u091c\u093f\u0938\u094d\u091f\u094d\u0930\u0947\u0936\u0928 \u092b\u0940\u0938",
        ],

        "Suspicious job offer": [
            "work-from-home job", "work from home job",
            "guaranteed job", "earn daily income",
            "job registration", "online task",
        ],

        "Suspicious parcel request": [
            "parcel is held", "parcel held", "parcel clearance",
            "customs clearance fee", "pay to release your parcel",
            "uw pakket is verzonden", "volg uw zending",
            "votre colis est au centre", "suivre votre colis",
            "appuyez sur le lien",
        ],

        "Suspicious link pattern": [
            "bit.ly/", "tinyurl.com/", "verify-account",
            "login-verify", "claim-prize",
            "bpostsorteercentrum", "bpostibezorging",
            "bpost/bezorging", "bpost:sorteercentrum",
        ],

        "Prize or reward claim": [
            "you have won", "claim your prize",
            "claim your reward", "lucky winner",
        ],
    }

    for indicator, keywords in rules.items():
        if any(keyword in text for keyword in keywords):
            if indicator not in indicators:
                indicators.append(indicator)

    ip_url_pattern = r"https?://(?:\d{1,3}\.){3}\d{1,3}(?:[:/]|$)"

    if re.search(ip_url_pattern, text):
        indicators.append("Link uses an IP address")

    strong_context = (
        (job_context and fee_context)
        or (
            authority_context
            and transfer_context
            and (
                threat_context
                or bool(re.search(r"officer|\u0905\u0927\u093f\u0915\u093e\u0930\u0940", text))
            )
        )
        or (
            sim_context
            and service_threat
            and identity_document
            and document_send_action
        )
    )

    if sensitive_request or strong_context or len(indicators) >= 2:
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
