# NEXUS AI — Terminal Intelligence Agent

```text
███╗   ██╗███████╗██╗  ██╗██╗   ██╗███████╗
████╗  ██║██╔════╝╚██╗██╔╝██║   ██║██╔════╝
██╔██╗ ██║█████╗   ╚███╔╝ ██║   ██║███████╗
██║╚██╗██║██╔══╝   ██╔██╗ ██║   ██║╚════██║
██║ ╚████║███████╗██╔╝ ██╗╚██████╔╝███████║
╚═╝  ╚═══╝╚══════╝╚═╝  ╚═╝ ╚═════╝ ╚══════╝
       TERMINAL INTELLIGENCE AGENT
   Born To Protect · Powered By Intelligence
```

Open-source, registration-free, cross-platform **Terminal-Based AI Cybersecurity Agent** designed for **Termux Android**, **Kali Linux**, **Ubuntu**, **Debian**, and **Arch Linux**.

- **Everything Lives in Root:** Clone the repo and run directly — no nested `NEXUS-AI/` subfolder needed.
- **Zero Registration:** No sign-up, login, email verification, OTP, or account required.
- **Bring Your Own Key:** Uses your personal `INFERWAY_API_KEY` with **Inferway AI** (`https://api.inferway.ai/v1/agent/chat`, default model **`qwen/qwen4-35b-a3b-uncensored`**).
- **Smart Error Recovery:** Every API error (404 wrong model, 401/403 key error, 429 rate limit, missing pip dependency, timeout) prints exact copy-paste fix commands automatically.
- **17 Defensive Cybersecurity Tools:** DNS, WHOIS, IP Info, SSL/TLS Checker, HTTP Header Analyzer, URL Analyzer, Authorized Port Checker, Hash Generator, File Integrity Checker, Base64 Codec, JWT Decoder, Regex Tester, Password Strength Checker, Log Analyzer, Network Diagnostics, System Info, and JSON Analyzer.
- **Persistent SQLite Memory:** Multi-tier memory (`short_term`, `long_term`, `project`, `preference`) with automatic secret redaction.
- **Human-in-the-Loop Safety:** Shell commands (`shell=False`), file edits (unified diff preview), and plugin installs (SHA-256 verification) require explicit confirmation.

---

## Quick Start 1: Termux (Android)

```bash
pkg update && pkg upgrade -y
pkg install -y python git
git clone <YOUR_REPO_URL>
cd <YOUR_REPO_FOLDER>
chmod +x scripts/termux_install.sh
./scripts/termux_install.sh
nexus
```

## Quick Start 2: Linux (Kali / Ubuntu / Debian / Arch)

```bash
git clone <YOUR_REPO_URL>
cd <YOUR_REPO_FOLDER>
chmod +x scripts/install.sh
./scripts/install.sh
nexus
```

If `nexus` is not found in Linux after installing, add `~/.local/bin` to your `PATH`:

```bash
export PATH="$HOME/.local/bin:$PATH"
nexus
```

## API Key Setup (Inferway AI)

Set your key inside `nexus`:

```text
/key set YOUR_INFERWAY_API_KEY
/api test
```

Or export it in your shell:

```bash
export INFERWAY_API_KEY="YOUR_INFERWAY_API_KEY"
nexus
```

## Common Fix Commands

| Issue | Command to Fix |
| --- | --- |
| Model 404 / wrong model name | `/model qwen/qwen4-35b-a3b-uncensored` |
| Alternative Inferway model | `/model inferway/qwen3.8-27b-uncensored` |
| Invalid or missing API key | `/key set YOUR_KEY` then `/api test` |
| Rate limit (429) | `/settings max_tokens 1024` |
| Missing Python dependency | `pip install -r requirements.txt` |
| Check network / OS diagnostics | `/diagnostics` |

## Run Directly Without Installing

```bash
python3 nexus.py --version
python3 nexus.py --tool hash_generator --args '{"text":"nexus","algorithm":"sha256"}'
python3 nexus.py --tool system_info
python3 -m unittest discover -s tests -v
```

## Project Structure

| File / Folder | Purpose |
| --- | --- |
| `nexus.py` | Main Python CLI entry point |
| `core/` | Agent loop, Inferway API + auto-fix error handler, SQLite memory, sessions, permissions, safe executor, AST/diff workspace |
| `terminal/` | ASCII banner, Rich UI, animations, 25 slash commands, REPL autocomplete |
| `tools/` | 17 defensive cybersecurity modules + SHA-256 verified plugin manager |
| `database/` | SQLite schema (`schema.sql`) and manager (`db.py`) |
| `scripts/` | Root-free installers for Linux (`install.sh`) and Termux (`termux_install.sh`) |
| `docs/` | [Installation](docs/INSTALLATION.md), [Commands](docs/COMMANDS.md), [Contributing](docs/CONTRIBUTING.md) |
| `tests/` | Automated integration tests (`python3 -m unittest discover -s tests -v`) |
| `src/` & `server.ts` | Optional Web Terminal Workbench (`npm install && npm run dev`) |

## License

MIT License — see [LICENSE](LICENSE).
