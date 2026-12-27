# Command Reference

Type `/` inside NEXUS AI to trigger interactive autocomplete suggestions.

| Command | Description |
| --- | --- |
| `/help` | Show all available commands and usage examples |
| `/menu` | Open the interactive quick-action menu |
| `/about` | Display NEXUS AI mission and license information |
| `/version` | Print NEXUS AI version and Python runtime |
| `/status` | Render banner and live system/API/memory telemetry |
| `/clear` | Clear the terminal viewport |
| `/exit` / `/quit` | Exit safely (SQLite memory remains saved) |
| `/reset` | Clear messages in the active session |
| `/model [id]` | Show or switch the Inferway model |
| `/models` | List supported Inferway AI models |
| `/key set\|show\|test\|remove` | Manage local Inferway API key |
| `/api [test]` | Inspect API payload configuration or test connection |
| `/memory show\|search\|add\|clear\|export` | Manage persistent SQLite memory |
| `/history` | View recent tool execution history |
| `/sessions [new\|use]` | List, create, or resume saved sessions |
| `/tools [run\|enable\|disable]` | Browse, execute, or toggle defensive tools |
| `/install <path.py> [sha256]` | Install a verified local plugin |
| `/uninstall <name>` | Remove an installed plugin |
| `/update` | Verify built-in tools and installed plugin hashes |
| `/config` | Display active configuration JSON |
| `/settings max_tokens\|stream` | Update runtime token or streaming settings |
| `/theme cyber\|matrix\|amber\|violet` | Switch terminal color theme |
| `/permissions` | View active safety guardrail settings |
| `/diagnostics` | Run local system and network diagnostics |
