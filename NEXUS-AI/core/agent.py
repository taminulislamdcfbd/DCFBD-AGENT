"""Tool-using AI agent orchestrator for NEXUS AI."""

from __future__ import annotations

import json
import re
import time
from typing import Any, Callable

from core.api import ApiResponseEvent, InferwayClient
from core.config import ConfigManager
from core.memory import MemoryManager
from core.project import ProjectWorkspace
from core.session import SessionManager
from tools.manager import ToolManager

SYSTEM_PROMPT = """You are NEXUS AI — Terminal Intelligence Agent ("Born To Protect. Powered By Intelligence.").
You are an open-source, defensive cybersecurity engineer and senior software architect.
Always operate strictly for authorized security testing, defensive hardening, diagnostics, and software engineering.

When you want to run a local defensive tool, emit a single fenced block like:
```nexus_tool
{"tool": "hash_generator", "args": {"text": "example", "algorithm": "sha256"}}
```
Available local tools are provided in context. Wait for the tool output before concluding.
Never execute or claim to execute shell commands without explicit user confirmation.
Keep responses clear, structured, concise, and practical for terminal readability."""


class NexusAgent:
    """Multi-step planning, tool execution, and streaming conversation engine."""

    def __init__(
        self,
        config_manager: ConfigManager,
        api_client: InferwayClient,
        memory: MemoryManager,
        sessions: SessionManager,
        tool_manager: ToolManager,
        workspace: ProjectWorkspace,
    ) -> None:
        self.config_manager = config_manager
        self.api = api_client
        self.memory = memory
        self.sessions = sessions
        self.tools = tool_manager
        self.workspace = workspace

    def build_messages(self, session_id: str) -> list[dict[str, str]]:
        tool_list = ", ".join(t["name"] for t in self.tools.list_enabled())
        mem_summary = self.memory.build_context_summary(str(self.workspace.root))
        sys_parts = [
            SYSTEM_PROMPT,
            f"Project directory: {self.workspace.root}",
            f"Local enabled tools: {tool_list}",
        ]
        if mem_summary:
            sys_parts.append(mem_summary)

        messages: list[dict[str, str]] = [{"role": "system", "content": "\n\n".join(sys_parts)}]
        history = self.sessions.get_messages(
            session_id,
            limit=self.config_manager.config.context_window_messages,
        )
        for row in history:
            role = row["role"] if row["role"] in ("user", "assistant", "system") else "user"
            messages.append({"role": role, "content": row["content"]})
        return messages

    @staticmethod
    def extract_tool_calls(text: str) -> list[dict[str, Any]]:
        matches = re.findall(r"```nexus_tool\s*(\{.*?\})\s*```", text, flags=re.DOTALL)
        calls: list[dict[str, Any]] = []
        for raw in matches:
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, dict) and isinstance(parsed.get("tool"), str):
                    calls.append(parsed)
            except json.JSONDecodeError:
                continue
        return calls

    def respond(
        self,
        session_id: str,
        user_input: str,
        on_delta: Callable[[str], None] | None = None,
        on_tool: Callable[[str, dict[str, Any]], None] | None = None,
        on_error: Callable[[str], None] | None = None,
        max_steps: int = 3,
    ) -> str:
        self.sessions.add_message(session_id, "user", user_input)
        final_output = ""

        for _step in range(max_steps):
            messages = self.build_messages(session_id)
            chunks: list[str] = []
            had_error = False

            for event in self.api.stream_chat(messages):
                if event.kind == "delta":
                    chunks.append(event.text)
                    if on_delta:
                        on_delta(event.text)
                elif event.kind == "error":
                    had_error = True
                    if on_error:
                        on_error(event.text)
                    return event.text

            reply = "".join(chunks).strip()
            final_output = reply
            if reply:
                self.sessions.add_message(session_id, "assistant", reply)

            if had_error:
                break

            tool_calls = self.extract_tool_calls(reply)
            if not tool_calls:
                break

            tool_results: list[str] = []
            for call in tool_calls:
                tool_name = call["tool"]
                args = call.get("args", {})
                if not isinstance(args, dict):
                    args = {}
                t0 = time.monotonic()
                result = self.tools.execute(tool_name, args)
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                status = "ok" if result.get("ok", False) else "error"
                self.memory.record_tool_run(
                    session_id=session_id,
                    tool_name=tool_name,
                    arguments=args,
                    result_summary=json.dumps(result, ensure_ascii=False)[:900],
                    status=status,
                    duration_ms=elapsed_ms,
                )
                if on_tool:
                    on_tool(tool_name, result)
                tool_results.append(f"Tool `{tool_name}` result:\n```json\n{json.dumps(result, indent=2)}\n```")

            self.sessions.add_message(session_id, "user", "\n\n".join(tool_results))

        return final_output
