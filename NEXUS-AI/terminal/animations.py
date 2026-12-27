"""Lightweight terminal startup and loading animations (Termux safe)."""

from __future__ import annotations

import sys
import time

from rich.console import Console


def play_startup_sequence(console: Console, fast: bool = False) -> None:
    if fast or not sys.stdout.isatty():
        return
    frames = [
        "Initializing local SQLite memory...",
        "Verifying defensive security toolkit...",
        "Loading Inferway AI streaming client...",
        "Ready — registration-free local session active.",
    ]
    with console.status("[cyan]Booting NEXUS AI...[/cyan]", spinner="dots") as status:
        for label in frames:
            status.update(f"[cyan]{label}[/cyan]")
            time.sleep(0.18)
