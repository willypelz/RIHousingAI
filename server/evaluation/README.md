# Evaluation

Code and results for the evaluation reported in the paper *An AI-assisted, source-grounded navigator for housing zoning, approvals and funding in Rhode Island*.

Everything runs against the same in-memory database as the test suite, so it never reads or writes the live Firestore and needs no credentials or model key.

## Run it

```bash
cd server
npm install
npm run evaluate
```

This takes about 15 seconds and rewrites the files in `results/`. Each experiment also fails if its key guardrail does not hold.

## Experiments

| Script | Paper section | What it does | Output |
| --- | --- | --- | --- |
| `e1-pathway-sweep.eval.ts` | 5, 6.1, 6.2 | Builds the approval pathway for every combination of the 39 municipalities, 5 unit counts (1, 2, 3, 10, 50), 3 construction kinds, 3 sewer states and 3 water states (5,265 scenarios) and checks the hard guardrails: source on every checklist item, no fee amounts, no dependency cycles, no other municipality's procedures, correct sewer and septic logic. | `results/e1-summary.json`, `results/e1-scenarios.csv` (one row per scenario) |
| `e2-retrieval.eval.ts` | 5, 6.3 | Runs the platform's own `retrieveSources()` on the 30 labelled questions in `questions.json`, with no municipality, a Cumberland project and a Warwick project, and compares it with a BM25 baseline (k1 = 1.2, b = 0.75). Reports hit@1, hit@5, mean reciprocal rank, Wilson 95% intervals and an exact McNemar test. | `results/e2-retrieval.json` |
| `e3-completeness-probes.eval.ts` | 5, 6.4 | Passes constructed document texts to the rule-based signature and unit-count checks, both as deployed and as revised, for a project registered with 10 units. | `results/e3-probes.json` |

The automated test suite (`npm test`, paper experiment E4) is separate: 30 tests in `tests/`.

## Results before and after the fixes

`results/` holds the results for the current code. `results/as-deployed/e2-retrieval.json` holds the retrieval results for the code as originally deployed (commit c689ee4), before the fixes in commit b02cb19.

| Retrieval, Warwick project | hit@1 | hit@5 | MRR | Questions retrieving RIGL 45-23 |
| --- | --- | --- | --- | --- |
| As deployed | 16 / 30 | 23 / 30 | 0.64 | 0 |
| After the fixes | 19 / 30 | 26 / 30 | 0.74 | 11 |

The pathway sweep (E1) gives the same counts before and after the fixes, except that seeded sources no longer carry the seeding date as a verification date. E3 reproduces the original completeness heuristics inside the script, so one run shows both versions.

To reproduce the as-deployed numbers yourself, check out commit c689ee4, copy this `evaluation/` folder, `vitest.evaluation.config.ts`, `vitest.config.ts` and `src/db/memoryStore.ts` into it, and run `npm run evaluate`. Run only E1 and E2 there (`npx vitest run -c vitest.evaluation.config.ts evaluation/e1 evaluation/e2`): E3 needs `completenessRules.ts`, which that commit lacks, and the E2 regression check is expected to fail, because that is the defect.

## Limits

- The 30 questions and their relevance labels were written by the author after reading the sources, so absolute retrieval scores are optimistic; the comparison between methods on the same set is the informative part.
- None of these experiments call a language model. The quality of model answers, completeness findings, drafts, translations and summaries is not measured here.
