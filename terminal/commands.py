"""Slash command definitions and dispatcher for NEXUS AI."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import TYPE_CHECKING

from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from core.config import AVAILABLE_MODELS, AVAILABLE_THEMES
from terminal.banner import render_banner
from terminal.display import show_json, show_markdown, show_tools_table
from tools.sys_info import detect_environment, run_system_info

if TYPE_CHECKING:
    from terminal.interface import NexusTerminal

COMMANDS_META: dict[str, str] = {
    "/help": "Show all available commands and usage details.",
    "/menu": "Display the interactive quick-action menu.",
    "/about": "Show NEXUS AI mission, architecture, and license.",
    "/version": "Display NEXUS AI version and Python runtime.",
    "/status": "Show live system, API, model, tools, and memory status.",
    "/clear": "Clear the terminal screen.",
    "/exit": "Exit NEXUS AI safely (memory remains saved).",
    "/quit": "Alias for /exit.",
    "/reset": "Clear messages in the current session and start fresh.",
    "/model": "View or switch the active Inferway model (/model <name>).",
    "/models": "List supported Inferway AI models.",
    "/key": "Manage local API key (/key set <k>, /key remove, /key show, /key test).",
    "/api": "Show API endpoint, payload preview, or run /api test.",
    "/memory": "Manage SQLite memory (/memory show|search|add|clear|export).",
    "/history": "Display recent tool execution history.",
    "/sessions": "List saved sessions or switch (/sessions new|use <id>).",
    "/tools": "List built-in defensive tools or run (/tools run <name> <json>).",
    "/install": "Install a verified local plugin (/install <path.py> [sha256]).",
    "/uninstall": "Uninstall an installed plugin (/uninstall <name>).",
    "/update": "Verify built-in tools and check plugin integrity.",
    "/config": "Show current configuration settings.",
    "/settings": "Update settings (/settings max_tokens <n> | stream on|off).",
    "/theme": "Switch terminal theme (/theme cyber|matrix|amber|violet).",
    "/permissions": "View or toggle confirmation guardrails.",
    "/diagnostics": "Run local network and environment diagnostics.",
}


def dispatch_command(app: NexusTerminal, raw_line: str) -> bool:
    """Handle a slash command. Return False to exit the REPL."""
    console: Console = app.console
    parts = raw_line.strip().split(maxsplit=2)
    cmd = parts[0].lower()
    arg1 = parts[1] if len(parts) > 1 else ""
    arg2 = parts[2] if len(parts) > 2 else ""

    if cmd in ("/exit", "/quit"):
        console.print("[cyan]Session saved to SQLite. Stay vigilant.[/cyan]")
        return False

    if cmd == "/clear":
        console.clear()
        return True

    if cmd == "/help":
        table = Table(title="NEXUS AI Commands", border_style="cyan")
        table.add_column("Command", style="bold cyan", no_wrap=True)
        table.add_column("Description", style="white")
        for k, v in COMMANDS_META.items():
            table.add_row(k, v)
        console.print(table)
        console.print("[dim]Tip: Type `/` and press Tab for autocomplete, or run `/tools run hash_generator {\"text\":\"nexus\"}`.[/dim]")
        return True

    if cmd == "/menu":
        menu = (
            "**Quick Actions**\n"
            "- `/key set <KEY>` — Save your Inferway API key locally (0600)\n"
            "- `/api test` — Test live connection to `api.inferway.ai`\n"
            "- `/tools` — Browse all 17 defensive cybersecurity modules\n"
            "- `/diagnostics` — Check DNS latency, TLS reachability & OS info\n"
            "- `/memory show` — Review persistent SQLite memory\n"
            "- `/sessions` — Resume or create a conversation session\n"
            "- `/theme amber` — Switch between `cyber`, `matrix`, `amber`, `violet`"
        )
        show_markdown(console, menu, title="Interactive Menu")
        return True

    if cmd == "/about":
        about = (
            "**NEXUS AI — Terminal Intelligence Agent**\n\n"
            "*Born To Protect. Powered By Intelligence.*\n\n"
            "- Open-source (MIT License), registration-free, zero accounts required.\n"
            "- Cross-platform: Termux Android, Kali, Ubuntu, Debian, Arch Linux.\n"
            "- Local-only API key storage & persistent SQLite memory (secret-redacted).\n"
            "- Built-in defensive security toolkit & SHA-256 verified plugin manager."
        )
        show_markdown(console, about, title="About NEXUS AI")
        return True

    if cmd == "/version":
        console.print(
            f"[bold cyan]NEXUS AI v{app.config.config.version}[/bold cyan] · "
            f"Python {sys.version.split()[0]} · {detect_environment()}"
        )
        return True

    if cmd == "/status":
        mem_count = app.db.stats()["memory_entries"]
        render_banner(
            console,
            version=app.config.config.version,
            model=app.config.config.model,
            api_configured=bool(app.config.get_api_key()),
            tools_count=len(app.tools.list_enabled()),
            memory_count=mem_count,
            theme=app.config.config.theme,
        )
        return True

    if cmd == "/reset":
        app.sessions.clear_messages(app.session_id)
        console.print(f"[green]Cleared conversation history for session `{app.session_id}`.[/green]")
        return True

    if cmd == "/models":
        table = Table(title="Available Inferway Models", border_style="bright_blue")
        table.add_column("Model", style="cyan")
        table.add_column("Active", style="green")
        for m in AVAILABLE_MODELS:
            active = "✓ Active" if m == app.config.config.model else ""
            table.add_row(m, active)
        console.print(table)
        return True

    if cmd == "/model":
        if not arg1:
            console.print(f"Active model: [bold cyan]{app.config.config.model}[/bold cyan]")
            console.print("[dim]Use `/model <model_id>` to switch.[/dim]")
        else:
            app.config.update(model=arg1.strip())
            console.print(f"[green]Model switched to `{app.config.config.model}`.[/green]")
        return True

    if cmd == "/key":
        sub = arg1.lower()
        if sub == "set" and arg2:
            try:
                app.config.set_api_key(arg2.strip())
                console.print("[green]API key saved securely to local device (0600).[/green]")
            except ValueError as exc:
                console.print(f"[red]{exc}[/red]")
        elif sub == "remove":
            removed = app.config.remove_api_key()
            msg = "Local API key removed." if removed else "No local key file found."
            console.print(f"[yellow]{msg}[/yellow]")
        elif sub == "test":
            ok, message = app.api.test_connection()
            color = "green" if ok else "red"
            console.print(f"[{color}]{message}[/{color}]")
        else:
            console.print(f"API Key: [cyan]{app.config.masked_api_key()}[/cyan]")
            console.print("[dim]Usage: `/key set <KEY>` | `/key show` | `/key test` | `/key remove`[/dim]")
        return True

    if cmd == "/api":
        if arg1.lower() == "test":
            ok, message = app.api.test_connection()
            color = "green" if ok else "red"
            console.print(f"[{color}]{message}[/{color}]")
        else:
            preview = app.api.build_payload(messages=[], stream=app.config.config.stream)
            show_json(console, {"url": app.config.config.api_url, "payload": preview}, title="Inferway API Config")
        return True

    if cmd == "/memory":
        sub = arg1.lower() or "show"
        if sub == "show":
            entries = app.memory.list_entries(limit=25)
            if not entries:
                console.print("[dim]No memory entries saved yet. Use `/memory add <key> <value>`.[/dim]")
            else:
                table = Table(title="Persistent Memory", border_style="magenta")
                table.add_column("ID", style="dim", width=5)
                table.add_column("Scope", style="bright_blue")
                table.add_column("Key", style="cyan")
                table.add_column("Value", style="white")
                for e in entries:
                    table.add_row(str(e["id"]), e["scope"], e["key"], e["value"][:80])
                console.print(table)
        elif sub == "search" and arg2:
            hits = app.memory.search(arg2)
            show_json(console, {"ok": True, "query": arg2, "hits": hits}, title="Memory Search")
        elif sub == "add" and arg2:
            kv = arg2.split(maxsplit=1)
            if len(kv) < 2:
                console.print("[yellow]Usage: `/memory add <key> <value>`[/yellow]")
            else:
                mid = app.memory.remember(kv[0], kv[1], scope="long_term", session_id=app.session_id)
                console.print(f"[green]Saved memory entry #{mid}.[/green]")
        elif sub == "clear":
            count = app.memory.clear()
            console.print(f"[yellow]Cleared {count} memory entries.[/yellow]")
        elif sub == "export":
            out = Path(arg2.strip() or "nexus_memory_export.json")
            dest = app.memory.export_json(out)
            console.print(f"[green]Exported memory to `{dest}`.[/green]")
        else:
            console.print("[dim]Usage: `/memory show | search <q> | add <key> <val> | clear | export [file]`[/dim]")
        return True

    if cmd == "/history":
        rows = app.memory.tool_history(limit=20)
        if not rows:
            console.print("[dim]No tool execution history yet.[/dim]")
        else:
            table = Table(title="Recent Tool History", border_style="cyan")
            table.add_column("Time", style="dim")
            table.add_column("Tool", style="cyan")
            table.add_column("Status", style="white")
            table.add_column("Duration", justify="right")
            for r in rows:
                table.add_row(r["created_at"][:19], r["tool_name"], r["status"], f"{r['duration_ms']}ms")
            console.print(table)
        return True

    if cmd == "/sessions":
        sub = arg1.lower()
        if sub == "new":
            title = arg2.strip() or "New Session"
            app.session_id = app.sessions.create_session(title, app.config.config.model, str(app.workspace.root))
            console.print(f"[green]Created and switched to session `{app.session_id}` ({title}).[/green]")
        elif sub == "use" and arg2:
            target = app.sessions.get_session(arg2.strip())
            if not target:
                console.print(f"[red]Session `{arg2.strip()}` not found.[/red]")
            else:
                app.session_id = target["id"]
                console.print(f"[green]Resumed session `{app.session_id}` ({target['title']}).[/green]")
        else:
            rows = app.sessions.list_sessions(limit=20)
            table = Table(title="Saved Sessions", border_style="bright_blue")
            table.add_column("ID", style="cyan")
            table.add_column("Title", style="white")
            table.add_column("Messages", justify="right")
            table.add_column("Updated", style="dim")
            for s in rows:
                marker = " *" if s["id"] == app.session_id else ""
                table.add_row(s["id"] + marker, s["title"], str(s["message_count"]), s["updated_at"][:19])
            console.print(table)
        return True

    if cmd == "/tools":
        sub = arg1.lower()
        if sub == "run" and arg2:
            run_parts = arg2.split(maxsplit=1)
            tname = run_parts[0]
            raw_args = run_parts[1] if len(run_parts) > 1 else "{}"
            try:
                parsed_args = json.loads(raw_args)
            except json.JSONDecodeError as exc:
                console.print(f"[red]Invalid JSON arguments: {exc}[/red]")
                return True
            result = app.tools.execute(tname, parsed_args)
            show_json(console, result, title=f"Tool: {tname}")
        elif sub == "enable" and arg2:
            ok = app.tools.set_enabled(arg2.strip(), True)
            console.print("[green]Tool enabled.[/green]" if ok else "[red]Tool not found.[/red]")
        elif sub == "disable" and arg2:
            ok = app.tools.set_enabled(arg2.strip(), False)
            console.print("[yellow]Tool disabled.[/yellow]" if ok else "[red]Tool not found.[/red]")
        else:
            show_tools_table(console, app.tools.list_tools())
        return True

    if cmd == "/install":
        if not arg1:
            console.print("[yellow]Usage: `/install <path/to/plugin.py> [expected_sha256]`[/yellow]")
            return True
        ok, msg = app.tools.install_local_plugin(arg1, expected_sha256=arg2 or None)
        console.print(f"[green]{msg}[/green]" if ok else f"[red]{msg}[/red]")
        return True

    if cmd == "/uninstall":
        if not arg1:
            console.print("[yellow]Usage: `/uninstall <plugin_name>`[/yellow]")
            return True
        ok, msg = app.tools.uninstall_plugin(arg1)
        console.print(f"[green]{msg}[/green]" if ok else f"[red]{msg}[/red]")
        return True

    if cmd == "/update":
        console.print(f"[green]{app.tools.update_registry_metadata()}[/green]")
        return True

    if cmd == "/config":
        show_json(console, app.config.config.to_dict(), title="Configuration")
        return True

    if cmd == "/settings":
        if arg1 == "max_tokens" and arg2.isdigit():
            app.config.update(max_tokens=max(64, min(int(arg2), 16384)))
            console.print(f"[green]Updated max_tokens to {app.config.config.max_tokens}.[/green]")
        elif arg1 == "stream" and arg2.lower() in ("on", "off", "true", "false"):
            enabled = arg2.lower() in ("on", "true")
            app.config.update(stream=enabled)
            console.print(f"[green]Streaming set to {enabled}.[/green]")
        else:
            console.print("[dim]Usage: `/settings max_tokens <n>` | `/settings stream on|off`[/dim]")
        return True

    if cmd == "/theme":
        choice = arg1.lower()
        if choice in AVAILABLE_THEMES:
            app.config.update(theme=choice)
            console.print(f"[green]Theme changed to `{choice}`.[/green]")
        else:
            console.print(f"Current theme: [cyan]{app.config.config.theme}[/cyan]. Options: {', '.join(AVAILABLE_THEMES)}")
        return True

    if cmd == "/permissions":
        pol = app.permissions.policy
        show_json(
            console,
            {
                "require_shell_approval": pol.require_shell_approval,
                "require_file_write_approval": pol.require_file_write_approval,
                "require_plugin_approval": pol.require_plugin_approval,
            },
            title="Permission Guardrails",
        )
        return True

    if cmd == "/diagnostics":
        sys_res = run_system_info()
        net_res = app.tools.execute("network_diagnostics", {"host": "1.1.1.1", "port": 443})
        show_json(console, {"ok": True, "system": sys_res, "network": net_res}, title="Diagnostics")
        return True

    console.print(f"[yellow]Unknown command `{cmd}`. Type `/help` to list all commands.[/yellow]")
    return True
