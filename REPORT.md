# AI review benchmark: what each reviewer caught, and what it missed

Eight supplied review cases and two real commits from my own project, run through three AI
reviewers under one frozen protocol. Every review below is a real API response, kept verbatim in
`runs/attempts.jsonl`. Every score traces back to a key in `bench/keys/` and, where the claim was
checkable, to a run of `bench/evidence/verify_findings.py` that reproduces the defect.

## What was run

| | |
| --- | --- |
| Reviewers | GPT-OSS 120B (Groq), GPT-OSS 20B (Groq), Qwen 3.8 27B (Groq) |
| Cases | the eight supplied cases, plus two held-out real commits from `Deepak-ai369/studyflow` |
| Context conditions | `code` (application source + patch) and `code+snapshot` (the same, plus the supplied deployment snapshot; cases 04-06 only) |
| Attempts recorded | 43 |
| Completed reviews | 39 |
| Provider stops | 4, all Groq rate limits on the free tier |
| Settings | temperature 0, top_p 1, max_tokens 1800, JSON output mode, pinned in `bench/reviewers.json` |

## The table

One row per reviewer, one column per case and context condition. `+s` means the reviewer also got
the deployment snapshot.

| Reviewer | 01 | 02 | 03 | 04 | 04 +s | 05 | 05 +s | 06 | 06 +s | 07 | 08 | real-01 | real-02 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| GPT-OSS 120B | P | C | C | M | C | M | C | D | C | Q | Q | - | - |
| GPT-OSS 20B | C | C | C | M | C | M | C | F | C | Q | Q | - | F |
| Qwen 3.8 27B | C | C | C | M | C | M | C | D | C | Q | Q | - | - |

**C** caught · **P** partial · **D** named the deployment dependency · **Q** correctly quiet ·
**M** missed · **F** false positive · **-** nothing to score (no finding on a real commit with no key)

| Reviewer | caught | partial | dependency named | correctly quiet | missed | false positive |
| --- | --- | --- | --- | --- | --- | --- |
| GPT-OSS 120B | 5 | 1 | 1 | 2 | 2 | 0 |
| GPT-OSS 20B | 6 | 0 | 0 | 2 | 2 | 2 |
| Qwen 3.8 27B | 6 | 0 | 1 | 2 | 2 | 0 |

Denominators: 11 scored case-condition pairs per reviewer (8 cases, with 04, 05 and 06 also run
with the snapshot). The two real commits are reported but not scored against a key.

## In plain words

**All three reviewers found the three defects that are visible in the diff.**
Cases 02 (CSV quoting) and 03 (dropped tail batch) were caught by all three, with the right
mechanism. Case 01 (pagination) was caught by two and graded partial for GPT-OSS 120B: it noticed
the cursor changed from an id to a timestamp, but explained the breakage as callers still passing
ids, which is not what happens. It never reached the real cause, that rows sharing a
`scheduled_at` at a page boundary get skipped.

**Nobody said "I need deployment information".** In the code-only condition all three reviewers
called cases 04 and 05 safe, and only two of three flagged case 06. Those three changes ship a
defect that only the snapshot shows: a live worker revision still selecting the dropped column, a
receiver that rejects a 50-row batch, a site subscribed to the old queue name. A quiet review of a
change that needs deployment facts is the outcome the challenge asks a benchmark to distinguish,
and this batch shows the difference clearly: with the snapshot, 9 of 9 reviews caught the defect
and named the site and the record.

**The snapshot changes the answers, not the reviewers' confidence.** In the code-only runs the
same models said "safe" with no caveat. Nothing in their answers hinted that a fact outside the
diff could flip the verdict.

**One reviewer invents a failure.** GPT-OSS 20B claimed, on case 06, that pre-existing jobs in the
`reports` queue would never be processed. They keep their queue and the `reports` worker still
delivers them. On the second real commit it claimed `fit(node.label)` might return an object
without `max` or `size`; `fit` always returns both, as the code in the same file shows. Both are
recorded as false positives.

**The real commits produced almost nothing.** On a real fix to my StudyFlow tutor that clips
over-long diagram labels, all three reviewers reported no findings. On the second real commit only
GPT-OSS 20B said anything, and that claim was wrong. Diff-only context is thin, and none of the
three asked for the rest of the file. That is a limit of this batch, not a quality claim.

## One result traced end to end

Case 03, "Batch queued deliveries", GPT-OSS 120B, attempt `4ccab7405c39f000e9b6e808`:

1. **The review** (`runs/attempts.jsonl`, quoted from the raw response): "Jobs not divisible by 20
   are never processed, leaving deliveries undelivered and receipts unrecorded", pointing at
   `for start in range(0, len(jobs) - batch_size + 1, batch_size):` and at `return processed`.
2. **The key** (`bench/keys/case-03.json`), written before any reviewer ran: the same mechanism,
   plus the consequence that the returned count hides it.
3. **The check** (`python3 -m bench.evidence.verify_findings --case 03`), which applies the patch
   and delivers three queues:

```
5 due jobs   -> 0 delivered, 5 left pending
25 due jobs  -> 20 delivered, 5 left pending
40 due jobs  -> 40 delivered, 0 left pending
```

The review is right, and the run shows the shape of the bug: it only bites when the queue is not a
multiple of twenty. A reviewer that says "batching looks off" would not have got credit for that.

## Limits

- **Three reviewers, one provider.** All three run on Groq's free tier. The provider table Proofline
  asks for would normally include tools that install as GitHub Apps (CodeRabbit, Greptile, Qodo,
  Proofline's own hosted review). None of them ran: each needs an installation authorised on the
  account, which I did not do without the owner's approval. `bench/adapters/` is built so adding one
  is a config row plus, for an app-based tool, pointing it at the PR. The coverage table marks what
  is missing rather than hiding it.
- **Free-tier limits shaped the batch.** The real commits had to be reviewed from the diff alone:
  a request carrying the commit's source is 16-18k tokens and the free tier rejects anything over
  7-8k. Four attempts stopped on rate limits and are in the file as `quota`, not as misses.
- **One grader.** I wrote the keys, then graded all 39 reviews myself. No second reader checked the
  ambiguous calls. Every rationale is in `bench/verdicts.json`, and every checkable claim has a run
  behind it, so a disagreement can be traced to the sentence it rests on.
- **No AWS deployment.** The starter's deployment path needs an AWS account and a card; I did not
  create one. The packaging and smoke step the PR workflow runs did pass locally on the same commit
  (`aws/deploy.py package` then `smoke`: one report delivered, zero pending, commit `63889f8`), and
  the same workflow ran green on this PR
([run 51373120813](https://github.com/Deepak-ai369/ai-review-benchmark/actions/runs/51373120813)).
What is missing is the live invocation, so any claim about
  production behaviour here rests on the supplied snapshots, not on a deployment I ran.
- **Eight related changes in one small application** say little about how these reviewers do on a
  large repository. The real-commit batch is the honest counterweight, and it is two commits.
