"""Built-in defensive security tool registry for NEXUS AI."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable

from tools.analyzer import run_json_analysis
from tools.codec import run_base64
from tools.dns import run_dns_lookup
from tools.hash import run_hash_generator
from tools.headers import run_header_analysis
from tools.integrity import run_integrity_check
from tools.ip_info import run_ip_info
from tools.jwt import run_jwt_decode
from tools.log_analyzer import run_log_analysis
from tools.net_diag import run_network_diagnostics
from tools.password_check import run_password_check
from tools.port_checker import run_port_check
from tools.regex_tool import run_regex_test
from tools.ssl import run_ssl_check
from tools.sys_info import run_system_info
from tools.url_analyzer import run_url_analysis
from tools.whois import run_whois_lookup


@dataclass
class ToolSpec:
    name: str
    category: str
    version: str
    description: str
    parameters: dict[str, str]
    handler: Callable[..., dict[str, Any]]
    requires_network: bool = False
    dependencies: tuple[str, ...] = ()


def build_builtin_registry() -> dict[str, ToolSpec]:
    specs = [
        ToolSpec(
            name="dns_lookup",
            category="Network",
            version="1.0.0",
            description="Resolve A/AAAA records and reverse DNS for an authorized host.",
            parameters={"host": "Domain name or IP address"},
            handler=run_dns_lookup,
            requires_network=True,
        ),
        ToolSpec(
            name="whois_lookup",
            category="Network",
            version="1.0.0",
            description="Query IANA and referral WHOIS servers for domain registration records.",
            parameters={"domain": "Domain name"},
            handler=run_whois_lookup,
            requires_network=True,
        ),
        ToolSpec(
            name="ip_info",
            category="Network",
            version="1.0.0",
            description="Classify IPv4/IPv6 scope, private/public status, and reverse DNS.",
            parameters={"target": "IP address or hostname"},
            handler=run_ip_info,
            requires_network=False,
        ),
        ToolSpec(
            name="ssl_checker",
            category="Web & TLS",
            version="1.0.0",
            description="Inspect TLS certificate issuer, validity window, cipher, and SAN entries.",
            parameters={"host": "Hostname", "port": "Optional TCP port (default 443)"},
            handler=run_ssl_check,
            requires_network=True,
        ),
        ToolSpec(
            name="http_headers",
            category="Web & TLS",
            version="1.0.0",
            description="Audit HTTP response security headers (HSTS, CSP, XFO, XCTO, Referrer).",
            parameters={"url": "Target http/https URL"},
            handler=run_header_analysis,
            requires_network=True,
        ),
        ToolSpec(
            name="url_analyzer",
            category="Web & TLS",
            version="1.0.0",
            description="Perform static phishing, obfuscation, and structural URL analysis.",
            parameters={"url": "URL string to inspect"},
            handler=run_url_analysis,
        ),
        ToolSpec(
            name="port_checker",
            category="Network",
            version="1.0.0",
            description="Check TCP reachability for a bounded set of explicitly authorized ports.",
            parameters={"host": "Authorized host", "ports": "Optional list of TCP ports (max 16)"},
            handler=run_port_check,
            requires_network=True,
        ),
        ToolSpec(
            name="hash_generator",
            category="Cryptography",
            version="1.0.0",
            description="Compute MD5, SHA-1, SHA-256, SHA-384, SHA-512, or BLAKE2b digests.",
            parameters={"text": "Input string", "algorithm": "sha256 | sha512 | md5 | sha1 | blake2b | all"},
            handler=run_hash_generator,
        ),
        ToolSpec(
            name="file_integrity",
            category="Cryptography",
            version="1.0.0",
            description="Compute streaming file hashes and verify against expected digests.",
            parameters={"file_path": "Path to file", "expected_hash": "Optional reference digest"},
            handler=run_integrity_check,
        ),
        ToolSpec(
            name="base64_codec",
            category="Encoding",
            version="1.0.0",
            description="Encode or decode UTF-8 text in standard or URL-safe Base64.",
            parameters={"text": "Input text", "mode": "encode | decode"},
            handler=run_base64,
        ),
        ToolSpec(
            name="jwt_decoder",
            category="Encoding",
            version="1.0.0",
            description="Decode JWT header and payload and flag expiry or alg=none risks.",
            parameters={"token": "JWT string"},
            handler=run_jwt_decode,
        ),
        ToolSpec(
            name="regex_tester",
            category="Analysis",
            version="1.0.0",
            description="Evaluate regular expressions with spans and capture groups.",
            parameters={"pattern": "Regex pattern", "text": "Input text", "flags": "Optional i/m/s"},
            handler=run_regex_test,
        ),
        ToolSpec(
            name="password_checker",
            category="Cryptography",
            version="1.0.0",
            description="Estimate password entropy and defensive strength in memory only.",
            parameters={"password": "Password string to evaluate"},
            handler=run_password_check,
        ),
        ToolSpec(
            name="log_analyzer",
            category="Analysis",
            version="1.0.0",
            description="Summarize log severity counts, HTTP error codes, top IPs, and auth alerts.",
            parameters={"log_text": "Raw log content"},
            handler=run_log_analysis,
        ),
        ToolSpec(
            name="network_diagnostics",
            category="Network",
            version="1.0.0",
            description="Check DNS latency and TCP handshake reachability.",
            parameters={"host": "Host to probe", "port": "TCP port (default 443)"},
            handler=run_network_diagnostics,
            requires_network=True,
        ),
        ToolSpec(
            name="system_info",
            category="System",
            version="1.0.0",
            description="Report local OS/Termux environment, Python version, CPU count, and disk usage.",
            parameters={},
            handler=run_system_info,
        ),
        ToolSpec(
            name="json_analyzer",
            category="Analysis",
            version="1.0.0",
            description="Validate, pretty-print, and inspect JSON depth and top-level keys.",
            parameters={"raw_json": "Raw JSON string"},
            handler=run_json_analysis,
        ),
    ]
    return {spec.name: spec for spec in specs}
