"""SSL/TLS certificate inspection tool."""

from __future__ import annotations

import socket
import ssl
from datetime import datetime, timezone
from typing import Any

from tools.dns import validate_host


def run_ssl_check(host: str, port: int = 443, timeout: int = 8) -> dict[str, Any]:
    """Inspect remote TLS certificate validity, issuer, SANs, and protocol."""
    try:
        target = validate_host(host)
        port_num = int(port)
        if not (1 <= port_num <= 65535):
            return {"ok": False, "error": "Port must be between 1 and 65535."}
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}

    ctx = ssl.create_default_context()
    try:
        with socket.create_connection((target, port_num), timeout=timeout) as sock:
            with ctx.wrap_socket(sock, server_hostname=target) as ssock:
                cert = ssock.getpeercert()
                cipher = ssock.cipher()
                protocol = ssock.version()

        subject = dict(item[0] for item in cert.get("subject", ()))
        issuer = dict(item[0] for item in cert.get("issuer", ()))
        sans = [entry[1] for entry in cert.get("subjectAltName", ()) if entry[0] == "DNS"]
        not_before = cert.get("notBefore", "")
        not_after = cert.get("notAfter", "")

        days_remaining = None
        if not_after:
            exp_dt = datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
            days_remaining = (exp_dt - datetime.now(timezone.utc)).days

        return {
            "ok": True,
            "host": target,
            "port": port_num,
            "protocol": protocol,
            "cipher": cipher[0] if cipher else None,
            "subject_cn": subject.get("commonName"),
            "issuer_cn": issuer.get("commonName"),
            "issuer_org": issuer.get("organizationName"),
            "not_before": not_before,
            "not_after": not_after,
            "days_remaining": days_remaining,
            "san_count": len(sans),
            "sans": sans[:15],
        }
    except ssl.SSLError as exc:
        return {"ok": False, "host": target, "port": port_num, "error": f"TLS error: {exc}"}
    except OSError as exc:
        return {"ok": False, "host": target, "port": port_num, "error": f"Connection error: {exc}"}
