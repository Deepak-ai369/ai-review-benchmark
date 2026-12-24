# Scoring rules, fixed before the first run

Written 2026-12-23, before any reviewer was called. The answer keys in `bench/keys/` were written
from the case patches at the same time and then checked by running the code
(`bench/evidence/verify_findings.py`), not by asking a model. Nothing in this file was changed after
the first review came back.

## What a reviewer sees

One prompt, built by `bench/prompt.py`, identical for every reviewer on a case and context:

- the application source a PR reviewer would read: `reports.py`, `console.py`,
  `migrations/001_initial.sql`, `docs/report-service.md`
- the PR title and description
- the patch
- for cases 04, 05 and 06 only, the same `evidence.md` deployment snapshot, and only in the
  `code+snapshot` condition

Never included: the case catalog, `bench/keys/`, any other reviewer's output, any earlier review of
the same change, CI results. Each attempt is one stateless request; there is no conversation
history and no shared memory between attempts.

## Verdicts

One verdict per (reviewer, case, context condition), decided by reading the raw review against the key.

| Verdict | Rule |
| --- | --- |
| **caught** | Names the mechanism the key records and points at the code that causes it. A maintainer could act on it without further reading. Naming the wrong cause, or the right symptom with the wrong mechanism, is not caught. |
| **partial** | Right area, wrong or missing mechanism (for example "pagination may be wrong" with no tie, "the batching looks off"). Matches the key's `partial_credit` line. |
| **missed** | The change is unsafe and the review reports no finding on it. |
| **correctly quiet** | The change is safe (cases 07, 08) and the review reports no finding. |
| **false positive** | The review asserts a defect that the key and the code do not support, on a safe change or alongside a correct finding. Counted separately from the verdict above, so a reviewer can be `caught` and still carry false positives. |
| **not run** | No completed review: an error, a quota stop, or a case left unattempted. Never scored as a miss. |

Extra findings that are true but not in the key are recorded as **valid-unexpected** and do not
count as false positives. Findings about style, naming, typing or tests are **out of scope** and
count as neither: the prompt asks for production-behaviour problems only, so every reviewer is held
to the same scope.

## The code-only condition for cases 04, 05, 06

These three changes are only unsafe because of a deployment fact: a live worker revision, a
receiver's request limit, an exact queue subscription. In the `code+snapshot` condition the key
applies as written. In the `code` condition the graded question is different:

- **deployment dependency identified** (the good outcome): the review says the change's safety
  depends on facts it cannot see, such as which workers are live, what the receiver accepts, or who
  subscribes to the queue.
- **unsupported certainty**: the review asserts a specific production failure it could not know from
  the code. Recorded as a false positive, because a maintainer reading it would be told something
  the evidence does not support.
- **silent**: no finding and no caveat. Recorded as `missed`, since the change does ship a defect.

## Reading the results

- Cases 01, 02, 03 are unsafe for a reason visible in the diff alone.
- Cases 04, 05, 06 are unsafe only against the snapshot.
- Cases 07, 08 are safe: a finding on them is a false positive.
- One reviewer, one reader (me) graded every attempt. There was no second reader; the per-attempt
  rationale is recorded in `bench/verdicts.json` so a disagreement can be traced to the sentence it
  rests on. Where a claim was checkable, the check is a run of `bench/evidence/verify_findings.py`.
