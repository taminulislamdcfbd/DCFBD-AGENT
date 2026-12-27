"""Permission guardrails for NEXUS AI system operations."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Callable

PromptFn = Callable[[str], bool]

# Operations that always require explicit human approval
DANGEROUS_PATTERNS = [
    r"\brm\s+-[^\s]*r",
    r"\bmkfs\b",
    r"\bdd\s+if=",
    r"\bshutdown\b",
    r"\breboot\b",
    r"\bchmod\s+777\b",
    r"\bcurl\b.*\|\s*(sh|bash)",
    r"\bwget\b.*\|\s*(sh|bash)",
    r"\bsudo\b",
    r"\biptables\b",
    r"\bkill\s+-9\b",
    r">\s*/dev/",
]


@dataclass
class PermissionPolicy:
    require_shell_approval: bool = True
    require_file_write_approval: bool = True
    require_network_approval: bool = False
    require_plugin_approval: bool = True


class PermissionManager:
    """Enforces human-in-the-loop approval before sensitive operations."""

    def __init__(
        self,
        policy: PermissionPolicy | None = None,
        prompt_fn: PromptFn | None = None,
    ) -> None:
        self.policy = policy or PermissionPolicy()
        self.prompt_fn = prompt_fn

    def classify_shell_command(self, command: str) -> str:
        """Return 'critical', 'elevated', or 'standard'."""
        lowered = command.strip().lower()
        for pattern in DANGEROUS_PATTERNS:
            if re.search(pattern, lowered):
                return "critical"
        if any(token in lowered for token in ("|", ">", ">>", ";", "&&", "||", "`", "$(")):
            return "elevated"
        return "standard"

    def request_approval(self, action: str, detail: str, risk_level: str = "elevated") -> bool:
        """Ask the user for explicit approval. Fails closed when non-interactive."""
        if self.prompt_fn is not None:
            return bool(self.prompt_fn(f"[{risk_level.upper()}] {action}: {detail}"))
        return False

    def allow_shell(self, command: str) -> tuple[bool, str]:
        risk = self.classify_shell_command(command)
        if self.policy.require_shell_approval or risk in ("critical", "elevated"):
            approved = self.request_approval("Execute shell command", command, risk)
            return approved, risk
        return True, risk

    def allow_file_write(self, file_path: str, is_new: bool = False) -> bool:
        if not self.policy.require_file_write_approval:
            return True
        action = "Create file" if is_new else "Modify file"
        return self.request_approval(action, file_path, "elevated")

    def allow_plugin_install(self, name: str, source: str, sha256: str) -> bool:
        if not self.policy.require_plugin_approval:
            return True
        detail = f"{name} from {source} (sha256: {sha256[:16]}...)"
        return self.request_approval("Install plugin", detail, "elevated")
