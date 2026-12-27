import React, { useMemo, useState } from 'react';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
import type { MemoryEntry, SavedSession, ToolRunRecord } from '../types';

interface LogsViewProps {
  toolHistory: ToolRunRecord[];
  onClearLogs: () => void;
  memory: MemoryEntry[];
  onAddMemory: (key: string, value: string, scope: MemoryEntry['scope']) => void;
  onDeleteMemory: (id: string) => void;
  sessions: SavedSession[];
  onResumeSession: (id: string, target: 'chat' | 'terminal') => void;
}

export function LogsView({
  toolHistory,
  onClearLogs,
  memory,
  onAddMemory,
  onDeleteMemory,
  sessions,
  onResumeSession,
}: LogsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'ok' | 'error'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'chat' | 'terminal' | 'toolkit'>('all');
  const [query, setQuery] = useState('');
  const [memKey, setMemKey] = useState('');
  const [memVal, setMemVal] = useState('');

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return toolHistory.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (q && !item.toolName.toLowerCase().includes(q) && !item.argsPreview.toLowerCase().includes(q) && !(item.outputPreview || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [toolHistory, statusFilter, sourceFilter, query]);

  const exportLogs = () => {
    const payload = { exportedAt: new Date().toISOString(), workLogs: toolHistory, memory };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexus_work_logs.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Work Logs & Memory</h1>
          <p className="text-sm text-slate-400 mt-1">
            Chronological audit trail of every tool execution, AI call, duration, and error across Chat, Terminal, and Toolkit.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={exportLogs}
            className="min-h-[40px] px-3.5 rounded-lg border text-xs font-medium text-slate-200 hover:bg-white/5 inline-flex items-center gap-1.5"
            style={{ borderColor: 'var(--nx-border)' }}
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          {toolHistory.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="min-h-[40px] px-3.5 rounded-lg border border-rose-500/30 text-xs font-medium text-rose-300 hover:bg-rose-950/30"
            >
              Clear Logs
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl border" style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}>
          {(['all', 'ok', 'error'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                statusFilter === s ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl border overflow-x-auto" style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}>
          {(['all', 'chat', 'terminal', 'toolkit'] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                sourceFilter === src ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {src}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tool name, input, or output..."
            className="w-full h-full min-h-[42px] pl-9 pr-3 rounded-xl border text-xs text-white placeholder-slate-500 focus:outline-none"
            style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
          />
        </div>
      </div>

      {/* Live Work Logs List */}
      <div className="rounded-2xl border overflow-hidden" style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}>
        <div className="px-4 py-3 border-b text-xs font-semibold text-slate-200 flex items-center justify-between tabular-nums" style={{ borderColor: 'var(--nx-border)' }}>
          <span>Execution Activity ({filteredLogs.length})</span>
          <span className="text-slate-500 font-normal">Secrets auto-redacted</span>
        </div>
        <div className="divide-y max-h-[380px] overflow-y-auto" style={{ borderColor: 'var(--nx-border)' }}>
          {filteredLogs.map((log) => (
            <div key={log.id} className="px-4 py-3 space-y-1 hover:bg-white/[0.02]">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-semibold text-white truncate">{log.toolName}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400 capitalize">{log.source}</span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0 font-mono text-[11px] tabular-nums">
                  <span className="text-slate-500">{log.durationMs}ms</span>
                  <span className={log.status === 'ok' ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                    {log.status.toUpperCase()}
                  </span>
                </div>
              </div>
              {log.argsPreview && (
                <div className="text-[11px] font-mono text-slate-400 truncate">Input: {log.argsPreview}</div>
              )}
              {log.outputPreview && (
                <div className="text-[11px] font-mono text-slate-500 truncate">{log.outputPreview}</div>
              )}
              <div className="text-[10.5px] font-mono text-slate-600 tabular-nums">
                {new Date(log.timestamp).toLocaleString()}
              </div>
            </div>
          ))}
          {!filteredLogs.length && (
            <div className="py-10 text-center text-xs text-slate-500">
              No execution logs yet. Run a cybersecurity tool in Chat, Terminal, or Toolkit to record live work logs.
            </div>
          )}
        </div>
      </div>

      {/* Saved Sessions + Quick Memory Add */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border overflow-hidden" style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}>
          <div className="px-4 py-3 border-b text-xs font-semibold text-slate-200 tabular-nums" style={{ borderColor: 'var(--nx-border)' }}>
            Saved Sessions ({sessions.length})
          </div>
          <div className="divide-y max-h-60 overflow-y-auto" style={{ borderColor: 'var(--nx-border)' }}>
            {sessions.map((s) => (
              <div key={s.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white truncate">{s.title}</div>
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {s.id} · {(s.richMessages?.length || 0) + s.messages.length} items
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onResumeSession(s.id, 'chat')}
                    className="px-2.5 py-1.5 rounded-lg border text-[11px] text-slate-200 hover:bg-white/5"
                    style={{ borderColor: 'var(--nx-border)' }}
                  >
                    Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => onResumeSession(s.id, 'terminal')}
                    className="px-2.5 py-1.5 rounded-lg border text-[11px] text-slate-200 hover:bg-white/5"
                    style={{ borderColor: 'var(--nx-border)' }}
                  >
                    Term
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}>
          <div className="text-xs font-semibold text-slate-200 tabular-nums">Quick Memory ({memory.length})</div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!memKey.trim() || !memVal.trim()) return;
              onAddMemory(memKey.trim(), memVal.trim(), 'long_term');
              setMemKey('');
              setMemVal('');
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              value={memKey}
              onChange={(e) => setMemKey(e.target.value)}
              placeholder="Key"
              className="sm:w-32 rounded-lg border px-2.5 py-2 text-xs font-mono text-white placeholder-slate-500 focus:outline-none"
              style={{ backgroundColor: 'var(--nx-bg)', borderColor: 'var(--nx-border)' }}
            />
            <input
              value={memVal}
              onChange={(e) => setMemVal(e.target.value)}
              placeholder="Note / policy (secrets redacted)"
              className="flex-1 min-w-0 rounded-lg border px-2.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none"
              style={{ backgroundColor: 'var(--nx-bg)', borderColor: 'var(--nx-border)' }}
            />
            <button
              type="submit"
              className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-white inline-flex items-center justify-center gap-1"
              style={{ backgroundColor: 'var(--nx-accent)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>
          <div className="divide-y max-h-40 overflow-y-auto" style={{ borderColor: 'var(--nx-border)' }}>
            {memory.map((m) => (
              <div key={m.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-mono text-rose-400 mr-2">{m.key}</span>
                  <span className="text-slate-300 break-words">{m.value}</span>
                </div>
                <button type="button" onClick={() => onDeleteMemory(m.id)} className="text-slate-500 hover:text-rose-400 shrink-0">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
