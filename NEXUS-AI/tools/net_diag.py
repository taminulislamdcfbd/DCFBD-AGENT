"""Cross-platform network diagnostics module."""

from __future__ import annotations

import socket
import time
from typing import Any

from tools.dns import validate_host


def run_network_diagnostics(host: str = "1.1.1.1", port: int = 443, timeout: float = 3.0) -> dict[str, Any]:
    """Measure local DNS resolution latency and TCP handshake reachability."""
    try:
        target = validate_host(host)
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}

    local_hostname = socket.gethostname()
    local_ip = "unavailable"
    try:
        local_ip = socket.gethostbyname(local_hostname)
    except OSError:
        pass

    dns_start = time.monotonic()
    resolved_ip = None
    dns_error = None
    try:
        resolved_ip = socket.gethostbyname(target)
    except socket.gaierror as exc:
        dns_error = str(exc)
    dns_ms = round((time.monotonic() - dns_start) * 1000, 1)

    tcp_ok = False
    tcp_ms = None
    tcp_error = None
    if resolved_ip:
        t0 = time.monotonic()
        try:
            with socket.create_connection((resolved_ip, int(port)), timeout=min(max(timeout, 0.5), 5.0)):
                tcp_ok = True
                tcp_ms = round((time.monotonic() - t0) * 1000, 1)
        except OSError as exc:
            tcp_error = str(exc)

    return {
        "ok": True,
        "local_hostname": local_hostname,
        "local_ip": local_ip,
        "target": target,
        "port": int(port),
        "dns_resolved_ip": resolved_ip,
        "dns_latency_ms": dns_ms,
        "dns_error": dns_error,
        "tcp_reachable": tcp_ok,
        "tcp_latency_ms": tcp_ms,
        "tcp_error": tcp_error,
    }
