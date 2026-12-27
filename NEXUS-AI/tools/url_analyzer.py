"""Static URL safety and structural analyzer."""

from __future__ import annotations

import ipaddress
import re
from typing import Any
from urllib.parse import parse_qs, urlparse

SUSPICIOUS_TOKENS = (
    "login",
    "verify",
    "account",
    "update",
    "secure",
    "signin",
    "bank",
    "confirm",
    "password",
    "reset",
)


def run_url_analysis(url: str) -> dict[str, Any]:
    """Inspect a URL without fetching it (safe static phishing/structure heuristics)."""
    raw = url.strip()
    if not raw:
        return {"ok": False, "error": "URL cannot be empty."}

    parsed = urlparse(raw if "://" in raw else f"https://{raw}")
    host = (parsed.hostname or "").lower()
    if not host:
        return {"ok": False, "error": "Could not extract hostname from URL."}

    findings: list[str] = []
    if parsed.scheme != "https":
        findings.append("Uses unencrypted scheme (non-HTTPS).")
    if "@" in raw:
        findings.append("Contains '@' authority separator (common obfuscation).")
    if "xn--" in host:
        findings.append("Uses Punycode/IDN domain (check for homograph spoofing).")
    if host.count(".") >= 4:
        findings.append("Deeply nested subdomain chain.")
    try:
        ipaddress.ip_address(host)
        findings.append("Uses raw IP address instead of domain name.")
    except ValueError:
        pass
    if len(raw) > 120:
        findings.append("Unusually long URL length (>120 chars).")
    if re.search(r"%[0-9a-fA-F]{2}", parsed.path):
        findings.append("Contains percent-encoded characters in path.")

    lowered_full = raw.lower()
    matched_keywords = [tok for tok in SUSPICIOUS_TOKENS if tok in lowered_full]
    if matched_keywords:
        findings.append(f"Contains sensitive auth keywords: {', '.join(matched_keywords)}")

    query_params = parse_qs(parsed.query)
    return {
        "ok": True,
        "scheme": parsed.scheme,
        "host": host,
        "port": parsed.port,
        "path": parsed.path or "/",
        "query_param_keys": sorted(query_params.keys()),
        "fragment": parsed.fragment or None,
        "risk_indicators": findings,
        "risk_level": "elevated" if len(findings) >= 2 else ("low" if findings else "nominal"),
    }
