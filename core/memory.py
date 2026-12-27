"""Persistent SQLite memory system for NEXUS AI.

Supports short-term, long-term, session, project, and tool history records.
Actively redacts secrets so API keys or passwords are never stored in memory.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from database.db import Database

SECRET_PATTERNS = [
    re.compile(r"(?i)(api[_-]?key|secret|password|passwd|token|authorization)\s*[:=]\s*['\"]?([A-Za-z0-9_\-\.]{8,})"),
    re.compile(r"\bsk-[A-Za-z0-9_\-]{16,}\b"),
    re.compile(r"\bghp_[A-Za-z0-9]{20,}\b"),
    re.compile(r"\bAIza[0-9A-Za-z_\-]{20,}\b"),
    re.compile(r"\beyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\b"),
]


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def sanitize_secret_text(text: str) -> str:
    """Redact potential API keys, JWTs, or passwords before persisting."""
    cleaned = text
    for pattern in SECRET_PATTERNS:
        cleaned = pattern.sub("[REDACTED_SECRET]", cleaned)
    return cleaned


class MemoryManager:
    """Persistent multi-tier memory backed by SQLite."""

    def __init__(self, db: Database) -> None:
        self.db = db

    def remember(
        self,
        key: str,
        value: str,
        scope: str = "long_term",
        session_id: str | None = None,
        project_path: str = "",
        tags: str = "",
    ) -> int:
        if scope not in ("short_term", "long_term", "project", "preference"):
            raise ValueError(f"Unsupported memory scope: {scope}")

        safe_key = sanitize_secret_text(key.strip())
        safe_val = sanitize_secret_text(value.strip())
        now = utc_now()
        cur = self.db.execute(
            """
            INSERT INTO memory_entries (scope, session_id, project_path, key, value, tags, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (scope, session_id, project_path, safe_key, safe_val, tags.strip(), now, now),
        )
        return int(cur.lastrowid or 0)

    def list_entries(self, scope: str | None = None, limit: int = 50) -> list[dict[str, Any]]:
        if scope:
            rows = self.db.fetch_all(
                "SELECT * FROM memory_entries WHERE scope = ? ORDER BY id DESC LIMIT ?",
                (scope, limit),
            )
        else:
            rows = self.db.fetch_all(
                "SELECT * FROM memory_entries ORDER BY id DESC LIMIT ?",
                (limit,),
            )
        return [dict(r) for r in rows]

    def search(self, query: str, limit: int = 25) -> list[dict[str, Any]]:
        like = f"%{query.strip()}%"
        rows = self.db.fetch_all(
            """
            SELECT * FROM memory_entries
            WHERE key LIKE ? OR value LIKE ? OR tags LIKE ?
            ORDER BY id DESC LIMIT ?
            """,
            (like, like, like, limit),
        )
        return [dict(r) for r in rows]

    def record_tool_run(
        self,
        session_id: str | None,
        tool_name: str,
        arguments: dict[str, Any],
        result_summary: str,
        status: str = "ok",
        duration_ms: int = 0,
    ) -> None:
        safe_args = sanitize_secret_text(json.dumps(arguments, ensure_ascii=False))
        safe_summary = sanitize_secret_text(result_summary[:1000])
        self.db.execute(
            """
            INSERT INTO tool_history (session_id, tool_name, arguments_json, result_summary, status, duration_ms, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (session_id, tool_name, safe_args, safe_summary, status, int(duration_ms), utc_now()),
        )

    def tool_history(self, limit: int = 25) -> list[dict[str, Any]]:
        rows = self.db.fetch_all(
            "SELECT * FROM tool_history ORDER BY id DESC LIMIT ?",
            (limit,),
        )
        return [dict(r) for r in rows]

    def set_preference(self, key: str, value: str) -> None:
        if any(tok in key.lower() for tok in ("api_key", "password", "secret", "token")):
            raise ValueError("Refusing to store secrets in preferences database.")
        self.db.execute(
            """
            INSERT INTO preferences (key, value, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
            """,
            (key, value, utc_now()),
        )

    def get_preference(self, key: str, default: str = "") -> str:
        row = self.db.fetch_one("SELECT value FROM preferences WHERE key = ?", (key,))
        return str(row["value"]) if row else default

    def clear(self, scope: str | None = None) -> int:
        if scope:
            cur = self.db.execute("DELETE FROM memory_entries WHERE scope = ?", (scope,))
        else:
            cur = self.db.execute("DELETE FROM memory_entries")
        return cur.rowcount

    def export_json(self, output_path: str | Path) -> Path:
        payload = {
            "exported_at": utc_now(),
            "memory_entries": self.list_entries(limit=1000),
            "tool_history": self.tool_history(limit=500),
            "stats": self.db.stats(),
        }
        dest = Path(output_path).expanduser().resolve()
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
        return dest

    def build_context_summary(self, project_path: str = "", limit: int = 8) -> str:
        entries = self.list_entries(scope="long_term", limit=limit)
        if project_path:
            proj = self.db.fetch_all(
                "SELECT * FROM memory_entries WHERE scope = 'project' AND project_path = ? ORDER BY id DESC LIMIT ?",
                (project_path, limit),
            )
            entries = [dict(r) for r in proj] + entries
        if not entries:
            return ""
        lines = [f"- [{e['scope']}] {e['key']}: {e['value']}" for e in entries[:limit]]
        return "Persistent memory context:\n" + "\n".join(lines)
