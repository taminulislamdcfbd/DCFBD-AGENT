"""Authorized TCP port status checker for defensive verification."""

from __future__ import annotations

import socket
from typing import Any

from tools.dns import validate_host

DEFAULT_SAFE_PORTS = [22, 53, 80, 443, 8080, 8443]
MAX_PORTS_PER_CALL = 16


def run_port_check(
    host: str,
    ports: list[int] | None = None,
    timeout: float = 1.2,
    authorized: bool = True,
) -> dict[str, Any]:
    """Check TCP reachability for a small set of explicitly authorized ports."""
    if not authorized:
        return {"ok": False, "error": "Explicit authorization is required before checking ports."}

    try:
        target = validate_host(host)
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}

    port_list = ports if ports else list(DEFAULT_SAFE_PORTS)
    if len(port_list) > MAX_PORTS_PER_CALL:
        return {
            "ok": False,
            "error": f"Defensive guard limits checks to {MAX_PORTS_PER_CALL} ports per invocation.",
        }

    results: list[dict[str, Any]] = []
    for port in port_list:
        p = int(port)
        if not (1 <= p <= 65535):
            results.append({"port": p, "state": "invalid"})
            continue
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(min(max(timeout, 0.3), 3.0))
        try:
            code = sock.connect_ex((target, p))
            service = ""
            try:
                service = socket.getservbyport(p)
            except OSError:
                service = "unknown"
            results.append({"port": p, "service": service, "state": "open" if code == 0 else "closed"})
        except OSError as exc:
            results.append({"port": p, "state": "error", "detail": str(exc)})
        finally:
            sock.close()

    return {"ok": True, "host": target, "results": results}
