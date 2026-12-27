"""Inferway AI streaming API client for NEXUS AI."""

from __future__ import annotations

import json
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
            return False, "Missing dependency 'requests'. Run: pip install -r requirements.txt"
        api_key = self.config_manager.get_api_key()
        if not api_key:
            return False, "No API key configured. Run /key set <YOUR_KEY> first."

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
            detail = resp.text.strip()[:220]
            return False, f"HTTP {resp.status_code}: {detail}"
        except requests.Timeout:
            return False, "Connection timed out after 20s."
        except requests.RequestException as exc:
            return False, f"Network error: {exc}"

    def stream_chat(self, messages: list[dict[str, str]]) -> Generator[ApiResponseEvent, None, None]:
        if requests is None:
            yield ApiResponseEvent(
                kind="error",
                text="Missing dependency 'requests'. Install with `pip install -r requirements.txt`.",
            )
            return
        api_key = self.config_manager.get_api_key()
        if not api_key:
            yield ApiResponseEvent(
                kind="error",
                text="Inferway API key is not configured. Run `/key set <YOUR_INFERWAY_API_KEY>` to enable AI responses.",
            )
            return

        payload = self.build_payload(messages=messages, stream=True)
        try:
            with requests.post(
                self.config_manager.config.api_url,
                headers=self._headers(),
                json=payload,
                stream=True,
                timeout=self.timeout,
            ) as resp:
                if resp.status_code >= 400:
                    yield ApiResponseEvent(
                        kind="error",
                        text=f"API HTTP {resp.status_code}: {resp.text.strip()[:300]}",
                    )
                    return

                content_type = resp.headers.get("Content-Type", "")
                if "text/event-stream" not in content_type:
                    # Handle non-streaming JSON fallback seamlessly
                    data = resp.json()
                    text = self._extract_text(data)
                    if text:
                        yield ApiResponseEvent(kind="delta", text=text, raw=data)
                    yield ApiResponseEvent(kind="done")
                    return

                for raw_line in resp.iter_lines(decode_unicode=True):
                    if not raw_line:
                        continue
                    line = raw_line.strip()
                    if line.startswith("data:"):
                        data_str = line[5:].strip()
                    else:
                        data_str = line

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
            yield ApiResponseEvent(kind="error", text="Request timed out while waiting for Inferway AI.")
        except requests.RequestException as exc:
            yield ApiResponseEvent(kind="error", text=f"Connection error: {exc}")

    @staticmethod
    def _extract_text(payload: dict[str, Any]) -> str:
        # OpenAI / Inferway SSE delta formats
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
