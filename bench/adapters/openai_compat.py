"""Reviewers that speak the OpenAI chat-completions shape (Groq, Cloudflare Workers AI, and most others).

To add a provider: add a row to bench/reviewers.json. If it is not OpenAI-shaped, subclass
`Reviewer` and set `wire` to the new name in bench/run.py::adapter_for.
"""

import json
import os
import time
import urllib.error
import urllib.request

RETRY_STATUS = {429, 500, 502, 503, 504, 529}
QUOTA_MARKERS = ("quota", "rate limit", "rate_limit", "insufficient", "exceeded your current")


class Reviewer:
    """One reviewer: an id, a wire format, a model and pinned settings."""

    wire = "openai"

    def __init__(self, spec):
        self.spec = spec
        self.id = spec["id"]
        self.label = spec.get("label", spec["id"])
        self.provider = spec["provider"]
        self.model = spec["model"]
        self.base_url = spec["base_url"]
        self.params = dict(spec.get("params", {}))
        self.timeout = int(spec.get("timeout_seconds", 180))

    # -- key handling -------------------------------------------------------------------
    def _secret(self, env_name, required=True):
        path = os.environ.get(env_name + "_FILE")
        if path:
            return open(path).read().strip()
        value = os.environ.get(env_name)
        if value:
            return value.strip()
        if required:
            raise SystemExit(f"missing credential: set {env_name} or {env_name}_FILE")
        return ""

    def endpoint(self):
        url = self.base_url
        account_env = self.spec.get("account_env")
        if account_env:
            url = url.replace("{account}", self._secret(account_env))
        return url

    def headers(self):
        headers = {"Content-Type": "application/json",
                   "User-Agent": self.spec.get("user_agent", "ai-review-benchmark/1.0")}
        headers.update(self.spec.get("headers", {}))
        return headers

    def body(self, messages):
        payload = {"model": self.model, "messages": messages}
        payload.update(self.params)
        return payload

    def extract(self, response):
        """Return the assistant text from a provider response body."""
        return response["choices"][0]["message"]["content"]

    def usage(self, response):
        return response.get("usage") or {}

    # -- one attempt --------------------------------------------------------------------
    def review(self, messages):
        url = self.endpoint()
        payload = self.body(messages)
        data = json.dumps(payload).encode()
        headers = dict(self.headers())
        headers["Authorization"] = "Bearer " + self._secret(self.spec["api_key_env"])

        last = None
        for attempt in (1, 2, 3):
            request = urllib.request.Request(url, data=data, headers=headers, method="POST")
            started = time.time()
            try:
                with urllib.request.urlopen(request, timeout=self.timeout) as response:
                    raw = response.read().decode()
                    status = response.status
            except urllib.error.HTTPError as error:
                raw = error.read().decode(errors="replace")
                status = error.code
                last = {"status": status, "body": raw}
                if status in RETRY_STATUS and attempt < 3:
                    time.sleep(2 * attempt)
                    continue
                outcome = "quota" if _looks_like_quota(raw) else "error"
                return {"terminal_outcome": outcome, "http_status": status, "error": raw[:2000],
                        "raw_response": raw, "seconds": round(time.time() - started, 2)}
            except (urllib.error.URLError, TimeoutError, OSError) as error:
                last = {"status": None, "body": str(error)}
                if attempt < 3:
                    time.sleep(2 * attempt)
                    continue
                return {"terminal_outcome": "error", "http_status": None, "error": str(error),
                        "raw_response": "", "seconds": round(time.time() - started, 2)}

            try:
                parsed = json.loads(raw)
            except json.JSONDecodeError:
                return {"terminal_outcome": "error", "http_status": status,
                        "error": "response was not JSON", "raw_response": raw,
                        "seconds": round(time.time() - started, 2)}

            text = self.extract(parsed)
            if not text:
                return {"terminal_outcome": "error", "http_status": status,
                        "error": "empty completion", "raw_response": raw,
                        "seconds": round(time.time() - started, 2)}
            return {"terminal_outcome": "completed", "http_status": status, "text": text,
                    "raw_response": raw, "usage": self.usage(parsed),
                    "seconds": round(time.time() - started, 2)}

        return {"terminal_outcome": "error", "http_status": last and last["status"],
                "error": (last or {}).get("body", "no attempt made"), "raw_response": "",
                "seconds": 0}


class CloudflareReviewer(Reviewer):
    """Cloudflare Workers AI: same messages, different envelope."""

    wire = "cloudflare"

    def extract(self, response):
        result = response.get("result") or {}
        return result.get("response") or ""

    def usage(self, response):
        return (response.get("result") or {}).get("usage") or {}


def _looks_like_quota(body):
    lowered = (body or "").lower()
    return any(marker in lowered for marker in QUOTA_MARKERS)
