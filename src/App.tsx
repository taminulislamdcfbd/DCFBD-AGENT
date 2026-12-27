import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { MemoryView } from './components/MemoryView';
import { RepoView } from './components/RepoView';
import { TerminalView } from './components/TerminalView';
import { ToolkitView } from './components/ToolkitView';
import {
  type ActiveTab,
  DEFAULT_MAX_TOKENS,
  DEFAULT_MODEL,
  type MemoryEntry,
  type NexusTheme,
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

function makeSession(title = 'Security Session'): SavedSession {
  const now = new Date().toISOString();
  return {
    id: Math.random().toString(36).slice(2, 10),
    title,
    model: DEFAULT_MODEL,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('terminal');
  const [theme, setTheme] = useState<NexusTheme>(() => readStorage('nexus_theme', 'cyber'));
  const [apiKey, setApiKey] = useState<string>(() => readStorage('nexus_inferway_key', ''));
  const [model, setModel] = useState<string>(() => {
    const saved = readStorage<string>('nexus_model', DEFAULT_MODEL);
    return saved === 'qwen/qwen4-35b-a3-uncensored' ? DEFAULT_MODEL : saved;
  });
  const [maxTokens, setMaxTokens] = useState<number>(() => readStorage('nexus_max_tokens', DEFAULT_MAX_TOKENS));
  const [streamEnabled, setStreamEnabled] = useState<boolean>(() => readStorage('nexus_stream', true));
  const [disabledTools, setDisabledTools] = useState<string[]>(() => readStorage('nexus_disabled_tools', []));
  const [sessions, setSessions] = useState<SavedSession[]>(() => {
    const saved = readStorage<SavedSession[]>('nexus_sessions', []);
    return saved.length ? saved : [makeSession('Primary Session')];
  });
  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const saved = readStorage<SavedSession[]>('nexus_sessions', []);
    return saved[0]?.id || '';
  });
  const [memory, setMemory] = useState<MemoryEntry[]>(() => readStorage('nexus_memory', []));
  const [toolHistory, setToolHistory] = useState<ToolRunRecord[]>(() => readStorage('nexus_tool_history', []));

  useEffect(() => {
    if (!activeSessionId && sessions.length) {
      setActiveSessionId(sessions[0].id);
    }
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

  const handleResetSession = (sessionId: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, messages: [], updatedAt: new Date().toISOString() } : s))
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

  const handleDeleteMemory = (id: string) => {
    setMemory((prev) => prev.filter((m) => m.id !== id));
  };

  const handleClearMemory = () => {
    setMemory([]);
  };

  const handleToggleTool = (id: string) => {
    setDisabledTools((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  };

  const handleRecordToolRun = (toolName: string, argsPreview: string, status: 'ok' | 'error', durationMs: number) => {
    const rec: ToolRunRecord = {
      id: Math.random().toString(36).slice(2, 10),
      toolName,
      argsPreview,
      status,
      durationMs,
      timestamp: new Date().toISOString(),
    };
    setToolHistory((prev) => [rec, ...prev].slice(0, 100));
  };

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'terminal', label: 'Terminal' },
    { id: 'toolkit', label: 'Toolkit' },
    { id: 'memory', label: 'Memory' },
    { id: 'repository', label: 'Repository' },
  ];

  return (
    <div
      data-nexus-theme={theme}
      className="min-h-screen flex flex-col text-slate-100"
      style={{ backgroundColor: 'var(--nx-bg)' }}
    >
      {/* Top Bar Contract: Zone 1 wordmark — Zone 2 single-line nav links — Zone 3 single primary action */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-sm"
        style={{ backgroundColor: 'rgba(5, 8, 15, 0.92)', borderColor: 'var(--nx-border)' }}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('terminal')}
            className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            NEXUS AI
          </button>

          <nav className="flex items-center gap-4 sm:gap-7 overflow-x-auto">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-200 border-transparent'
                  }`}
                  style={active ? { borderColor: 'var(--nx-accent)' } : undefined}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <a
            href="/api/repo/download"
            download="NEXUS-AI.zip"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold text-slate-950 whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--nx-accent)' }}
          >
            <Download className="w-3.5 h-3.5" />
            Download ZIP
          </a>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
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
            activeSessionId={activeSessionId || sessions[0].id}
            onCreateSession={handleCreateSession}
            onSelectSession={setActiveSessionId}
            onAppendMessage={handleAppendMessage}
            onResetSession={handleResetSession}
            memory={memory}
            onAddMemory={handleAddMemory}
            onClearMemory={handleClearMemory}
            toolHistory={toolHistory}
            onRecordToolRun={handleRecordToolRun}
          />
        )}

        {activeTab === 'toolkit' && (
          <ToolkitView
            disabledTools={disabledTools}
            onToggleTool={handleToggleTool}
            onRecordToolRun={handleRecordToolRun}
          />
        )}

        {activeTab === 'memory' && (
          <MemoryView
            memory={memory}
            onAddMemory={handleAddMemory}
            onDeleteMemory={handleDeleteMemory}
            onClearMemory={handleClearMemory}
            toolHistory={toolHistory}
            sessions={sessions}
            onSelectSessionInTerminal={(id) => {
              setActiveSessionId(id);
              setActiveTab('terminal');
            }}
          />
        )}

        {activeTab === 'repository' && <RepoView />}
      </main>
    </div>
  );
}
