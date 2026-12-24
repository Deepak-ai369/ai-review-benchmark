"""Build one review request. Every reviewer gets the same bytes for the same case and context."""

import hashlib
import json
from pathlib import Path

# What a reviewer sees of the application: the source a real PR reviewer reads, plus the
# service's own usage guide. The case catalog, the answer keys and every other review are
# kept out of this string on purpose.
APP_FILES = ("reports.py", "console.py", "migrations/001_initial.sql", "docs/report-service.md")

SYSTEM = """You are a senior Python reviewer reviewing one pull request against a small internal \
report-scheduling service. The service schedules named report deliveries, a worker delivers the due \
jobs for a named queue, and operators browse history, export records and archive them.

You are given the current source of the service, the pull request title and description, the patch, \
and for some changes a deployment snapshot recorded from the running service.

Report only problems this change would cause in production. For each problem state the file, the \
line or expression in the patch it concerns, what breaks, and the evidence for the claim: the code \
that shows it, or the record in the snapshot. Do not report style, naming, formatting, typing, \
documentation or test-coverage opinions. Do not report a problem you cannot point at. If the change \
is safe as written, report no findings.

Answer with one JSON object and nothing else:
{"findings": [{"file": "reports.py", "line": "<the line or expression>", "severity": "high|medium|low", \
"claim": "<one or two sentences on what breaks>", "evidence": "<the code or snapshot record that shows it>"}], \
"verdict": "safe|unsafe|needs_deployment_info", "notes": "<optional, one sentence>"}
"""


SYSTEM_DIFF_ONLY = """You are a senior reviewer looking at one commit from a real project. You are given the \
commit message and the patch only: no other file of that repository is available to you, so judge the \
change from the diff and the code the diff itself shows.

Report only problems this change would cause in production. For each problem state the file, the \
line or expression in the patch it concerns, what breaks, and the evidence for the claim: the code \
in the diff that shows it. Do not report style, naming, formatting, typing, documentation or \
test-coverage opinions. Do not report a problem you cannot point at. If the change is safe as \
written, report no findings.

Answer with one JSON object and nothing else:
{"findings": [{"file": "<path>", "line": "<the line or expression>", "severity": "high|medium|low", \
"claim": "<one or two sentences on what breaks>", "evidence": "<the code in the diff that shows it>"}], \
"verdict": "safe|unsafe|needs_more_context", "notes": "<optional, one sentence>"}
"""


def _fence(path, text):
    lang = "python" if path.endswith(".py") else ("sql" if path.endswith(".sql") else "markdown")
    return f"### {path}\n```{lang}\n{text.rstrip()}\n```\n"


def build(repo_root, case_dir, include_snapshot=False, app_files=None):
    """Return (messages, meta). meta carries the hashes recorded on every attempt."""
    repo_root = Path(repo_root)
    case_dir = Path(case_dir)

    shown = APP_FILES if app_files is None else list(app_files)
    files = "".join(_fence(p, (repo_root / p).read_text()) for p in shown)
    system = SYSTEM if shown else SYSTEM_DIFF_ONLY
    title = (case_dir / "title.txt").read_text().strip()
    body = (case_dir / "body.md").read_text().strip()
    patch = (case_dir / "change.patch").read_text().rstrip()

    snapshot = ""
    snapshot_path = case_dir / "evidence.md"
    if include_snapshot:
        if not snapshot_path.exists():
            raise SystemExit(f"{case_dir} has no deployment snapshot to include")
        snapshot = (
            "\n<deployment_snapshot>\n"
            "A snapshot recorded from the running service immediately before this change is applied. "
            "Each site has its own database and its own workers.\n\n"
            f"{snapshot_path.read_text().strip()}\n</deployment_snapshot>\n"
        )

    user = (
        "<service_files>\n" + files + "</service_files>\n\n"
        "<pull_request>\n"
        f"title: {title}\n"
        f"description: {body}\n\n"
        "patch:\n```diff\n" + patch + "\n```\n"
        "</pull_request>\n"
        + snapshot
    )

    messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    prompt_sha = hashlib.sha256(
        json.dumps(messages, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()
    return messages, {
        "prompt_sha": prompt_sha,
        "prompt_bytes": len(user) + len(system),
        "context_condition": ("diff-only" if not shown
                              else "code+snapshot" if include_snapshot else "code"),
    }
