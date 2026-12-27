"""IP address classification and network metadata module."""

from __future__ import annotations

import ipaddress
import socket
from typing import Any


def run_ip_info(target: str) -> dict[str, Any]:
    """Inspect IP classification (version, private/public, reverse DNS, scope)."""
    raw = target.strip()
    resolved_from = ""
    try:
        ip = ipaddress.ip_address(raw)
    except ValueError:
        try:
            ip_str = socket.gethostbyname(raw)
            ip = ipaddress.ip_address(ip_str)
            resolved_from = raw
        except (socket.gaierror, ValueError) as exc:
            return {"ok": False, "error": f"Invalid IP or unresolvable host: {exc}"}

    reverse_dns = None
    try:
        reverse_dns = socket.gethostbyaddr(str(ip))[0]
    except OSError:
        pass

    return {
        "ok": True,
        "ip": str(ip),
        "resolved_from": resolved_from or None,
        "version": f"IPv{ip.version}",
        "is_global": ip.is_global,
        "is_private": ip.is_private,
        "is_loopback": ip.is_loopback,
        "is_link_local": ip.is_link_local,
        "is_multicast": ip.is_multicast,
        "is_reserved": ip.is_reserved,
        "reverse_dns": reverse_dns,
        "expanded": ip.exploded,
    }
