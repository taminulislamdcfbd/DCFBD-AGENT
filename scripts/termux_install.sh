#!/usr/bin/env bash
# NEXUS AI - Termux Android Installer
# Installs Python dependencies safely without modifying Termux's python-pip package.

set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TERMUX_BIN="${PREFIX:-/data/data/com.termux/files/usr}/bin"

echo "[NEXUS AI] Termux installer started..."

if ! command -v python >/dev/null 2>&1; then
  echo "[NEXUS AI] Installing python and git..."
  pkg update -y && pkg install -y python git
fi

if ! python -m pip --version >/dev/null 2>&1; then
  echo "[NEXUS AI] Installing python-pip via pkg..."
  pkg install -y python-pip
fi

python - <<'PY'
import sys
if sys.version_info < (3, 10):
    raise SystemExit(f"Python 3.10+ required, found {sys.version.split()[0]}")
print(f"[NEXUS AI] Python {sys.version.split()[0]} OK")
PY

# Never run `pip install --upgrade pip` on Termux (managed by pkg python-pip).
echo "[NEXUS AI] Installing pure-Python dependencies..."
python -m pip install --no-cache-dir --upgrade rich requests prompt_toolkit python-dotenv

mkdir -p "${TERMUX_BIN}"
cat > "${TERMUX_BIN}/nexus" <<WRAPPER
#!/usr/bin/env bash
exec python "${APP_DIR}/nexus.py" "\$@"
WRAPPER
chmod +x "${TERMUX_BIN}/nexus"

echo "[NEXUS AI] Verifying installation..."
"${TERMUX_BIN}/nexus" --version
echo "[NEXUS AI] Termux installation complete! Run 'nexus' to launch."
