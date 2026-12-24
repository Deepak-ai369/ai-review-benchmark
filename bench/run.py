"""Run the same cases through every reviewer and record one line per attempt.

    python3 -m bench.run --batch cases --out runs/attempts.jsonl
    python3 -m bench.run --batch cases --reviewers groq-gpt-oss-120b --case case-03
    python3 -m bench.run --batch all --out runs/attempts.jsonl          # resumes by default

Resuming: every attempt is appended to the JSONL file as soon as it finishes, and each attempt
has a deterministic key (reviewer + case + context condition + prompt hash). A run that is killed
half way leaves the completed attempts on disk; running the same command again skips them. Pass
--retry-failed to re-attempt keys that ended in error or quota.
"""

import argparse
import hashlib
import json
import os
import subprocess
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

from . import prompt
from .adapters.openai_compat import CloudflareReviewer, Reviewer

ROOT = Path(__file__).resolve().parent.parent
BENCH = ROOT / "bench"
WIRES = {"openai": Reviewer, "cloudflare": CloudflareReviewer}


def load_reviewers(path=BENCH / "reviewers.json"):
    return {row["id"]: row for row in json.loads(path.read_text())["reviewers"]}


def discover(batch):
    """Return case dicts: id, dir, repo_root, files, conditions."""
    cases = []
    if batch in ("cases", "all"):
        for directory in sorted((ROOT / "cases").iterdir()):
            if not directory.is_dir():
                continue
            conditions = ["code"]
            if (directory / "evidence.md").exists():
                conditions.append("code+snapshot")
            cases.append({
                "id": f"case-{directory.name}",
                "dir": directory,
                "repo_root": ROOT,
                "files": list(prompt.APP_FILES),
                "conditions": conditions,
            })
    if batch in ("real", "all"):
        for directory in sorted((ROOT / "bench" / "real").iterdir()):
            if not directory.is_dir():
                continue
            meta = json.loads((directory / "case.json").read_text())
            cases.append({
                "id": directory.name,
                "dir": directory,
                "repo_root": directory / meta.get("repo_root", "repo"),
                "files": meta["files"],
                "conditions": ["code"],
                "meta": meta,
            })
    return cases


def attempt_key(reviewer_id, case_id, condition, prompt_sha, settings):
    """Deterministic: same reviewer, case, condition, prompt and settings resume to the same key."""
    blob = json.dumps([reviewer_id, case_id, condition, prompt_sha, settings], sort_keys=True)
    return hashlib.sha256(blob.encode()).hexdigest()[:24]


def completed_keys(path):
    done = {}
    if not path.exists():
        return done
    for line in path.read_text().splitlines():
        if not line.strip():
            continue
        try:
            record = json.loads(line)
        except json.JSONDecodeError:
            continue  # a torn final line from a killed run
        done[record["attempt_id"]] = record.get("terminal_outcome")
    return done


def git_rev(path):
    try:
        return subprocess.run(["git", "-C", str(path), "rev-parse", "HEAD"],
                              capture_output=True, text=True, check=True).stdout.strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        return None


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--batch", default="cases", choices=["cases", "real", "all"])
    parser.add_argument("--reviewers", default="", help="comma separated reviewer ids (default: all)")
    parser.add_argument("--case", default="", help="comma separated case ids (default: all)")
    parser.add_argument("--condition", default="", help="comma separated conditions (default: per case)")
    parser.add_argument("--out", default=str(ROOT / "runs" / "attempts.jsonl"))
    parser.add_argument("--retry-failed", action="store_true", help="re-attempt keys that ended in error or quota")
    parser.add_argument("--dry-run", action="store_true", help="print the plan and stop")
    parser.add_argument("--sleep", type=float, default=0.0, help="seconds to wait between calls")
    args = parser.parse_args(argv)

    registry = load_reviewers()
    wanted = [r.strip() for r in args.reviewers.split(",") if r.strip()] or list(registry)
    cases = discover(args.batch)
    if args.case:
        keep = {c.strip() for c in args.case.split(",")}
        cases = [c for c in cases if c["id"] in keep or c["id"].removeprefix("case-") in keep]
    if not cases:
        raise SystemExit("no cases matched")

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    done = completed_keys(out)
    run_id = f"run-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}-{uuid.uuid4().hex[:6]}"
    repo_head = git_rev(ROOT)

    plan = []
    for case in cases:
        conditions = case["conditions"]
        if args.condition:
            wanted_conditions = {c.strip() for c in args.condition.split(",")}
            conditions = [c for c in conditions if c in wanted_conditions]
        for condition in conditions:
            messages, meta = prompt.build(case["repo_root"], case["dir"],
                                          include_snapshot=(condition == "code+snapshot"),
                                          app_files=case["files"])
            for reviewer_id in wanted:
                if reviewer_id not in registry:
                    raise SystemExit(f"unknown reviewer: {reviewer_id}")
                key = attempt_key(reviewer_id, case["id"], condition, meta["prompt_sha"],
                                  registry[reviewer_id].get("params", {}))
                plan.append((key, reviewer_id, case, condition, messages, meta))

    print(f"{len(plan)} attempts planned; {len(done)} already on disk; run {run_id}")
    if args.dry_run:
        for key, reviewer_id, case, condition, _, _ in plan:
            state = "skip" if key in done else "run"
            print(f"  {state:4} {reviewer_id:24} {case['id']:10} {condition}")
        return 0

    written = 0
    for index, (key, reviewer_id, case, condition, messages, meta) in enumerate(plan, 1):
        if key in done and not (args.retry_failed and done[key] in ("error", "quota")):
            continue
        spec = registry[reviewer_id]
        reviewer = WIRES[spec.get("wire", "openai")](spec)
        started_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
        try:
            result = reviewer.review(messages)
        except SystemExit:
            raise
        except Exception as error:  # a broken adapter must not lose the other attempts
            result = {"terminal_outcome": "error", "http_status": None, "error": repr(error),
                      "raw_response": "", "seconds": 0}
        record = {
            "attempt_id": key,
            "run_id": run_id,
            "reviewer": reviewer_id,
            "reviewer_label": spec.get("label", reviewer_id),
            "provider": spec["provider"],
            "model": spec["model"],
            "settings": spec.get("params", {}),
            "case": case["id"],
            "case_title": (case["dir"] / "title.txt").read_text().strip(),
            "context_condition": condition,
            "prompt_sha": meta["prompt_sha"],
            "prompt_bytes": meta["prompt_bytes"],
            "base_sha": (case.get("meta") or {}).get("base_sha", repo_head),
            "head_sha": (case.get("meta") or {}).get("head_sha"),
            "started_at": started_at,
            "finished_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }
        record.update(result)
        with out.open("a") as handle:
            handle.write(json.dumps(record) + "\n")
            handle.flush()
            os.fsync(handle.fileno())
        written += 1
        outcome = record["terminal_outcome"]
        detail = record.get("error", "")[:80] if outcome != "completed" else ""
        print(f"[{index}/{len(plan)}] {reviewer_id:24} {case['id']:10} {condition:14} "
              f"{outcome:9} {record.get('seconds', 0):6.1f}s {detail}", flush=True)
        if args.sleep:
            time.sleep(args.sleep)

    print(f"wrote {written} attempts to {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
