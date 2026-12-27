"""Safe regular expression testing module."""

from __future__ import annotations

import re
from typing import Any


def run_regex_test(pattern: str, text: str, flags: str = "") -> dict[str, Any]:
    """Evaluate a regex pattern against text with match positions and capture groups."""
    re_flags = 0
    f = flags.lower()
    if "i" in f:
        re_flags |= re.IGNORECASE
    if "m" in f:
        re_flags |= re.MULTILINE
    if "s" in f:
        re_flags |= re.DOTALL

    try:
        compiled = re.compile(pattern, re_flags)
    except re.error as exc:
        return {"ok": False, "error": f"Invalid regex pattern: {exc}"}

    matches: list[dict[str, Any]] = []
    for match in compiled.finditer(text[:50000]):
        matches.append(
            {
                "match": match.group(0),
                "span": [match.start(), match.end()],
                "groups": list(match.groups()),
            }
        )
        if len(matches) >= 100:
            break

    return {
        "ok": True,
        "pattern": pattern,
        "flags": f,
        "match_count": len(matches),
        "matches": matches,
    }
