"""Inferway AI streaming API client with actionable error recovery for NEXUS AI."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any, Generator

try:
    import requests
except ImportError:
    requests = None  # type: ignore[assignment]

from core.config import ConfigManager


@dataclass
class ApiResponseEvent:
    kind: str  # 'delta', 'tool', 'done', 'error'
    text: str = ""
    raw: dict[str, Any] | None = None


def extract_suggested_models(error_text: str) -> list[str]:
    """Extract model IDs suggested in Inferway 'Did you mean ...?' errors."""
    match = re.search(r"Did you mean\s+([^\?]+)\?", error_text, flags=re.IGNORECASE)
    if not match:
        return []
    raw_list = match.group(1)
    candidates = re.findall(r"[a-zA-Z0-9._-]+/[a-zA-Z0-9._-]+", raw_list)
    seen: list[str] = []
    for c in candidates:
        if c not in seen:
            seen.append(c)
    return seen


def format_api_error_with_fix(status_code: int, body: str, current_model: str) -> str:
    """Return a clear error message paired with exact commands to resolve it."""
    snippet = body.strip()
    message = snippet[:320]
    try:
        parsed = json.loads(snippet)
        if isinstance(parsed, dict):
            err = parsed.get("error")
            if isinstance(err, dict) and err.get("message"):
                message = str(err["message"])
            elif isinstance(parsed.get("message"), str):
                message = str(parsed["message"])
    except json.JSONDecodeError:
        pass

    lines = [f"API HTTP {status_code}: {message}"]
    suggestions = extract_suggested_models(message)

    if status_code == 404 or "not available" in message.lower() or "model" in message.lower():
        lines.append("\nFix commands:")
        if suggestions:
            for model_id in suggestions[:3]:
                lines.append(f"  /model {model_id}")
        else:
            lines.append("  /model qwen/qwen4-35b-a3b-uncensored")
            lines.append("  /model inferway/qwen3.8-27b-uncensored")
        lines.append("  /models")
        lines.append("  /api test")
    elif status_code in (401, 403):
        lines.append("\nFix commands:")
        lines.append("  /key set <YOUR_VALID_INFERWAY_API_KEY>")
        lines.append("  /api test")
    elif status_code == 429:
        lines.append("\nFix commands (rate limit reached — wait a moment then try):")
        lines.append("  /settings max_tokens 1024")
        lines.append("  /model inferway/qwen3.8-27b-uncensored")
    elif status_code >= 500:
        lines.append("\nFix commands (server issue — retry shortly):")
        lines.append("  /api test")
        lines.append("  /diagnostics")
    else:
        lines.append(f"\nCurrent model: {current_model}")
        lines.append("Fix commands:\n  /api test\n  /diagnostics")

    return "\n".join(lines)


class InferwayClient:
    """Streams completions from https://api.inferway.ai/v1/agent/chat."""

    def __init__(self, config_manager: ConfigManager, timeout: int = 60) -> None:
        self.config_manager = config_manager
        self.timeout = timeout

    def build_payload(self, messages: list[dict[str, str]], stream: bool | None = None) -> dict[str, Any]:
        cfg = self.config_manager.config
        return {
            "model": cfg.model,
            "messages": messages,
            "max_tokens": int(cfg.max_tokens),
            "stream": cfg.stream if stream is None else stream,
            "tools": list(cfg.enabled_remote_tools),
        }

    def _headers(self) -> dict[str, str]:
        api_key = self.config_manager.get_api_key()
        return {
            "Content-Type": "application/json",
            "Accept": "text/event-stream, application/json",
            "Authorization": f"Bearer {api_key}",
            "X-API-Key": api_key,
        }

    def test_connection(self) -> tuple[bool, str]:
        if requests is None:
            return False, (
                "Missing dependency 'requests'.\n"
                "Fix command:\n"
                "  pip install -r requirements.txt"
            )
        api_key = self.config_manager.get_api_key()
        if not api_key:
            return False, (
                "No API key configured.\n"
                "Fix command:\n"
                "  /key set <YOUR_INFERWAY_API_KEY>"
            )

        payload = self.build_payload(
            messages=[{"role": "user", "content": "Reply with OK only."}],
            stream=False,
        )
        payload["max_tokens"] = 16
        try:
            resp = requests.post(
                self.config_manager.config.api_url,
                headers=self._headers(),
                json=payload,
                timeout=20,
            )
            if 200 <= resp.status_code < 300:
                return True, f"Connected ({resp.status_code}) to {self.config_manager.config.model}"
            return False, format_api_error_with_fix(resp.status_code, resp.text, self.config_manager.config.model)
        except requests.Timeout:
            return False, (
                "Connection timed out after 20s.\n"
                "Fix commands:\n  /diagnostics\n  /api test"
            )
        except requests.RequestException as exc:
            return False, (
                f"Network error: {exc}\n"
                "Fix commands:\n  /diagnostics\n  /api test"
            )

    def stream_chat(self, messages: list[dict[str, str]]) -> Generator[ApiResponseEvent, None, None]:
        if requests is None:
            yield ApiResponseEvent(
                kind="error",
                text=(
                    "Missing dependency 'requests'.\n"
                    "Fix command:\n  pip install -r requirements.txt"
                ),
            )
            return
        api_key = self.config_manager.get_api_key()
        if not api_key:
            yield ApiResponseEvent(
                kind="error",
                text=(
                    "Inferway API key is not configured.\n"
                    "Fix commands:\n  /key set <YOUR_INFERWAY_API_KEY>\n  /api test"
                ),
            )
            return

        payload = self.build_payload(messages=messages, stream=self.config_manager.config.stream)
        try:
            with requests.post(
                self.config_manager.config.api_url,
                headers=self._headers(),
                json=payload,
                stream=payload["stream"],
                timeout=self.timeout,
            ) as resp:
                if resp.status_code >= 400:
                    yield ApiResponseEvent(
                        kind="error",
                        text=format_api_error_with_fix(
                            resp.status_code,
                            resp.text,
                            self.config_manager.config.model,
                        ),
                    )
                    return

                content_type = resp.headers.get("Content-Type", "")
                if not payload["stream"] or "text/event-stream" not in content_type:
                    try:
                        data = resp.json()
                        text = self._extract_text(data)
                    except ValueError:
                        text = resp.text.strip()
                        data = None
                    if text:
                        yield ApiResponseEvent(kind="delta", text=text, raw=data)
                    yield ApiResponseEvent(kind="done")
                    return

                for raw_line in resp.iter_lines(decode_unicode=True):
                    if not raw_line:
                        continue
                    line = raw_line.strip()
                    data_str = line[5:].strip() if line.startswith("data:") else line
                    if data_str == "[DONE]":
                        break

                    try:
                        chunk = json.loads(data_str)
                    except json.JSONDecodeError:
                        yield ApiResponseEvent(kind="delta", text=data_str)
                        continue

                    tool_event = self._extract_tool_event(chunk)
                    if tool_event:
                        yield ApiResponseEvent(kind="tool", text=tool_event, raw=chunk)

                    text = self._extract_text(chunk)
                    if text:
                        yield ApiResponseEvent(kind="delta", text=text, raw=chunk)

                yield ApiResponseEvent(kind="done")
        except requests.Timeout:
            yield ApiResponseEvent(
                kind="error",
                text=(
                    "Request timed out while waiting for Inferway AI.\n"
                    "Fix commands:\n  /settings max_tokens 1024\n  /diagnostics"
                ),
            )
        except requests.RequestException as exc:
            yield ApiResponseEvent(
                kind="error",
                text=(
                    f"Connection error: {exc}\n"
                    "Fix commands:\n  /diagnostics\n  /api test"
                ),
            )

    @staticmethod
    def _extract_text(payload: dict[str, Any]) -> str:
        choices = payload.get("choices")
        if isinstance(choices, list) and choices:
            first = choices[0]
            if isinstance(first, dict):
                delta = first.get("delta")
                if isinstance(delta, dict) and isinstance(delta.get("content"), str):
                    return delta["content"]
                msg = first.get("message")
                if isinstance(msg, dict) and isinstance(msg.get("content"), str):
                    return msg["content"]
                if isinstance(first.get("text"), str):
                    return first["text"]
        for key in ("content", "delta", "output", "response", "text"):
            val = payload.get(key)
            if isinstance(val, str):
                return val
        return ""

    @staticmethod
    def _extract_tool_event(payload: dict[str, Any]) -> str:
        if "tool_call" in payload:
            return json.dumps(payload["tool_call"], ensure_ascii=False)
        choices = payload.get("choices")
        if isinstance(choices, list) and choices:
            delta = choices[0].get("delta", {}) if isinstance(choices[0], dict) else {}
            if isinstance(delta, dict) and delta.get("tool_calls"):
                return json.dumps(delta["tool_calls"], ensure_ascii=False)
        return ""
