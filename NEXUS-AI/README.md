# NEXUS AI — Terminal Intelligence Agent

> **Born To Protect. Powered By Intelligence.**

Open-source, registration-free, cross-platform **Terminal-Based AI Cybersecurity Agent** inspired by modern terminal UX and built for **Termux Android**, **Kali Linux**, **Ubuntu**, **Debian**, and **Arch Linux**.

## Key Principles

- **Zero Registration**: No sign-up, no login, no email verification, no OTP, no subscription, and no mandatory backend server.
- **Local API Key Security**: Bring your own **Inferway AI API Key** (`INFERWAY_API_KEY`). Keys stay strictly on your local device (`0600` file permissions or `.env`) and are never saved to SQLite memory or Git.
- **Tool-Using Agent**: Multi-step streaming reasoning via `https://api.inferway.ai/v1/agent/chat` with default model `qwen/qwen4-35b-a3-uncensored`.
- **17 Defensive Cybersecurity Modules**: DNS, WHOIS, IP Info, SSL/TLS Checker, HTTP Header Analyzer, URL Analyzer, Authorized Port Checker, Hash Generator, File Integrity Checker, Base64 Codec, JWT Decoder, Regex Tester, Password Strength Checker, Log Analyzer, Network Diagnostics, System Info, and JSON Analyzer.
- **Persistent SQLite Memory**: Multi-tier memory (`short_term`, `long_term`, `project`, `preference`) with automatic secret redaction and JSON export.
- **Human-in-the-Loop Safety**: Shell commands and file edits always require explicit user approval (`shell=False`, unified diff previews).

## Installation

### Linux (Ubuntu / Debian / Kali / Arch)

```bash
git clone YOUR_GITHUB_REPOSITORY
cd NEXUS-AI
chmod +x scripts/install.sh
./scripts/install.sh
nexus
```

### Termux (Android)

```bash
pkg update && pkg upgrade
pkg install python git
git clone YOUR_GITHUB_REPOSITORY
cd NEXUS-AI
chmod +x scripts/termux_install.sh
./scripts/termux_install.sh
nexus
```

## API Key Setup

Set your Inferway API key either via environment variable or interactively inside `nexus`:

```bash
export INFERWAY_API_KEY="your_inferway_api_key_here"
nexus
```

Or inside the terminal REPL:

```text
/key set your_inferway_api_key_here
/api test
```

## Direct Tool Invocation

```bash
python3 nexus.py --tool hash_generator --args '{"text":"nexus","algorithm":"sha256"}'
python3 nexus.py --tool password_checker --args '{"password":"Example!StrongPassword99"}'
python3 nexus.py --tool system_info
```

## Documentation

- [Installation Guide](docs/INSTALLATION.md)
- [Command Reference](docs/COMMANDS.md)
- [Contributing Guide](docs/CONTRIBUTING.md)

## License

MIT License — see [LICENSE](LICENSE).
