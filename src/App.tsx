import { useEffect, useState } from 'react';
import {
  Activity,
  MessageSquareCode,
  Shield,
  Smartphone,
  Terminal as TerminalIcon,
} from 'lucide-react';
import { ApkBuildView } from './components/ApkBuildView';
import { ChatView } from './components/ChatView';
import { LogsView } from './components/LogsView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { TerminalView } from './components/TerminalView';
import { ToolkitView } from './components/ToolkitView';
import {
  APP_ICON_URL,
  type ActiveTab,
  DEFAULT_MAX_TOKENS,
  DEFAULT_MODEL,
  type MemoryEntry,
  type NexusTheme,
  type RichChatMessage,
  type SavedSession,
  type ToolRunRecord,
} from './types';
import { redactSecrets } from './utils/localTools';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function makeSession(title = 'Security Chat'): SavedSession {
  const now = new Date().toISOString();
  return {
    id: Math.random().toString(36).slice(2, 10),
    title,
    model: DEFAULT_MODEL,
    createdAt: now,
    updatedAt: now,
    messages: [],
    richMessages: [],
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [theme, setTheme] = useState<NexusTheme>(() => readStorage<NexusTheme>('nexus_theme', 'obsidian'));
  const [apiKey, setApiKey] = useState<string>(() => readStorage<string>('nexus_inferway_key', ''));
  const [model, setModel] = useState<string>(() => {
    const saved = readStorage<string>('nexus_model', DEFAULT_MODEL);
    return saved === 'qwen/qwen4-35b-a3-uncensored' ? DEFAULT_MODEL : saved;
  });
  const [maxTokens, setMaxTokens] = useState<number>(() => readStorage<number>('nexus_max_tokens', DEFAULT_MAX_TOKENS));
  const [streamEnabled, setStreamEnabled] = useState<boolean>(() => readStorage<boolean>('nexus_stream', true));
  const [disabledTools, setDisabledTools] = useState<string[]>(() => readStorage<string[]>('nexus_disabled_tools', []));
  const [sessions, setSessions] = useState<SavedSession[]>(() => {
    const saved = readStorage<SavedSession[]>('nexus_sessions', []);
    return saved.length ? saved : [makeSession('Primary Session')];
  });
  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const saved = readStorage<SavedSession[]>('nexus_sessions', []);
    return saved[0]?.id || '';
  });
  const [memory, setMemory] = useState<MemoryEntry[]>(() => readStorage<MemoryEntry[]>('nexus_memory', []));
  const [toolHistory, setToolHistory] = useState<ToolRunRecord[]>(() =>
    readStorage<ToolRunRecord[]>('nexus_tool_history', []).map((r) => ({
      ...r,
      source: r.source || 'terminal',
    }))
  );

  useEffect(() => {
    if (!activeSessionId && sessions.length) setActiveSessionId(sessions[0].id);
  }, [activeSessionId, sessions]);

  useEffect(() => {
    document.documentElement.setAttribute('data-nexus-theme', theme);
    localStorage.setItem('nexus_theme', JSON.stringify(theme));
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('nexus_inferway_key', JSON.stringify(apiKey));
  }, [apiKey]);

  useEffect(() => {
    localStorage.setItem('nexus_model', JSON.stringify(model));
  }, [model]);

  useEffect(() => {
    localStorage.setItem('nexus_max_tokens', JSON.stringify(maxTokens));
  }, [maxTokens]);

  useEffect(() => {
    localStorage.setItem('nexus_stream', JSON.stringify(streamEnabled));
  }, [streamEnabled]);

  useEffect(() => {
    localStorage.setItem('nexus_disabled_tools', JSON.stringify(disabledTools));
  }, [disabledTools]);

  useEffect(() => {
    localStorage.setItem('nexus_sessions', JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    localStorage.setItem('nexus_memory', JSON.stringify(memory));
  }, [memory]);

  useEffect(() => {
    localStorage.setItem('nexus_tool_history', JSON.stringify(toolHistory));
  }, [toolHistory]);

  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0];

  const handleCreateSession = (title?: string) => {
    const next = makeSession(title || `Session ${sessions.length + 1}`);
    setSessions((prev) => [next, ...prev]);
    setActiveSessionId(next.id);
  };

  const handleAppendMessage = (sessionId: string, role: 'user' | 'assistant', content: string) => {
    const safe = redactSecrets(content);
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              updatedAt: new Date().toISOString(),
              messages: [...s.messages, { role, content: safe }].slice(-60),
            }
          : s
      )
    );
  };

  const handleUpdateRichMessages = (sessionId: string, richMessages: RichChatMessage[]) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              updatedAt: new Date().toISOString(),
              title:
                s.title.startsWith('Session ') || s.title === 'Primary Session'
                  ? richMessages.find((m) => m.role === 'user')?.content.slice(0, 28) || s.title
                  : s.title,
              richMessages: richMessages.slice(-80),
            }
          : s
      )
    );
  };

  const handleResetSession = (sessionId: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, messages: [], richMessages: [], updatedAt: new Date().toISOString() } : s))
    );
  };

  const handleAddMemory = (key: string, value: string, scope: MemoryEntry['scope'] = 'long_term') => {
    const entry: MemoryEntry = {
      id: Math.random().toString(36).slice(2, 10),
      scope,
      key: redactSecrets(key),
      value: redactSecrets(value),
      createdAt: new Date().toISOString(),
    };
    setMemory((prev) => [entry, ...prev]);
  };

  const handleDeleteMemory = (id: string) => setMemory((prev) => prev.filter((m) => m.id !== id));
  const handleClearMemory = () => setMemory([]);
  const handleClearLogs = () => setToolHistory([]);
  const handleToggleTool = (id: string) =>
    setDisabledTools((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));

  const recordToolRun = (
    source: ToolRunRecord['source'],
    toolName: string,
    argsPreview: string,
    status: 'ok' | 'error',
    durationMs: number,
    outputPreview?: string
  ) => {
    const rec: ToolRunRecord = {
      id: Math.random().toString(36).slice(2, 10),
      source,
      toolName,
      argsPreview,
      status,
      durationMs,
      outputPreview,
      timestamp: new Date().toISOString(),
    };
    setToolHistory((prev) => [rec, ...prev].slice(0, 150));
  };

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof MessageSquareCode }> = [
    { id: 'chat', label: 'Chat', icon: MessageSquareCode },
    { id: 'terminal', label: 'Terminal', icon: TerminalIcon },
    { id: 'toolkit', label: 'Tools', icon: Shield },
    { id: 'logs', label: 'Logs', icon: Activity },
    { id: 'apk', label: 'APK', icon: Smartphone },
  ];

  return (
    <div
      data-nexus-theme={theme}
      className="min-h-dvh flex flex-col text-slate-100"
      style={{ backgroundColor: 'var(--nx-bg)' }}
    >
      {/* Top Bar Contract: Zone 1 wordmark — Zone 2 desktop nav links — Zone 3 primary Install/APK action */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{ backgroundColor: 'rgba(6, 6, 8, 0.90)', borderColor: 'var(--nx-border)' }}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <img
              src={APP_ICON_URL}
              alt="NEXUS AI"
              className="w-7 h-7 rounded-lg object-cover border border-white/10"
            />
            <span className="font-display text-base font-bold tracking-tight text-white">NEXUS AI</span>
          </button>

          <nav className="hidden lg:flex items-center gap-7">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-200 border-transparent'
                  }`}
                  style={active ? { borderColor: 'var(--nx-accent)' } : undefined}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <PWAInstallButton onOpenApkGuide={() => setActiveTab('apk')} />
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 pt-4 pb-20 lg:pb-6">
        {activeTab === 'chat' && (
          <ChatView
            apiKey={apiKey}
            onApiKeyChange={setApiKey}
            model={model}
            maxTokens={maxTokens}
            streamEnabled={streamEnabled}
            session={activeSession}
            onUpdateRichMessages={handleUpdateRichMessages}
            onNewSession={() => handleCreateSession()}
            onRecordToolRun={recordToolRun}
            onOpenTerminal={() => setActiveTab('terminal')}
            onOpenLogs={() => setActiveTab('logs')}
          />
        )}

        {activeTab === 'terminal' && (
          <TerminalView
            theme={theme}
            onThemeChange={setTheme}
            apiKey={apiKey}
            onApiKeyChange={setApiKey}
            model={model}
            onModelChange={setModel}
            maxTokens={maxTokens}
            onMaxTokensChange={setMaxTokens}
            streamEnabled={streamEnabled}
            onStreamChange={setStreamEnabled}
            sessions={sessions}
            activeSessionId={activeSession.id}
            onCreateSession={handleCreateSession}
            onSelectSession={setActiveSessionId}
            onAppendMessage={handleAppendMessage}
            onResetSession={handleResetSession}
            memory={memory}
            onAddMemory={handleAddMemory}
            onClearMemory={handleClearMemory}
            toolHistory={toolHistory}
            onRecordToolRun={(name, args, status, ms) => recordToolRun('terminal', name, args, status, ms)}
          />
        )}

        {activeTab === 'toolkit' && (
          <ToolkitView
            disabledTools={disabledTools}
            onToggleTool={handleToggleTool}
            onRecordToolRun={(name, args, status, ms) => recordToolRun('toolkit', name, args, status, ms)}
          />
        )}

        {activeTab === 'logs' && (
          <LogsView
            toolHistory={toolHistory}
            onClearLogs={handleClearLogs}
            memory={memory}
            onAddMemory={handleAddMemory}
            onDeleteMemory={handleDeleteMemory}
            sessions={sessions}
            onResumeSession={(id, target) => {
              setActiveSessionId(id);
              setActiveTab(target);
            }}
          />
        )}

        {activeTab === 'apk' && <ApkBuildView />}
      </main>

      {/* Mobile Thumb-Zone Bottom Tab Bar */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-lg pb-safe"
        style={{ backgroundColor: 'rgba(6, 6, 8, 0.94)', borderColor: 'var(--nx-border)' }}
      >
        <div className="grid grid-cols-5 items-center h-15">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors"
                style={{ color: active ? 'var(--nx-accent)' : '#94a3b8' }}
              >
                <Icon className="w-[19px] h-[19px]" />
                <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
