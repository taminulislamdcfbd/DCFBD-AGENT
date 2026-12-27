"""HTTP security header analyzer module with stdlib fallback."""

from __future__ import annotations

import urllib.error
import urllib.request
from typing import Any
from urllib.parse import urlparse

try:
    import requests
except ImportError:
    requests = None  # type: ignore[assignment]

RECOMMENDED_HEADERS = {
    "strict-transport-security": "Enforces HTTPS via HSTS.",
    "content-security-policy": "Mitigates XSS and injection attacks.",
    "x-content-type-options": "Prevents MIME-type sniffing (should be nosniff).",
    "x-frame-options": "Protects against clickjacking.",
    "referrer-policy": "Controls Referer header leakage.",
    "permissions-policy": "Restricts browser APIs (camera, mic, geolocation).",
}


def run_header_analysis(url: str, timeout: int = 10) -> dict[str, Any]:
    """Fetch headers for an authorized HTTPS/HTTP URL and audit security posture."""
    target = url.strip()
    if not target.startswith(("http://", "https://")):
        target = f"https://{target}"

    parsed = urlparse(target)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return {"ok": False, "error": "Only valid http/https URLs are supported."}

    final_url = target
    status_code = 0
    raw_headers: dict[str, str] = {}

    if requests is not None:
        try:
            resp = requests.head(target, allow_redirects=True, timeout=timeout)
            if resp.status_code == 405:
                resp = requests.get(target, allow_redirects=True, timeout=timeout, stream=True)
                resp.close()
            final_url = resp.url
            status_code = resp.status_code
            raw_headers = dict(resp.headers.items())
        except requests.RequestException as exc:
            return {"ok": False, "url": target, "error": f"Request failed: {exc}"}
    else:
        req = urllib.request.Request(target, method="HEAD", headers={"User-Agent": "NEXUS-AI/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                final_url = resp.geturl()
                status_code = resp.status
                raw_headers = dict(resp.headers.items())
        except urllib.error.HTTPError as exc:
            final_url = exc.geturl() or target
            status_code = exc.code
            raw_headers = dict(exc.headers.items()) if exc.headers else {}
        except urllib.error.URLError as exc:
            return {"ok": False, "url": target, "error": f"Request failed: {exc.reason}"}

    lower_headers = {k.lower(): v for k, v in raw_headers.items()}
    present: dict[str, str] = {}
    missing: list[dict[str, str]] = []

    for header, purpose in RECOMMENDED_HEADERS.items():
        if header in lower_headers:
            present[header] = lower_headers[header]
        else:
            missing.append({"header": header, "purpose": purpose})

    score = round((len(present) / len(RECOMMENDED_HEADERS)) * 100)
    return {
        "ok": True,
        "url": final_url,
        "status_code": status_code,
        "security_score": f"{score}%",
        "present_headers": present,
        "missing_headers": missing,
        "server": lower_headers.get("server", "hidden"),
        "all_headers": dict(list(raw_headers.items())[:30]),
    }
