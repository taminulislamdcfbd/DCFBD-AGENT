"""Base64 encoder and decoder module."""

from __future__ import annotations

import base64
import binascii
from typing import Any


def run_base64(text: str, mode: str = "encode", urlsafe: bool = False) -> dict[str, Any]:
    """Encode or decode UTF-8 text using Base64."""
    action = mode.strip().lower()
    try:
        if action == "encode":
            raw = text.encode("utf-8")
            encoded = base64.urlsafe_b64encode(raw) if urlsafe else base64.b64encode(raw)
            return {"ok": True, "mode": "encode", "urlsafe": urlsafe, "output": encoded.decode("ascii")}
        if action == "decode":
            padded = text.strip()
            missing = len(padded) % 4
            if missing:
                padded += "=" * (4 - missing)
            decoded = base64.urlsafe_b64decode(padded) if urlsafe else base64.b64decode(padded)
            return {
                "ok": True,
                "mode": "decode",
                "urlsafe": urlsafe,
                "output": decoded.decode("utf-8", errors="replace"),
            }
        return {"ok": False, "error": "Mode must be 'encode' or 'decode'."}
    except (binascii.Error, ValueError) as exc:
        return {"ok": False, "error": f"Base64 operation failed: {exc}"}
