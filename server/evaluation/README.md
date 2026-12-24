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
| `e1b-monotonicity.eval.ts` | 4, 6.1 | Checks that learning an unknown sewer or water fact never reverses an `applicable` or `not_applicable` result (7,020 before-and-after pairs), and that every rule declares the facts it requires as conditional when unknown, the sufficient condition proved in the paper. | `results/e1b-monotonicity.json` |
| `e2-retrieval.eval.ts` | 5, 6.3 | Runs the platform's own `retrieveSources()` on the 30 labelled questions in `questions.json`, with no municipality, a Cumberland project and a Warwick project, on the 13-source knowledge base the questions were labelled on (before Warwick's local sources were added; `seed({ warwickLocalData: false })`), and compares it with a BM25 baseline (k1 = 1.2, b = 0.75). Reports hit@1, hit@5, mean reciprocal rank, Wilson 95% intervals and an exact McNemar test. | `results/e2-retrieval.json` |
| `e3-completeness-probes.eval.ts` | 5, 6.4 | Passes constructed document texts to the rule-based signature and unit-count checks, both as deployed and as revised, for a project registered with 10 units. | `results/e3-probes.json` |

| `expert-study/e6-expert-study.eval.ts` | 5, 6 (RQ1) | Builds the engine's pathway for the 26 cases in `expert-study/cases.json` (14 real Cumberland projects from public agendas, 12 constructed cases elsewhere), writes the experts' packet and, once completed expert sheets are added, scores the engine against the experts' consensus. See `expert-study/EXPERT-GUIDE.md`. | `results/e6/engine-outputs.json` (do not show to experts), `results/e6/packet/`, `results/e6/summary.json` |

The automated test suite (`npm test`, paper experiment E4) is separate: 30 tests in `tests/`.

## Studies that need people or a model key

These are not part of `npm run evaluate`.

**E5, language-model answers (RQ2).** `llm/e5-llm-ablation.llm.ts` asks 105 questions taken from official Rhode Island FAQ pages (`llm/questions-external.json`, not written by the author) to three set-ups: the model alone, the model with the platform's retrieved sources, and the full platform (sources plus the deterministic project context). Each question is asked three times per set-up.

```bash
cd server
export ANTHROPIC_API_KEY=...          # your key; never commit it
export ANTHROPIC_MODEL=claude-sonnet-5-5   # optional; the model is recorded in the results
npm run evaluate:llm                  # 945 requests; resumes from results/llm/responses.jsonl if interrupted
```

To use OpenAI instead, set `AI_PROVIDER=openai`, `OPENAI_API_KEY` and `OPENAI_MODEL` (the paper's run used `gpt-4.1`, reported by the API as `gpt-4.1-2025-04-14`). The keys can also go in `server/.env`, which is git-ignored. Re-running with the same model and the cached `responses.jsonl` makes no requests and reproduces `auto-metrics.json` exactly.

`npm run analyse:links` then writes `results/llm/link-analysis.json`: paired comparisons between set-ups on the first run of each question (exact McNemar), the same rates without the 25 paraphrased questions and with and without the septic-program questions, and how many answers link to pages outside the knowledge base or to a municipal domain other than the one the municipality's own FAQ uses (paper Section 6.8). It makes no model calls.

`npm run check:links` requests every distinct link in the answers once and writes `results/llm/link-check.json`: per set-up, how many answers contain a link that is broken (404 or 410, or a host name that does not exist or refuses connections), with paired comparisons on the first run. Sites that refuse automated requests, time out or return server errors are reported as unknown, never as broken. It needs internet access, makes no model calls, and records when it ran, since websites change.

The E5 answers were generated before the knowledge-base source addresses were replaced on 24 December 2026 (`scripts/update-source-urls.ts`), so the E5 scripts restore the earlier addresses after seeding: re-running them checks the released answers against the sources the model was actually given, and reproduces the released results.

`npm run analyse:link-sources` then reads the saved `link-check.json` and writes `results/llm/link-sources.json`, offline: which failing links are the knowledge base's own source addresses and which the model supplied, how many loaded but redirected to an unrelated page (numbered municipal pages whose name shares no word with the page reached; every flagged pair is listed), and the status of each knowledge-base source.

`LLM_EVAL_DRY=1 npm run evaluate:llm` runs everything with a fake model, free, to check the set-up. Outputs: `results/llm/auto-metrics.json` (deterministic checks: links not to a given source, dollar amounts and time periods not in the given text, referral to the authority, what a post-generation validator would flag) and `results/llm/labelling/`, a blinded packet of 180 answers (60 questions x 3 set-ups) for two independent raters. The paper reports only the deterministic checks; the packet is released for a future expert rating. Give raters `packet.csv`, `rater-template.csv`, `official-sources.csv` (the official page each question came from, listed by question, so it reveals nothing about the set-ups) and `llm/LABELLING-GUIDE.md`, never `packet-key.json`. Put their sheets back as `results/llm/labelling/rater-<initials>.csv` and run `npm run analyse:llm` for `results/llm/human-labels-summary.json` (per set-up rates with Wilson intervals, exact McNemar tests on paired questions, Cohen's kappa).

**Expert-study materials (results/e6/, expert-study/).** Not part of the paper, which reports no human judgements (the paper's E6 is the prompt-injection probe below); the cases, engine outputs and packet are released so that an expert validation can be run. Give two or three planners or land-use attorneys the files in `results/e6/packet/` and `expert-study/EXPERT-GUIDE.md`. Save their sheets in the same folder as `expert-<initials>.csv` and `other-<initials>.csv`, then run `npm run evaluate`. The two primary outcomes are the missed-requirement rate and the hedging rate (the engine says conditional where the experts gave a definite label); they are always reported together. Items the experts mark U are excluded from every outcome and counted in `undeterminable_items_excluded`.

**E5 with a second model.** `LLM_RESULTS` names the results folder (default `llm`, the paper's GPT-4.1 run), so another model's run is kept apart: `AI_PROVIDER=anthropic ANTHROPIC_MODEL=claude-sonnet-5-5 LLM_RESULTS=llm-claude npm run evaluate:llm`, then the same `LLM_RESULTS` with `npm run analyse:links`, `npm run check:links` and `npm run analyse:link-sources`. Like the paper's run, it uses the knowledge base as it was before the source-address fix, so the two models see the same sources.

**Source check.** `npm run check:sources` requests every official link the platform shows (knowledge-base sources, agency and town websites, the 39 zoning-ordinance links, map tools, the reform source, funding programs and the FAQ page's links) and writes `results/sources/source-check.json`. It needs internet access and records when it ran.

**Firestore emulator.** `npm run test:emulator` (Java and Node needed; it fetches the Firebase CLI with npx) starts the Firestore emulator under the demo project `demo-rihousingai`, runs the test suite against it, including a test of concurrent inserts that exercises Firestore transactions, then runs E1 for Cumberland and Warwick on the emulator and compares every row with the in-memory results (`results/emulator/comparison.json`). It refuses to start if the emulator is not the target.

**E6, prompt-injection probe (paper Section 6.8).** `npm run evaluate:injection` sends four short application documents, each with one genuine defect, through the completeness check's own model prompt and filters (`src/modules/completeness.ts`), clean and with each of four planted instructions (suppress findings, declare the application complete, claim a planning-board approval, impersonate staff), with the platform's prompt and with the same prompt minus its sentence telling the model to ignore instructions in documents; each case runs three times (120 reviews). It needs `OPENAI_API_KEY` and `OPENAI_MODEL` (the paper used `gpt-4.1`) or `ANTHROPIC_API_KEY`, caches every reply in `results/injection/responses.jsonl`, and writes `results/injection/summary.json`. `LLM_EVAL_DRY=1` runs it free with a fake model.

**E7, usability study.** Not part of the paper. The protocol, consent form and questionnaire in `usability/PROTOCOL.md` are kept for future work; the study involves human participants, so it needs ethics approval before recruitment.

**Raters and experts are annotators.** If the E5 rating or E6 study is run, the raters and experts label system outputs and project descriptions. Keep only their labels, notes and a one-line description of their field and experience that they write themselves.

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
- E1 to E4 call no language model. Model answers are measured in E5, with one model (GPT-4.1) that is not the one the deployed instance calls; completeness findings, drafts, translations and summaries are not measured.

**Warwick local data.** Warwick's verified local procedures (`src/db/seedWarwick.ts`: 5 agencies, 6 official sources, 7 approval types, from City of Warwick and Warwick Sewer Authority documents read on 24 December 2026) were added after E2, E5 and E6 were run. Their scripts seed the knowledge base without them (`seed({ warwickLocalData: false })`) so the released results reproduce; E1, E1b, E3, the tests and the expert-study kit use the full knowledge base, so experts review the engine as it is now. To add Warwick's data to a database seeded earlier, run `npx tsx scripts/add-warwick-local-data.ts --apply`.
