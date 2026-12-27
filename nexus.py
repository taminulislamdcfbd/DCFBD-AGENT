#!/usr/bin/env python3
"""NEXUS AI — Terminal Intelligence Agent CLI entry point.

Born To Protect. Powered By Intelligence.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

# Load optional .env without failing when python-dotenv is absent
try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="nexus",
        description="NEXUS AI — Open-source, registration-free Terminal Intelligence Agent.",
    )
    parser.add_argument("--version", action="store_true", help="Print NEXUS AI version and exit.")
    parser.add_argument("--no-anim", action="store_true", help="Skip startup animation.")
    parser.add_argument("--project", default=".", help="Project directory path (default: current directory).")
    parser.add_argument("--tool", help="Run a single defensive tool directly and print JSON output.")
    parser.add_argument("--args", default="{}", help="JSON arguments for --tool.")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.version:
        print("NEXUS AI v1.0.0")
        return 0

    if args.tool:
        from core.permissions import PermissionManager
        from database.db import Database
        from tools.manager import ToolManager

        db = Database()
        tm = ToolManager(db, PermissionManager())
        try:
            parsed_args = json.loads(args.args)
        except json.JSONDecodeError as exc:
            print(json.dumps({
                "ok": False,
                "error": f"Invalid JSON for --args: {exc}",
                "fix": "Example: python3 nexus.py --tool hash_generator --args '{\"text\":\"nexus\"}'",
            }))
            return 2
        result = tm.execute(args.tool, parsed_args)
        print(json.dumps(result, indent=2, ensure_ascii=False))
        db.close()
        return 0 if result.get("ok", False) else 1

    try:
        from terminal.interface import NexusTerminal
    except ModuleNotFoundError as exc:
        print(f"Missing Python package: {exc.name}")
        print("Fix command:")
        print("  pip install -r requirements.txt")
        return 1

    try:
        app = NexusTerminal(project_dir=Path(args.project).resolve(), skip_animation=args.no_anim)
        app.run()
    except KeyboardInterrupt:
        print("\nExited cleanly. Memory saved.")
    except Exception as exc:
        print(f"NEXUS AI encountered an error: {exc}")
        print("Fix commands:")
        print("  pip install -r requirements.txt")
        print("  python3 -m unittest discover -s tests -v")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
