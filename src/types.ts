export type NexusTheme = 'obsidian' | 'cyber' | 'matrix' | 'amber' | 'violet';

export type ActiveTab = 'chat' | 'terminal' | 'toolkit' | 'logs' | 'apk';

export const APP_ICON_URL = '/pwa-192x192.png';
export const APP_ICON_LARGE_URL = '/pwa-512x512.png';

export interface CommandDef {
  name: string;
  usage: string;
  description: string;
}

export interface TerminalEntry {
  id: string;
  kind: 'system' | 'user' | 'assistant' | 'json' | 'error' | 'info' | 'banner';
  title?: string;
  content: string;
  timestamp: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ToolTraceStep {
  id: string;
  toolName: string;
  mode: 'local' | 'server' | 'ai';
  argsPreview: string;
  status: 'ok' | 'error';
  durationMs: number;
  outputJson: string;
  timestamp: string;
}

export interface RichChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  traces?: ToolTraceStep[];
  isError?: boolean;
  modelLabel?: string;
}

export interface SavedSession {
  id: string;
  title: string;
  model: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  richMessages?: RichChatMessage[];
}

export interface MemoryEntry {
  id: string;
  scope: 'short_term' | 'long_term' | 'project' | 'preference';
  key: string;
  value: string;
  createdAt: string;
}

export interface ToolRunRecord {
  id: string;
  source: 'chat' | 'terminal' | 'toolkit';
  toolName: string;
  argsPreview: string;
  status: 'ok' | 'error';
  durationMs: number;
  outputPreview?: string;
  timestamp: string;
}

export interface RepoFileMeta {
  path: string;
  size: number;
  category: string;
}

export const INFERWAY_API_URL = 'https://api.inferway.ai/v1/agent/chat';
export const DEFAULT_MODEL = 'qwen/qwen4-35b-a3b-uncensored';
export const DEFAULT_MAX_TOKENS = 2133;
export const DEFAULT_REMOTE_TOOLS = [
  'time',
  'calculator',
  'base64',
  'hash',
  'uuid',
  'json_tool',
  'jwt_decode',
  'regex_test',
  'cron_explain',
];

export const AVAILABLE_MODELS = [
  'qwen/qwen4-35b-a3b-uncensored',
  'inferway/qwen3.8-27b-uncensored',
  'qwen/qwen3-coder-30b-a3b-instruct',
  'deepseek/deepseek-r1-0528',
  'meta-llama/llama-3.3-70b-instruct',
  'mistralai/mistral-small-3.2-24b-instruct',
];

export const FULL_ASCII_BANNER = `███╗   ██╗███████╗██╗  ██╗██╗   ██╗███████╗
████╗  ██║██╔════╝╚██╗██╔╝██║   ██║██╔════╝
██╔██╗ ██║█████╗   ╚███╔╝ ██║   ██║███████╗
██║╚██╗██║██╔══╝   ██╔██╗ ██║   ██║╚════██║
██║ ╚████║███████╗██╔╝ ██╗╚██████╔╝███████║
╚═╝  ╚═══╝╚══════╝╚═╝  ╚═╝ ╚═════╝ ╚══════╝`;

export const COMPACT_ASCII_BANNER = `╔═╗╔═╗╔═╗ ╔═╗
║\\║╠═ ╔╬╝ ║ ║ ╔═╗
╝ ╝╚═ ╚╩╝ ╚═╝ ╚═╝`;

export const SLASH_COMMANDS: CommandDef[] = [
  { name: '/help', usage: '/help', description: 'Show all available commands and usage details' },
  { name: '/menu', usage: '/menu', description: 'Display the interactive quick-action menu' },
  { name: '/about', usage: '/about', description: 'Show NEXUS AI mission, architecture, and MIT license' },
  { name: '/version', usage: '/version', description: 'Display NEXUS AI version and runtime info' },
  { name: '/status', usage: '/status', description: 'Show banner and live system, API, tools, and memory status' },
  { name: '/clear', usage: '/clear', description: 'Clear terminal output history' },
  { name: '/exit', usage: '/exit', description: 'End current view session (memory remains saved)' },
  { name: '/quit', usage: '/quit', description: 'Alias for /exit' },
  { name: '/reset', usage: '/reset', description: 'Clear messages in the active conversation session' },
  { name: '/model', usage: '/model <id>', description: 'Show or switch the active Inferway AI model' },
  { name: '/models', usage: '/models', description: 'List supported Inferway AI models' },
  { name: '/key', usage: '/key set|show|test|remove', description: 'Manage your local Inferway API key' },
  { name: '/api', usage: '/api [test]', description: 'Inspect Inferway API payload structure or test connection' },
  { name: '/memory', usage: '/memory show|search|add|clear|export', description: 'Manage persistent local memory' },
  { name: '/history', usage: '/history', description: 'Display recent defensive tool execution history' },
  { name: '/sessions', usage: '/sessions [new|use <id>]', description: 'List, create, or resume saved sessions' },
  { name: '/tools', usage: '/tools [run <name> <json>]', description: 'List or run the 17 defensive security modules' },
  { name: '/install', usage: '/install <plugin>', description: 'Inspect verified local plugin installation instructions' },
  { name: '/uninstall', usage: '/uninstall <plugin>', description: 'Remove an installed plugin in CLI mode' },
  { name: '/update', usage: '/update', description: 'Verify built-in defensive tool registry integrity' },
  { name: '/config', usage: '/config', description: 'Show current runtime configuration JSON' },
  { name: '/settings', usage: '/settings max_tokens <n>', description: 'Update max tokens or streaming toggle' },
  { name: '/theme', usage: '/theme obsidian|cyber|matrix|amber|violet', description: 'Switch app & terminal color theme' },
  { name: '/permissions', usage: '/permissions', description: 'View active human-in-the-loop safety guardrails' },
  { name: '/diagnostics', usage: '/diagnostics', description: 'Run live system and network diagnostics' },
];

export interface ToolCatalogItem {
  id: string;
  name: string;
  category: 'Network' | 'Web & TLS' | 'Cryptography' | 'Encoding' | 'Analysis' | 'System';
  mode: 'local' | 'server';
  description: string;
  placeholder: string;
  secondaryLabel?: string;
  secondaryPlaceholder?: string;
}

export const TOOL_CATALOG: ToolCatalogItem[] = [
  { id: 'dns_lookup', name: 'DNS Lookup', category: 'Network', mode: 'server', description: 'Resolve A, AAAA, MX, NS, and TXT records for a public domain.', placeholder: 'example.com' },
  { id: 'whois_lookup', name: 'WHOIS Lookup', category: 'Network', mode: 'server', description: 'Query IANA and referral WHOIS servers for registration metadata.', placeholder: 'example.com' },
  { id: 'ip_info', name: 'IP Information', category: 'Network', mode: 'local', description: 'Classify IPv4/IPv6 scope, private/reserved range, and binary representation.', placeholder: '203.0.113.42' },
  { id: 'ssl_checker', name: 'SSL Certificate Checker', category: 'Web & TLS', mode: 'server', description: 'Inspect TLS protocol, cipher suite, issuer, validity, and SAN entries.', placeholder: 'example.com', secondaryLabel: 'Port', secondaryPlaceholder: '443' },
  { id: 'http_headers', name: 'HTTP Header Analyzer', category: 'Web & TLS', mode: 'server', description: 'Audit HSTS, CSP, X-Frame-Options, XCTO, Referrer, and Permissions headers.', placeholder: 'https://example.com' },
  { id: 'url_analyzer', name: 'URL Analyzer', category: 'Web & TLS', mode: 'local', description: 'Static phishing, encoding, scheme, and structure heuristics without fetching.', placeholder: 'http://198.51.100.1/login?verify=account' },
  { id: 'port_checker', name: 'Authorized Port Checker', category: 'Network', mode: 'server', description: 'Check TCP reachability for a small set of explicitly authorized ports.', placeholder: 'example.com', secondaryLabel: 'Ports (comma-separated, max 8)', secondaryPlaceholder: '80,443' },
  { id: 'hash_generator', name: 'Hash Generator', category: 'Cryptography', mode: 'local', description: 'Compute SHA-256, SHA-384, and SHA-512 cryptographic digests in-browser.', placeholder: 'nexus-integrity-check', secondaryLabel: 'Algorithm', secondaryPlaceholder: 'sha256' },
  { id: 'file_integrity', name: 'File Integrity Checker', category: 'Cryptography', mode: 'local', description: 'Compute a file SHA-256 hash locally and compare against an expected digest.', placeholder: 'Paste expected SHA-256 (optional)' },
  { id: 'base64_codec', name: 'Base64 Codec', category: 'Encoding', mode: 'local', description: 'Encode or decode UTF-8 strings using standard Base64.', placeholder: 'NEXUS AI defensive test', secondaryLabel: 'Mode (encode or decode)', secondaryPlaceholder: 'encode' },
  { id: 'jwt_decoder', name: 'JWT Decoder', category: 'Encoding', mode: 'local', description: 'Decode JWT header & payload and flag expiry or alg=none security risks.', placeholder: 'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJkZXZfYXVkaXQiLCJleHAiOjE3MDAwMDAwMDB9.sig' },
  { id: 'regex_tester', name: 'Regex Tester', category: 'Analysis', mode: 'local', description: 'Evaluate regular expressions with match positions and capture groups.', placeholder: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b', secondaryLabel: 'Sample Text', secondaryPlaceholder: 'Request from 203.0.113.5 blocked; ok 198.51.100.9' },
  { id: 'password_checker', name: 'Password Strength Checker', category: 'Cryptography', mode: 'local', description: 'Estimate entropy bits and hardening tips purely in memory (never stored).', placeholder: 'Enter password to test' },
  { id: 'log_analyzer', name: 'Log Analyzer', category: 'Analysis', mode: 'local', description: 'Summarize severity counts, HTTP error codes, top source IPs, and auth alerts.', placeholder: '2026-12-27 ERROR Failed password for admin from 203.0.113.5\n2026-12-27 WARN 401 unauthorized /api/login from 203.0.113.5\n2026-12-27 INFO 200 /health' },
  { id: 'network_diagnostics', name: 'Network Diagnostics', category: 'Network', mode: 'server', description: 'Measure DNS resolution and TCP handshake latency to an authorized host.', placeholder: '1.1.1.1', secondaryLabel: 'Port', secondaryPlaceholder: '443' },
  { id: 'system_info', name: 'System Information', category: 'System', mode: 'server', description: 'Display runtime OS, architecture, Node version, CPU count, and toolkit status.', placeholder: 'No input required' },
  { id: 'json_analyzer', name: 'JSON Analyzer', category: 'Analysis', mode: 'local', description: 'Validate JSON syntax, compute nesting depth, and list top-level keys.', placeholder: '{"model":"qwen/qwen4-35b-a3b-uncensored","stream":true,"tools":["hash","jwt_decode"]}' },
];
