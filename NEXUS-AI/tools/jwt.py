"""JWT structure decoder and security inspection module (no signature forgery)."""

from __future__ import annotations

import base64
import binascii
import json
from datetime import datetime, timezone
from typing import Any


def _b64url_json(segment: str) -> dict[str, Any]:
    padded = segment + "=" * ((4 - len(segment) % 4) % 4)
    raw = base64.urlsafe_b64decode(padded.encode("ascii"))
    return json.loads(raw.decode("utf-8"))


def run_jwt_decode(token: str) -> dict[str, Any]:
    """Decode a JWT header and payload and flag defensive issues (e.g. alg=none, expiry)."""
    parts = token.strip().split(".")
    if len(parts) != 3:
        return {"ok": False, "error": "Invalid JWT format. Expected 3 dot-separated segments."}

    try:
        header = _b64url_json(parts[0])
        payload = _b64url_json(parts[1])
    except (binascii.Error, json.JSONDecodeError, UnicodeDecodeError, ValueError) as exc:
        return {"ok": False, "error": f"Failed to decode JWT segments: {exc}"}

    warnings: list[str] = []
    alg = str(header.get("alg", "")).lower()
    if alg == "none" or not alg:
        warnings.append("Insecure or missing 'alg' header (algorithm 'none' must be rejected).")
    if alg.startswith("hs") and len(parts[2]) < 20:
        warnings.append("Unusually short HMAC signature segment.")

    exp_info = None
    if isinstance(payload.get("exp"), (int, float)):
        exp_dt = datetime.fromtimestamp(payload["exp"], tz=timezone.utc)
        expired = exp_dt < datetime.now(timezone.utc)
        exp_info = {"iso": exp_dt.isoformat(), "expired": expired}
        if expired:
            warnings.append("Token has expired (exp claim is in the past).")
    else:
        warnings.append("Token has no 'exp' (expiration) claim.")

    return {
        "ok": True,
        "header": header,
        "payload": payload,
        "signature_present": bool(parts[2]),
        "expiration": exp_info,
        "security_warnings": warnings,
        "note": "Decoded locally without cryptographic signature verification.",
    }
