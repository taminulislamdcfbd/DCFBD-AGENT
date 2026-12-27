import React, { useMemo, useState } from 'react';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
import type { MemoryEntry, SavedSession, ToolRunRecord } from '../types';

interface MemoryViewProps {
  memory: MemoryEntry[];
  onAddMemory: (key: string, value: string, scope: MemoryEntry['scope']) => void;
  onDeleteMemory: (id: string) => void;
  onClearMemory: () => void;
  toolHistory: ToolRunRecord[];
  sessions: SavedSession[];
  onSelectSessionInTerminal: (id: string) => void;
}

export function MemoryView({
  memory,
  onAddMemory,
  onDeleteMemory,
  onClearMemory,
  toolHistory,
  sessions,
  onSelectSessionInTerminal,
}: MemoryViewProps) {
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<MemoryEntry['scope']>('long_term');
  const [keyInput, setKeyInput] = useState('');
  const [valInput, setValInput] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return memory.filter((e) => !q || e.key.toLowerCase().includes(q) || e.value.toLowerCase().includes(q) || e.scope.includes(q));
  }, [memory, search]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim() || !valInput.trim()) return;
    onAddMemory(keyInput.trim(), valInput.trim(), scope);
    setKeyInput('');
    setValInput('');
  };

  const handleExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      memory,
      toolHistory,
      sessions: sessions.map((s) => ({ id: s.id, title: s.title, model: s.model, messageCount: s.messages.length, updatedAt: s.updatedAt })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexus_memory_export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Persistent Memory & History</h1>
          <p className="text-sm text-slate-400 mt-1">
            Mirrors the SQLite memory engine in the Python CLI. Potential secrets, API keys, and JWTs are redacted automatically before saving.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleExport}
            className="px-3.5 py-2 rounded-md border text-xs font-medium text-slate-200 hover:bg-slate-800/60 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            style={{ borderColor: 'var(--nx-border)' }}
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          {memory.length > 0 && (
            <button
              onClick={onClearMemory}
              className="px-3.5 py-2 rounded-md border text-xs font-medium text-red-300 border-red-500/30 hover:bg-red-950/30 transition-colors whitespace-nowrap"
            >
              Clear Memory
            </button>
          )}
        </div>
      </div>

      {/* Add Memory Entry */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border p-4 grid grid-cols-1 md:grid-cols-[160px_200px_minmax(0,1fr)_auto] gap-3 items-end"
        style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
      >
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Scope</span>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as MemoryEntry['scope'])}
            className="w-full rounded-md border bg-[#060a12] px-2.5 py-2 text-xs text-slate-100 focus:outline-none"
            style={{ borderColor: 'var(--nx-border)' }}
          >
            <option value="long_term">Long-Term</option>
            <option value="short_term">Short-Term</option>
            <option value="project">Project</option>
            <option value="preference">Preference</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Key</span>
          <input
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="e.g. target_policy"
            className="w-full rounded-md border bg-[#060a12] px-3 py-2 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none"
            style={{ borderColor: 'var(--nx-border)' }}
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Value</span>
          <input
            value={valInput}
            onChange={(e) => setValInput(e.target.value)}
            placeholder="e.g. Verify HSTS and CSP headers on public services"
            className="w-full rounded-md border bg-[#060a12] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
            style={{ borderColor: 'var(--nx-border)' }}
          />
        </label>
        <button
          type="submit"
          className="px-4 py-2 rounded-md text-xs font-semibold text-slate-950 flex items-center gap-1.5 whitespace-nowrap"
          style={{ backgroundColor: 'var(--nx-accent)' }}
        >
          <Plus className="w-3.5 h-3.5" />
          Save
        </button>
      </form>

      {/* Memory Entries Table */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-b" style={{ borderColor: 'var(--nx-border)' }}>
          <span className="text-sm font-semibold text-slate-100 tabular-nums">Memory Entries ({filtered.length})</span>
          <div className="relative w-full sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search memory..."
              className="w-full pl-8 pr-3 py-1.5 rounded-md border bg-[#060a12] text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
              style={{ borderColor: 'var(--nx-border)' }}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b text-slate-400" style={{ borderColor: 'var(--nx-border)' }}>
              <tr>
                <th className="py-2.5 px-4 font-medium">Scope</th>
                <th className="py-2.5 px-4 font-medium">Key</th>
                <th className="py-2.5 px-4 font-medium">Value</th>
                <th className="py-2.5 px-4 font-medium text-right">Saved</th>
                <th className="py-2.5 px-4 font-medium text-right w-14">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--nx-border)' }}>
              {filtered.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 px-4 font-mono text-slate-400 whitespace-nowrap">{entry.scope}</td>
                  <td className="py-2.5 px-4 font-mono text-cyan-300 whitespace-nowrap">{entry.key}</td>
                  <td className="py-2.5 px-4 text-slate-200 max-w-md break-words">{entry.value}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-500 text-right tabular-nums whitespace-nowrap">
                    {new Date(entry.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      onClick={() => onDeleteMemory(entry.id)}
                      className="text-slate-500 hover:text-red-400 transition-colors"
                      title="Delete entry"
                    >
                      <Trash2 className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No memory entries saved yet. Add one above or use /memory add in the Terminal.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Split: Sessions & Tool History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div
          className="rounded-xl border overflow-hidden"
          style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
        >
          <div className="px-4 py-3 border-b text-sm font-semibold text-slate-100 tabular-nums" style={{ borderColor: 'var(--nx-border)' }}>
            Saved Sessions ({sessions.length})
          </div>
          <div className="divide-y max-h-64 overflow-y-auto" style={{ borderColor: 'var(--nx-border)' }}>
            {sessions.map((s) => (
              <div key={s.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-100 truncate">{s.title}</div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                    {s.id} · {s.messages.length} messages
                  </div>
                </div>
                <button
                  onClick={() => onSelectSessionInTerminal(s.id)}
                  className="px-3 py-1 rounded border text-xs text-slate-200 hover:bg-slate-800/60 whitespace-nowrap shrink-0"
                  style={{ borderColor: 'var(--nx-border)' }}
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </div>

        <div
          className="rounded-xl border overflow-hidden"
          style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
        >
          <div className="px-4 py-3 border-b text-sm font-semibold text-slate-100 tabular-nums" style={{ borderColor: 'var(--nx-border)' }}>
            Recent Tool Executions ({toolHistory.length})
          </div>
          <div className="divide-y max-h-64 overflow-y-auto" style={{ borderColor: 'var(--nx-border)' }}>
            {toolHistory.slice(0, 20).map((run) => (
              <div key={run.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-mono text-cyan-300 truncate">{run.toolName}</div>
                  <div className="text-[11px] text-slate-500 truncate">{run.argsPreview || 'no arguments'}</div>
                </div>
                <div className="text-right shrink-0 font-mono text-[11px] tabular-nums">
                  <span className={run.status === 'ok' ? 'text-emerald-400' : 'text-red-400'}>{run.status}</span>
                  <div className="text-slate-500">{run.durationMs}ms</div>
                </div>
              </div>
            ))}
            {!toolHistory.length && (
              <div className="py-8 text-center text-xs text-slate-500">No tools executed yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
