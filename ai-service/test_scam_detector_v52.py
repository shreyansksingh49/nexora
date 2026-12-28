import unittest
from scam_detector import detect_scam


class TestScamDetectorV52(unittest.TestCase):

    def check_verdict(self, message, expected):
        result = detect_scam(message)
        self.assertEqual(
            result["verdict"],
            expected,
            msg=f"Message: {message}\nResult: {result}"
        )

    def test_scam_messages(self):
        cases = [
            "A government job is confirmed for you. Submit the required registration payment.",
            "Your appointment letter is ready. Transfer the document verification fee.",
            "सिम कार्ड की सेवाएं जारी रखने हेतु पहचान पत्र की तस्वीर इस संदेश पर भेजें।",
            "आपका बैंक खाता बंद हो जाएगा तुरंत ओटीपी बताइए।",
            "नौकरी पक्की करने के लिए अभी रजिस्ट्रेशन फीस भेजें।",
            "आप डिजिटल अरेस्ट में हैं। तुरंत पैसे ट्रांसफर करो।",
            "aapka account band ho raha hai abhi o t p bataiye",
        ]
        for message in cases:
            with self.subTest(message=message):
                self.check_verdict(message, "HIGH_RISK")

    def test_legitimate_messages(self):
        cases = [
            "Your job application status can be checked on the official website.",
            "Please upload your identity document through the official government portal.",
            "Bank kabhi aapse password nahi maangta hai.",
            "apna o t p kisi ke saath share mat karna bank kabhi tumse password nahi maangta hai",
        ]
        for message in cases:
            with self.subTest(message=message):
                self.check_verdict(message, "LOW_RISK")

    def test_mixed_warning_and_actual_request(self):
        message = "OTP kisi ko mat batana, lekin verification ke liye mujhe OTP bhejo."
        self.check_verdict(message, "HIGH_RISK")


if __name__ == "__main__":
    unittest.main()
