"""Local configuration and secure API key storage for NEXUS AI.

API keys are stored only on the local device (0600 permissions) or read from
the INFERWAY_API_KEY environment variable. They are never saved to SQLite memory
or committed to source control.
"""

from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from database.db import default_data_dir

DEFAULT_API_URL = "https://api.inferway.ai/v1/agent/chat"
DEFAULT_MODEL = "qwen/qwen4-35b-a3b-uncensored"
LEGACY_MODEL_ALIASES = {
    "qwen/qwen4-35b-a3-uncensored": DEFAULT_MODEL,
}
DEFAULT_MAX_TOKENS = 2133
DEFAULT_REMOTE_TOOLS = [
    "time",
    "calculator",
    "base64",
    "hash",
    "uuid",
    "json_tool",
    "jwt_decode",
    "regex_test",
    "cron_explain",
]

AVAILABLE_MODELS = [
    "qwen/qwen4-35b-a3b-uncensored",
    "inferway/qwen3.8-27b-uncensored",
    "qwen/qwen3-coder-30b-a3b-instruct",
    "deepseek/deepseek-r1-0528",
    "meta-llama/llama-3.3-70b-instruct",
    "mistralai/mistral-small-3.2-24b-instruct",
]

AVAILABLE_THEMES = ["cyber", "matrix", "amber", "violet"]


@dataclass
class NexusConfig:
    api_url: str = DEFAULT_API_URL
    model: str = DEFAULT_MODEL
    max_tokens: int = DEFAULT_MAX_TOKENS
    stream: bool = True
    theme: str = "cyber"
    auto_approve_safe_tools: bool = True
    confirm_shell_commands: bool = True
    confirm_file_writes: bool = True
    enabled_remote_tools: list[str] = field(default_factory=lambda: list(DEFAULT_REMOTE_TOOLS))
    context_window_messages: int = 24
    version: str = "1.0.0"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class ConfigManager:
    """Manages local non-secret settings and a separate local API key file."""

    def __init__(self, data_dir: str | Path | None = None) -> None:
        self.data_dir = Path(data_dir).expanduser().resolve() if data_dir else default_data_dir()
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.config_path = self.data_dir / "config.json"
        self.key_path = self.data_dir / "inferway.key"
        self.config = self.load()

    def load(self) -> NexusConfig:
        if not self.config_path.exists():
            cfg = NexusConfig()
            self.save(cfg)
            return cfg
        try:
            raw = json.loads(self.config_path.read_text(encoding="utf-8"))
            known = NexusConfig().__dict__.keys()
            filtered = {k: v for k, v in raw.items() if k in known}
            if filtered.get("model") in LEGACY_MODEL_ALIASES:
                filtered["model"] = LEGACY_MODEL_ALIASES[filtered["model"]]
                migrated = NexusConfig(**filtered)
                self.save(migrated)
                return migrated
            return NexusConfig(**filtered)
        except (OSError, json.JSONDecodeError, TypeError):
            return NexusConfig()

    def save(self, config: NexusConfig | None = None) -> None:
        target = config or self.config
        self.config = target
        self.config_path.write_text(json.dumps(target.to_dict(), indent=2), encoding="utf-8")
        try:
            os.chmod(self.config_path, 0o600)
        except OSError:
            pass

    def update(self, **kwargs: Any) -> NexusConfig:
        data = self.config.to_dict()
        for key, value in kwargs.items():
            if key in data:
                data[key] = value
        updated = NexusConfig(**data)
        self.save(updated)
        return updated

    # --- API Key Management (stored outside SQLite memory) ---

    def get_api_key(self) -> str:
        env_key = os.environ.get("INFERWAY_API_KEY", "").strip()
        if env_key:
            return env_key
        if self.key_path.exists():
            try:
                return self.key_path.read_text(encoding="utf-8").strip()
            except OSError:
                return ""
        return ""

    def set_api_key(self, api_key: str) -> None:
        cleaned = api_key.strip()
        if not cleaned or len(cleaned) < 6:
            raise ValueError("API key appears invalid or too short.")
        self.key_path.write_text(cleaned, encoding="utf-8")
        try:
            os.chmod(self.key_path, 0o600)
        except OSError:
            pass

    def remove_api_key(self) -> bool:
        removed = False
        if self.key_path.exists():
            self.key_path.unlink()
            removed = True
        return removed

    def masked_api_key(self) -> str:
        key = self.get_api_key()
        if not key:
            return "Not configured"
        if len(key) <= 10:
            return "*" * len(key)
        return f"{key[:4]}...{key[-4:]}"
