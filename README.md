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

An open-source, registration-free, cross-platform **Terminal-Based AI Cybersecurity Agent** designed for **Termux Android**, **Kali Linux**, **Ubuntu**, **Debian**, and **Arch Linux**, paired with an interactive **Web Terminal Workbench**.

- **Zero Registration:** No sign-up, login, email verification, OTP, or account required.
- **Bring Your Own Key:** Uses your personal `INFERWAY_API_KEY` with **Inferway AI** (`https://api.inferway.ai/v1/agent/chat`, default model `qwen/qwen4-35b-a3-uncensored`).
- **17 Defensive Cybersecurity Tools:** DNS, WHOIS, IP Info, SSL/TLS Checker, HTTP Header Analyzer, URL Analyzer, Authorized Port Checker, Hash Generator, File Integrity Checker, Base64 Codec, JWT Decoder, Regex Tester, Password Strength Checker, Log Analyzer, Network Diagnostics, System Info, and JSON Analyzer.
- **Persistent SQLite Memory:** Multi-tier memory (`short_term`, `long_term`, `project`, `preference`) with automatic secret redaction.
- **Human-in-the-Loop Safety:** Shell commands (`shell=False`), file edits (unified diff preview), and plugin installs (SHA-256 verification) require explicit confirmation.

---

## Repository Structure

| Path | Purpose | How to Run |
| --- | --- | --- |
| `NEXUS-AI/` | Standalone Python 3.10+ CLI Agent (GitHub-ready) | Run `scripts/install.sh` (Linux) or `scripts/termux_install.sh` (Termux) |
| `NEXUS-AI/nexus.py` | Main Python CLI entry point | `python3 NEXUS-AI/nexus.py` or `nexus` after install |
| `NEXUS-AI/core/` | Agent orchestrator, Inferway streaming API, SQLite memory, sessions, permissions, safe executor, project AST/diff mode | Imported automatically by `nexus.py` |
| `NEXUS-AI/terminal/` | ASCII banner, Rich UI, animations, 25 slash commands, REPL with autocomplete | Started automatically by `nexus.py` |
| `NEXUS-AI/tools/` | 17 defensive cybersecurity tool modules + SHA-256 plugin manager | Run via `/tools` in REPL or `--tool <name>` |
| `NEXUS-AI/database/` | SQLite schema (`schema.sql`) and connection manager (`db.py`) | Created locally at `~/.nexus/nexus_memory.db` |
| `NEXUS-AI/scripts/` | Root-free installers for Linux (`install.sh`) and Termux (`termux_install.sh`) | `chmod +x` then run `./scripts/...` |
| `NEXUS-AI/tests/` | Automated Python integration test suite (7 tests) | `python3 -m unittest discover -s NEXUS-AI/tests -v` |
| `public/downloads/NEXUS-AI.zip` | Ready-to-share archive of the standalone Python CLI (51 files) | Unzip and run the installer script |
| `src/` & `server.ts` | Interactive Web Terminal Workbench & safe backend proxy | `npm install && npm run dev` (opens on port 3000) |

---

## Quick Start 1: Termux (Android)

```bash
pkg update && pkg upgrade -y
pkg install -y python git
git clone <YOUR_REPO_URL>
cd <YOUR_REPO_FOLDER>/NEXUS-AI
chmod +x scripts/termux_install.sh
./scripts/termux_install.sh
nexus
```

## Quick Start 2: Linux (Kali / Ubuntu / Debian / Arch)

```bash
git clone <YOUR_REPO_URL>
cd <YOUR_REPO_FOLDER>/NEXUS-AI
chmod +x scripts/install.sh
./scripts/install.sh
nexus
```

> If `nexus` is not found in Linux after install, add `~/.local/bin` to your `PATH`:
> ```bash
> export PATH="$HOME/.local/bin:$PATH"
> ```

## Quick Start 3: Run Directly Without Installing

```bash
cd NEXUS-AI
python3 nexus.py --version
python3 nexus.py --tool hash_generator --args '{"text":"nexus","algorithm":"sha256"}'
python3 nexus.py --tool password_checker --args '{"password":"Example!StrongPassword99"}'
python3 nexus.py --tool system_info
```

## Quick Start 4: Run the Integration Tests

```bash
python3 -m unittest discover -s NEXUS-AI/tests -v
```

## Quick Start 5: Run the Web Terminal Workbench (Optional)

From the repository root folder:

```bash
npm install
npm run dev
```

Then open `http://localhost:3000` in your browser.

---

## API Key Setup (Inferway AI)

Never commit your API key or `.env` file to GitHub. Set it locally using either method:

**Option A — Environment Variable:**

```bash
export INFERWAY_API_KEY="your_inferway_api_key_here"
nexus
```

**Option B — Inside the `nexus` Terminal:**

```text
/key set your_inferway_api_key_here
/api test
```

Your key is stored locally with restricted `0600` permissions (outside SQLite memory).

---

## Useful Slash Commands

Type `/` inside `nexus` to get autocomplete suggestions:

- `/help` — List all 25 commands
- `/status` — Show system, API, model, tools, and memory status
- `/key set|show|test|remove` — Manage your local API key
- `/model <id>` / `/models` — Switch or list Inferway models
- `/tools` / `/tools run <name> <json>` — Browse or run defensive tools
- `/memory show|search|add|clear|export` — Manage persistent SQLite memory
- `/sessions` — Resume or create saved chat sessions
- `/theme cyber|matrix|amber|violet` — Change terminal color palette
- `/diagnostics` — Check local system and network health

Full reference: [`NEXUS-AI/docs/COMMANDS.md`](NEXUS-AI/docs/COMMANDS.md)

---

## Security & Responsible Use

- Defensive security tools (DNS, WHOIS, SSL, HTTP headers, port status check) are intended strictly for **authorized systems and lab environments**.
- Local secrets, `.env` files, and SQLite databases (`*.db`) are excluded by `.gitignore`.

## License

MIT License — see [`NEXUS-AI/LICENSE`](NEXUS-AI/LICENSE).
