"""Conversation session manager backed by SQLite."""

from __future__ import annotations

import uuid
from typing import Any

from core.memory import sanitize_secret_text, utc_now
from database.db import Database


class SessionManager:
    """Creates, resumes, lists, and persists chat sessions."""

    def __init__(self, db: Database) -> None:
        self.db = db

    def create_session(self, title: str, model: str, project_path: str = "") -> str:
        session_id = str(uuid.uuid4())[:8]
        now = utc_now()
        self.db.execute(
            """
            INSERT INTO sessions (id, title, project_path, model, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (session_id, title.strip() or "New Session", project_path, model, now, now),
        )
        return session_id

    def get_session(self, session_id: str) -> dict[str, Any] | None:
        row = self.db.fetch_one("SELECT * FROM sessions WHERE id = ?", (session_id,))
        return dict(row) if row else None

    def latest_session(self) -> dict[str, Any] | None:
        row = self.db.fetch_one("SELECT * FROM sessions ORDER BY updated_at DESC LIMIT 1")
        return dict(row) if row else None

    def list_sessions(self, limit: int = 20) -> list[dict[str, Any]]:
        rows = self.db.fetch_all(
            """
            SELECT s.*, COUNT(m.id) AS message_count
            FROM sessions s
            LEFT JOIN messages m ON m.session_id = s.id
            GROUP BY s.id
            ORDER BY s.updated_at DESC
            LIMIT ?
            """,
            (limit,),
        )
        return [dict(r) for r in rows]

    def add_message(self, session_id: str, role: str, content: str, tool_name: str | None = None) -> None:
        now = utc_now()
        safe_content = sanitize_secret_text(content)
        self.db.execute(
            """
            INSERT INTO messages (session_id, role, content, tool_name, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (session_id, role, safe_content, tool_name, now),
        )
        self.db.execute(
            "UPDATE sessions SET updated_at = ? WHERE id = ?",
            (now, session_id),
        )

    def get_messages(self, session_id: str, limit: int = 50) -> list[dict[str, Any]]:
        rows = self.db.fetch_all(
            """
            SELECT id, role, content, tool_name, created_at
            FROM messages
            WHERE session_id = ?
            ORDER BY id DESC
            LIMIT ?
            """,
            (session_id, limit),
        )
        return [dict(r) for r in reversed(rows)]

    def clear_messages(self, session_id: str) -> None:
        self.db.execute("DELETE FROM messages WHERE session_id = ?", (session_id,))
        self.db.execute("UPDATE sessions SET updated_at = ? WHERE id = ?", (utc_now(), session_id))

    def rename_session(self, session_id: str, new_title: str) -> None:
        self.db.execute(
            "UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?",
            (new_title.strip(), utc_now(), session_id),
        )
