# Installation Guide

NEXUS AI requires **Python 3.10+** and does not require root access for normal operation.

## Standard Linux

```bash
git clone YOUR_GITHUB_REPOSITORY
cd NEXUS-AI
chmod +x scripts/install.sh
./scripts/install.sh
```

Ensure `~/.local/bin` is in your `PATH`:

```bash
export PATH="$HOME/.local/bin:$PATH"
nexus --version
```

## Termux Android

```bash
pkg update && pkg upgrade
pkg install python git
git clone YOUR_GITHUB_REPOSITORY
cd NEXUS-AI
chmod +x scripts/termux_install.sh
./scripts/termux_install.sh
nexus --version
```

## Manual Virtual Environment

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 nexus.py
```

## API Key Configuration

1. Copy `.env.example` to `.env` and add your `INFERWAY_API_KEY`.
2. Or launch `nexus` and run `/key set YOUR_KEY`.
3. Verify connectivity with `/api test`.
