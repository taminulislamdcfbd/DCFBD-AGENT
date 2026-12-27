"""WHOIS lookup module using raw TCP port 43 query."""

from __future__ import annotations

import socket
from typing import Any

from tools.dns import validate_host

DEFAULT_WHOIS_SERVER = "whois.iana.org"


def _query_server(server: str, query: str, timeout: int = 8) -> str:
    with socket.create_connection((server, 43), timeout=timeout) as sock:
        sock.sendall(f"{query}\r\n".encode("ascii", errors="ignore"))
        chunks: list[bytes] = []
        while True:
            data = sock.recv(4096)
            if not data:
                break
            chunks.append(data)
            if sum(len(c) for c in chunks) > 65536:
                break
        return b"".join(chunks).decode("utf-8", errors="replace")


def run_whois_lookup(domain: str) -> dict[str, Any]:
    """Query IANA WHOIS and follow referral server when provided."""
    try:
        target = validate_host(domain)
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}

    try:
        iana_raw = _query_server(DEFAULT_WHOIS_SERVER, target)
        refer_server = ""
        for line in iana_raw.splitlines():
            if line.lower().startswith("refer:"):
                refer_server = line.split(":", 1)[1].strip()
                break

        details = iana_raw
        used_server = DEFAULT_WHOIS_SERVER
        if refer_server:
            try:
                details = _query_server(refer_server, target)
                used_server = refer_server
            except OSError:
                pass

        key_fields: dict[str, str] = {}
        wanted = ("registrar", "creation date", "registry expiry date", "updated date", "name server", "domain status")
        for line in details.splitlines():
            if ":" not in line:
                continue
            k, v = line.split(":", 1)
            kl = k.strip().lower()
            if kl in wanted and v.strip():
                if kl in key_fields:
                    key_fields[kl] += f", {v.strip()}"
                else:
                    key_fields[kl] = v.strip()

        return {
            "ok": True,
            "domain": target,
            "server": used_server,
            "fields": key_fields,
            "excerpt": details[:1800],
        }
    except OSError as exc:
        return {"ok": False, "domain": target, "error": f"WHOIS query failed: {exc}"}
