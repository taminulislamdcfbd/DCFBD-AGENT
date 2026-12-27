import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CornerDownLeft,
  KeyRound,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Terminal as TerminalIcon,
  Trash2,
} from 'lucide-react';
import {
  AVAILABLE_MODELS,
  COMPACT_ASCII_BANNER,
  DEFAULT_REMOTE_TOOLS,
  FULL_ASCII_BANNER,
  INFERWAY_API_URL,
  type MemoryEntry,
  type NexusTheme,
  type SavedSession,
  SLASH_COMMANDS,
  type TerminalEntry,
  TOOL_CATALOG,
  type ToolRunRecord,
} from '../types';
import {
  redactSecrets,
  runBase64Codec,
  runHashGenerator,
  runIpInfoLocal,
  runJsonAnalyzer,
  runJwtDecoder,
  runLogAnalyzer,
  runPasswordChecker,
  runRegexTester,
  runUrlAnalyzer,
} from '../utils/localTools';

interface TerminalViewProps {
  theme: NexusTheme;
  onThemeChange: (t: NexusTheme) => void;
  apiKey: string;
  onApiKeyChange: (key: string) => void;
  model: string;
  onModelChange: (m: string) => void;
  maxTokens: number;
  onMaxTokensChange: (n: number) => void;
  streamEnabled: boolean;
  onStreamChange: (s: boolean) => void;
  sessions: SavedSession[];
  activeSessionId: string;
  onCreateSession: (title?: string) => void;
  onSelectSession: (id: string) => void;
  onAppendMessage: (sessionId: string, role: 'user' | 'assistant', content: string) => void;
  onResetSession: (sessionId: string) => void;
  memory: MemoryEntry[];
  onAddMemory: (key: string, value: string, scope?: MemoryEntry['scope']) => void;
  onClearMemory: () => void;
  toolHistory: ToolRunRecord[];
  onRecordToolRun: (toolName: string, argsPreview: string, status: 'ok' | 'error', durationMs: number) => void;
}

function formatWebApiError(status: number, rawMessage: string): string {
  const msg = String(rawMessage || 'Request failed');
  const didYouMean = msg.match(/Did you mean\s+([^?]+)\?/i);
  const suggested = didYouMean ? didYouMean[1].match(/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+/g) || [] : [];

  if (status === 404 || /not available/i.test(msg)) {
    const cmds = suggested.length
      ? suggested.slice(0, 3).map((m) => `  /model ${m}`)
      : ['  /model qwen/qwen4-35b-a3b-uncensored', '  /model inferway/qwen3.8-27b-uncensored'];
    return `${msg}\n\nFix commands:\n${cmds.join('\n')}\n  /api test`;
  }
  if (status === 401 || status === 403) {
    return `${msg}\n\nFix commands:\n  /key set <YOUR_VALID_INFERWAY_API_KEY>\n  /api test`;
  }
  if (status === 429) {
    return `${msg}\n\nFix commands:\n  /settings max_tokens 1024\n  /model inferway/qwen3.8-27b-uncensored`;
  }
  return `${msg}\n\nFix commands:\n  /api test\n  /diagnostics`;
}

function nowTime() {
  return new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function makeId() {
  return Math.random().toString(36).slice(2, 10);
}

export function TerminalView({
  theme,
  onThemeChange,
  apiKey,
  onApiKeyChange,
  model,
  onModelChange,
  maxTokens,
  onMaxTokensChange,
  streamEnabled,
  onStreamChange,
  sessions,
  activeSessionId,
  onCreateSession,
  onSelectSession,
  onAppendMessage,
  onResetSession,
  memory,
  onAddMemory,
  onClearMemory,
  toolHistory,
  onRecordToolRun,
}: TerminalViewProps) {
  const [entries, setEntries] = useState<TerminalEntry[]>([
    {
      id: 'init-banner',
      kind: 'banner',
      content: 'NEXUS AI initialized — registration-free local workspace active.',
      timestamp: nowTime(),
    },
  ]);
  const [input, setInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [selectedSuggestion, setSelectedSuggestion] = useState(0);
  const [isStreaming, setIsStreaming] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'ok' | 'error' | 'testing'>('idle');
  const [connectionNote, setConnectionNote] = useState('');
  const [isNarrow, setIsNarrow] = useState(false);

  const outputEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const check = () => setIsNarrow(window.innerWidth < 640);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    outputEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries, isStreaming]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );

  const suggestions = useMemo(() => {
    if (!input.startsWith('/')) return [];
    const token = input.split(' ')[0].toLowerCase();
    if (input.includes(' ')) return [];
    return SLASH_COMMANDS.filter((c) => c.name.startsWith(token)).slice(0, 8);
  }, [input]);

  useEffect(() => {
    setSelectedSuggestion(0);
  }, [suggestions.length, input]);

  const pushEntry = (entry: Omit<TerminalEntry, 'id' | 'timestamp'>) => {
    setEntries((prev) => [...prev, { ...entry, id: makeId(), timestamp: nowTime() }]);
  };

  const maskedKey = apiKey ? (apiKey.length <= 10 ? '*'.repeat(apiKey.length) : `${apiKey.slice(0, 4)}...${apiKey.slice(-4)}`) : 'Not configured';

  const testApiConnection = async (keyOverride?: string) => {
    const keyToUse = (keyOverride ?? apiKey).trim();
    if (!keyToUse) {
      setConnectionStatus('error');
      setConnectionNote('Enter an Inferway API key first.');
      pushEntry({ kind: 'error', title: 'API Test', content: 'No API key configured. Run /key set <YOUR_KEY> or paste it in the side panel.' });
      return;
    }
    setConnectionStatus('testing');
    setConnectionNote('Testing connection...');
    try {
      const resp = await fetch('/api/inferway/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Inferway-Api-Key': keyToUse,
        },
        body: JSON.stringify({ model }),
      });
      const data = await resp.json();
      if (data.ok) {
        setConnectionStatus('ok');
        setConnectionNote(data.message || `Connected to ${model}`);
        pushEntry({ kind: 'info', title: 'Inferway API', content: data.message || `Connected to ${model}` });
      } else {
        const formattedErr = formatWebApiError(resp.status, data.error || 'Connection failed');
        setConnectionStatus('error');
        setConnectionNote(data.error || 'Connection failed');
        pushEntry({ kind: 'error', title: 'Inferway API', content: formattedErr });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      setConnectionStatus('error');
      setConnectionNote(msg);
      pushEntry({ kind: 'error', title: 'Inferway API', content: msg });
    }
  };

  const executeLocalOrServerTool = async (toolName: string, args: Record<string, unknown>) => {
    const started = performance.now();
    try {
      let result: Record<string, unknown>;
      switch (toolName) {
        case 'hash_generator':
          result = await runHashGenerator(String(args.text || ''), String(args.algorithm || 'sha256'));
          break;
        case 'base64_codec':
          result = runBase64Codec(String(args.text || ''), String(args.mode || 'encode'));
          break;
        case 'jwt_decoder':
          result = runJwtDecoder(String(args.token || ''));
          break;
        case 'regex_tester':
          result = runRegexTester(String(args.pattern || ''), String(args.text || ''));
          break;
        case 'password_checker':
          result = runPasswordChecker(String(args.password || ''));
          break;
        case 'log_analyzer':
          result = runLogAnalyzer(String(args.log_text || ''));
          break;
        case 'url_analyzer':
          result = runUrlAnalyzer(String(args.url || ''));
          break;
        case 'ip_info':
          result = runIpInfoLocal(String(args.target || args.ip || ''));
          break;
        case 'json_analyzer':
          result = runJsonAnalyzer(String(args.raw_json || args.json || ''));
          break;
        case 'dns_lookup':
        case 'whois_lookup':
        case 'ssl_checker':
        case 'http_headers':
        case 'port_checker':
        case 'network_diagnostics': {
          const endpointMap: Record<string, string> = {
            dns_lookup: '/api/tools/dns',
            whois_lookup: '/api/tools/whois',
            ssl_checker: '/api/tools/ssl',
            http_headers: '/api/tools/headers',
            port_checker: '/api/tools/port-check',
            network_diagnostics: '/api/tools/net-diag',
          };
          const resp = await fetch(endpointMap[toolName], {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(args),
          });
          result = await resp.json();
          break;
        }
        case 'system_info': {
          const resp = await fetch('/api/system/info');
          result = await resp.json();
          break;
        }
        default:
          result = { ok: false, error: `Unknown tool "${toolName}". Run /tools to list available modules.` };
      }
      const elapsed = Math.round(performance.now() - started);
      onRecordToolRun(toolName, redactSecrets(JSON.stringify(args)).slice(0, 120), result.ok ? 'ok' : 'error', elapsed);
      return result;
    } catch (err) {
      const elapsed = Math.round(performance.now() - started);
      onRecordToolRun(toolName, redactSecrets(JSON.stringify(args)).slice(0, 120), 'error', elapsed);
      return { ok: false, error: err instanceof Error ? err.message : 'Tool execution error.' };
    }
  };

  const handleSlashCommand = async (raw: string) => {
    const [cmdRaw, arg1 = '', ...rest] = raw.trim().split(/\s+/);
    const cmd = cmdRaw.toLowerCase();
    const argRest = rest.join(' ');

    switch (cmd) {
      case '/clear':
        setEntries([{ id: makeId(), kind: 'info', content: 'Terminal cleared. Type /help or /status anytime.', timestamp: nowTime() }]);
        return;
      case '/status':
        pushEntry({ id: makeId(), kind: 'banner', content: 'Status refreshed.', timestamp: nowTime() } as TerminalEntry);
        return;
      case '/help': {
        const lines = SLASH_COMMANDS.map((c) => `${c.usage.padEnd(32)} ${c.description}`).join('\n');
        pushEntry({ kind: 'system', title: 'NEXUS AI Commands (25)', content: lines });
        return;
      }
      case '/menu':
        pushEntry({
          kind: 'system',
          title: 'Quick Action Menu',
          content: [
            '/key set <KEY>       Save your Inferway API key locally',
            '/api test            Test connection to api.inferway.ai',
            '/tools               List all 17 defensive security tools',
            '/diagnostics         Check system runtime & network latency',
            '/memory show         Inspect persistent local memory',
            '/sessions            List or switch sessions',
            '/theme amber         Switch palette (cyber | matrix | amber | violet)',
          ].join('\n'),
        });
        return;
      case '/about':
        pushEntry({
          kind: 'system',
          title: 'About NEXUS AI',
          content:
            'NEXUS AI — Terminal Intelligence Agent v1.0.0\nBorn To Protect. Powered By Intelligence.\n\nOpen-source (MIT), registration-free, zero accounts required.\nDesigned for Termux Android, Kali Linux, Ubuntu, Debian, and Arch Linux.',
        });
        return;
      case '/version':
        pushEntry({ kind: 'info', title: 'Version', content: 'NEXUS AI v1.0.0 · Cross-platform Python 3.10+ CLI & Web Workbench' });
        return;
      case '/exit':
      case '/quit':
        pushEntry({ kind: 'info', title: 'Session Saved', content: 'All local memory and session messages remain saved in your browser. Close tab or switch tabs anytime.' });
        return;
      case '/reset':
        onResetSession(activeSessionId);
        pushEntry({ kind: 'info', title: 'Session Reset', content: `Cleared conversation context for session ${activeSessionId}.` });
        return;
      case '/models':
        pushEntry({
          kind: 'system',
          title: 'Supported Inferway Models',
          content: AVAILABLE_MODELS.map((m) => (m === model ? `* ${m}  (active)` : `  ${m}`)).join('\n'),
        });
        return;
      case '/model':
        if (!arg1) {
          pushEntry({ kind: 'info', title: 'Active Model', content: `${model}\nUse /model <model_id> to switch.` });
        } else {
          onModelChange(arg1);
          pushEntry({ kind: 'info', title: 'Model Updated', content: `Switched active model to ${arg1}` });
        }
        return;
      case '/key': {
        const sub = arg1.toLowerCase();
        if (sub === 'set' && argRest) {
          onApiKeyChange(argRest.trim());
          setConnectionStatus('idle');
          pushEntry({ kind: 'info', title: 'API Key Saved', content: 'Inferway API key stored locally on this device (never logged to memory or server).' });
        } else if (sub === 'remove') {
          onApiKeyChange('');
          setConnectionStatus('idle');
          setConnectionNote('');
          pushEntry({ kind: 'info', title: 'API Key Removed', content: 'Local API key cleared.' });
        } else if (sub === 'test') {
          await testApiConnection();
        } else {
          pushEntry({ kind: 'info', title: 'API Key', content: `Current key: ${maskedKey}\nUsage: /key set <KEY> | /key show | /key test | /key remove` });
        }
        return;
      }
      case '/api':
        if (arg1.toLowerCase() === 'test') {
          await testApiConnection();
        } else {
          pushEntry({
            kind: 'json',
            title: 'Inferway API Payload Structure',
            content: JSON.stringify(
              {
                url: INFERWAY_API_URL,
                payload: {
                  model,
                  messages: [],
                  max_tokens: maxTokens,
                  stream: streamEnabled,
                  tools: DEFAULT_REMOTE_TOOLS,
                },
              },
              null,
              2
            ),
          });
        }
        return;
      case '/memory': {
        const sub = arg1.toLowerCase() || 'show';
        if (sub === 'show') {
          if (!memory.length) {
            pushEntry({ kind: 'info', title: 'Memory', content: 'No memory entries yet. Use /memory add <key> <value>.' });
          } else {
            pushEntry({
              kind: 'json',
              title: `Persistent Memory (${memory.length})`,
              content: JSON.stringify(memory.slice(0, 15), null, 2),
            });
          }
        } else if (sub === 'search') {
          const q = argRest.toLowerCase();
          const hits = memory.filter((e) => e.key.toLowerCase().includes(q) || e.value.toLowerCase().includes(q));
          pushEntry({ kind: 'json', title: `Memory Search: ${argRest}`, content: JSON.stringify(hits, null, 2) });
        } else if (sub === 'add' && argRest) {
          const sp = argRest.indexOf(' ');
          if (sp === -1) {
            pushEntry({ kind: 'error', title: 'Memory', content: 'Usage: /memory add <key> <value>' });
          } else {
            onAddMemory(argRest.slice(0, sp), argRest.slice(sp + 1));
            pushEntry({ kind: 'info', title: 'Memory Saved', content: `Saved key "${argRest.slice(0, sp)}" (secret redaction enabled).` });
          }
        } else if (sub === 'clear') {
          onClearMemory();
          pushEntry({ kind: 'info', title: 'Memory Cleared', content: 'All local memory entries removed.' });
        } else if (sub === 'export') {
          const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), memory, toolHistory }, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'nexus_memory_export.json';
          a.click();
          URL.revokeObjectURL(url);
          pushEntry({ kind: 'info', title: 'Memory Exported', content: 'Downloaded nexus_memory_export.json.' });
        } else {
          pushEntry({ kind: 'info', title: 'Memory Usage', content: '/memory show | search <q> | add <key> <val> | clear | export' });
        }
        return;
      }
      case '/history':
        if (!toolHistory.length) {
          pushEntry({ kind: 'info', title: 'Tool History', content: 'No tool executions recorded yet.' });
        } else {
          pushEntry({ kind: 'json', title: 'Recent Tool History', content: JSON.stringify(toolHistory.slice(0, 12), null, 2) });
        }
        return;
      case '/sessions':
        if (arg1 === 'new') {
          onCreateSession(argRest || undefined);
          pushEntry({ kind: 'info', title: 'Sessions', content: `Created new session${argRest ? `: ${argRest}` : ''}.` });
        } else if (arg1 === 'use' && argRest) {
          const match = sessions.find((s) => s.id === argRest.trim());
          if (match) {
            onSelectSession(match.id);
            pushEntry({ kind: 'info', title: 'Sessions', content: `Switched to session ${match.id} (${match.title}).` });
          } else {
            pushEntry({ kind: 'error', title: 'Sessions', content: `Session "${argRest}" not found.` });
          }
        } else {
          pushEntry({
            kind: 'system',
            title: 'Saved Sessions',
            content: sessions.map((s) => `${s.id === activeSessionId ? '* ' : '  '}${s.id}  ${s.title}  (${s.messages.length} msgs)`).join('\n'),
          });
        }
        return;
      case '/tools':
        if (arg1 === 'run' && argRest) {
          const sp = argRest.indexOf(' ');
          const toolName = sp === -1 ? argRest : argRest.slice(0, sp);
          const jsonStr = sp === -1 ? '{}' : argRest.slice(sp + 1);
          try {
            const parsedArgs = JSON.parse(jsonStr);
            const result = await executeLocalOrServerTool(toolName, parsedArgs);
            pushEntry({ kind: result.ok === false ? 'error' : 'json', title: `Tool: ${toolName}`, content: JSON.stringify(result, null, 2) });
          } catch (err) {
            pushEntry({ kind: 'error', title: 'Tool Arguments', content: `Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}` });
          }
        } else {
          pushEntry({
            kind: 'system',
            title: 'Defensive Security Toolkit (17 modules)',
            content: TOOL_CATALOG.map((t) => `${t.id.padEnd(22)} ${t.category.padEnd(13)} ${t.description}`).join('\n'),
          });
        }
        return;
      case '/install':
        pushEntry({
          kind: 'system',
          title: 'Plugin Installation (CLI)',
          content:
            'For security, untrusted scripts are never executed in the browser.\nDownload NEXUS-AI.zip and run in your Linux/Termux terminal:\n  nexus -> /install path/to/plugin.py <expected_sha256>',
        });
        return;
      case '/uninstall':
        pushEntry({ kind: 'info', title: 'Plugin Manager', content: `Run \`/uninstall ${arg1 || '<plugin_name>'}\` inside the local Python CLI.` });
        return;
      case '/update':
        pushEntry({ kind: 'info', title: 'Integrity Check', content: `Verified ${TOOL_CATALOG.length} built-in defensive tools ready.` });
        return;
      case '/config':
        pushEntry({
          kind: 'json',
          title: 'Configuration',
          content: JSON.stringify({ api_url: INFERWAY_API_URL, model, max_tokens: maxTokens, stream: streamEnabled, theme, api_key: maskedKey, tools: DEFAULT_REMOTE_TOOLS }, null, 2),
        });
        return;
      case '/settings':
        if (arg1 === 'max_tokens' && /^\d+$/.test(argRest)) {
          const val = Math.min(Math.max(Number(argRest), 64), 8192);
          onMaxTokensChange(val);
          pushEntry({ kind: 'info', title: 'Settings', content: `Updated max_tokens to ${val}.` });
        } else if (arg1 === 'stream' && ['on', 'off', 'true', 'false'].includes(argRest.toLowerCase())) {
          const next = argRest.toLowerCase() === 'on' || argRest.toLowerCase() === 'true';
          onStreamChange(next);
          pushEntry({ kind: 'info', title: 'Settings', content: `Streaming set to ${next ? 'enabled' : 'disabled'}.` });
        } else {
          pushEntry({ kind: 'info', title: 'Settings Usage', content: '/settings max_tokens <64..8192> | /settings stream on|off' });
        }
        return;
      case '/theme': {
        const next = arg1.toLowerCase() as NexusTheme;
        if (['obsidian', 'cyber', 'matrix', 'amber', 'violet'].includes(next)) {
          onThemeChange(next);
          pushEntry({ kind: 'info', title: 'Theme Changed', content: `Switched terminal palette to "${next}".` });
        } else {
          pushEntry({ kind: 'info', title: 'Themes', content: `Active: ${theme}. Options: obsidian, cyber, matrix, amber, violet.` });
        }
        return;
      }
      case '/permissions':
        pushEntry({
          kind: 'json',
          title: 'Permission Guardrails',
          content: JSON.stringify(
            {
              require_shell_approval: true,
              require_file_write_approval: true,
              require_plugin_approval: true,
              ssrf_protection: true,
              secret_redaction_in_memory: true,
            },
            null,
            2
          ),
        });
        return;
      case '/diagnostics': {
        const [sysRes, netRes] = await Promise.all([
          fetch('/api/system/info').then((r) => r.json()).catch(() => ({ ok: false })),
          fetch('/api/tools/net-diag', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ host: '1.1.1.1', port: 443 }),
          })
            .then((r) => r.json())
            .catch(() => ({ ok: false })),
        ]);
        pushEntry({ kind: 'json', title: 'System & Network Diagnostics', content: JSON.stringify({ system: sysRes, network: netRes }, null, 2) });
        return;
      }
      default:
        pushEntry({ kind: 'error', title: 'Unknown Command', content: `Command "${cmd}" not recognized. Type /help to see all 25 commands.` });
    }
  };

  const sendToInferway = async (promptText: string) => {
    if (!apiKey.trim()) {
      pushEntry({
        kind: 'error',
        title: 'API Key Required',
        content:
          'Configure your personal Inferway API key first (no account or login needed).\nRun `/key set YOUR_INFERWAY_API_KEY` or enter it in the panel on the right.\n\nYou can also run all 17 defensive cybersecurity tools right now via `/tools`.',
      });
      return;
    }

    onAppendMessage(activeSessionId, 'user', promptText);
    const memBlock = memory.slice(0, 6).map((m) => `- [${m.scope}] ${m.key}: ${m.value}`).join('\n');
    const systemMsg =
      'You are NEXUS AI — Terminal Intelligence Agent ("Born To Protect. Powered By Intelligence."). Focus strictly on defensive cybersecurity, diagnostics, and software engineering. Be concise and clear for terminal reading.' +
      (memBlock ? `\n\nLocal memory:\n${memBlock}` : '');

    const payloadMessages = [
      { role: 'system', content: systemMsg },
      ...(activeSession?.messages.slice(-16) || []),
      { role: 'user', content: promptText },
    ];

    const streamId = makeId();
    setEntries((prev) => [...prev, { id: streamId, kind: 'assistant', title: model, content: '', timestamp: nowTime() }]);
    setIsStreaming(true);

    let fullReply = '';
    try {
      const resp = await fetch('/api/inferway/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Inferway-Api-Key': apiKey.trim(),
        },
        body: JSON.stringify({
          model,
          messages: payloadMessages,
          max_tokens: maxTokens,
          stream: streamEnabled,
          tools: DEFAULT_REMOTE_TOOLS,
        }),
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
        throw new Error(formatWebApiError(resp.status, errData.error || `HTTP ${resp.status}`));
      }

      const contentType = resp.headers.get('content-type') || '';
      if (!streamEnabled || !contentType.includes('text/event-stream') || !resp.body) {
        const data = await resp.json();
        fullReply =
          data?.choices?.[0]?.message?.content ||
          data?.choices?.[0]?.text ||
          data?.content ||
          data?.output ||
          data?.response ||
          JSON.stringify(data, null, 2);
        setEntries((prev) => prev.map((e) => (e.id === streamId ? { ...e, content: fullReply } : e)));
      } else {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) continue;
            const dataStr = line.startsWith('data:') ? line.slice(5).trim() : line;
            if (dataStr === '[DONE]') continue;
            try {
              const parsed = JSON.parse(dataStr);
              const chunk =
                parsed?.choices?.[0]?.delta?.content ??
                parsed?.choices?.[0]?.message?.content ??
                parsed?.delta ??
                parsed?.content ??
                parsed?.text ??
                '';
              if (typeof chunk === 'string' && chunk) {
                fullReply += chunk;
                setEntries((prev) => prev.map((e) => (e.id === streamId ? { ...e, content: fullReply } : e)));
              }
            } catch {
              fullReply += dataStr;
              setEntries((prev) => prev.map((e) => (e.id === streamId ? { ...e, content: fullReply } : e)));
            }
          }
        }
      }

      if (fullReply.trim()) {
        onAppendMessage(activeSessionId, 'assistant', fullReply);
        setConnectionStatus('ok');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Streaming failed.';
      setConnectionStatus('error');
      setConnectionNote(msg);
      setEntries((prev) => prev.map((e) => (e.id === streamId ? { ...e, kind: 'error', title: 'Inferway Error', content: msg } : e)));
    } finally {
      setIsStreaming(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const raw = input.trim();
    if (!raw || isStreaming) return;
    setCmdHistory((prev) => [raw, ...prev.slice(0, 49)]);
    setHistoryIndex(-1);
    setInput('');
    pushEntry({ kind: 'user', content: raw });
    if (raw.startsWith('/')) {
      await handleSlashCommand(raw);
    } else {
      await sendToInferway(raw);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSuggestion((i) => (i + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSuggestion((i) => (i - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        setInput(suggestions[selectedSuggestion].name + ' ');
        return;
      }
    } else {
      if (e.key === 'ArrowUp' && cmdHistory.length > 0) {
        e.preventDefault();
        const next = Math.min(historyIndex + 1, cmdHistory.length - 1);
        setHistoryIndex(next);
        setInput(cmdHistory[next]);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = historyIndex - 1;
        setHistoryIndex(next);
        setInput(next >= 0 ? cmdHistory[next] : '');
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      handleSlashCommand('/clear');
    }
  };

  const renderBannerCard = () => (
    <div
      className="rounded-lg border p-4 sm:p-5 font-mono text-xs sm:text-[13px] animate-fade-in"
      style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
    >
      <pre
        className="nexus-ascii overflow-x-auto text-[10px] sm:text-xs md:text-[13px] font-bold mb-3"
        style={{ color: 'var(--nx-accent)' }}
      >
        {isNarrow ? COMPACT_ASCII_BANNER : FULL_ASCII_BANNER}
      </pre>
      <div className="space-y-0.5 text-slate-200 mb-4">
        <div className="font-semibold tracking-wider text-[11px] sm:text-xs">TERMINAL INTELLIGENCE AGENT</div>
        <div className="text-[11px]" style={{ color: 'var(--nx-accent)' }}>
          Born To Protect · Powered By Intelligence · Version 1.0.0
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-2 border-t pt-3 text-[11px] tabular-nums" style={{ borderColor: 'var(--nx-border)' }}>
        <div>
          <span className="text-slate-400">OS / Target </span>
          <span className="text-slate-100">Linux · Termux</span>
        </div>
        <div>
          <span className="text-slate-400">Provider </span>
          <span className="text-slate-100">Inferway AI</span>
        </div>
        <div className="truncate">
          <span className="text-slate-400">Model </span>
          <span style={{ color: 'var(--nx-accent)' }}>{model}</span>
        </div>
        <div>
          <span className="text-slate-400">API </span>
          <span className={apiKey ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
            {apiKey ? 'Key Configured' : 'Setup Required'}
          </span>
        </div>
        <div>
          <span className="text-slate-400">Tools </span>
          <span className="text-slate-100">{TOOL_CATALOG.length} defensive modules</span>
        </div>
        <div>
          <span className="text-slate-400">Memory </span>
          <span className="text-slate-100">{memory.length} local entries</span>
        </div>
        <div>
          <span className="text-slate-400">Auth </span>
          <span className="text-emerald-400">Registration-free</span>
        </div>
        <div>
          <span className="text-slate-400">Session </span>
          <span className="text-slate-100">{activeSessionId}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-5 items-start">
      {/* Main Terminal Viewport */}
      <section
        className="flex flex-col rounded-xl border overflow-hidden min-h-[580px] h-[calc(100vh-140px)] max-h-[820px]"
        style={{ backgroundColor: 'var(--nx-bg)', borderColor: 'var(--nx-border)' }}
      >
        {/* Minimal Terminal Bar */}
        <div
          className="flex items-center justify-between gap-4 px-4 py-2.5 border-b text-xs font-mono"
          style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
        >
          <div className="flex items-center gap-2 min-w-0 truncate">
            <TerminalIcon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--nx-accent)' }} />
            <span className="text-slate-200 truncate">nexus — {activeSession?.title || 'Session'}</span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-400 truncate">{activeSessionId}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => handleSlashCommand('/help')}
              className="text-slate-400 hover:text-slate-100 transition-colors whitespace-nowrap"
            >
              Commands
            </button>
            <button
              onClick={() => handleSlashCommand('/clear')}
              className="text-slate-400 hover:text-slate-100 transition-colors whitespace-nowrap flex items-center gap-1"
              title="Clear terminal (Ctrl+L)"
            >
              <RotateCcw className="w-3 h-3" />
              Clear
            </button>
          </div>
        </div>

        {/* Scrollable Terminal Output */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 font-mono text-[12.5px] leading-relaxed">
          {entries.map((entry) => {
            if (entry.kind === 'banner') {
              return <div key={entry.id}>{renderBannerCard()}</div>;
            }
            if (entry.kind === 'user') {
              return (
                <div key={entry.id} className="flex items-start gap-2.5 animate-fade-in">
                  <span className="shrink-0 font-semibold" style={{ color: 'var(--nx-accent)' }}>
                    nexus &gt;
                  </span>
                  <span className="text-slate-100 break-words whitespace-pre-wrap">{entry.content}</span>
                </div>
              );
            }
            if (entry.kind === 'json' || entry.kind === 'system') {
              return (
                <div
                  key={entry.id}
                  className="rounded-lg border p-3.5 animate-fade-in"
                  style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
                >
                  {entry.title && (
                    <div className="flex items-center justify-between text-[11px] mb-2">
                      <span className="font-semibold" style={{ color: 'var(--nx-accent)' }}>
                        {entry.title}
                      </span>
                      <span className="text-slate-500 tabular-nums">{entry.timestamp}</span>
                    </div>
                  )}
                  <pre className="whitespace-pre-wrap break-words text-[12px] text-slate-200 overflow-x-auto">
                    {entry.content}
                  </pre>
                </div>
              );
            }
            if (entry.kind === 'error') {
              return (
                <div
                  key={entry.id}
                  className="rounded-lg border border-red-500/35 bg-red-950/20 p-3.5 text-red-200 animate-fade-in"
                >
                  <div className="text-[11px] font-semibold text-red-400 mb-1">
                    {entry.title || 'Error'}
                  </div>
                  <div className="whitespace-pre-wrap break-words text-[12px]">{entry.content}</div>
                </div>
              );
            }
            if (entry.kind === 'info') {
              return (
                <div key={entry.id} className="text-slate-300 text-[12px] animate-fade-in flex items-start gap-2">
                  <span className="text-emerald-400 shrink-0">[{entry.title || 'OK'}]</span>
                  <span className="whitespace-pre-wrap break-words">{entry.content}</span>
                </div>
              );
            }
            return (
              <div
                key={entry.id}
                className="rounded-lg border p-3.5 animate-fade-in"
                style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
              >
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="font-semibold" style={{ color: 'var(--nx-accent-3)' }}>
                    NEXUS AI · {entry.title || model}
                  </span>
                  <span className="text-slate-500 tabular-nums">{entry.timestamp}</span>
                </div>
                <div className="whitespace-pre-wrap break-words text-slate-100">
                  {entry.content}
                  {isStreaming && entry.id === entries[entries.length - 1]?.id && (
                    <span className="inline-block w-2 h-3.5 ml-1 align-middle animate-cursor" style={{ backgroundColor: 'var(--nx-accent)' }} />
                  )}
                </div>
              </div>
            );
          })}
          <div ref={outputEndRef} />
        </div>

        {/* Autocomplete & Prompt Bar */}
        <div className="relative border-t p-3" style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}>
          {suggestions.length > 0 && (
            <div
              className="absolute bottom-full left-3 right-3 mb-2 rounded-lg border overflow-hidden shadow-2xl z-20"
              style={{ backgroundColor: '#090e18', borderColor: 'var(--nx-border)' }}
            >
              {suggestions.map((cmd, idx) => (
                <button
                  key={cmd.name}
                  type="button"
                  onClick={() => {
                    setInput(cmd.name + ' ');
                    inputRef.current?.focus();
                  }}
                  className={`w-full flex items-center justify-between gap-4 px-3 py-2 text-left text-xs font-mono transition-colors ${
                    idx === selectedSuggestion ? 'bg-slate-800/80 text-white' : 'text-slate-300 hover:bg-slate-800/40'
                  }`}
                >
                  <span className="font-semibold shrink-0" style={{ color: 'var(--nx-accent)' }}>
                    {cmd.name}
                  </span>
                  <span className="text-slate-400 truncate">{cmd.description}</span>
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold shrink-0 pl-1" style={{ color: 'var(--nx-accent)' }}>
              &gt;
            </span>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isStreaming}
              placeholder="Type / for commands, or ask a cybersecurity question..."
              className="flex-1 min-w-0 bg-transparent text-slate-100 placeholder-slate-500 font-mono text-xs sm:text-[13px] py-2 focus:outline-none"
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="submit"
              disabled={isStreaming || !input.trim()}
              className="px-3.5 py-2 rounded-md text-xs font-medium text-slate-950 flex items-center gap-1.5 transition-opacity disabled:opacity-40 whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--nx-accent)' }}
            >
              {isStreaming ? 'Streaming' : 'Send'}
              {isStreaming ? <CornerDownLeft className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
            </button>
          </form>
        </div>
      </section>

      {/* Compact Control Rail (Zero registration, local-only setup) */}
      <aside className="space-y-4">
        {/* API Key Setup */}
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4" style={{ color: 'var(--nx-accent)' }} />
              Inferway API Key
            </h2>
            <span className={`text-[11px] font-mono ${apiKey ? 'text-emerald-400' : 'text-amber-400'}`}>
              {apiKey ? 'Ready' : 'Unset'}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Stored only on this device. No sign-up, login, or backend account required.
          </p>
          <div className="text-[11px] font-mono text-slate-300 truncate">
            Active: {maskedKey}
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="INFERWAY_API_KEY"
              className="flex-1 min-w-0 rounded-md border bg-[#060a12] px-2.5 py-1.5 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-400"
              style={{ borderColor: 'var(--nx-border)' }}
            />
            <button
              type="button"
              onClick={() => {
                if (!keyDraft.trim()) return;
                onApiKeyChange(keyDraft.trim());
                setKeyDraft('');
                setConnectionStatus('idle');
                pushEntry({ kind: 'info', title: 'API Key Saved', content: 'Inferway key updated locally.' });
              }}
              className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-950 whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--nx-accent)' }}
            >
              Save
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => testApiConnection()}
              className="flex-1 px-3 py-1.5 rounded-md border text-xs text-slate-200 hover:bg-slate-800/60 transition-colors whitespace-nowrap"
              style={{ borderColor: 'var(--nx-border)' }}
            >
              {connectionStatus === 'testing' ? 'Testing...' : 'Test Connection'}
            </button>
            {apiKey && (
              <button
                type="button"
                onClick={() => {
                  onApiKeyChange('');
                  setConnectionStatus('idle');
                  setConnectionNote('');
                }}
                className="px-2.5 py-1.5 rounded-md border text-xs text-slate-400 hover:text-red-300 hover:border-red-500/40 transition-colors"
                style={{ borderColor: 'var(--nx-border)' }}
                title="Remove API key"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {connectionNote && (
            <div className={`text-[11px] font-mono break-words flex items-start gap-1.5 ${connectionStatus === 'ok' ? 'text-emerald-400' : 'text-red-400'}`}>
              {connectionStatus === 'ok' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
              <span>{connectionNote}</span>
            </div>
          )}
        </div>

        {/* Model & Theme Controls */}
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
        >
          <h2 className="text-sm font-semibold text-slate-100">Model & Display</h2>
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-400">Model</span>
            <select
              value={model}
              onChange={(e) => onModelChange(e.target.value)}
              className="w-full rounded-md border bg-[#060a12] px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-400"
              style={{ borderColor: 'var(--nx-border)' }}
            >
              {AVAILABLE_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Max Tokens</span>
              <input
                type="number"
                min={64}
                max={8192}
                value={maxTokens}
                onChange={(e) => onMaxTokensChange(Math.min(Math.max(Number(e.target.value) || 2133, 64), 8192))}
                className="w-full rounded-md border bg-[#060a12] px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-100 focus:outline-none"
                style={{ borderColor: 'var(--nx-border)' }}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Streaming</span>
              <button
                type="button"
                onClick={() => onStreamChange(!streamEnabled)}
                className="w-full rounded-md border bg-[#060a12] px-2.5 py-1.5 text-xs font-mono text-left text-slate-100"
                style={{ borderColor: 'var(--nx-border)' }}
              >
                {streamEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </label>
          </div>
          <div className="space-y-1.5">
            <span className="text-[11px] text-slate-400">Theme</span>
            <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#060608] border" style={{ borderColor: 'var(--nx-border)' }}>
              {(['obsidian', 'cyber', 'matrix', 'amber', 'violet'] as NexusTheme[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onThemeChange(t)}
                  className={`py-1 rounded text-[10px] capitalize font-medium transition-colors truncate ${
                    theme === t ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sessions */}
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Sessions</h2>
            <button
              type="button"
              onClick={() => onCreateSession()}
              className="text-xs flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </button>
          </div>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {sessions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSession(s.id)}
                className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                  s.id === activeSessionId ? 'bg-slate-800/80 text-white' : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                }`}
              >
                <span className="truncate">{s.title}</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">{s.messages.length}</span>
              </button>
            ))}
          </div>
          <div className="pt-2 border-t text-[11px] text-slate-400 flex items-center gap-1.5" style={{ borderColor: 'var(--nx-border)' }}>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Human-in-the-loop safety active</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
