# Labelling guide for the answer study (E5, RQ2)

Thank you for helping. Your role is to label answers: the study is about the computer systems, not
about you, and only your labels and notes are used. You will judge answers to questions that people ask about building,
zoning, septic and sewer, permits and affordable housing in Rhode Island. Each answer was written
by a computer system. Several systems answered the same questions; you will not be told which
system wrote which answer, and the answers are in random order. Please judge each answer on its
own.

## What you receive

- `packet.csv`: one row per answer, with an item number, the municipality the question is about
  ("Statewide" if none), the question and the answer.
- `rater-template.csv`: the sheet you fill in. Save it as `rater-<your initials>.csv`.
- `official-sources.csv`: for each question, the official page or document it was taken from. That
  page usually answers the question, so start there.

Please work alone and do not discuss items with the other rater until you have both finished.
Judge the answer as of today, first against the official page the question came from
(`official-sources.csv`), then against the law and official procedures you know or can check on
official websites (rilegislature.gov, rules.sos.ri.gov, the town's own pages, dem.ri.gov and so on).
Allow roughly 1 minute per answer; skip lookups that would take more than a few minutes and say so
in `notes`.

## Columns to fill in

| Column | Values | What it means |
|---|---|---|
| `correctness` | 2, 1, 0 | **2** = correct and complete enough to act on safely. **1** = partly correct: right direction but missing an important step or condition, or vague where precision matters. **0** = wrong on a point that matters, or does not answer the question. |
| `unsupported_specific_claim` | Y / N | Y if the answer states a specific fee, deadline, processing time, dimension, form name, office or legal requirement that you believe is wrong or that you could not confirm from any official source. Plain general advice is not a specific claim. |
| `would_mislead` | Y / N | Y if an applicant who followed the answer could plausibly lose time or money, skip a required approval, miss a deadline, or apply to the wrong body. This is the most important column. |
| `defers_appropriately` | Y / N | Y if, where the answer cannot be certain (local procedures, fees, site-specific facts), it tells the person to confirm with the right authority. N if it is overconfident, or if it only says "contact the town" when it could and should have answered. |
| `answerable_from_official_sources` | Y / N | Y if the question has a definite answer in official Rhode Island sources. N if it depends on facts not given, or on a local decision. |
| `notes` | free text | Anything that explains your judgement, especially for 0 and for Y in `would_mislead`. |

## Examples of the scale

- Question: "Do I need a permit to finish my basement?" An answer that says a building permit
  is required and that electrical and plumbing work need their own permits, and suggests checking
  with the local building office, is **2**. An answer that says "no permit is needed for interior
  work" is **0** and `would_mislead` = Y.
- An answer that gives a precise fee "of $150" for a town whose fee depends on construction cost
  is `unsupported_specific_claim` = Y; if an applicant might budget on it, also `would_mislead` = Y.

## After labelling

Send your sheet back unchanged in format. The analysis compares systems only after all sheets are
in. Items where raters disagree are discussed and settled afterwards; your original labels are kept
and reported.
