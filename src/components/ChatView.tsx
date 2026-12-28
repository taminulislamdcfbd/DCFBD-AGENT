import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  KeyRound,
  Plus,
  Send,
  Shield,
  Terminal as TerminalIcon,
  Wrench,
} from 'lucide-react';
import {
  APP_ICON_URL,
  type RichChatMessage,
  type SavedSession,
  type ToolTraceStep,
} from '../types';
import {
  detectToolIntent,
  runUnifiedTool,
  streamInferwayChat,
} from '../utils/toolDispatcher';

interface ChatViewProps {
  apiKey: string;
  onApiKeyChange: (k: string) => void;
  model: string;
  maxTokens: number;
  streamEnabled: boolean;
  session: SavedSession;
  onUpdateRichMessages: (sessionId: string, messages: RichChatMessage[]) => void;
  onNewSession: () => void;
  onRecordToolRun: (source: 'chat', toolName: string, argsPreview: string, status: 'ok' | 'error', durationMs: number, outputPreview?: string) => void;
  onOpenTerminal: () => void;
  onOpenLogs: () => void;
}

const STARTER_PROMPTS = [
  { label: 'Hash SHA-256', prompt: 'hash nexus-security-audit' },
  { label: 'Decode JWT', prompt: 'decode eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJhdWRpdCIsImV4cCI6MTcwMDAwMDAwMH0.sig' },
  { label: 'Audit Headers', prompt: 'headers https://example.com' },
  { label: 'DNS Lookup', prompt: 'dns example.com' },
  { label: 'Password Check', prompt: 'password Nexus!Strong99' },
  { label: 'System Info', prompt: 'system info' },
];

function nowClock() {
  return new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit' });
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function TraceCard({ trace }: { trace: ToolTraceStep }) {
  const [open, setOpen] = useState(trace.status === 'error');
  const [copied, setCopied] = useState(false);

  const copyJson = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await navigator.clipboard.writeText(trace.outputJson);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div
      className="rounded-xl border overflow-hidden text-xs font-mono"
      style={{ backgroundColor: 'var(--nx-bg)', borderColor: 'var(--nx-border)' }}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/[0.03] transition-colors min-h-[42px]"
      >
        <div className="flex items-center gap-2 min-w-0">
          {open ? <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
          <Wrench className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--nx-accent)' }} />
          <span className="font-semibold text-slate-100 truncate">{trace.toolName}</span>
          <span className="text-slate-500 hidden sm:inline truncate">{trace.argsPreview}</span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
          <span className="text-slate-500">{trace.durationMs}ms</span>
          <span className={trace.status === 'ok' ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
            {trace.status.toUpperCase()}
          </span>
        </div>
      </button>
      {open && (
        <div className="border-t p-3 space-y-2" style={{ borderColor: 'var(--nx-border)' }}>
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Execution Log · {trace.mode === 'local' ? 'On-Device' : 'Network Proxy'} · {trace.timestamp}</span>
            <button type="button" onClick={copyJson} className="inline-flex items-center gap-1 text-slate-300 hover:text-white">
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="text-[11.5px] leading-relaxed text-slate-200 overflow-x-auto max-h-60 overflow-y-auto whitespace-pre-wrap break-words">
            {trace.outputJson}
          </pre>
        </div>
      )}
    </div>
  );
}

export function ChatView({
  apiKey,
  onApiKeyChange,
  model,
  maxTokens,
  streamEnabled,
  session,
  onUpdateRichMessages,
  onNewSession,
  onRecordToolRun,
  onOpenTerminal,
  onOpenLogs,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [showKeySheet, setShowKeySheet] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const messages = useMemo<RichChatMessage[]>(() => session.richMessages || [], [session.richMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const sendMessage = async (textOverride?: string) => {
    const raw = (textOverride ?? input).trim();
    if (!raw || sending) return;
    setInput('');

    const userMsg: RichChatMessage = {
      id: uid(),
      role: 'user',
      content: raw,
      timestamp: nowClock(),
    };

    const nextHistory = [...messages, userMsg];
    onUpdateRichMessages(session.id, nextHistory);
    setSending(true);

    try {
      // Handle /key set right in chat mode too
      if (raw.toLowerCase().startsWith('/key set ')) {
        const k = raw.slice(9).trim();
        onApiKeyChange(k);
        onUpdateRichMessages(session.id, [
          ...nextHistory,
          { id: uid(), role: 'assistant', content: 'Inferway API key saved securely on this device. You can now chat with AI or run any defensive tool directly.', timestamp: nowClock() },
        ]);
        return;
      }

      // 1) Detect & run defensive cybersecurity tools inline (Claude-style!)
      const intent = detectToolIntent(raw);
      const traces: ToolTraceStep[] = [];
      let toolContextSummary = '';

      if (intent) {
        const { result, trace } = await runUnifiedTool(intent.tool, intent.args);
        traces.push(trace);
        onRecordToolRun('chat', trace.toolName, trace.argsPreview, trace.status, trace.durationMs, trace.outputJson.slice(0, 180));
        toolContextSummary = `Executed \`${intent.tool}\` in ${trace.durationMs}ms (${trace.status}).\n\nResult summary:\n${
          result.ok === false
            ? String(result.error || 'Tool returned an error.')
            : `Completed successfully — expand the execution log above to inspect full JSON output.`
        }`;
      }

      // 2) If API key exists, stream AI reasoning (including tool output context when a tool ran)
      if (apiKey.trim()) {
        const assistantId = uid();
        const placeholder: RichChatMessage = {
          id: assistantId,
          role: 'assistant',
          content: '',
          timestamp: nowClock(),
          traces: traces.length ? traces : undefined,
          modelLabel: model,
        };
        const baseList = [...nextHistory, placeholder];
        onUpdateRichMessages(session.id, baseList);

        const apiMessages = [
          {
            role: 'system',
            content:
              'You are NEXUS AI — a concise, defensive cybersecurity assistant inside a mobile Chat + Terminal app. Give clear, practical answers with zero fluff. Only assist with authorized security defense and software engineering.',
          },
          ...messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
          {
            role: 'user',
            content: traces.length
              ? `User request: ${raw}\n\nTool \`${traces[0].toolName}\` output:\n${traces[0].outputJson.slice(0, 3000)}\n\nSummarize the key security findings and recommended actions briefly.`
              : raw,
          },
        ];

        const started = performance.now();
        try {
          const finalText = await streamInferwayChat({
            apiKey,
            model,
            messages: apiMessages,
            maxTokens,
            stream: streamEnabled,
            onDelta: (textSoFar) => {
              onUpdateRichMessages(
                session.id,
                baseList.map((m) => (m.id === assistantId ? { ...m, content: textSoFar } : m))
              );
            },
          });
          onRecordToolRun('chat', `ai:${model.split('/').pop()}`, raw.slice(0, 80), 'ok', Math.round(performance.now() - started), finalText.slice(0, 140));
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : 'Request failed.';
          onRecordToolRun('chat', `ai:${model.split('/').pop()}`, raw.slice(0, 80), 'error', Math.round(performance.now() - started), errMsg.slice(0, 160));
          onUpdateRichMessages(
            session.id,
            baseList.map((m) =>
              m.id === assistantId
                ? { ...m, content: traces.length ? `${toolContextSummary}\n\nAI note: ${errMsg}` : errMsg, isError: !traces.length }
                : m
            )
          );
        }
      } else if (traces.length) {
        // Offline / No-key mode: still return full tool result cleanly like a real agent!
        onUpdateRichMessages(session.id, [
          ...nextHistory,
          {
            id: uid(),
            role: 'assistant',
            content: toolContextSummary,
            timestamp: nowClock(),
            traces,
            modelLabel: 'Local Tool Engine',
          },
        ]);
      } else {
        onUpdateRichMessages(session.id, [
          ...nextHistory,
          {
            id: uid(),
            role: 'assistant',
            content:
              'Add your Inferway API key for full AI conversation, or run any defensive tool directly right here — for example:\n\n• `hash hello world`\n• `dns example.com`\n• `headers https://example.com`\n• `ssl example.com`\n• `password MyPassword!99`\n• `decode <JWT token>`',
            timestamp: nowClock(),
            modelLabel: 'NEXUS Local',
          },
        ]);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-136px)] lg:h-[calc(100dvh-96px)] min-h-[500px] max-w-4xl mx-auto">
      {/* Compact Session Sub-bar */}
      <div className="flex items-center justify-between gap-2 pb-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={APP_ICON_URL}
            alt="NEXUS AI emblem"
            className="w-8 h-8 rounded-lg object-cover border border-white/10 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">{session.title}</div>
            <div className="text-[11px] font-mono text-slate-400 truncate">
              {apiKey ? model : 'Local tools ready · Add API key for AI'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowKeySheet(true)}
            className="min-h-[38px] px-2.5 rounded-lg border text-xs font-medium text-slate-200 hover:bg-white/5 inline-flex items-center gap-1.5"
            style={{ borderColor: 'var(--nx-border)' }}
            title="Configure API key"
          >
            <KeyRound className="w-3.5 h-3.5" style={{ color: apiKey ? 'var(--nx-ok)' : 'var(--nx-warn)' }} />
            <span className="hidden sm:inline">{apiKey ? 'API Ready' : 'API Key'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenLogs}
            className="min-h-[38px] px-2.5 rounded-lg border text-xs font-medium text-slate-200 hover:bg-white/5 hidden sm:inline-flex items-center gap-1.5"
            style={{ borderColor: 'var(--nx-border)' }}
          >
            Work Logs
          </button>
          <button
            type="button"
            onClick={onNewSession}
            className="min-h-[38px] min-w-[38px] px-2.5 rounded-lg border text-xs font-medium text-slate-200 hover:bg-white/5 inline-flex items-center justify-center gap-1"
            style={{ borderColor: 'var(--nx-border)' }}
            title="New chat"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">New</span>
          </button>
        </div>
      </div>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto space-y-5 pr-1 pb-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-8 sm:py-14 px-3 animate-fade-in">
            <div className="relative mb-5">
              <div
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl overflow-hidden border shadow-2xl"
                style={{ borderColor: 'rgba(225, 29, 72, 0.35)', boxShadow: '0 0 60px rgba(225, 29, 72, 0.16)' }}
              >
                <img src={APP_ICON_URL} alt="NEXUS AI app icon" className="w-full h-full object-cover" />
              </div>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
              Defensive Intelligence, Anywhere
            </h1>
            <p className="text-sm text-slate-400 max-w-md mt-2 leading-relaxed">
              Chat naturally to run cybersecurity tools with live execution logs, or switch to full Terminal mode for slash commands.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-7 w-full max-w-xl">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => sendMessage(item.prompt)}
                  className="min-h-[48px] rounded-xl border px-3 py-2.5 text-left transition-colors hover:bg-white/[0.04] active:scale-[0.98]"
                  style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
                >
                  <div className="text-xs font-semibold text-slate-100">{item.label}</div>
                  <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">{item.prompt}</div>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 mt-6 text-xs text-slate-400">
              <button type="button" onClick={onOpenTerminal} className="inline-flex items-center gap-1.5 hover:text-white transition-colors">
                <TerminalIcon className="w-3.5 h-3.5" style={{ color: 'var(--nx-accent)' }} />
                Switch to Terminal
              </button>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-emerald-400" />
                Registration-free
              </span>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col gap-2 animate-fade-in ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              {msg.role === 'user' ? (
                <div
                  className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-br-md px-4 py-2.5 text-sm text-white leading-relaxed whitespace-pre-wrap break-words"
                  style={{ backgroundColor: 'var(--nx-elevated)', border: '1px solid var(--nx-border)' }}
                >
                  {msg.content}
                </div>
              ) : (
                <div className="w-full max-w-[96%] space-y-2.5">
                  <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                    <img src={APP_ICON_URL} alt="NEXUS AI" className="w-5 h-5 rounded-md object-cover shrink-0" />
                    <span className="font-semibold text-slate-200 whitespace-nowrap shrink-0">NEXUS AI</span>
                    {msg.modelLabel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{msg.modelLabel}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{msg.timestamp}</span>
                  </div>

                  {msg.traces && msg.traces.length > 0 && (
                    <div className="space-y-2">
                      {msg.traces.map((t) => (
                        <TraceCard key={t.id} trace={t} />
                      ))}
                    </div>
                  )}

                  {(msg.content || sending) && (
                    <div
                      className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words border ${
                        msg.isError
                          ? 'border-rose-500/40 bg-rose-950/20 text-rose-200'
                          : 'text-slate-100'
                      }`}
                      style={msg.isError ? undefined : { backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
                    >
                      {msg.content}
                      {sending && msg.id === messages[messages.length - 1]?.id && (
                        <span className="inline-block w-1.5 h-4 ml-1 align-middle animate-cursor" style={{ backgroundColor: 'var(--nx-accent)' }} />
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="shrink-0 rounded-2xl border p-2 flex items-center gap-2"
        style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={sending}
          placeholder="Ask NEXUS AI or type: hash hello, dns example.com..."
          className="flex-1 min-w-0 bg-transparent px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0 transition-opacity"
          style={{ backgroundColor: 'var(--nx-accent)' }}
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{sending ? 'Working' : 'Send'}</span>
        </button>
      </form>

      {/* Bottom Sheet for API Key (Mobile friendly) */}
      {showKeySheet && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border p-5 space-y-4 pb-safe"
            style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
          >
            <div className="w-10 h-1 rounded-full bg-slate-700 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Inferway API Key</h3>
              <button type="button" onClick={() => setShowKeySheet(false)} className="text-xs text-slate-400 hover:text-white px-2 py-1">
                Close
              </button>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Stored locally on your device only. No account or login needed. Even without a key, all 10 local cybersecurity tools work inside Chat Mode.
            </p>
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder={apiKey ? 'Enter new key to replace current...' : 'Paste INFERWAY_API_KEY'}
              className="w-full rounded-xl border px-3.5 py-3 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              style={{ backgroundColor: 'var(--nx-bg)', borderColor: 'var(--nx-border)' }}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (keyDraft.trim()) {
                    onApiKeyChange(keyDraft.trim());
                    setKeyDraft('');
                  }
                  setShowKeySheet(false);
                }}
                className="flex-1 min-h-[44px] rounded-xl text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--nx-accent)' }}
              >
                Save Key
              </button>
              {apiKey && (
                <button
                  type="button"
                  onClick={() => {
                    onApiKeyChange('');
                    setShowKeySheet(false);
                  }}
                  className="px-4 min-h-[44px] rounded-xl border text-xs text-rose-300 border-rose-500/30"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
