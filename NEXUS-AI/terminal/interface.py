"""Interactive REPL terminal interface with autocomplete and history."""

from __future__ import annotations

import os
from pathlib import Path

from rich.console import Console
from rich.prompt import Confirm, Prompt

from core.agent import NexusAgent
from core.api import InferwayClient
from core.config import ConfigManager
from core.executor import SafeExecutor
from core.memory import MemoryManager
from core.permissions import PermissionManager
from core.project import ProjectWorkspace
from core.session import SessionManager
from database.db import Database
from terminal.animations import play_startup_sequence
from terminal.banner import render_banner
from terminal.commands import COMMANDS_META, dispatch_command
from terminal.display import show_json
from tools.manager import ToolManager


class NexusTerminal:
    """Main interactive NEXUS AI terminal application."""

    def __init__(self, project_dir: str | Path | None = None, skip_animation: bool = False) -> None:
        self.console = Console()
        self.config = ConfigManager()
        self.db = Database()
        self.memory = MemoryManager(self.db)
        self.sessions = SessionManager(self.db)
        self.permissions = PermissionManager(prompt_fn=self._confirm_prompt)
        self.workspace = ProjectWorkspace(project_dir or Path.cwd(), self.permissions)
        self.executor = SafeExecutor(self.permissions, cwd=self.workspace.root)
        self.tools = ToolManager(self.db, self.permissions)
        self.api = InferwayClient(self.config)
        self.agent = NexusAgent(
            config_manager=self.config,
            api_client=self.api,
            memory=self.memory,
            sessions=self.sessions,
            tool_manager=self.tools,
            workspace=self.workspace,
        )

        latest = self.sessions.latest_session()
        if latest:
            self.session_id = str(latest["id"])
        else:
            self.session_id = self.sessions.create_session(
                title=f"Session ({self.workspace.root.name})",
                model=self.config.config.model,
                project_path=str(self.workspace.root),
            )
        self.skip_animation = skip_animation

    def _confirm_prompt(self, message: str) -> bool:
        return Confirm.ask(f"[bold yellow]PERMISSION REQUIRED[/bold yellow] {message}", default=False)

    def _first_run_welcome(self) -> None:
        if self.config.get_api_key():
            return
        self.console.print(
            "[bold cyan]Welcome to NEXUS AI[/bold cyan] — No registration, no login, no account required.\n"
            "Enter your personal Inferway API key now, or press Enter to skip and use local defensive tools first."
        )
        key = Prompt.ask("INFERWAY_API_KEY (hidden)", password=True, default="").strip()
        if key:
            try:
                self.config.set_api_key(key)
                self.console.print("[green]API key saved locally with restricted permissions (0600).[/green]")
            except ValueError as exc:
                self.console.print(f"[red]{exc}[/red]")

    def _read_input(self) -> str:
        try:
            from prompt_toolkit import PromptSession
            from prompt_toolkit.completion import WordCompleter
            from prompt_toolkit.history import FileHistory

            if not hasattr(self, "_pt_session"):
                hist_file = self.config.data_dir / "history.txt"
                completer = WordCompleter(list(COMMANDS_META.keys()), ignore_case=True, sentence=True)
                self._pt_session = PromptSession(
                    history=FileHistory(str(hist_file)),
                    completer=completer,
                    complete_while_typing=True,
                )
            return self._pt_session.prompt(f"nexus ({self.session_id}) > ")
        except Exception:
            return input(f"nexus ({self.session_id}) > ")

    def run(self) -> None:
        play_startup_sequence(self.console, fast=self.skip_animation)
        render_banner(
            self.console,
            version=self.config.config.version,
            model=self.config.config.model,
            api_configured=bool(self.config.get_api_key()),
            tools_count=len(self.tools.list_enabled()),
            memory_count=self.db.stats()["memory_entries"],
            theme=self.config.config.theme,
        )
        self._first_run_welcome()
        self.console.print("[dim]Type `/` for commands, `/help` for documentation, or ask any cybersecurity question.[/dim]\n")

        try:
            while True:
                try:
                    raw = self._read_input().strip()
                except (EOFError, KeyboardInterrupt):
                    self.console.print("\n[cyan]Exiting NEXUS AI. Memory saved.[/cyan]")
                    break

                if not raw:
                    continue

                if raw.startswith("/"):
                    keep_going = dispatch_command(self, raw)
                    if not keep_going:
                        break
                    continue

                # Natural language AI Agent request with streaming output
                self.console.print("[bold cyan]NEXUS AI[/bold cyan] > ", end="")
                self.agent.respond(
                    session_id=self.session_id,
                    user_input=raw,
                    on_delta=lambda chunk: self.console.print(chunk, end="", markup=False, highlight=False),
                    on_tool=lambda name, res: (
                        self.console.print(),
                        show_json(self.console, res, title=f"Tool Executed: {name}"),
                    ),
                    on_error=lambda err: self.console.print(f"\n[bold red]Error:[/bold red] {err}"),
                )
                self.console.print("\n")
        finally:
            self.db.close()
