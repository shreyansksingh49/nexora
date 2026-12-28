# ScamShield AI — Final Model Evaluation Report

Date: 28 December 2026

## 1. Objective

Compare three ScamShield ML models (V1, V2 and V3) using an independent controlled synthetic benchmark.

## 2. Benchmark Dataset

File: Data/independent_benchmark_v2_clean.csv

- Total messages: 90
- English: 30
- Hindi: 30
- Hinglish: 30
- Scam: 45
- Legitimate: 45
- Each language: 15 scam and 15 legitimate

### Integrity Validation

- Missing values: 0
- Duplicate messages: 0
- Exact training overlap: 0
- Near-duplicates with similarity >= 0.80: 0
- Hindi Devanagari characters: 1542
- Hindi question marks: 0

## 3. Model Comparison

| Metric | V1 | V2 | V3 |
|---|---:|---:|---:|
| Accuracy | 86.67% | 86.67% | 87.78% |
| Precision | 86.67% | 92.31% | 88.64% |
| Recall | 86.67% | 80.00% | 86.67% |
| F1 Score | 86.67% | 85.71% | 87.64% |
| Total Errors | 12 | 12 | 11 |

## 4. Confusion Matrices

Rows: Actual [Legitimate, Scam]
Columns: Predicted [Legitimate, Scam]

### V1
[[39, 6],
 [6, 39]]

TN=39, FP=6, FN=6, TP=39

### V2
[[42, 3],
 [9, 36]]

TN=42, FP=3, FN=9, TP=36

### V3
[[40, 5],
 [6, 39]]

TN=40, FP=5, FN=6, TP=39

## 5. Language-wise Accuracy

| Language | V1 | V2 | V3 |
|---|---:|---:|---:|
| English | 86.67% | 83.33% | 86.67% |
| Hindi | 83.33% | 90.00% | 93.33% |
| Hinglish | 90.00% | 86.67% | 83.33% |

## 6. Error Analysis

### Common False Negatives
Some job-related scam messages were classified as legitimate.

Observed patterns:
- Registration fee requests
- Processing fee requests
- Security deposit requests
- Training charge requests
- Document verification fee requests

### Common False Positives
Some legitimate safety messages were classified as scams.

Observed patterns:
- Advice to contact an official bank branch
- Advice to use an official banking application
- Legitimate account-related guidance

### Language-specific observations
- V3 achieved the highest Hindi accuracy at 93.33%.
- V1 achieved the highest Hinglish accuracy at 90%.
- Hinglish remains an improvement area for V3.

## 7. V3 Confidence Analysis

Total V3 errors: 11.

The model's confidence in its incorrect predictions ranged approximately from 51.78% to 66.17%.

Some errors had relatively high confidence, showing that probability scores alone cannot guarantee correct classification.

## 8. Final Model Recommendation

V3 is the provisional best overall candidate based on this benchmark:

- Highest accuracy: 87.78%
- Highest F1 score: 87.64%
- Highest Hindi accuracy: 93.33%
- Lowest total errors: 11

However, V2 has the highest precision at 92.31%, while V1 has the highest Hinglish accuracy at 90%.

No model should be considered production-ready solely on these results.

## 9. Limitations

- The benchmark contains synthetic, assistant-authored examples.
- Only 90 messages were evaluated.
- Results do not establish real-world detection performance.
- More independently sourced and representative data is required.
- Confidence scores are not guarantees of correctness.

## 10. Future Improvements

1. Improve job-related scam detection.
2. Reduce false positives on legitimate banking guidance.
3. Improve Hinglish classification.
4. Collect more independently sourced evaluation data.
5. Perform further testing before production model selection.

## Conclusion

V3 is the provisional best overall model on the current controlled synthetic benchmark. Further independent testing is necessary before production deployment.
