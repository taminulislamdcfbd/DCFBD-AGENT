"""Local system information module (Termux & Linux friendly, no root needed)."""

from __future__ import annotations

import os
import platform
import shutil
import sys
from typing import Any


def detect_environment() -> str:
    if os.environ.get("TERMUX_VERSION") or "com.termux" in os.environ.get("PREFIX", ""):
        return "Termux (Android)"
    os_name = platform.system()
    if os_name == "Linux":
        try:
            with open("/etc/os-release", encoding="utf-8") as f:
                for line in f:
                    if line.startswith("PRETTY_NAME="):
                        return line.split("=", 1)[1].strip().strip('"')
        except OSError:
            pass
    return f"{os_name} {platform.release()}"


def run_system_info() -> dict[str, Any]:
    """Return safe local environment metadata."""
    disk = shutil.disk_usage(os.getcwd())
    return {
        "ok": True,
        "os": detect_environment(),
        "platform": platform.platform(),
        "architecture": platform.machine(),
        "python_version": sys.version.split()[0],
        "cpu_count": os.cpu_count() or 1,
        "cwd": os.getcwd(),
        "is_root": (os.geteuid() == 0) if hasattr(os, "geteuid") else False,
        "disk_free_gb": round(disk.free / (1024**3), 2),
        "disk_total_gb": round(disk.total / (1024**3), 2),
    }
