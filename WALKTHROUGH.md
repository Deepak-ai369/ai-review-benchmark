# Two-minute walkthrough script

Record the screen while you talk. Keep `REPORT.md` open, then `runs/attempts.jsonl`.

**[0:00] What you built.** "Proofline asked for a benchmark that runs the same changes through
different AI reviewers and shows what each one caught. This is it. Eight supplied cases and two
real commits from my own project, three reviewers, one protocol, forty-three attempts recorded."

**[0:20] Show the protocol was fixed first.** Open `bench/RUBRIC.md`. "I wrote the scoring rules and
the answer keys before the first review. Then I checked the keys by running the code, not by asking
a model. This script applies each case patch and reproduces the defect." Run
`python3 -m bench.evidence.verify_findings --case 03`. Read the three lines: five jobs, nothing
delivered; twenty-five jobs, twenty delivered.

**[0:45] Show the table.** Open `REPORT.md`. "Three defects are visible in the diff. All three
reviewers caught two of them. One reviewer went partial on pagination: it saw the cursor changed
but blamed the wrong caller. Nobody invented a failure on the two sound changes except one model,
twice, and both are recorded."

**[1:05] The interesting part.** "Cases four, five and six only break because of a deployment fact:
a live worker still reading the dropped column, a receiver that rejects a fifty-row batch, a site
subscribed to the old queue. Code only, all three reviewers called them safe with no caveat. With
the snapshot, all nine reviews caught the defect and named the site. That is the distinction this
benchmark exists to measure."

**[1:25] Trace one result.** Open `bench/verdicts.json`, find case 03, then the attempt in
`runs/attempts.jsonl`. "Score, the sentence it rests on, the raw response, the prompt hash. Same for
every cell."

**[1:40] Be straight about what is missing.** "No GitHub-App reviewer ran. CodeRabbit, Greptile and
Qodo need an installation authorised on the account, so they are listed as missing, not as results.
No AWS deployment either: packaging and smoke pass locally and in the PR workflow, but I did not
create an AWS account to claim a live invocation. The free tier also capped request size, which is
why the two real commits are diff-only."

**[2:00] Close.** "The next reviewer is one row in a config file. That is the point: someone else can
add the next provider and get a comparable number without touching the harness."
