"""File integrity verification module using streaming SHA-256."""

from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any


def compute_file_hash(file_path: str | Path, algorithm: str = "sha256") -> str:
    h = hashlib.new(algorithm)
    with Path(file_path).open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def run_integrity_check(
    file_path: str,
    expected_hash: str | None = None,
    algorithm: str = "sha256",
) -> dict[str, Any]:
    """Compute a file's digest and optionally verify it against a reference hash."""
    target = Path(file_path).expanduser().resolve()
    if not target.exists() or not target.is_file():
        return {"ok": False, "error": f"File not found: {target}"}

    algo = algorithm.strip().lower()
    if algo not in ("sha256", "sha512", "sha1", "md5"):
        return {"ok": False, "error": f"Unsupported algorithm: {algo}"}

    actual = compute_file_hash(target, algo)
    result: dict[str, Any] = {
        "ok": True,
        "file": str(target),
        "size_bytes": target.stat().st_size,
        "algorithm": algo,
        "digest": actual,
    }
    if expected_hash:
        expected_clean = expected_hash.strip().lower()
        matched = actual.lower() == expected_clean
        result["verified"] = matched
        result["expected"] = expected_clean
    return result
