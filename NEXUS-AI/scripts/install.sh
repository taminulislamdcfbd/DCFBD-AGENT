#!/usr/bin/env bash
# NEXUS AI - Cross-Platform Linux Installer (Ubuntu, Debian, Kali, Arch)
# No root required. Installs into a local Python virtual environment.

set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV_DIR="${HOME}/.local/share/nexus-ai/venv"
BIN_DIR="${HOME}/.local/bin"

echo "[NEXUS AI] Installing from ${APP_DIR}..."

if ! command -v python3 >/dev/null 2>&1; then
  echo "Error: python3 (3.10+) is required."
  exit 1
fi

python3 - <<'PY'
import sys
if sys.version_info < (3, 10):
    raise SystemExit(f"Python 3.10+ required, found {sys.version.split()[0]}")
print(f"[NEXUS AI] Detected Python {sys.version.split()[0]}")
PY

mkdir -p "${VENV_DIR}" "${BIN_DIR}"
python3 -m venv "${VENV_DIR}"
"${VENV_DIR}/bin/pip" install --upgrade pip wheel >/dev/null
"${VENV_DIR}/bin/pip" install -r "${APP_DIR}/requirements.txt"

cat > "${BIN_DIR}/nexus" <<WRAPPER
#!/usr/bin/env bash
exec "${VENV_DIR}/bin/python" "${APP_DIR}/nexus.py" "\$@"
WRAPPER
chmod +x "${BIN_DIR}/nexus"

if [[ ":${PATH}:" != *":${BIN_DIR}:"* ]]; then
  echo "[NEXUS AI] Add ${BIN_DIR} to your PATH:"
  echo "  export PATH=\"\$HOME/.local/bin:\$PATH\""
fi

echo "[NEXUS AI] Installation complete! Run 'nexus' from any authorized directory."
