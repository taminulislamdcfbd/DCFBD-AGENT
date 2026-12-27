"""JSON validation, formatting, and structural analyzer module."""

from __future__ import annotations

import json
from typing import Any


def _count_depth(obj: Any, current: int = 1) -> int:
    if isinstance(obj, dict) and obj:
        return max(_count_depth(v, current + 1) for v in obj.values())
    if isinstance(obj, list) and obj:
        return max(_count_depth(v, current + 1) for v in obj)
    return current


def run_json_analysis(raw_json: str) -> dict[str, Any]:
    """Validate and inspect JSON structure, depth, and key summary."""
    try:
        parsed = json.loads(raw_json)
    except json.JSONDecodeError as exc:
        return {
            "ok": False,
            "valid": False,
            "error": f"JSONDecodeError at line {exc.lineno}, column {exc.colno}: {exc.msg}",
        }

    root_type = type(parsed).__name__
    top_keys = sorted(parsed.keys())[:40] if isinstance(parsed, dict) else []
    item_count = len(parsed) if isinstance(parsed, (dict, list)) else 1
    return {
        "ok": True,
        "valid": True,
        "root_type": root_type,
        "item_count": item_count,
        "max_depth": _count_depth(parsed),
        "top_keys": top_keys,
        "formatted": json.dumps(parsed, indent=2, ensure_ascii=False)[:8000],
    }
