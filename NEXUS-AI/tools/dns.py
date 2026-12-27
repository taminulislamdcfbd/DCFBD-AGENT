"""Defensive DNS lookup module."""

from __future__ import annotations

import ipaddress
import re
import socket
from typing import Any

HOST_RE = re.compile(r"^[a-zA-Z0-9.-]{1,253}$")


def validate_host(host: str) -> str:
    cleaned = host.strip().lower()
    if cleaned.startswith(("http://", "https://")):
        cleaned = cleaned.split("://", 1)[1].split("/", 1)[0]
    cleaned = cleaned.split(":", 1)[0].strip(".")
    if not cleaned or not HOST_RE.match(cleaned):
        raise ValueError(f"Invalid hostname or IP: {host}")
    return cleaned


def run_dns_lookup(host: str) -> dict[str, Any]:
    """Resolve A/AAAA records and reverse DNS for an authorized host."""
    try:
        target = validate_host(host)
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}

    try:
        addr_info = socket.getaddrinfo(target, None)
        ipv4 = sorted({info[4][0] for info in addr_info if info[0] == socket.AF_INET})
        ipv6 = sorted({info[4][0] for info in addr_info if info[0] == socket.AF_INET6})
        canonical = ""
        try:
            canonical = socket.getfqdn(target)
        except OSError:
            canonical = target

        reverse_ptr = None
        try:
            ipaddress.ip_address(target)
            reverse_ptr = socket.gethostbyaddr(target)[0]
        except (ValueError, OSError):
            pass

        return {
            "ok": True,
            "host": target,
            "canonical_name": canonical,
            "ipv4": ipv4,
            "ipv6": ipv6,
            "reverse_ptr": reverse_ptr,
        }
    except socket.gaierror as exc:
        return {"ok": False, "host": target, "error": f"DNS resolution failed: {exc}"}
