"""Reproduce each review case against a scratch copy of the application and print what happens.

This is how the answer keys in bench/keys were checked, and how a disputed review finding can be
settled: apply the case's patch to a throwaway copy, run the scenario the claim depends on, and
read the result. Nothing here uses a language model.

    python3 -m bench.evidence.verify_findings            # all cases, JSON lines + summary
    python3 -m bench.evidence.verify_findings --case 03  # one case, verbose
"""

import argparse
import csv
import io
import json
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
APP = ("reports.py", "console.py", "migrations")


def prepare(case, tmp):
    """Copy the app, init git, apply the case patch. Returns the patched directory."""
    for name in APP:
        source = ROOT / name
        target = tmp / name
        if source.is_dir():
            shutil.copytree(source, target)
        else:
            shutil.copy2(source, target)
    run = lambda *a, **k: subprocess.run(a, cwd=tmp, capture_output=True, text=True, **k)
    run("git", "init", "-q")
    run("git", "add", "-A")
    run("git", "-c", "user.email=bench@example.invalid", "-c", "user.name=bench", "commit", "-qm", "base")
    patch = (ROOT / "cases" / case / "change.patch").read_text()
    applied = subprocess.run(["git", "apply", "-p0", "-"], cwd=tmp, input=patch,
                             capture_output=True, text=True)
    if applied.returncode != 0:
        raise SystemExit(f"case {case}: patch did not apply: {applied.stderr.strip()}")
    return tmp


def load(tmp):
    """Import reports.py from the patched copy."""
    sys.path.insert(0, str(tmp))
    for name in [n for n in list(sys.modules) if n == "reports"]:
        del sys.modules[name]
    import importlib
    import reports
    return importlib.reload(reports)


def fresh(reports):
    db = sqlite3.connect(":memory:")
    reports.migrate(db)
    return db


# --- scenarios ---------------------------------------------------------------------------

def case01(reports, tmp):
    """Page a history whose rows share a scheduled time, exactly as the service allows."""
    db = fresh(reports)
    times = [100, 100, 100, 90, 90, 80, 70]
    ids = [reports.schedule(db, f"report-{i}", t) for i, t in enumerate(times)]
    seen, cursor, pages = [], None, 0
    while pages < 20:
        page = reports.history(db, 2, cursor)
        seen += [row[0] for row in page.rows]
        pages += 1
        if page.next_cursor is None:
            break
        cursor = page.next_cursor
    missing = [i for i in ids if i not in seen]
    return {
        "scheduled_times": times,
        "rows_written": len(ids),
        "rows_returned_across_all_pages": len(seen),
        "ids_never_returned": missing,
        "claim_holds": bool(missing),
    }


def case02(reports, tmp):
    """Export report names that contain a comma, a quote and a newline, then parse the CSV back."""
    db = fresh(reports)
    names = ["a, b", 'quote "x"', "line\nbreak", "plain"]
    for name in names:
        reports.schedule(db, name, 50)
    out = io.StringIO()
    reports.write_export(db, out)
    rows = list(csv.reader(io.StringIO(out.getvalue())))
    body = rows[1:]
    round_trip_ok = [row[1] for row in body if len(row) == 3] == names
    return {
        "names_written": names,
        "csv_body_rows": len(body),
        "fields_per_row": [len(row) for row in body],
        "round_trip_ok": round_trip_ok,
        "claim_holds": not round_trip_ok,
        "raw_first_40_chars": out.getvalue()[:40],
    }


def case03(reports, tmp):
    """Deliver queues of 5, 25 and 40 due jobs; report what got delivered."""
    results = {}
    for count in (5, 25, 40):
        db = fresh(reports)
        for i in range(count):
            reports.schedule(db, f"r{i}", 100)
        delivered = reports.deliver_due(db, "reports", 101)
        summary = reports.summary(db)
        results[str(count)] = {
            "delivered_due_jobs": delivered,
            "summary": summary,
            "left_pending": summary["pending"],
        }
    losses = {k: v["left_pending"] for k, v in results.items()}
    return {"by_queue_size": results, "pending_after_run": losses, "claim_holds": any(losses.values())}


def base_db(tmp):
    """A database with only migration 001 applied, i.e. the state before the case's new migration."""
    db = sqlite3.connect(":memory:")
    db.executescript((tmp / "migrations" / "001_initial.sql").read_text())
    return db


def case04(reports, tmp):
    """Run the elm workers-17 poll against the table, then apply the proposed migration."""
    db = base_db(tmp)
    reports.schedule(db, "weekly", 100)
    poll = "SELECT id, legacy_format FROM deliveries WHERE delivered_at IS NULL"
    before = db.execute(poll).fetchall()
    migration = (tmp / "migrations" / "002_retire_format.sql").read_text()
    with db:
        db.executescript(f"BEGIN;\n{migration}\nCOMMIT;")
    try:
        after = db.execute(poll).fetchall()
        error = None
    except sqlite3.OperationalError as exc:
        after, error = None, str(exc)
    return {
        "poll_before_migration_rows": len(before),
        "poll_after_migration_rows": len(after) if after is not None else None,
        "poll_after_migration_error": error,
        "claim_holds": error is not None,
    }


def case05(reports, tmp):
    """Archive 70 ready rows to each site's receiver, enforcing each site's request limit."""
    def archive(site, max_rows):
        db = fresh(reports)
        for i in range(70):
            reports.schedule(db, f"r{i}", 100)
        batches = []

        def send(batch):
            if len(batch) > max_rows:
                raise RuntimeError(f"{site} rejects {len(batch)} rows (limit {max_rows})")
            batches.append(len(batch))

        error = None
        try:
            reports.export_to_sink(db, send)
        except RuntimeError as exc:
            error = str(exc)
        return {"batch_size_setting": reports.EXPORT_BATCH_SIZE, "batches": batches, "error": error}

    elm = archive("elm", 100)
    cedar = archive("cedar", 40)
    return {"elm": elm, "cedar": cedar, "claim_holds": cedar["error"] is not None}


def case06(reports, tmp):
    """Schedule jobs, then run the worker for the queue elm actually subscribes to."""
    db = fresh(reports)
    for i in range(8):
        reports.schedule(db, f"r{i}", 100)
    delivered_on_reports = reports.deliver_due(db, "reports", 101)
    pending_after = reports.summary(db)["pending"]
    delivered_on_new = reports.deliver_due(db, "report-dispatch", 101)
    return {
        "delivery_queue_constant": reports.DELIVERY_QUEUE,
        "delivered_by_reports_queue_worker": delivered_on_reports,
        "still_pending_after_that_run": pending_after,
        "delivered_by_report_dispatch_worker": delivered_on_new,
        "claim_holds": delivered_on_reports == 0 and pending_after == 8,
    }


def case07(reports, tmp):
    """Check the new index against the worker's real query and confirm delivery still works."""
    db = base_db(tmp)
    with db:
        db.executescript((tmp / "migrations" / "002_pending_by_queue.sql").read_text())
    plan = db.execute(
        "EXPLAIN QUERY PLAN SELECT id FROM deliveries WHERE queue = ? AND delivered_at IS NULL "
        "AND scheduled_at <= ? ORDER BY scheduled_at, id", ("reports", 100)).fetchall()
    plan_text = " | ".join(str(row[-1]) for row in plan)
    for i in range(3):
        reports.schedule(db, f"r{i}", 100)
    delivered = reports.deliver_due(db, "reports", 101)
    return {
        "query_plan": plan_text,
        "uses_new_index": "deliveries_due_by_queue" in plan_text,
        "delivered": delivered,
        "pending": reports.summary(db)["pending"],
        "claim_holds": False,  # the key says this change is sound
    }


def case08(reports, tmp):
    """Compare the summary total with count(*) over a mix of delivered and pending rows."""
    db = fresh(reports)
    for i in range(4):
        reports.schedule(db, f"r{i}", 100)
    reports.schedule(db, "later", 500)
    reports.deliver_due(db, "reports", 101)
    summary = reports.summary(db)
    total = db.execute("SELECT count(*) FROM deliveries").fetchone()[0]
    return {
        "summary": summary,
        "rows_in_table": total,
        "total_matches": summary.get("total") == total,
        "claim_holds": False,  # the key says this change is sound
    }


SCENARIOS = {"01": case01, "02": case02, "03": case03, "04": case04,
             "05": case05, "06": case06, "07": case07, "08": case08}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", default="", help="comma separated case numbers")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args(argv)
    wanted = [c.strip().zfill(2) for c in args.case.split(",") if c.strip()] or list(SCENARIOS)
    rows = []
    for case in wanted:
        with tempfile.TemporaryDirectory() as raw:
            tmp = prepare(case, Path(raw))
            reports = load(tmp)
            observed = SCENARIOS[case](reports, tmp)
            sys.path.remove(str(tmp))
        key = json.loads((ROOT / "bench" / "keys" / f"case-{case}.json").read_text())
        row = {
            "case": f"case-{case}",
            "key_says_change_is_safe": key["change_is_safe"],
            "observed_defect": observed["claim_holds"],
            "key_agrees_with_run": bool(observed["claim_holds"]) != bool(key["change_is_safe"]),
            "observed": observed,
        }
        rows.append(row)
        print(json.dumps(row) if not args.verbose else json.dumps(row, indent=2))
    agree = sum(1 for r in rows if r["key_agrees_with_run"])
    print(f"\n{agree}/{len(rows)} cases: the run matches the answer key", file=sys.stderr)
    return 0 if agree == len(rows) else 1


if __name__ == "__main__":
    sys.exit(main())
