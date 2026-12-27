"""Integration test suite for NEXUS AI core modules and offline defensive tools."""

from __future__ import annotations

import base64
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from core.config import ConfigManager, DEFAULT_MODEL, DEFAULT_REMOTE_TOOLS
from core.executor import SafeExecutor
from core.memory import MemoryManager, sanitize_secret_text
from core.permissions import PermissionManager
from core.project import ProjectWorkspace
from core.session import SessionManager
from database.db import Database
from tools.manager import ToolManager


class NexusIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.tmp_path = Path(self.tmp.name)
        self.db = Database(self.tmp_path / "test_memory.db")
        self.perms = PermissionManager(prompt_fn=lambda _msg: False)
        self.config = ConfigManager(data_dir=self.tmp_path / "cfg")
        self.memory = MemoryManager(self.db)
        self.sessions = SessionManager(self.db)
        self.tools = ToolManager(self.db, self.perms, plugins_dir=self.tmp_path / "plugins")

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def test_config_and_api_key_management(self) -> None:
        self.assertEqual(self.config.config.model, DEFAULT_MODEL)
        self.assertEqual(len(DEFAULT_REMOTE_TOOLS), 9)
        self.config.set_api_key("test_inferway_key_123456")
        self.assertEqual(self.config.get_api_key(), "test_inferway_key_123456")
        self.assertTrue(self.config.masked_api_key().startswith("test"))
        self.assertTrue(self.config.remove_api_key())
        self.assertEqual(self.config.get_api_key(), "")

    def test_memory_secret_redaction_and_search(self) -> None:
        redacted = sanitize_secret_text("api_key=sk-1234567890abcdefghijklmnop")
        self.assertNotIn("sk-1234567890", redacted)
        mid = self.memory.remember("target_policy", "Enforce HSTS on all endpoints", scope="long_term")
        self.assertGreater(mid, 0)
        hits = self.memory.search("HSTS")
        self.assertEqual(len(hits), 1)
        export_path = self.memory.export_json(self.tmp_path / "export.json")
        self.assertTrue(export_path.exists())

    def test_sessions_persist_and_resume(self) -> None:
        sid = self.sessions.create_session("Audit Session", DEFAULT_MODEL, str(self.tmp_path))
        self.sessions.add_message(sid, "user", "Check headers")
        self.sessions.add_message(sid, "assistant", "I can run http_headers.")
        msgs = self.sessions.get_messages(sid)
        self.assertEqual(len(msgs), 2)
        self.assertEqual(self.sessions.latest_session()["id"], sid)

    def test_executor_denies_without_approval(self) -> None:
        executor = SafeExecutor(self.perms, cwd=self.tmp_path)
        res = executor.run("echo hello")
        self.assertFalse(res.allowed)
        self.assertEqual(self.perms.classify_shell_command("rm -rf /tmp/demo"), "critical")

    def test_project_workspace_ast_and_diff(self) -> None:
        sample = self.tmp_path / "app.py"
        sample.write_text("def greet(name):\n    return f'hi {name}'\n", encoding="utf-8")
        ws = ProjectWorkspace(self.tmp_path, self.perms)
        info = ws.inspect_python_file("app.py")
        self.assertTrue(info["ok"])
        self.assertIn("greet", info["functions"])
        diff = ws.preview_diff("app.py", "def greet(name):\n    return name\n")
        self.assertIn("-    return f'hi {name}'", diff)
        allowed, _ = ws.write_file("app.py", "blocked")
        self.assertFalse(allowed)

    def test_offline_security_tools(self) -> None:
        self.assertEqual(len(self.tools.list_tools()), 17)

        h = self.tools.execute("hash_generator", {"text": "nexus", "algorithm": "sha256"})
        self.assertTrue(h["ok"])
        self.assertEqual(len(h["digest"]), 64)

        enc = self.tools.execute("base64_codec", {"text": "NEXUS AI", "mode": "encode"})
        dec = self.tools.execute("base64_codec", {"text": enc["output"], "mode": "decode"})
        self.assertEqual(dec["output"], "NEXUS AI")

        hdr = base64.urlsafe_b64encode(json.dumps({"alg": "none"}).encode()).decode().rstrip("=")
        pay = base64.urlsafe_b64encode(json.dumps({"sub": "tester"}).encode()).decode().rstrip("=")
        jwt_res = self.tools.execute("jwt_decoder", {"token": f"{hdr}.{pay}.sig"})
        self.assertTrue(jwt_res["ok"])
        self.assertTrue(jwt_res["security_warnings"])

        rx = self.tools.execute("regex_tester", {"pattern": r"\d+", "text": "port 443 and 8443"})
        self.assertEqual(rx["match_count"], 2)

        pw = self.tools.execute("password_checker", {"password": "123"})
        self.assertEqual(pw["rating"], "Weak")

        log_res = self.tools.execute(
            "log_analyzer",
            {"log_text": "2026-12-27 ERROR Failed password for admin from 203.0.113.5\n2026-12-27 INFO ok"},
        )
        self.assertEqual(log_res["total_lines"], 2)
        self.assertEqual(log_res["flagged_event_count"], 1)

        url_res = self.tools.execute("url_analyzer", {"url": "http://198.51.100.1/login?verify=1"})
        self.assertEqual(url_res["risk_level"], "elevated")

        json_res = self.tools.execute("json_analyzer", {"raw_json": '{"a":{"b":1}}'})
        self.assertEqual(json_res["max_depth"], 3)

        sys_res = self.tools.execute("system_info", {})
        self.assertTrue(sys_res["ok"])

        ip_res = self.tools.execute("ip_info", {"target": "192.0.2.1"})
        self.assertTrue(ip_res["ok"])
        self.assertEqual(ip_res["version"], "IPv4")

        sample = self.tmp_path / "verify.txt"
        sample.write_text("nexus-integrity", encoding="utf-8")
        fi = self.tools.execute("file_integrity", {"file_path": str(sample)})
        self.assertTrue(fi["ok"])
        fi2 = self.tools.execute("file_integrity", {"file_path": str(sample), "expected_hash": fi["digest"]})
        self.assertTrue(fi2["verified"])

    def test_plugin_integrity_verification(self) -> None:
        plugin = self.tmp_path / "sample_plugin.py"
        plugin.write_text("def info():\n    return 'ok'\n", encoding="utf-8")
        ok, msg = self.tools.install_local_plugin(plugin, expected_sha256="0" * 64)
        self.assertFalse(ok)
        self.assertIn("Integrity check failed", msg)

    def test_model_migration_and_error_fix_commands(self) -> None:
        from core.api import format_api_error_with_fix

        legacy_cfg = self.tmp_path / "legacy_cfg"
        legacy_cfg.mkdir(parents=True, exist_ok=True)
        (legacy_cfg / "config.json").write_text(
            json.dumps({"model": "qwen/qwen4-35b-a3-uncensored"}),
            encoding="utf-8",
        )
        migrated = ConfigManager(data_dir=legacy_cfg)
        self.assertEqual(migrated.config.model, "qwen/qwen4-35b-a3b-uncensored")

        body_404 = json.dumps({
            "error": {
                "message": "Model 'bad/model' is not available. Did you mean qwen/qwen4-35b-a3b-uncensored, inferway/qwen3.8-27b-uncensored?"
            }
        })
        msg_404 = format_api_error_with_fix(404, body_404, "bad/model")
        self.assertIn("/model qwen/qwen4-35b-a3b-uncensored", msg_404)
        self.assertIn("/api test", msg_404)

        msg_401 = format_api_error_with_fix(401, '{"error":{"message":"Unauthorized"}}', DEFAULT_MODEL)
        self.assertIn("/key set", msg_401)


if __name__ == "__main__":
    unittest.main()
