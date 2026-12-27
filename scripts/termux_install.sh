#!/usr/bin/env bash
# NEXUS AI - Termux Android Installer
# Installs Python dependencies and exposes the global `nexus` command.

set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TERMUX_BIN="${PREFIX:-/data/data/com.termux/files/usr}/bin"

echo "[NEXUS AI] Termux installer started..."

if ! command -v python >/dev/null 2>&1; then
  echo "[NEXUS AI] Installing python and git..."
  pkg update -y && pkg install -y python git
fi

python - <<'PY'
import sys
if sys.version_info < (3, 10):
    raise SystemExit(f"Python 3.10+ required, found {sys.version.split()[0]}")
print(f"[NEXUS AI] Python {sys.version.split()[0]} OK")
PY

pip install --upgrade pip
pip install rich requests prompt_toolkit python-dotenv

cat > "${TERMUX_BIN}/nexus" <<WRAPPER
#!/data/data/com.termux/files/usr/bin/bash
exec python "${APP_DIR}/nexus.py" "\$@"
WRAPPER
chmod +x "${TERMUX_BIN}/nexus"

echo "[NEXUS AI] Termux installation complete! Run 'nexus' to launch."
