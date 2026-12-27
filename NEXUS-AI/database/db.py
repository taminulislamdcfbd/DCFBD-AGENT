"""Cross-platform SQLite database manager for NEXUS AI."""

from __future__ import annotations

import os
import sqlite3
from pathlib import Path
from typing import Any, Iterable


def default_data_dir() -> Path:
    """Return the user-local NEXUS AI data directory without requiring root."""
    env_dir = os.environ.get("NEXUS_DATA_DIR")
    if env_dir:
        base = Path(env_dir).expanduser().resolve()
    else:
        xdg = os.environ.get("XDG_DATA_HOME")
        if xdg:
            base = Path(xdg).expanduser() / "nexus-ai"
        else:
            base = Path.home() / ".nexus"
    base.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(base, 0o700)
    except OSError:
        pass
    return base


class Database:
    """Thread-safe lightweight SQLite wrapper with parameterized queries."""

    def __init__(self, db_path: str | Path | None = None) -> None:
        if db_path is None:
            self.db_path = default_data_dir() / "nexus_memory.db"
        elif str(db_path) == ":memory:":
            self.db_path = Path(":memory:")
        else:
            self.db_path = Path(db_path).expanduser().resolve()
            self.db_path.parent.mkdir(parents=True, exist_ok=True)

        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys = ON;")
        self._initialize_schema()

        if str(self.db_path) != ":memory:":
            try:
                os.chmod(self.db_path, 0o600)
            except OSError:
                pass

    def _initialize_schema(self) -> None:
        schema_file = Path(__file__).with_name("schema.sql")
        schema_sql = schema_file.read_text(encoding="utf-8")
        self._conn.executescript(schema_sql)
        self._conn.commit()

    def execute(self, sql: str, params: Iterable[Any] = ()) -> sqlite3.Cursor:
        cur = self._conn.execute(sql, tuple(params))
        self._conn.commit()
        return cur

    def fetch_one(self, sql: str, params: Iterable[Any] = ()) -> sqlite3.Row | None:
        cur = self._conn.execute(sql, tuple(params))
        return cur.fetchone()

    def fetch_all(self, sql: str, params: Iterable[Any] = ()) -> list[sqlite3.Row]:
        cur = self._conn.execute(sql, tuple(params))
        return cur.fetchall()

    def close(self) -> None:
        self._conn.close()

    def stats(self) -> dict[str, int]:
        tables = ["sessions", "messages", "memory_entries", "tool_history", "plugins"]
        result: dict[str, int] = {}
        for table in tables:
            row = self.fetch_one(f"SELECT COUNT(*) AS count FROM {table}")
            result[table] = int(row["count"]) if row else 0
        return result
