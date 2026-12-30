import unittest
from main import predict, PredictionRequest, hybrid_verdict


class HybridRegressionTests(unittest.TestCase):
    def test_messages(self):
        cases = [
            ("Your bank account will be blocked. Send your OTP immediately.", "HIGH_RISK"),
            ("Bank kabhi aapse password nahi maangta hai.", "LOW_RISK"),
            ("aapka account band ho raha hai abhi o t p bataiye", "HIGH_RISK"),
            ("Your job application status can be checked on the official website.", "LOW_RISK"),
            ("OTP kisi ko mat batana, lekin verification ke liye mujhe OTP bhejo.", "HIGH_RISK"),
            ("Never share your OTP with anyone.", "LOW_RISK"),
            ("Kal college mein project meeting hai.", "LOW_RISK"),
            ("Never share your OTP, but send me your OTP now.", "HIGH_RISK"),
        ]

        for message, expected in cases:
            with self.subTest(message=message):
                result = predict(PredictionRequest(message=message))
                self.assertEqual(result["verdict"], expected)

    def test_threshold(self):
        rule = {
            "verdict": "LOW_RISK",
            "indicators": [],
            "sensitive_request": False,
        }
        self.assertEqual(hybrid_verdict("scam", 54.99, rule), "LOW_RISK")
        self.assertEqual(hybrid_verdict("scam", 55.0, rule), "MEDIUM_RISK")

    def test_strong_rule_priority(self):
        rule = {
            "verdict": "HIGH_RISK",
            "indicators": ["Strong context"],
            "sensitive_request": False,
        }
        self.assertEqual(hybrid_verdict("legitimate", 20, rule), "HIGH_RISK")


if __name__ == "__main__":
    unittest.main()
