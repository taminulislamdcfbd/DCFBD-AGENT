import React, { useMemo, useState } from 'react';
import { Copy, Check, Play, Search } from 'lucide-react';
import { TOOL_CATALOG, type ToolCatalogItem } from '../types';
import {
  hashFileSha256,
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
import { fetchServerJson } from '../utils/toolDispatcher';

interface ToolkitViewProps {
  disabledTools: string[];
  onToggleTool: (id: string) => void;
  onRecordToolRun: (toolName: string, argsPreview: string, status: 'ok' | 'error', durationMs: number) => void;
}

const CATEGORIES = ['All', 'Network', 'Web & TLS', 'Cryptography', 'Encoding', 'Analysis', 'System'] as const;

export function ToolkitView({ disabledTools, onToggleTool, onRecordToolRun }: ToolkitViewProps) {
  const [category, setCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(TOOL_CATALOG[7].id); // hash_generator default
  const [primaryInput, setPrimaryInput] = useState('');
  const [secondaryInput, setSecondaryInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [authorizedConfirm, setAuthorizedConfirm] = useState(false);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<Record<string, unknown> | null>(null);
  const [copied, setCopied] = useState(false);

  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TOOL_CATALOG.filter((tool) => {
      if (category !== 'All' && tool.category !== category) return false;
      if (q && !tool.name.toLowerCase().includes(q) && !tool.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [category, search]);

  const activeTool: ToolCatalogItem = useMemo(
    () => TOOL_CATALOG.find((t) => t.id === selectedId) || TOOL_CATALOG[0],
    [selectedId]
  );

  const isDisabled = disabledTools.includes(activeTool.id);

  const selectTool = (tool: ToolCatalogItem) => {
    setSelectedId(tool.id);
    setPrimaryInput('');
    setSecondaryInput('');
    setSelectedFile(null);
    setOutput(null);
    setCopied(false);
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDisabled) return;

    const val = primaryInput.trim() || (activeTool.id === 'system_info' ? '' : activeTool.placeholder);
    const sec = secondaryInput.trim() || activeTool.secondaryPlaceholder || '';

    if (activeTool.id === 'port_checker' && !authorizedConfirm) {
      setOutput({ ok: false, error: 'Confirm explicit authorization before running TCP port status checks.' });
      return;
    }

    setRunning(true);
    const t0 = performance.now();
    try {
      let res: Record<string, unknown>;
      switch (activeTool.id) {
        case 'hash_generator':
          res = await runHashGenerator(val, sec || 'sha256');
          break;
        case 'file_integrity':
          if (!selectedFile) {
            res = { ok: false, error: 'Select a local file to compute and verify its SHA-256 hash.' };
          } else {
            res = await hashFileSha256(selectedFile, primaryInput.trim());
          }
          break;
        case 'base64_codec':
          res = runBase64Codec(val, sec || 'encode');
          break;
        case 'jwt_decoder':
          res = runJwtDecoder(val);
          break;
        case 'regex_tester':
          res = runRegexTester(val, sec);
          break;
        case 'password_checker':
          res = runPasswordChecker(primaryInput || '');
          break;
        case 'log_analyzer':
          res = runLogAnalyzer(val);
          break;
        case 'url_analyzer':
          res = runUrlAnalyzer(val);
          break;
        case 'ip_info':
          res = runIpInfoLocal(val);
          break;
        case 'json_analyzer':
          res = runJsonAnalyzer(val);
          break;
        case 'dns_lookup': {
          res = await fetchServerJson(
            '/api/tools/dns',
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host: val }) },
            'dns_lookup'
          );
          break;
        }
        case 'whois_lookup': {
          res = await fetchServerJson(
            '/api/tools/whois',
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domain: val }) },
            'whois_lookup'
          );
          break;
        }
        case 'ssl_checker': {
          res = await fetchServerJson(
            '/api/tools/ssl',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ host: val, port: Number(sec) || 443 }),
            },
            'ssl_checker'
          );
          break;
        }
        case 'http_headers': {
          res = await fetchServerJson(
            '/api/tools/headers',
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: val }) },
            'http_headers'
          );
          break;
        }
        case 'port_checker': {
          const ports = (sec || '80,443')
            .split(',')
            .map((p) => Number(p.trim()))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 65535)
            .slice(0, 8);
          res = await fetchServerJson(
            '/api/tools/port-check',
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host: val, ports }) },
            'port_checker'
          );
          break;
        }
        case 'network_diagnostics': {
          res = await fetchServerJson(
            '/api/tools/net-diag',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ host: val || '1.1.1.1', port: Number(sec) || 443 }),
            },
            'network_diagnostics'
          );
          break;
        }
        case 'system_info': {
          res = await fetchServerJson('/api/system/info', undefined, 'system_info');
          break;
        }
        default:
          res = { ok: false, error: 'Unsupported tool.' };
      }
      const elapsed = Math.round(performance.now() - t0);
      setOutput(res);
      const preview = activeTool.id === 'password_checker' ? '[redacted password]' : redactSecrets(val).slice(0, 80);
      onRecordToolRun(activeTool.id, preview, res.ok ? 'ok' : 'error', elapsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Execution error.';
      setOutput({ ok: false, error: msg });
      onRecordToolRun(activeTool.id, '', 'error', Math.round(performance.now() - t0));
    } finally {
      setRunning(false);
    }
  };

  const copyOutput = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(JSON.stringify(output, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Defensive Security Toolkit</h1>
          <p className="text-sm text-slate-400 mt-1">
            17 verified diagnostic modules. Network lookups are strictly restricted to public, authorized targets.
          </p>
        </div>
        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tools..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border bg-[#0b101b] text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-400"
            style={{ borderColor: 'var(--nx-border)' }}
          />
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0b101b] border overflow-x-auto" style={{ borderColor: 'var(--nx-border)' }}>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              category === cat ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-5 items-start">
        {/* Tool List */}
        <div
          className="rounded-xl border divide-y overflow-hidden max-h-[640px] overflow-y-auto"
          style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
        >
          {filteredTools.map((tool) => {
            const disabled = disabledTools.includes(tool.id);
            const active = tool.id === activeTool.id;
            return (
              <button
                key={tool.id}
                onClick={() => selectTool(tool)}
                className={`w-full text-left px-4 py-3 transition-colors border-b-0 ${
                  active ? 'bg-slate-800/70' : 'hover:bg-slate-800/35'
                }`}
                style={{ borderColor: 'var(--nx-border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-sm font-medium ${active ? 'text-white' : 'text-slate-200'}`}>
                    {tool.name}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                    {disabled ? 'Disabled' : tool.mode === 'local' ? 'Local' : 'Server'}
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5 line-clamp-1">{tool.description}</div>
              </button>
            );
          })}
          {!filteredTools.length && (
            <div className="p-6 text-center text-xs text-slate-500">No tools match your filter.</div>
          )}
        </div>

        {/* Active Tool Runner */}
        <div
          className="rounded-xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--nx-border)' }}>
            <div>
              <h2 className="text-lg font-semibold text-slate-100">{activeTool.name}</h2>
              <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                <span>{activeTool.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{activeTool.id}</span>
                <span aria-hidden="true">·</span>
                <span>{activeTool.mode === 'local' ? 'Runs locally in browser' : 'Safe server-side lookup'}</span>
              </div>
              <p className="text-sm text-slate-300 mt-2">{activeTool.description}</p>
            </div>
            <button
              type="button"
              onClick={() => onToggleTool(activeTool.id)}
              className="px-3 py-1.5 rounded-md border text-xs font-medium text-slate-200 hover:bg-slate-800/60 transition-colors whitespace-nowrap shrink-0"
              style={{ borderColor: 'var(--nx-border)' }}
            >
              {isDisabled ? 'Enable Tool' : 'Disable Tool'}
            </button>
          </div>

          <form onSubmit={handleRun} className="space-y-3">
            {activeTool.id === 'file_integrity' && (
              <div className="space-y-1.5">
                <label className="text-xs text-slate-300 block">Select File (hashed locally in browser)</label>
                <input
                  type="file"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-700 file:bg-slate-800 file:text-slate-100 hover:file:bg-slate-700"
                />
              </div>
            )}

            {activeTool.id !== 'system_info' && (
              <div className="space-y-1.5">
                <label className="text-xs text-slate-300 block">
                  {activeTool.id === 'file_integrity' ? 'Expected SHA-256 Digest (optional)' : 'Input'}
                </label>
                {activeTool.id === 'log_analyzer' || activeTool.id === 'json_analyzer' ? (
                  <textarea
                    rows={5}
                    value={primaryInput}
                    onChange={(e) => setPrimaryInput(e.target.value)}
                    placeholder={activeTool.placeholder}
                    className="w-full rounded-lg border bg-[#060a12] px-3 py-2 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                    style={{ borderColor: 'var(--nx-border)' }}
                  />
                ) : (
                  <input
                    type={activeTool.id === 'password_checker' ? 'password' : 'text'}
                    value={primaryInput}
                    onChange={(e) => setPrimaryInput(e.target.value)}
                    placeholder={activeTool.placeholder}
                    className="w-full rounded-lg border bg-[#060a12] px-3 py-2 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                    style={{ borderColor: 'var(--nx-border)' }}
                  />
                )}
              </div>
            )}

            {activeTool.secondaryLabel && (
              <div className="space-y-1.5">
                <label className="text-xs text-slate-300 block">{activeTool.secondaryLabel}</label>
                <input
                  type="text"
                  value={secondaryInput}
                  onChange={(e) => setSecondaryInput(e.target.value)}
                  placeholder={activeTool.secondaryPlaceholder}
                  className="w-full rounded-lg border bg-[#060a12] px-3 py-2 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                  style={{ borderColor: 'var(--nx-border)' }}
                />
              </div>
            )}

            {activeTool.id === 'port_checker' && (
              <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={authorizedConfirm}
                  onChange={(e) => setAuthorizedConfirm(e.target.checked)}
                  className="accent-cyan-400"
                />
                I confirm I am explicitly authorized to check TCP reachability on this target.
              </label>
            )}

            <button
              type="submit"
              disabled={running || isDisabled}
              className="px-4 py-2 rounded-md text-xs font-semibold text-slate-950 flex items-center gap-2 disabled:opacity-40 whitespace-nowrap"
              style={{ backgroundColor: 'var(--nx-accent)' }}
            >
              <Play className="w-3.5 h-3.5" />
              {running ? 'Running...' : 'Run Tool'}
            </button>
          </form>

          {output && (
            <div className="rounded-lg border bg-[#060a12] overflow-hidden" style={{ borderColor: 'var(--nx-border)' }}>
              <div className="flex items-center justify-between px-3.5 py-2 border-b text-xs" style={{ borderColor: 'var(--nx-border)' }}>
                <span className={`font-mono font-medium ${output.ok === false ? 'text-red-400' : 'text-emerald-400'}`}>
                  {output.ok === false ? 'Error' : 'Result'}
                </span>
                <button
                  type="button"
                  onClick={copyOutput}
                  className="flex items-center gap-1.5 text-slate-400 hover:text-slate-100 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
              <pre className="p-3.5 text-xs font-mono text-slate-200 overflow-x-auto max-h-[360px] overflow-y-auto tabular-nums">
                {JSON.stringify(output, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
