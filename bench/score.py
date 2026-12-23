"""Join the verdicts to the attempts they grade and print the provider-by-case table.

    python3 -m bench.score            # matrix + counts
    python3 -m bench.score --markdown # the same table as markdown
"""

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LETTER = {"caught": "C", "partial": "P", "missed": "M", "correctly quiet": "Q",
          "false positive": "F", "deployment dependency": "D", "unscored": "-", "not run": "x"}
ORDER = ["caught", "partial", "deployment dependency", "correctly quiet", "missed", "false positive", "unscored"]


def load():
    attempts = {}
    for line in (ROOT / "runs" / "attempts.jsonl").read_text().splitlines():
        if line.strip():
            record = json.loads(line)
            attempts[record["attempt_id"]] = record
    verdicts = json.loads((ROOT / "bench" / "verdicts.json").read_text())["verdicts"]
    return attempts, verdicts


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--markdown", action="store_true")
    args = parser.parse_args(argv)
    attempts, verdicts = load()

    for verdict in verdicts:
        assert verdict["attempt_id"] in attempts, verdict["attempt_id"]

    columns, seen = [], set()
    for verdict in verdicts:
        key = (verdict["case"], verdict["context_condition"])
        if key not in seen:
            seen.add(key)
            columns.append(key)
    columns.sort()

    reviewers = sorted({v["reviewer"] for v in verdicts})
    cells = {(v["reviewer"], v["case"], v["context_condition"]): v for v in verdicts}

    if args.markdown:
        header = "| Reviewer | " + " | ".join(f"{c} ({k.replace('code+', '+')})" for c, k in columns) + " |"
        print(header)
        print("|" + "---|" * (len(columns) + 1))
        for reviewer in reviewers:
            row = [cells.get((reviewer, c, k), {}).get("verdict", "not run") for c, k in columns]
            print(f"| `{reviewer}` | " + " | ".join(LETTER.get(r, "?") for r in row) + " |")
    else:
        width = max(len(r) for r in reviewers) + 2
        print("reviewer".ljust(width) + "  ".join(f"{c[-2:]}{'+s' if k!='code' else '  '}" for c, k in columns))
        for reviewer in reviewers:
            line = reviewer.ljust(width)
            for c, k in columns:
                line += f"{LETTER.get(cells.get((reviewer, c, k), {}).get('verdict', 'not run'), '?')}   "
            print(line)

    counts = defaultdict(Counter)
    for verdict in verdicts:
        counts[verdict["reviewer"]][verdict["verdict"]] += 1
    print()
    print(f"{'reviewer':30}" + "".join(f"{name:>12}" for name in ORDER))
    for reviewer in reviewers:
        print(f"{reviewer:30}" + "".join(f"{counts[reviewer][name]:>12}" for name in ORDER))
    stops = Counter(a["terminal_outcome"] for a in attempts.values() if a["terminal_outcome"] != "completed")
    print(f"\nattempts recorded: {len(attempts)}; completed: {sum(1 for a in attempts.values() if a['terminal_outcome']=='completed')}; stops: {dict(stops)}")
    print(f"legend: C caught, P partial, D deployment dependency named, Q correctly quiet, M missed, F false positive, x not run")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
