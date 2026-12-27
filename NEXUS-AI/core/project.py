"""Project Mode workspace analyzer with unified diff previews and path confinement."""

from __future__ import annotations

import ast
import difflib
import os
from pathlib import Path
from typing import Any

from core.permissions import PermissionManager

SKIP_DIRS = {".git", "__pycache__", "node_modules", ".venv", "venv", "dist", "build", ".nexus"}


class ProjectWorkspace:
    """Provides safe project inspection, search, code review, and diff-gated edits."""

    def __init__(self, root_path: str | Path, permissions: PermissionManager) -> None:
        self.root = Path(root_path).expanduser().resolve()
        self.permissions = permissions

    def _safe_resolve(self, rel_path: str) -> Path:
        target = (self.root / rel_path).resolve()
        if target != self.root and self.root not in target.parents:
            raise ValueError(f"Path escapes project root: {rel_path}")
        return target

    def structure(self, max_files: int = 120) -> list[str]:
        files: list[str] = []
        for dirpath, dirnames, filenames in os.walk(self.root):
            dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
            for fname in sorted(filenames):
                full = Path(dirpath) / fname
                rel = full.relative_to(self.root).as_posix()
                files.append(rel)
                if len(files) >= max_files:
                    return files
        return files

    def search(self, query: str, max_hits: int = 40) -> list[dict[str, Any]]:
        needle = query.lower()
        hits: list[dict[str, Any]] = []
        for rel in self.structure(max_files=500):
            full = self.root / rel
            if full.stat().st_size > 512_000:
                continue
            try:
                text = full.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            for idx, line in enumerate(text.splitlines(), start=1):
                if needle in line.lower():
                    hits.append({"file": rel, "line": idx, "snippet": line.strip()[:160]})
                    if len(hits) >= max_hits:
                        return hits
        return hits

    def read_file(self, rel_path: str, max_chars: int = 20000) -> str:
        target = self._safe_resolve(rel_path)
        return target.read_text(encoding="utf-8")[:max_chars]

    def preview_diff(self, rel_path: str, new_content: str) -> str:
        target = self._safe_resolve(rel_path)
        old_lines = target.read_text(encoding="utf-8").splitlines(keepends=True) if target.exists() else []
        new_lines = new_content.splitlines(keepends=True)
        diff = difflib.unified_diff(
            old_lines,
            new_lines,
            fromfile=f"a/{rel_path}",
            tofile=f"b/{rel_path}",
        )
        return "".join(diff)

    def write_file(self, rel_path: str, new_content: str) -> tuple[bool, str]:
        target = self._safe_resolve(rel_path)
        is_new = not target.exists()
        diff_text = self.preview_diff(rel_path, new_content)
        approved = self.permissions.allow_file_write(rel_path, is_new=is_new)
        if not approved:
            return False, diff_text
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(new_content, encoding="utf-8")
        return True, diff_text

    def inspect_python_file(self, rel_path: str) -> dict[str, Any]:
        """Parse Python AST to report functions, classes, imports, and syntax status."""
        source = self.read_file(rel_path, max_chars=200000)
        try:
            tree = ast.parse(source, filename=rel_path)
        except SyntaxError as exc:
            return {"ok": False, "file": rel_path, "error": f"SyntaxError line {exc.lineno}: {exc.msg}"}

        functions = [n.name for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
        classes = [n.name for n in ast.walk(tree) if isinstance(n, ast.ClassDef)]
        imports: list[str] = []
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imports.extend(alias.name for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module:
                imports.append(node.module)
        return {
            "ok": True,
            "file": rel_path,
            "lines": len(source.splitlines()),
            "classes": sorted(set(classes)),
            "functions": sorted(set(functions)),
            "imports": sorted(set(imports)),
        }
