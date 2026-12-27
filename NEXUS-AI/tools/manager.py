"""Tool & Plugin Manager with SHA-256 integrity verification and dependency checks."""

from __future__ import annotations

import hashlib
import importlib.util
import json
from pathlib import Path
from typing import Any

from core.memory import utc_now
from core.permissions import PermissionManager
from database.db import Database, default_data_dir
from tools.registry import ToolSpec, build_builtin_registry


class ToolManager:
    """Manages built-in defensive tools and verified local plugins."""

    def __init__(
        self,
        db: Database,
        permissions: PermissionManager,
        plugins_dir: str | Path | None = None,
    ) -> None:
        self.db = db
        self.permissions = permissions
        self.plugins_dir = Path(plugins_dir).expanduser().resolve() if plugins_dir else default_data_dir() / "plugins"
        self.plugins_dir.mkdir(parents=True, exist_ok=True)
        self.registry: dict[str, ToolSpec] = build_builtin_registry()
        self.disabled_tools: set[str] = set()
        self._load_disabled_state()

    def _load_disabled_state(self) -> None:
        row = self.db.fetch_one("SELECT value FROM preferences WHERE key = 'disabled_tools'")
        if row:
            try:
                self.disabled_tools = set(json.loads(row["value"]))
            except json.JSONDecodeError:
                self.disabled_tools = set()

    def _save_disabled_state(self) -> None:
        self.db.execute(
            """
            INSERT INTO preferences (key, value, updated_at)
            VALUES ('disabled_tools', ?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
            """,
            (json.dumps(sorted(self.disabled_tools)), utc_now()),
        )

    def list_tools(self) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        for spec in sorted(self.registry.values(), key=lambda s: (s.category, s.name)):
            items.append(
                {
                    "name": spec.name,
                    "category": spec.category,
                    "version": spec.version,
                    "description": spec.description,
                    "parameters": spec.parameters,
                    "requires_network": spec.requires_network,
                    "enabled": spec.name not in self.disabled_tools,
                    "dependencies_ok": self.check_dependencies(spec.dependencies)[0],
                }
            )
        return items

    def list_enabled(self) -> list[dict[str, Any]]:
        return [t for t in self.list_tools() if t["enabled"]]

    def get_info(self, name: str) -> dict[str, Any] | None:
        spec = self.registry.get(name)
        if not spec:
            return None
        deps_ok, missing = self.check_dependencies(spec.dependencies)
        return {
            "name": spec.name,
            "category": spec.category,
            "version": spec.version,
            "description": spec.description,
            "parameters": spec.parameters,
            "requires_network": spec.requires_network,
            "enabled": spec.name not in self.disabled_tools,
            "dependencies": list(spec.dependencies),
            "dependencies_ok": deps_ok,
            "missing_dependencies": missing,
        }

    @staticmethod
    def check_dependencies(deps: tuple[str, ...]) -> tuple[bool, list[str]]:
        missing = [dep for dep in deps if importlib.util.find_spec(dep) is None]
        return len(missing) == 0, missing

    def set_enabled(self, name: str, enabled: bool) -> bool:
        if name not in self.registry:
            return False
        if enabled:
            self.disabled_tools.discard(name)
        else:
            self.disabled_tools.add(name)
        self._save_disabled_state()
        return True

    def execute(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        spec = self.registry.get(name)
        if not spec:
            return {"ok": False, "error": f"Unknown tool: {name}"}
        if name in self.disabled_tools:
            return {"ok": False, "error": f"Tool '{name}' is currently disabled."}
        deps_ok, missing = self.check_dependencies(spec.dependencies)
        if not deps_ok:
            return {"ok": False, "error": f"Missing dependencies: {', '.join(missing)}"}
        try:
            return spec.handler(**args)
        except TypeError as exc:
            return {"ok": False, "error": f"Invalid arguments for '{name}': {exc}"}
        except Exception as exc:
            return {"ok": False, "error": f"Tool execution error: {exc}"}

    # --- Verified Local Plugin Installation ---

    @staticmethod
    def sha256_file(path: Path) -> str:
        h = hashlib.sha256()
        with path.open("rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        return h.hexdigest()

    def install_local_plugin(
        self,
        plugin_path: str | Path,
        expected_sha256: str | None = None,
    ) -> tuple[bool, str]:
        """Install a verified local plugin file after integrity check and approval."""
        source = Path(plugin_path).expanduser().resolve()
        if not source.exists() or source.suffix != ".py":
            return False, "Plugin source must be an existing local .py file."

        digest = self.sha256_file(source)
        if expected_sha256 and digest.lower() != expected_sha256.strip().lower():
            return False, f"Integrity check failed: expected {expected_sha256[:16]}..., got {digest[:16]}..."

        name = source.stem
        if not self.permissions.allow_plugin_install(name, str(source), digest):
            return False, "Plugin installation canceled by user permission policy."

        dest = self.plugins_dir / source.name
        dest.write_bytes(source.read_bytes())

        now = utc_now()
        self.db.execute(
            """
            INSERT INTO plugins (name, version, description, source_path, sha256, enabled, installed_at, updated_at)
            VALUES (?, '1.0.0', 'User-installed verified local plugin', ?, ?, 1, ?, ?)
            ON CONFLICT(name) DO UPDATE SET source_path = excluded.source_path, sha256 = excluded.sha256, updated_at = excluded.updated_at
            """,
            (name, str(dest), digest, now, now),
        )
        return True, f"Installed plugin '{name}' (sha256: {digest[:16]}...)."

    def list_plugins(self) -> list[dict[str, Any]]:
        rows = self.db.fetch_all("SELECT * FROM plugins ORDER BY name ASC")
        return [dict(r) for r in rows]

    def uninstall_plugin(self, name: str) -> tuple[bool, str]:
        row = self.db.fetch_one("SELECT * FROM plugins WHERE name = ?", (name,))
        if not row:
            return False, f"Plugin '{name}' is not installed."
        path = Path(row["source_path"])
        if path.exists() and self.plugins_dir in path.parents:
            path.unlink()
        self.db.execute("DELETE FROM plugins WHERE name = ?", (name,))
        return True, f"Uninstalled plugin '{name}'."

    def update_registry_metadata(self) -> str:
        """Refresh installed tool status and check integrity of installed plugins."""
        issues = 0
        for plugin in self.list_plugins():
            p = Path(plugin["source_path"])
            if not p.exists() or self.sha256_file(p) != plugin["sha256"]:
                issues += 1
        return f"Verified {len(self.registry)} built-in tools and {len(self.list_plugins())} plugins ({issues} integrity issues)."
