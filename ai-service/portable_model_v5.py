import json
import math
import re

from collections import Counter
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent


class PortableModel:

    def __init__(self, artifact):
        self.classes_ = artifact["classes"]
        self.features = artifact["features"]
        self.ngram_range = artifact["ngram_range"]
        self.intercept = artifact["intercept"]

    @classmethod
    def load(cls, path):
        with open(path, encoding="utf-8") as file:
            return cls(json.load(file))

    def decision(self, text):

        text = re.sub(r"\s\s+", " ", text.lower())

        counts = Counter()

        min_n, max_n = self.ngram_range

        for n in range(min_n, min(max_n, len(text)) + 1):
            counts.update(
                text[i:i + n]
                for i in range(len(text) - n + 1)
            )

        weighted = []

        for term, count in counts.items():

            if term in self.features:
                idf, coefficient = self.features[term]

                weighted.append(
                    (count * idf, coefficient)
                )

        norm = math.sqrt(
            math.fsum(
                weight * weight
                for weight, _ in weighted
            )
        )

        score = self.intercept

        if norm:
            score += math.fsum(
                weight * coefficient
                for weight, coefficient in weighted
            ) / norm

        return score

    def predict_proba(self, messages):

        results = []

        for message in messages:

            score = self.decision(message)

            if score >= 0:
                probability = 1 / (1 + math.exp(-score))
            else:
                exp_score = math.exp(score)
                probability = exp_score / (1 + exp_score)

            results.append([
                1 - probability,
                probability
            ])

        return results

    def predict(self, messages):

        return [
            self.classes_[int(self.decision(message) > 0)]
            for message in messages
        ]


def export_model():

    import joblib

    original = joblib.load(
        BASE_DIR / "scamshield_model_hindi_v5_group.pkl"
    )

    vectorizer = original.named_steps["tfidf"]
    classifier = original.named_steps["classifier"]

    expected_settings = {
        "analyzer": "char",
        "lowercase": True,
        "strip_accents": None,
        "preprocessor": None,
        "binary": False,
        "norm": "l2",
        "use_idf": True,
        "sublinear_tf": False,
    }

    parameters = vectorizer.get_params()

    for key, value in expected_settings.items():

        if parameters[key] != value:
            raise RuntimeError(
                f"Unsupported model setting: {key}"
            )

    if (
        len(classifier.classes_) != 2
        or classifier.coef_.shape[0] != 1
    ):
        raise RuntimeError(
            "Expected binary Logistic Regression model"
        )

    features = {}

    for term, index in vectorizer.vocabulary_.items():

        features[term] = [
            float(vectorizer.idf_[index]),
            float(classifier.coef_[0][index])
        ]

    artifact = {
        "classes": classifier.classes_.tolist(),
        "ngram_range": list(vectorizer.ngram_range),
        "intercept": float(classifier.intercept_[0]),
        "features": features,
    }

    portable = PortableModel(artifact)

    test_messages = [
        "Your bank account will be blocked. Update KYC immediately.",
        "Tomorrow our college classes will start at 9 AM.",
        "Apna OTP kisi ke saath share mat karna.",
        "Never share your OTP with anyone.",
        "Verification ke liye apna OTP bhejo.",
        "FREE REWARD",
        "OTP   safety advice",
        "किसी को अपना ओटीपी मत बताना",
        "",
    ]

    for message in test_messages:

        original_prediction = str(
            original.predict([message])[0]
        )

        portable_prediction = portable.predict(
            [message]
        )[0]

        original_scores = original.predict_proba(
            [message]
        )[0]

        portable_scores = portable.predict_proba(
            [message]
        )[0]

        difference = max(
            abs(float(a) - b)
            for a, b in zip(
                original_scores,
                portable_scores
            )
        )

        if (
            original_prediction != portable_prediction
            or difference > 1e-8
        ):
            raise RuntimeError(
                f"Model verification failed: {message}"
            )

        print("PASS:", message)

    output_path = BASE_DIR / "scamshield_model_hindi_v5.json"

    with open(output_path, "w", encoding="utf-8") as file:

        json.dump(
            artifact,
            file,
            ensure_ascii=False,
            allow_nan=False,
            separators=(",", ":")
        )

    print("\nAll verification tests passed!")
    print("Portable model exported successfully!")


if __name__ == "__main__":
    export_model()