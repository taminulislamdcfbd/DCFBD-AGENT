"""Cryptographic hash generator module."""

from __future__ import annotations

import hashlib
from typing import Any

SUPPORTED_ALGORITHMS = ("md5", "sha1", "sha256", "sha384", "sha512", "blake2b")


def run_hash_generator(text: str, algorithm: str = "sha256") -> dict[str, Any]:
    """Generate a cryptographic digest for input text."""
    algo = algorithm.strip().lower()
    if algo == "all":
        data = text.encode("utf-8")
        return {
            "ok": True,
            "length_bytes": len(data),
            "digests": {name: hashlib.new(name, data).hexdigest() for name in SUPPORTED_ALGORITHMS},
        }
    if algo not in SUPPORTED_ALGORITHMS:
        return {
            "ok": False,
            "error": f"Unsupported algorithm '{algorithm}'. Choose from: {', '.join(SUPPORTED_ALGORITHMS)}, all",
        }
    data = text.encode("utf-8")
    digest = hashlib.new(algo, data).hexdigest()
    return {
        "ok": True,
        "algorithm": algo,
        "length_bytes": len(data),
        "digest": digest,
    }
