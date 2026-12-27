"""Offline password strength and entropy analyzer."""

from __future__ import annotations

import math
import re
from typing import Any

COMMON_PATTERNS = ("password", "123456", "qwerty", "admin", "letmein", "welcome", "passw0rd")


def run_password_check(password: str) -> dict[str, Any]:
    """Evaluate password entropy and defensive recommendations. Never persists input."""
    length = len(password)
    if length == 0:
        return {"ok": False, "error": "Password input cannot be empty."}

    has_lower = bool(re.search(r"[a-z]", password))
    has_upper = bool(re.search(r"[A-Z]", password))
    has_digit = bool(re.search(r"\d", password))
    has_symbol = bool(re.search(r"[^a-zA-Z0-9]", password))

    pool = 0
    if has_lower:
        pool += 26
    if has_upper:
        pool += 26
    if has_digit:
        pool += 10
    if has_symbol:
        pool += 33

    entropy = round(length * math.log2(pool), 1) if pool > 0 else 0.0
    issues: list[str] = []

    if length < 12:
        issues.append("Shorter than recommended 12 characters.")
    if not (has_lower and has_upper):
        issues.append("Mix uppercase and lowercase letters.")
    if not has_digit:
        issues.append("Include at least one digit.")
    if not has_symbol:
        issues.append("Include at least one symbol.")
    if any(pat in password.lower() for pat in COMMON_PATTERNS):
        issues.append("Contains a commonly guessed dictionary pattern.")
    if re.search(r"(.)\1\1", password):
        issues.append("Contains 3+ repeated characters in sequence.")

    if entropy >= 80 and not issues:
        rating = "Very Strong"
    elif entropy >= 60:
        rating = "Strong"
    elif entropy >= 40:
        rating = "Moderate"
    else:
        rating = "Weak"

    return {
        "ok": True,
        "length": length,
        "entropy_bits": entropy,
        "rating": rating,
        "character_classes": {
            "lowercase": has_lower,
            "uppercase": has_upper,
            "digits": has_digit,
            "symbols": has_symbol,
        },
        "recommendations": issues,
        "privacy": "Evaluated in memory only. Never logged or stored.",
    }
