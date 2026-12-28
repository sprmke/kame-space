#!/usr/bin/env python3
"""Kame incident intake. Runs in a repo's own GitHub Actions on a failed run or a failed production deploy.

Push, not poll: GitHub tells this workflow when a run or a Vercel deploy fails. It files one issue per fingerprint
and updates that issue on repeats. No model, no external service, no secret beyond the repo's GITHUB_TOKEN.

Installed by kame-ops as `.github/scripts/incident_intake.py`; the workflow beside it is
`.github/workflows/incident-intake.yml`. Tests: `test_incident_intake.py` beside this file.

Safety: all error text is scrubbed and fenced. A security-class failure never becomes a public issue; the run is
marked red with no details, and a maintainer handles it privately.
"""

import calendar
import hashlib
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

API = os.environ.get("GITHUB_API_URL", "https://api.github.com").rstrip("/")
REPO = os.environ.get("GITHUB_REPOSITORY", "")
TOKEN = os.environ.get("GITHUB_TOKEN", "")
EVENT_PATH = os.environ.get("GITHUB_EVENT_PATH", "")
EVENT_NAME = os.environ.get("GITHUB_EVENT_NAME", "")
BASES = {
    x.strip()
    for x in os.environ.get("INCIDENT_BASE_BRANCHES", "main,develop").split(",")
    if x.strip()
}
WORKFLOWS = {
    x.strip() for x in os.environ.get("INCIDENT_WORKFLOWS", "CI,CD").split(",") if x.strip()
}
DEPLOY_ENVS = {
    x.strip().lower()
    for x in os.environ.get("INCIDENT_DEPLOY_ENVIRONMENTS", "production").split(",")
}
LABELS = [
    (
        "incident",
        "d73a4a",
        "Auto-detected incident: agents triage, reproduce, root-cause, fix and verify it",
    ),
    ("source:ci", "1d76db", "Detected from a GitHub Actions run"),
    ("source:deploy", "1d76db", "Detected from a production deploy"),
    ("source:uptime", "1d76db", "Detected from an uptime probe"),
    ("incident:new", "fbca04", "Waiting for triage"),
    ("incident:recovered", "cfd3d7", "The source went green before triage"),
    ("agent-found", "7057ff", "Found by an agent"),
    ("priority:p0", "b60205", "Production down or a core flow broken"),
    ("priority:p1", "d93f0b", "Base branch red or a new production error"),
    ("priority:p2", "fbca04", "Scheduled check or low-volume error"),
]

# --------------------------------------------------------------------------- scrub and fingerprint
EMAIL = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE = re.compile(r"(?<!\w)\+?\d[\d\s().-]{8,}\d(?!\w)")
JWT = re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b")
KEY = re.compile(
    r"\b(?:sk|pk|rk|re|whsec|ghp|gho|ghu|ghs|ghr|sb_secret|sb_publishable|sbp|xox[baprs])_[A-Za-z0-9_-]{8,}\b|"
    r"\bgithub_pat_[A-Za-z0-9_]{10,}\b|"
    # AWS access keys, Google API keys, Google OAuth access tokens and client secrets.
    r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_-]{30,}|\bya29\.[0-9A-Za-z_-]{10,}|\bGOCSPX-[0-9A-Za-z_-]{10,}",
    re.I,
)
CREDENTIAL_KEY = (
    r"(?:[A-Za-z0-9_-]*?(?:token|secret|password|passwd|api[_-]?key|credential)|authorization)"
)
QUOTED_VALUE = r"(?:\"(?:[^\"\\]|\\.)*\"|'(?:[^'\\]|\\.)*')"
BEARER = re.compile(
    r"(?i)(?:(?<![A-Za-z0-9_-])[\"']?" + CREDENTIAL_KEY + r"[\"']?\s*[:=]\s*"
    r"(?:(?:bearer|basic|token)\s+)?(?:" + QUOTED_VALUE + r"|[^\s,;\"'}]+)"
    r"|(?<![A-Za-z0-9_-])(?:bearer|basic)\s+[^\s,;\"'}]+)"
)
HEX = re.compile(r"\b[0-9a-fA-F]{24,}\b")
B64 = re.compile(r"\b[A-Za-z0-9+/]{40,}={0,2}\b")
UUID = re.compile(
    r"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b"
)
LONGNUM = re.compile(r"(?<![\w-])\d{7,}(?![\w-])")
QUERY = re.compile(r"(?i)(https?://[^\s?#]+)\?[^\s#]*")
PATHS = re.compile(
    r"(?:/private)?(?:/var/folders|/tmp|/home/runner/work|/Users/[^/\s]+|/opt/hostedtoolcache)[^\s:)]*"
)
TIMES = re.compile(
    r"\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z?\b|\b\d{2}:\d{2}:\d{2}(?:\.\d+)?\b"
)
DURATION = re.compile(
    r"\b\d+(?:\.\d+)?\s*(?:ms|s|sec|secs|seconds|m|min|mins|minutes|h|hr|hours)\b", re.I
)
SECURITY = [
    (
        re.compile(
            r"\b(?:sql injection|sqli|xss|csrf|ssrf|rce|remote code execution|path traversal|"
            r"authentication bypass|auth bypass|privilege escalation|idor|insecure deserialization)\b"
            r"[^\n]{0,80}\b(?:fail|error|blocked|detected|vulnerab|found|missing|exploit)",
            re.I,
        ),
        "injection or auth bypass",
    ),
    (
        re.compile(
            r"\b(?:secret|credential|api[ _-]?key|private key|token)\b[^\n]{0,40}\b(?:leak|leaked|exposed|in log|committed)\b",
            re.I,
        ),
        "a secret may be exposed",
    ),
    (
        re.compile(
            r"\b(?:data exposure|cross[- ]tenant|row[- ]level security)\b[^\n]{0,40}\b(?:fail|broken|missing|leak)\b",
            re.I,
        ),
        "a data access control may be broken",
    ),
    (
        re.compile(
            r"\bRLS\b[^\n]{0,40}\b(?:fail|broken|missing|leak)\w*\b|\b(?:missing|fail\w*|broken|leak\w*)\b[^\n]{0,40}\bRLS\b",
            re.I,
        ),
        "a data access control may be broken",
    ),
    (
        re.compile(
            r"\bFAIL\b[^\n]{0,80}\b(?:anon|authenticated)\b[^\n]{0,40}\bcan execute\b",
            re.I,
        ),
        "a data access control may be broken",
    ),
    (
        re.compile(
            r"\bMISSING\b[^\n]{0,40}\b(?:PUBLIC|anon|authenticated)\b[^\n]{0,40}\brevoke\b"
            r"[^\n]{0,60}\bSECURITY DEFINER\b"
            r"|\bFAIL\b[^\n]{0,80}\bpublic function\b[^\n]{0,80}\b(?:anon|authenticated)\b"
            r"[^\n]{0,40}\bgrant\b",
            re.I,
        ),
        "a data access control may be broken",
    ),
]


def scrub(text, limit=4000):
    text = str(text or "")
    text = QUERY.sub(r"\1?[redacted]", text)
    text = EMAIL.sub("[email]", text)
    text = JWT.sub("[token]", text)
    text = KEY.sub("[key]", text)
    text = BEARER.sub("[credential]", text)
    text = UUID.sub("[uuid]", text)
    text = HEX.sub("[hex]", text)
    text = B64.sub("[base64]", text)
    text = PHONE.sub("[phone]", text)
    text = LONGNUM.sub("[number]", text)
    text = PATHS.sub("[path]", text)
    text = TIMES.sub("[time]", text)
    text = DURATION.sub("[duration]", text)
    text = re.sub(
        r"\[(?:email|token|key|uuid|hex|base64|phone|number|path|time|duration|credential)\]"
        r"(?:\s*\[(?:email|token|key|uuid|hex|base64|phone|number|path|time|duration|credential)\])+",
        lambda m: m.group(0).split()[0],
        text,
    )
    text = re.sub(r"`{3,}", "[backticks]", text)
    return "\n".join(line.rstrip() for line in text.splitlines())[:limit].strip()


def normalise_error(text):
    line = next((line.strip() for line in (text or "").splitlines() if line.strip()), "")
    line = scrub(line, 500)
    line = re.sub(r"\b[0-9a-f]{7,40}\b", "[sha]", line, flags=re.I)
    line = re.sub(r"\b\d+(?:\.\d+)?\b", "[n]", line)
    return re.sub(r"\s+", " ", line)[:240]


def fingerprint(repo, workflow, job="", step="", error="", branch=""):
    raw = "|".join(
        str(x or "").strip().lower()
        for x in (repo, workflow, job, step, branch, normalise_error(error))
    )
    return hashlib.sha256(raw.encode()).hexdigest()


def security_reason(text):
    for rx, why in SECURITY:
        if rx.search(text or ""):
            return why
    return None


def error_block(text, limit=20):
    """Only error and stack lines from the first error, never a whole log. Sensitive lines are redacted."""
    lines = (text or "").splitlines()
    start = None
    for i, line in enumerate(lines):
        if re.search(
            r"(?i)\b(error|failed|failure|fatal|panic|exception|traceback|✗|✘)\b|^\s*E\s{2,}", line
        ):
            start = i
            break
    if start is None:
        return scrub("\n".join(lines[-limit:]), 4000)
    keep = re.compile(
        r"(?i)(error|exception|fatal|panic|traceback|failed|failure|assert|expected|received|"
        r"^\s*(?:at|#\d+)\s|file \"|line \d+|node_modules|(?:^|[\s(])(?:src|apps|packages|lib|tests?)/)"
    )
    sensitive = re.compile(
        r"(?i)\b(cookie|set-cookie|authorization|request body|response body|headers?|"
        r"env(?:ironment)?(?: variable)?|password|secret|token|api[_-]?key)\b"
    )
    block = []
    for line in lines[start : start + limit * 4]:
        if len(block) >= limit:
            break
        if not keep.search(line):
            continue
        block.append("[redacted line]" if sensitive.search(line) else line)
    return scrub("\n".join(block) or lines[start], 4000)


# --------------------------------------------------------------------------- GitHub API
class _SafeRedirect(urllib.request.HTTPRedirectHandler):
    """Follow GitHub's log redirect but never forward the token to the blob host."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if (
            new is not None
            and urllib.parse.urlparse(newurl).netloc != urllib.parse.urlparse(req.full_url).netloc
        ):
            new.remove_header("Authorization")
        return new


OPENER = urllib.request.build_opener(_SafeRedirect)


def api(method, path, data=None, raw=False, binary=False, timeout=30):
    url = path if path.startswith("http") else API + path
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "kame-incident-intake",
    }
    if TOKEN:
        headers["Authorization"] = f"Bearer {TOKEN}"
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=body, headers=headers, method=method)  # noqa: S310
    try:
        with OPENER.open(req, timeout=timeout) as res:
            payload = res.read()
            if binary:
                return res.status, dict(res.headers), payload
            return (
                res.status,
                dict(res.headers),
                (
                    payload.decode(errors="replace")
                    if raw
                    else (json.loads(payload) if payload else None)
                ),
            )
    except urllib.error.HTTPError as exc:
        if exc.code == 304:
            return 304, dict(exc.headers), None
        detail = ""
        try:
            detail = exc.read().decode(errors="replace")[:300]
        except Exception:  # noqa: S110
            pass
        raise RuntimeError(f"{method} {path}: {exc.code} {detail}") from exc


def is_not_found(exc):
    """A label/comment that is already gone answers 404; anything else is a real failure."""
    return " 404 " in str(exc)


def write(method, path, data=None):
    time.sleep(1)  # GitHub's guidance: at least one second between writes
    return api(method, path, data)


def ensure_labels():
    rows, page = [], 1
    while page <= 3:
        _, _, batch = api("GET", f"/repos/{REPO}/labels?per_page=100&page={page}")
        rows += batch or []
        if not batch or len(batch) < 100:
            break
        page += 1
    have = {row["name"] for row in rows or []}
    for name, color, description in LABELS:
        if name not in have:
            try:
                write(
                    "POST",
                    f"/repos/{REPO}/labels",
                    {"name": name, "color": color, "description": description},
                )
            except RuntimeError:
                pass  # racing another run created it; fine


def open_incidents():
    out, page = [], 1
    while page <= 50:
        _, _, rows = api(
            "GET", f"/repos/{REPO}/issues?labels=incident&state=open&per_page=100&page={page}"
        )
        out += [row for row in rows or [] if "pull_request" not in row]
        if not rows or len(rows) < 100:
            break
        page += 1
    return out


def deployment_ids(body):
    """The Vercel deployments a `deploy` incident names; empty for any other source."""
    source = re.search(r"<!-- incident-source: (\S+) -->", body)
    if not source or source.group(1) != "deploy":
        return set()
    return set(re.findall(r"\bdpl_[A-Za-z0-9]+\b", body))


def find_issue(fp, body):
    incidents = open_incidents()
    for issue in incidents:
        if f"<!-- incident-fp: {fp} -->" in (issue.get("body") or ""):
            return issue
    # The kame-ops Vercel poller files the same failed deployment under its id, not under this hash.
    ids = deployment_ids(body)
    for issue in incidents:
        if ids & deployment_ids(issue.get("body") or ""):
            return issue
    # A closed issue for the same fingerprint is reopened: one issue per problem, not one per occurrence.
    query = urllib.parse.quote(f'repo:{REPO} label:incident "incident-fp: {fp}"')
    last_error = None
    for _ in range(3):
        try:
            _, _, found = api("GET", f"/search/issues?q={query}&per_page=10")
            for issue in (found or {}).get("items") or []:
                if f"<!-- incident-fp: {fp} -->" in (issue.get("body") or ""):
                    return issue
            return None
        except Exception as exc:  # retry, then propagate: not found != search failed
            last_error = exc
            time.sleep(2)
    raise RuntimeError(f"incident fingerprint search failed: {last_error}")


def labels_for(source, priority):
    return [
        "incident",
        "incident:new",
        "agent-found",
        f"source:{source}",
        f"priority:{priority.lower()}",
    ]


def safe_url(url):
    """A GitHub/Vercel link without userinfo, query, or fragment; do not run it through the number scrubber."""
    parts = urllib.parse.urlsplit(str(url or ""))
    netloc = parts.netloc.rpartition("@")[2]
    return urllib.parse.urlunsplit((parts.scheme, netloc, parts.path, "", ""))[:800]


COUNT_LINE_RE = re.compile(r"(?m)^(- (?:Occurrences|Times filed by the intake): )(\d+)")
LAST_FAILURE_RE = re.compile(r"<!-- incident-last-failure: ([^\s]*) -->")
SOURCE_LINE_RE = re.compile(r"(?m)^<!-- incident-source: [^\n]*-->$")
FP_LINE_RE = re.compile(r"(?m)^<!-- incident-fp: [^\n]*-->$")


def failure_event_token(event_at, event_id, attempt=None):
    """Sortable identity of a source event: timestamp, id, and optional attempt, safe for a hidden marker."""
    at = re.sub(r"[^0-9A-Za-z:+\-.]", "", str(event_at or ""))
    ident = re.sub(r"[^0-9]", "", str(event_id if event_id is not None else ""))
    try:
        number = int(attempt or 0)
    except (TypeError, ValueError):
        number = 0
    if not at and not ident:
        return ""
    if number:
        return f"{at}|{ident}|{number}"
    return f"{at}|{ident}"


def event_sort_key(token):
    parts = str(token or "").split("|")
    at = parts[0] if parts else ""
    try:
        ident = int(parts[1]) if len(parts) > 1 and parts[1] else 0
    except ValueError:
        ident = 0
    try:
        attempt = int(parts[2]) if len(parts) > 2 and parts[2] else 0
    except ValueError:
        attempt = 0
    return (at, ident, attempt)


def failure_event_from_body(body):
    match = LAST_FAILURE_RE.search(body or "")
    return match.group(1) if match else ""


def with_failure_event(body, token):
    """Record the latest failure event without lowering it when an older failure arrives late."""
    if not token:
        return body
    existing = failure_event_from_body(body)
    if existing and event_sort_key(token) <= event_sort_key(existing):
        return body
    line = f"<!-- incident-last-failure: {token} -->"
    if existing:
        return LAST_FAILURE_RE.sub(line, body, count=1)
    if SOURCE_LINE_RE.search(body or ""):
        return SOURCE_LINE_RE.sub(lambda m: f"{m.group(0)}\n{line}", body, count=1)
    if FP_LINE_RE.search(body or ""):
        return FP_LINE_RE.sub(lambda m: f"{m.group(0)}\n{line}", body, count=1)
    return f"{line}\n{body}"


def body_for(source, title, url, sha, branch, workflow, error, fp, priority, failure_event=""):
    url = safe_url(url)
    lines = [
        f"<!-- incident-fp: {fp} -->",
        f"<!-- incident-source: {source} -->",
    ]
    if failure_event:
        lines.append(f"<!-- incident-last-failure: {failure_event} -->")
    return "\n".join(
        lines
        + [
            "## What happened",
            title,
            "",
            "## Where",
            f"- Run or deploy: {url or '(no link)'}",
            f"- Source: {source}",
            f"- Workflow: `{workflow or 'unknown'}`",
            f"- Branch: `{branch or 'unknown'}`",
            f"- Commit: `{(sha or 'unknown')[:12]}`",
            f"- First seen: {time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}",
            "- Occurrences: 1",
            "",
            "## First error (scrubbed)",
            "```text",
            error or "(no error text was available; open the run)",
            "```",
            "",
            "## Status",
            "- [ ] Triage   - [ ] Reproduced   - [ ] Root cause   - [ ] Fix PR   - [ ] Verified",
            "Round: 0 of 3",
            "",
            f"_Opened by the Kame incident intake ({priority}). Agents update this issue; humans can comment or add "
            "`no-agent` to stop them._",
        ]
    )


def title_for(source, workflow, branch, name=""):
    if source == "deploy":
        return f"Incident: production deploy failed ({name or workflow})"
    return f"Incident: {workflow or 'workflow'} failed on {branch or 'a base branch'}"


def update_occurrence(issue, url, sha, source, priority, failure_event=""):
    # Re-read right before counting so a concurrent repeat is not lost to a stale body.
    try:
        _, _, fresh = api("GET", f"/repos/{REPO}/issues/{issue['number']}")
        issue = fresh or issue
    except Exception:
        pass
    body = issue.get("body") or ""
    count = 1
    m = COUNT_LINE_RE.search(body)
    if m:
        count = int(m.group(2)) + 1
    comments = []
    page = 1
    while page <= 3:
        _, _, rows = api(
            "GET", f"/repos/{REPO}/issues/{issue['number']}/comments?per_page=100&page={page}"
        )
        comments += rows or []
        if not rows or len(rows) < 100:
            break
        page += 1
    existing = next(
        (c for c in reversed(comments) if "<!-- incident-occurrence -->" in (c.get("body") or "")),
        None,
    )
    text = "\n".join(
        [
            "<!-- incident-occurrence -->",
            f"Occurrence {count}: the same failure happened again",
            "",
            f"- Run: {url or '(no link)'}",
            f"- Commit: `{(sha or 'unknown')[:12]}`",
            f"- At: {time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}",
        ]
    )
    # Editing in place does not notify watchers; a new comment at most every six hours.
    recent = False
    if existing:
        try:
            updated = calendar.timegm(
                time.strptime(existing["updated_at"][:19], "%Y-%m-%dT%H:%M:%S")
            )
            recent = time.time() - updated < 6 * 3600
        except Exception:
            recent = False
    if existing and recent:
        write("PATCH", f"/repos/{REPO}/issues/comments/{existing['id']}", {"body": text})
    else:
        write("POST", f"/repos/{REPO}/issues/{issue['number']}/comments", {"body": text})
    # A repeat clears "recovered" and keeps the highest priority seen (a repeat cannot lower a P0 to a P2).
    current = {label["name"] for label in issue.get("labels") or []}
    ranks = {"p0": 0, "p1": 1, "p2": 2}
    seen = [x.split(":", 1)[1].lower() for x in current if x.startswith("priority:")]
    best = min([*seen, priority.lower()], key=lambda x: ranks.get(x, 9))
    if "incident:recovered" in current:
        try:
            api("DELETE", f"/repos/{REPO}/issues/{issue['number']}/labels/incident:recovered")
        except RuntimeError as exc:
            if not is_not_found(exc):
                raise
    for old in [x for x in current if x.startswith("priority:") and x != f"priority:{best}"]:
        try:
            api(
                "DELETE", f"/repos/{REPO}/issues/{issue['number']}/labels/{urllib.parse.quote(old)}"
            )
        except RuntimeError as exc:
            if not is_not_found(exc):
                raise
    if f"priority:{best}" not in current:
        write(
            "POST",
            f"/repos/{REPO}/issues/{issue['number']}/labels",
            {"labels": [f"priority:{best}"]},
        )
    # Keep the body's count in step with the occurrence comment, never lowering a newer count
    # written by a concurrent repeat.
    try:
        _, _, latest = api("GET", f"/repos/{REPO}/issues/{issue['number']}")
        latest_body = (latest or {}).get("body") or body
        latest_match = COUNT_LINE_RE.search(latest_body)
        final_count = max(count, int(latest_match.group(2)) if latest_match else 0)
    except Exception:
        latest_body = body
        final_count = count
    new_body = COUNT_LINE_RE.sub(rf"\g<1>{final_count}", latest_body)
    new_body = with_failure_event(new_body, failure_event)
    if new_body != latest_body:
        write("PATCH", f"/repos/{REPO}/issues/{issue['number']}", {"body": new_body})
    # A recovery label may have landed after the initial read; a newer failure must leave the incident active.
    try:
        _, _, final = api("GET", f"/repos/{REPO}/issues/{issue['number']}")
    except Exception:
        final = None
    final_labels = {label["name"] for label in (final or {}).get("labels") or []}
    if final is not None and "incident:recovered" in final_labels:
        try:
            api("DELETE", f"/repos/{REPO}/issues/{issue['number']}/labels/incident:recovered")
        except RuntimeError as exc:
            if not is_not_found(exc):
                raise


def file_issue(source, title, body, priority):
    fp_match = re.search(r"<!--\s*incident-fp:\s*([0-9a-f]+)\s*-->", body)
    fp = fp_match.group(1) if fp_match else ""
    security = security_reason(body)
    if security:
        return create_advisory(security)
    ensure_labels()
    issue = find_issue(fp, body)
    if issue:
        state = (issue.get("state") or "").lower()
        if state == "closed":
            write("PATCH", f"/repos/{REPO}/issues/{issue['number']}", {"state": "open"})
            # A reopened issue is a new problem again: clear the old stage and put it back in triage.
            keep = []
            for label in issue.get("labels") or []:
                if label["name"].startswith("incident:"):
                    if label["name"] != "incident:new":
                        try:
                            api(
                                "DELETE",
                                f"/repos/{REPO}/issues/{issue['number']}/labels/{urllib.parse.quote(label['name'])}",
                            )
                        except RuntimeError as exc:
                            if not is_not_found(exc):
                                raise
                else:
                    keep.append(label)
            issue["labels"] = keep
            write(
                "POST",
                f"/repos/{REPO}/issues/{issue['number']}/labels",
                {"labels": ["incident:new"]},
            )
        update_occurrence(
            issue,
            extract(body, "Run or deploy"),
            extract(body, "Commit"),
            source,
            priority,
            failure_event_from_body(body),
        )
        return {"updated": issue["number"]}
    row = write(
        "POST",
        f"/repos/{REPO}/issues",
        {"title": title[:240], "body": body, "labels": labels_for(source, priority)},
    )[2]
    kept = dedupe(fp, row["number"])
    if kept != row["number"]:
        return {"duplicate": kept}
    print(f"filed {REPO}#{row['number']} for {fp}")
    return {"created": row["number"]}


def dedupe(fp, mine):
    """Two events can race past the find check. Keep the oldest open issue for the fingerprint and close the rest."""
    same = [
        issue
        for issue in open_incidents()
        if f"<!-- incident-fp: {fp} -->" in (issue.get("body") or "")
    ]
    if len(same) < 2:
        return mine
    survivor = min(same, key=lambda issue: issue["number"])
    keep = survivor["number"]
    survivor_body = survivor.get("body") or ""
    latest_token = failure_event_from_body(survivor_body)
    for issue in same:
        token = failure_event_from_body(issue.get("body") or "")
        if token and (not latest_token or event_sort_key(token) > event_sort_key(latest_token)):
            latest_token = token
    if latest_token and latest_token != failure_event_from_body(survivor_body):
        merged_body = with_failure_event(survivor_body, latest_token)
        if merged_body != survivor_body:
            write("PATCH", f"/repos/{REPO}/issues/{keep}", {"body": merged_body})
    for issue in same:
        if issue["number"] == keep:
            continue
        write(
            "POST",
            f"/repos/{REPO}/issues/{issue['number']}/comments",
            {"body": f"Duplicate of #{keep}: same fingerprint. Closed by the incident intake."},
        )
        write("PATCH", f"/repos/{REPO}/issues/{issue['number']}", {"state": "closed"})
    return keep


def extract(body, field):
    m = re.search(rf"(?m)^- {re.escape(field)}: (.*)$", body or "")
    if not m:
        return ""
    value = m.group(1).strip()
    if value.startswith("`") and value.endswith("`"):
        value = value[1:-1]
    return value if value not in ("(no link)", "unknown") else ""


def create_advisory(reason):
    """Security-class failures stay private. The Actions token cannot open a repository advisory, so no public
    issue is created; the run is marked red with no details so a maintainer opens it and handles it privately."""
    print(
        f"::error::Security-class failure detected ({reason}); no public issue was created. "
        "Open this run and handle it privately."
    )
    raise SystemExit(3)


def recover(source, workflow, branch, success_at="", success_id="", success_attempt=None):
    """A later success of the same workflow/branch marks still-new incidents as recovered. Nothing is closed by code.

    An incident is only recovered when the success follows its latest recorded failure event; a delayed success
    must not recover a newer failure. The issue is re-read right before and right after the label write so a
    concurrent newer failure cannot leave the recovered label behind.
    """
    success_token = failure_event_token(success_at, success_id, success_attempt)
    success_key = event_sort_key(success_token) if success_token else None

    def eligible(issue):
        labels = {label["name"] for label in issue.get("labels") or []}
        if "incident:new" not in labels or "incident:recovered" in labels:
            return False
        body = issue.get("body") or ""
        if f"<!-- incident-source: {source} -->" not in body:
            return False
        if workflow and f"- Workflow: `{workflow}`" not in body:
            return False
        if branch and f"- Branch: `{branch}`" not in body:
            return False
        failure_token = failure_event_from_body(body)
        if failure_token:
            if success_key is None or success_key <= event_sort_key(failure_token):
                return False
        return True

    for issue in open_incidents():
        if not eligible(issue):
            continue
        number = issue["number"]
        try:
            _, _, fresh = api("GET", f"/repos/{REPO}/issues/{number}")
        except Exception:
            fresh = None
        if fresh is not None and not eligible(fresh):
            continue
        write(
            "POST",
            f"/repos/{REPO}/issues/{number}/labels",
            {"labels": ["incident:recovered"]},
        )
        print(f"marked {number} recovered")
        try:
            _, _, check = api("GET", f"/repos/{REPO}/issues/{number}")
        except Exception:
            check = None
        if check is not None and not eligible_with_recovered(check, source, workflow, branch, success_key):
            try:
                api("DELETE", f"/repos/{REPO}/issues/{number}/labels/incident:recovered")
            except RuntimeError as exc:
                if not is_not_found(exc):
                    raise
            print(f"cleared stale recovery on {number}")


def eligible_with_recovered(issue, source, workflow, branch, success_key):
    """After marking recovered, keep it only if the issue's latest failure is still older than the success."""
    body = issue.get("body") or ""
    if f"<!-- incident-source: {source} -->" not in body:
        return False
    if workflow and f"- Workflow: `{workflow}`" not in body:
        return False
    if branch and f"- Branch: `{branch}`" not in body:
        return False
    failure_token = failure_event_from_body(body)
    if failure_token:
        if success_key is None or success_key <= event_sort_key(failure_token):
            return False
    return True


# --------------------------------------------------------------------------- failures
def _norm_log_name(value):
    return re.sub(r"[^a-z0-9]+", "", (value or "").lower())


def fetch_job_logs(run_id, job, attempt=None):
    """Per-job log, then the run ZIP for the same attempt; "" when neither is available."""
    try:
        _, _, logs = api("GET", f"/repos/{REPO}/actions/jobs/{job['id']}/logs", raw=True)
        if logs:
            return logs
    except Exception:
        pass
    try:
        suffix = f"/attempts/{attempt}" if attempt else ""
        _, _, blob = api("GET", f"/repos/{REPO}/actions/runs/{run_id}{suffix}/logs", binary=True)
        zf = zipfile.ZipFile(io.BytesIO(blob))
        names = zf.namelist()
        if not names:
            return ""
        target = _norm_log_name(job.get("name", ""))
        matches = []
        if target:
            matches = [
                n
                for n in names
                if _norm_log_name(n.split("/", 1)[0]) == target or target in _norm_log_name(n)
            ]
        if not matches:
            if len(names) == 1:
                matches = names
            else:
                return ""
        return "\n".join(zf.read(n).decode(errors="replace") for n in matches)
    except Exception:
        return ""


def find_failure(run_id, attempt=None):
    jobs, page = [], 1
    suffix = f"/attempts/{attempt}" if attempt else ""
    while page <= 3:
        _, _, data = api(
            "GET", f"/repos/{REPO}/actions/runs/{run_id}{suffix}/jobs?per_page=100&page={page}"
        )
        page_jobs = (data or {}).get("jobs") or []
        jobs += page_jobs
        if len(page_jobs) < 100:
            break
        page += 1
    bad = [j for j in jobs if (j.get("conclusion") or "") in ("failure", "timed_out")]
    if not bad:
        return "", "", "", "", "", False
    logs_by_job = {}
    unavailable = False
    for bad_job in bad:
        job_logs = fetch_job_logs(run_id, bad_job, attempt)
        if not job_logs:
            unavailable = True
        logs_by_job[bad_job["id"]] = job_logs
    job = bad[0]
    step = next(
        (
            s
            for s in job.get("steps") or []
            if (s.get("conclusion") or "") in ("failure", "timed_out")
        ),
        {},
    )
    first_logs = logs_by_job.get(job["id"], "")
    all_logs = "\n".join(logs_by_job.get(j["id"], "") for j in bad)
    return (
        job.get("name") or "",
        step.get("name") or "",
        error_block(first_logs),
        first_logs,
        all_logs,
        unavailable,
    )


def workflow_failure(run):
    if (run.get("conclusion") or "") not in ("failure", "timed_out"):
        return
    if run.get("event") == "pull_request" or run.get("head_branch") not in BASES:
        # PR branches belong to the PR watch. A scheduled or manual run must still be on a base branch.
        if run.get("event") not in ("schedule", "workflow_dispatch"):
            return
        if run.get("head_branch") not in BASES:
            return
    if WORKFLOWS and run.get("name") not in WORKFLOWS:
        return
    attempt = run.get("run_attempt")
    job, step, error, logs, all_logs, logs_unavailable = find_failure(run["id"], attempt)
    if logs_unavailable and job:
        # Without the failed logs we cannot classify security failures; refuse to publish.
        raise RuntimeError(
            f"Failure logs unavailable for run {run['id']} attempt {attempt}; refusing to publish an unclassified incident"
        )
    # A security marker can sit outside the 20-line excerpt or in another failed job: classify
    # every failed job's full log before any public write.
    reason = security_reason(all_logs or logs or error)
    if reason:
        create_advisory(reason)
        return
    fp = fingerprint(
        REPO,
        run.get("name") or run.get("path") or "",
        job,
        step,
        error,
        run.get("head_branch") or "",
    )
    name = (run.get("name") or "").lower()
    if run.get("event") == "schedule":
        priority = "P0" if name == "uptime" else "P2"
    else:
        priority = "P1"
    failure_event = failure_event_token(run_event_at(run), run.get("id"), run_attempt(run))
    body = body_for(
        "ci",
        f'{run.get("name")} > {job} > "{step}" failed on `{run.get("head_branch")}`.',
        run.get("html_url"),
        run.get("head_sha"),
        run.get("head_branch"),
        run.get("name"),
        error,
        fp,
        priority,
        failure_event,
    )
    file_issue("ci", title_for("ci", run.get("name"), run.get("head_branch")), body, priority)
    success = newer_success_run(run)
    if success:
        recover(
            "ci",
            run.get("name") or "",
            run.get("head_branch") or "",
            run_event_at(success),
            success.get("id"),
            run_attempt(success),
        )


def run_event_at(run):
    return (
        run.get("created_at")
        or run.get("run_started_at")
        or run.get("updated_at")
        or ""
    )


def run_attempt(run):
    try:
        return int(run.get("run_attempt") or 1)
    except (TypeError, ValueError):
        return 1


def newer_success_run(run):
    """A later success may have been processed before this failure; return the newest one to reconcile with."""
    workflow_id = run.get("workflow_id")
    branch = run.get("head_branch") or ""
    if not workflow_id or not branch:
        return None
    failure_key = event_sort_key(
        failure_event_token(run_event_at(run), run.get("id"), run_attempt(run))
    )
    newest, newest_key = None, None
    try:
        _, _, data = api(
            "GET",
            f"/repos/{REPO}/actions/workflows/{workflow_id}/runs?branch={urllib.parse.quote(branch)}&per_page=20",
        )
        for other in (data or {}).get("workflow_runs") or []:
            if (other.get("conclusion") or "") != "success":
                continue
            if (other.get("head_repository") or {}).get("full_name") not in (None, REPO):
                continue
            if other.get("event") not in ("push", "schedule", "workflow_dispatch"):
                continue
            other_key = event_sort_key(
                failure_event_token(run_event_at(other), other.get("id"), run_attempt(other))
            )
            if other_key <= failure_key:
                continue
            if newest_key is None or other_key > newest_key:
                newest, newest_key = other, other_key
    except Exception:
        return None
    return newest


def newer_success_exists(run):
    """A later success may have been processed before this failure; reconcile if so."""
    return newer_success_run(run) is not None


def production_env(environment):
    env = (environment or "").lower()
    return any(env == x or env.startswith(x + " ") or env.startswith(x + " -") for x in DEPLOY_ENVS)


def status_event_at(status, deployment=None):
    deployment = deployment or {}
    return (
        status.get("created_at")
        or status.get("updated_at")
        or deployment.get("created_at")
        or ""
    )


def deployment_failure(status, deployment=None):
    state = (status.get("state") or "").lower()
    deployment = deployment or status.get("deployment") or {}
    environment = (deployment.get("environment") or status.get("environment") or "").lower()
    if state not in ("failure", "error"):
        return
    if DEPLOY_ENVS and not production_env(environment):
        return
    raw_text = "\n".join(
        filter(None, [status.get("description") or "", status.get("target_url") or ""])
    )
    security = security_reason(raw_text)
    if security:
        create_advisory(security)
        return
    text = scrub(raw_text, 2000)
    # The URL changes every deploy; it must not split the fingerprint.
    fp = fingerprint(
        REPO,
        "deploy",
        environment,
        state,
        status.get("description") or state,
    )
    failure_event = failure_event_token(status_event_at(status, deployment), status.get("id"))
    body = body_for(
        "deploy",
        f"Production deploy failed in {environment or 'production'} on `{deployment.get('ref') or ''}`.",
        status.get("target_url") or status.get("log_url"),
        deployment.get("sha"),
        deployment.get("ref"),
        environment or "production",
        text,
        fp,
        "P0",
        failure_event,
    )
    file_issue(
        "deploy",
        title_for("deploy", "production deploy", deployment.get("ref"), deployment.get("ref")),
        body,
        "P0",
    )
    success = newer_success_deployment(status, deployment, environment or "production")
    if success:
        success_status, success_deployment = success
        recover(
            "deploy",
            environment or "production",
            "",
            status_event_at(success_status, success_deployment),
            success_status.get("id"),
        )


def newer_success_deployment(status, deployment, environment):
    """A later production deploy success may have been processed before this failure; find the newest one."""
    failure_key = event_sort_key(
        failure_event_token(status_event_at(status, deployment), status.get("id"))
    )
    newest, newest_key = None, None
    try:
        _, _, rows = api(
            "GET",
            f"/repos/{REPO}/deployments?environment={urllib.parse.quote(environment)}&per_page=20",
        )
        for candidate in rows or []:
            if DEPLOY_ENVS and not production_env(candidate.get("environment") or environment):
                continue
            deployment_id = candidate.get("id")
            if not deployment_id:
                continue
            _, _, statuses = api(
                "GET",
                f"/repos/{REPO}/deployments/{deployment_id}/statuses?per_page=100",
            )
            for other in statuses or []:
                if (other.get("state") or "").lower() != "success":
                    continue
                other_key = event_sort_key(
                    failure_event_token(status_event_at(other, candidate), other.get("id"))
                )
                if other_key <= failure_key:
                    continue
                if newest_key is None or other_key > newest_key:
                    newest, newest_key = (other, candidate), other_key
    except Exception:
        return None
    return newest


def main():
    if not REPO or not TOKEN:
        print("::error::incident intake needs GITHUB_REPOSITORY and GITHUB_TOKEN")
        return 2
    if not EVENT_PATH or not os.path.exists(EVENT_PATH):
        print("::error::incident intake has no event payload")
        return 2
    with open(EVENT_PATH) as handle:
        event = json.load(handle)
    if EVENT_NAME == "workflow_run":
        run = event.get("workflow_run") or {}
        if (run.get("conclusion") or "") == "success":
            # Only this repo's own base-branch push/schedule/manual run can mark an incident recovered.
            same_repo = (run.get("head_repository") or {}).get("full_name") in (None, REPO)
            if same_repo and run.get("event") in ("push", "schedule", "workflow_dispatch"):
                event_at, event_id = run_event_at(run), run.get("id")
                event_attempt = run_attempt(run)
                if failure_event_token(event_at, event_id, event_attempt):
                    recover(
                        "ci", run.get("name"), run.get("head_branch"), event_at, event_id, event_attempt
                    )
                else:
                    recover("ci", run.get("name"), run.get("head_branch"))
        else:
            workflow_failure(run)
    elif EVENT_NAME == "deployment_status":
        status = event.get("deployment_status") or {}
        deployment = event.get("deployment") or {}
        environment = (deployment.get("environment") or status.get("environment") or "").lower()
        if (status.get("state") or "").lower() == "success":
            if environment:
                event_at, event_id = status_event_at(status, deployment), status.get("id")
                if failure_event_token(event_at, event_id):
                    recover("deploy", environment, "", event_at, event_id)
                else:
                    recover("deploy", environment, "")
        else:
            deployment_failure(status, deployment)
    else:
        print(f"ignored event {EVENT_NAME}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
