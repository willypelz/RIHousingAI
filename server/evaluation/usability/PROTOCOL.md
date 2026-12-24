# Usability study protocol (E7, RQ3)

**Not run.** The paper does not include this study; it is kept here as a protocol for future work.
It involves human participants, so it needs ethics approval before anyone is recruited.

**Question.** Compared with the sources applicants use today, does the platform help people identify
the approvals a project needs, faster and with fewer errors, and do they trust it appropriately?

**Before you start: ethics approval.** This study involves human participants. Obtain approval (or a
written exemption) from a research ethics committee before recruiting anyone, and keep the approval
reference for the submission form. A researcher without an institution can use an independent
institutional review board (IRB), or a collaborator's university committee. Ask the same board whether
the expert study (E6) and the answer rating (E5) need review; both are usually treated as minimal risk.

## Design

- **Within-subjects, two conditions, counterbalanced.**
  - *Baseline*: official websites, a web search engine and, if the participant wishes, a general
    chatbot. This is how applicants work today.
  - *Platform*: the platform with its assistant switched on.
- **Two scenarios of similar difficulty**, taken from the expert study so the correct answers are
  already known:
  - Scenario A: case C02 (12 units, Cumberland, public sewer and water).
  - Scenario B: case S04 (12-unit conversion, Providence, public sewer and water).
- Half the participants do A with the baseline and B with the platform; the other half the reverse.
  Alternate which condition comes first. Assign order with a random draw before each session.
- **Participants**: 8 to 12 people who could plausibly apply (small developers, architecture,
  planning or civil engineering students, housing non-profit staff). Exclude anyone who worked on the
  platform. Record role and years of experience; do not record anything that identifies them in the
  data files.

## Session (about 60 minutes, remote or in person)

1. Consent (form below) and a short background questionnaire (role, experience, prior use of the platform: none expected).
2. Two-minute platform orientation, read from a script, before the platform task only.
3. **Task, each scenario (20 minutes maximum):** "List every approval or permit this project will need
   before people can move in, in order, and for each say which office handles it." Participants
   write answers in a form. They may stop when they are satisfied.
4. After each task: confidence (1 to 5) for each approval listed; the System Usability Scale (SUS) after
   the platform task only.
5. Short interview (10 minutes): what helped, what was confusing, whether anything seemed wrong.

## Measures

| Measure | How it is scored |
|---|---|
| Recall of required approvals | Share of the experts' consensus "R" approvals for that case that the participant listed. |
| Errors | Approvals listed that experts marked "N", plus wrong responsible office. |
| Time on task | From reading the scenario to submitting the form (cap 20 minutes). |
| Calibration | Mean confidence on correct versus incorrect items. |
| Usability | SUS score (0 to 100), platform condition only. |
| Over-reliance | Errors that copy a wrong or overconfident platform output (from screen recording or notes). |

## Analysis

With 8 to 12 participants, report each measure per condition with medians and ranges, and test
the paired difference with the Wilcoxon signed-rank test. Treat results as exploratory: give effect
sizes (matched-pairs rank-biserial correlation) and avoid claims of significance beyond what the
sample supports. Report order effects by checking first-task versus second-task differences.
Analyse interview notes with a simple thematic coding by two people if possible.

## Consent form (template)

> **Study:** Helping housing applicants identify required approvals in Rhode Island.
> **Researcher:** [name, affiliation, contact email]. **Ethics approval:** [reference].
>
> You are invited to try two ways of finding out which approvals a housing project needs, and to
> tell us what you think. The session takes about 60 minutes. We will record your answers, the time
> you take and, with your permission, your screen. We will not record your name with your data; we
> will use a code instead. You may stop at any time without giving a reason, and ask us to delete your
> data up to [date]. There are no known risks beyond everyday computer use. The results will be
> published in a research paper in a form that does not identify you.
>
> ☐ I agree to take part. ☐ I agree to screen recording.
> Signature / date: ____________________

## System Usability Scale (SUS)

The standard ten-item SUS (Brooke 1996), free to use with attribution.

Rate each from 1 (strongly disagree) to 5 (strongly agree):

1. I think that I would like to use this system frequently.
2. I found the system unnecessarily complex.
3. I thought the system was easy to use.
4. I think that I would need the support of a technical person to be able to use this system.
5. I found the various functions in this system were well integrated.
6. I thought there was too much inconsistency in this system.
7. I would imagine that most people would learn to use this system very quickly.
8. I found the system very cumbersome to use.
9. I felt very confident using the system.
10. I needed to learn a lot before I could use this system.

Score: for odd items subtract 1 from the rating; for even items subtract the rating from 5; sum and
multiply by 2.5.
