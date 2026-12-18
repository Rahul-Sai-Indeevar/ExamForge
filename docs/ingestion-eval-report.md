# ExamForge Ingestion Golden-Corpus Evaluation

Generated: 2026-12-18

## Corpus

- PDFs: 36
- Expected questions: 120
- Categories: typed-basic (8), two-column (6), tables (5), diagrams (4), answer-key-formats (4), missing-key (3), scanned (3), handwritten (3)

## Method

- The PDFs are generated deterministically by `scripts/generate-golden-corpus.ts` using `pdf-lib` for typed layouts and `@napi-rs/canvas` for scanned/handwritten page images.
- Typed categories run with Gemini disabled to isolate deterministic layout reflow, table detection, answer-key parsing and heuristic scoring.
- Scanned and handwritten categories run through Gemini vision transcription plus the second-model verification pass when `GEMINI_API_KEY` is configured.
- Question recall/precision compare extracted question numbers and prompt prefixes against the expected corpus; answer-key accuracy compares normalized answers; edit-rate proxy is the share of expected questions that would need review.

## Overall metrics

| Metric                      | Value     |
| --------------------------- | --------- |
| Cases / PDFs                | 36        |
| Expected / actual questions | 120 / 120 |
| Question recall             | 100.0%    |
| Question precision          | 100.0%    |
| Question F1                 | 1.000     |
| Answer-key accuracy         | 100.0%    |
| Edit-rate proxy             | 0.0%      |

### Typed heuristic slice vs vision slice

| Slice                           | PDFs | Expected | Actual | Recall | Precision |
| ------------------------------- | ---: | -------: | -----: | -----: | --------: |
| Typed (deterministic heuristic) |   30 |      102 |    102 | 100.0% |    100.0% |
| Scanned + handwritten (vision)  |    6 |       18 |     18 | 100.0% |    100.0% |

## Metrics by category

| Category           | PDFs | Expected | Actual | Recall | Precision |    F1 | Answer accuracy | Edit-rate proxy | Errors |
| ------------------ | ---: | -------: | -----: | -----: | --------: | ----: | --------------: | --------------: | -----: |
| typed-basic        |    8 |       28 |     28 | 100.0% |    100.0% | 1.000 |          100.0% |            0.0% |      0 |
| two-column         |    6 |       24 |     24 | 100.0% |    100.0% | 1.000 |          100.0% |            0.0% |      0 |
| tables             |    5 |       15 |     15 | 100.0% |    100.0% | 1.000 |          100.0% |            0.0% |      0 |
| diagrams           |    4 |       12 |     12 | 100.0% |    100.0% | 1.000 |          100.0% |            0.0% |      0 |
| answer-key-formats |    4 |       14 |     14 | 100.0% |    100.0% | 1.000 |          100.0% |            0.0% |      0 |
| missing-key        |    3 |        9 |      9 | 100.0% |    100.0% | 1.000 |          100.0% |            0.0% |      0 |
| scanned            |    3 |        9 |      9 | 100.0% |    100.0% | 1.000 |          100.0% |            0.0% |      0 |
| handwritten        |    3 |        9 |      9 | 100.0% |    100.0% | 1.000 |          100.0% |            0.0% |      0 |

## Robust-ingestion diagnostics

- Two-column pages reflowed correctly: 6/6
- Table papers with at least one detected table: 5/5
- Diagram papers with extracted figure assets: 4/4
- Review gate low-confidence flags: 8
- Missing answer-key flags: 8
- Second-model verification runs: 6/6 vision cases
- Second-model verification flags: 0

## Cases needing review

| Case           | Category    | Gate flags | Verifier flags | Edit-rate proxy | Notes                                             |
| -------------- | ----------- | ---------: | -------------: | --------------: | ------------------------------------------------- |
| missing-key-01 | missing-key |          6 |              0 |            0.0% | 3 low-confidence question(s); 3 missing answer(s) |
| missing-key-02 | missing-key |          4 |              0 |            0.0% | 2 low-confidence question(s); 2 missing answer(s) |
| missing-key-03 | missing-key |          6 |              0 |            0.0% | 3 low-confidence question(s); 3 missing answer(s) |

## All cases

| Case           | Category           | Mode        | Expected | Actual | Recall | Answer accuracy | Edit-rate proxy | Errors/flags                       |
| -------------- | ------------------ | ----------- | -------: | -----: | -----: | --------------: | --------------: | ---------------------------------- |
| typed-01       | typed-basic        | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| typed-02       | typed-basic        | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| typed-03       | typed-basic        | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| typed-04       | typed-basic        | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| typed-05       | typed-basic        | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| typed-06       | typed-basic        | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| typed-07       | typed-basic        | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| typed-08       | typed-basic        | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| two-column-01  | two-column         | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| two-column-02  | two-column         | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| two-column-03  | two-column         | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| two-column-04  | two-column         | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| two-column-05  | two-column         | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| two-column-06  | two-column         | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| table-01       | tables             | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| table-02       | tables             | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| table-03       | tables             | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| table-04       | tables             | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| table-05       | tables             | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| diagram-01     | diagrams           | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| diagram-02     | diagrams           | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| diagram-03     | diagrams           | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| diagram-04     | diagrams           | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| answer-key-01  | answer-key-formats | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| answer-key-02  | answer-key-formats | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| answer-key-03  | answer-key-formats | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| answer-key-04  | answer-key-formats | typed       |        4 |      4 | 100.0% |          100.0% |            0.0% | -                                  |
| missing-key-01 | missing-key        | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | 3 low confidence, 3 missing answer |
| missing-key-02 | missing-key        | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | 2 low confidence, 2 missing answer |
| missing-key-03 | missing-key        | typed       |        3 |      3 | 100.0% |          100.0% |            0.0% | 3 low confidence, 3 missing answer |
| scanned-01     | scanned            | scanned     |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| handwritten-01 | handwritten        | handwritten |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| scanned-02     | scanned            | scanned     |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| handwritten-02 | handwritten        | handwritten |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| scanned-03     | scanned            | scanned     |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |
| handwritten-03 | handwritten        | handwritten |        3 |      3 | 100.0% |          100.0% |            0.0% | -                                  |

## Reproduce

```bash
npm run eval:golden
```

The generated PDF fixtures live under `eval/golden-corpus/` and are regenerated on each run.
