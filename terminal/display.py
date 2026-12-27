"""Rich display helpers for Markdown, syntax highlighting, diffs, and JSON."""

from __future__ import annotations

import json
from typing import Any

from rich.console import Console
from rich.markdown import Markdown
from rich.panel import Panel
from rich.syntax import Syntax
from rich.table import Table


def show_markdown(console: Console, text: str, title: str = "NEXUS AI", border_style: str = "cyan") -> None:
    console.print(Panel(Markdown(text), title=f"[bold {border_style}]{title}[/bold {border_style}]", border_style=border_style, padding=(0, 1)))


def show_json(console: Console, data: dict[str, Any], title: str = "Output") -> None:
    formatted = json.dumps(data, indent=2, ensure_ascii=False)
    syntax = Syntax(formatted, "json", theme="monokai", word_wrap=True)
    border = "green" if data.get("ok", True) else "red"
    console.print(Panel(syntax, title=f"[bold {border}]{title}[/bold {border}]", border_style=border))


def show_diff(console: Console, diff_text: str, file_path: str) -> None:
    if not diff_text.strip():
        console.print(f"[dim]No diff changes for {file_path}.[/dim]")
        return
    syntax = Syntax(diff_text, "diff", theme="monokai", word_wrap=True)
    console.print(Panel(syntax, title=f"[yellow]Proposed Diff: {file_path}[/yellow]", border_style="yellow"))


def show_tools_table(console: Console, tools: list[dict[str, Any]]) -> None:
    table = Table(title="Defensive Security Toolkit", border_style="cyan", show_lines=False)
    table.add_column("Tool", style="bold cyan", no_wrap=True)
    table.add_column("Category", style="bright_blue")
    table.add_column("Status", style="white")
    table.add_column("Description", style="white")

    for item in tools:
        status = "[green]Enabled[/green]" if item["enabled"] else "[yellow]Disabled[/yellow]"
        if not item["dependencies_ok"]:
            status = "[red]Missing dep[/red]"
        table.add_row(item["name"], item["category"], status, item["description"])
    console.print(table)
