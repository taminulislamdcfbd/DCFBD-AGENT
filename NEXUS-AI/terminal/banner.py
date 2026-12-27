"""Unique ASCII Cyber Intelligence banner and system status header for NEXUS AI."""

from __future__ import annotations

import shutil
import sys

from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

from tools.sys_info import detect_environment

FULL_BANNER = r"""███╗   ██╗███████╗██╗  ██╗██╗   ██╗███████╗
████╗  ██║██╔════╝╚██╗██╔╝██║   ██║██╔════╝
██╔██╗ ██║█████╗   ╚███╔╝ ██║   ██║███████╗
██║╚██╗██║██╔══╝   ██╔██╗ ██║   ██║╚════██║
██║ ╚████║███████╗██╔╝ ██╗╚██████╔╝███████║
╚═╝  ╚═══╝╚══════╝╚═╝  ╚═╝ ╚═════╝ ╚══════╝"""

COMPACT_BANNER = """╔═╗╔═╗╔═╗ ╔═╗
║\\║╠═ ╔╬╝ ║ ║ ╔═╗
╝ ╝╚═ ╚╩╝ ╚═╝ ╚═╝"""


def render_banner(
    console: Console,
    *,
    version: str,
    model: str,
    api_configured: bool,
    tools_count: int,
    memory_count: int,
    theme: str = "cyber",
) -> None:
    term_width = shutil.get_terminal_size((80, 24)).columns
    accent = {"cyber": "cyan", "matrix": "green", "amber": "yellow", "violet": "magenta"}.get(theme, "cyan")
    secondary = {"cyber": "bright_blue", "matrix": "bright_green", "amber": "dark_orange", "violet": "bright_cyan"}.get(theme, "bright_blue")

    art = FULL_BANNER if term_width >= 52 else COMPACT_BANNER
    lines = art.splitlines()
    styled = Text()
    for idx, line in enumerate(lines):
        color = accent if idx < 3 else secondary
        styled.append(line + "\n", style=f"bold {color}")

    styled.append("\n       TERMINAL INTELLIGENCE AGENT\n", style="bold white")
    styled.append("       BORN TO PROTECT  •  POWERED BY INTELLIGENCE\n", style=f"dim {accent}")
    styled.append(f"       VERSION {version}", style="dim white")

    console.print(Panel(styled, border_style=accent, padding=(1, 2), expand=False))

    status_table = Table(show_header=False, box=None, padding=(0, 2))
    status_table.add_column("Key", style=f"bold {accent}")
    status_table.add_column("Value", style="white")
    status_table.add_row("Version", version)
    status_table.add_row("Operating System", detect_environment())
    status_table.add_row("Python Version", sys.version.split()[0])
    status_table.add_row("API Provider", "Inferway AI (api.inferway.ai)")
    status_table.add_row("Current Model", model)
    status_table.add_row(
        "API Connection",
        "[bold green]KEY CONFIGURED[/bold green]" if api_configured else "[bold yellow]SETUP REQUIRED (/key set)[/bold yellow]",
    )
    status_table.add_row("Installed Tools", f"{tools_count} defensive modules")
    status_table.add_row("Memory Status", f"SQLite Persistent ({memory_count} entries)")

    console.print(Panel(status_table, title=f"[{accent}]System Telemetry[/{accent}]", border_style="bright_black", padding=(0, 1)))
