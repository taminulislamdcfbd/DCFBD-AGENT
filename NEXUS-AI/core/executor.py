"""Safe subprocess executor requiring explicit human approval."""

from __future__ import annotations

import shlex
import subprocess
from dataclasses import dataclass
from pathlib import Path

from core.permissions import PermissionManager


@dataclass
class ExecutionResult:
    command: str
    allowed: bool
    returncode: int
    stdout: str
    stderr: str
    risk_level: str
    message: str = ""


class SafeExecutor:
    """Executes commands without shell=True and only after user confirmation."""

    def __init__(self, permissions: PermissionManager, cwd: str | Path | None = None) -> None:
        self.permissions = permissions
        self.cwd = Path(cwd).expanduser().resolve() if cwd else Path.cwd()

    def run(self, command: str, timeout: int = 20) -> ExecutionResult:
        cleaned = command.strip()
        if not cleaned:
            return ExecutionResult(cleaned, False, -1, "", "", "standard", "Empty command.")

        allowed, risk = self.permissions.allow_shell(cleaned)
        if not allowed:
            return ExecutionResult(
                command=cleaned,
                allowed=False,
                returncode=-1,
                stdout="",
                stderr="",
                risk_level=risk,
                message="Execution denied by user permission policy.",
            )

        try:
            args = shlex.split(cleaned)
        except ValueError as exc:
            return ExecutionResult(cleaned, False, -1, "", str(exc), risk, "Invalid command syntax.")

        try:
            proc = subprocess.run(
                args,
                cwd=str(self.cwd),
                capture_output=True,
                text=True,
                timeout=timeout,
                shell=False,
            )
            return ExecutionResult(
                command=cleaned,
                allowed=True,
                returncode=proc.returncode,
                stdout=proc.stdout[:12000],
                stderr=proc.stderr[:6000],
                risk_level=risk,
            )
        except FileNotFoundError:
            return ExecutionResult(
                cleaned, True, 127, "", f"Executable not found: {args[0]}", risk, "Command not found."
            )
        except subprocess.TimeoutExpired:
            return ExecutionResult(
                cleaned, True, 124, "", f"Command timed out after {timeout}s.", risk, "Timed out."
            )
        except OSError as exc:
            return ExecutionResult(cleaned, True, 1, "", str(exc), risk, "OS execution error.")
