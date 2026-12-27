"""Defensive security log analyzer module."""

from __future__ import annotations

import re
from collections import Counter
from typing import Any

IPV4_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
LEVEL_RE = re.compile(r"\b(ERROR|ERR|CRITICAL|CRIT|WARN|WARNING|INFO|DEBUG|FAILED|UNAUTHORIZED|DENIED|FORBIDDEN)\b", re.I)
STATUS_RE = re.compile(r"\s(401|403|404|429|500|502|503)\s")


def run_log_analysis(log_text: str) -> dict[str, Any]:
    """Summarize log levels, top source IPs, HTTP error codes, and auth anomaly counts."""
    lines = [ln for ln in log_text.splitlines() if ln.strip()]
    if not lines:
        return {"ok": False, "error": "No log lines provided."}

    levels: Counter[str] = Counter()
    ips: Counter[str] = Counter()
    statuses: Counter[str] = Counter()
    suspicious_lines: list[str] = []

    keywords = ("failed password", "unauthorized", "invalid user", "sql injection", "xss", "denied", "brute")

    for line in lines[:5000]:
        for match in LEVEL_RE.findall(line):
            levels[match.upper()] += 1
        for ip in IPV4_RE.findall(line):
            ips[ip] += 1
        for st in STATUS_RE.findall(line):
            statuses[st] += 1
        low = line.lower()
        if any(k in low for k in keywords) and len(suspicious_lines) < 15:
            suspicious_lines.append(line[:200])

    return {
        "ok": True,
        "total_lines": len(lines),
        "level_counts": dict(levels.most_common(10)),
        "http_error_statuses": dict(statuses.most_common(10)),
        "top_ips": [{"ip": ip, "count": cnt} for ip, cnt in ips.most_common(10)],
        "flagged_event_count": len(suspicious_lines),
        "flagged_samples": suspicious_lines,
    }
