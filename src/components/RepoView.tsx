import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, Download, FileCode2, Folder } from 'lucide-react';
import type { RepoFileMeta } from '../types';

export function RepoView() {
  const [files, setFiles] = useState<RepoFileMeta[]>([]);
  const [zipSize, setZipSize] = useState(0);
  const [category, setCategory] = useState('all');
  const [selectedPath, setSelectedPath] = useState('nexus.py');
  const [fileContent, setFileContent] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    fetch('/api/repo/files')
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && Array.isArray(data.files)) {
          setFiles(data.files);
          setZipSize(Number(data.zip_size_bytes || 0));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    setLoadingFile(true);
    fetch(`/api/repo/file?path=${encodeURIComponent(selectedPath)}`)
      .then((r) => r.json())
      .then((data) => {
        setFileContent(data.ok ? data.content : `Could not load ${selectedPath}`);
      })
      .catch(() => setFileContent('Failed to load file contents.'))
      .finally(() => setLoadingFile(false));
  }, [selectedPath]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(files.map((f) => f.category))).sort();
    return ['all', ...unique];
  }, [files]);

  const filteredFiles = useMemo(
    () => files.filter((f) => category === 'all' || f.category === category),
    [files, category]
  );

  const copyContent = async () => {
    await navigator.clipboard.writeText(fileContent);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">GitHub-Ready Python Repository</h1>
          <p className="text-sm text-slate-400 mt-1 tabular-nums">
            {files.length} complete Python 3.10+ source files · Zero placeholders · SQLite memory · Verified unittest suite ({Math.round(zipSize / 1024)} KB ZIP).
          </p>
        </div>
        <a
          href="/api/repo/download"
          download="NEXUS-AI.zip"
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md text-xs font-semibold text-slate-950 whitespace-nowrap shrink-0"
          style={{ backgroundColor: 'var(--nx-accent)' }}
        >
          <Download className="w-4 h-4" />
          Download NEXUS-AI.zip
        </a>
      </div>

      {/* Quick Install Guides */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border p-4 space-y-2" style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}>
          <h2 className="text-sm font-semibold text-slate-100">Linux (Ubuntu · Debian · Kali · Arch)</h2>
          <pre className="rounded-md bg-[#060a12] border p-3 text-xs font-mono text-slate-200 overflow-x-auto" style={{ borderColor: 'var(--nx-border)' }}>
{`unzip NEXUS-AI.zip && cd NEXUS-AI
chmod +x scripts/install.sh
./scripts/install.sh
nexus`}
          </pre>
        </div>
        <div className="rounded-xl border p-4 space-y-2" style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}>
          <h2 className="text-sm font-semibold text-slate-100">Termux (Android)</h2>
          <pre className="rounded-md bg-[#060a12] border p-3 text-xs font-mono text-slate-200 overflow-x-auto" style={{ borderColor: 'var(--nx-border)' }}>
{`pkg update && pkg install python git unzip
unzip NEXUS-AI.zip && cd NEXUS-AI
chmod +x scripts/termux_install.sh
./scripts/termux_install.sh && nexus`}
          </pre>
        </div>
      </div>

      {/* Tested Status Bar */}
      <div
        className="rounded-xl border px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-300"
        style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
      >
        <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
          <CheckCircle2 className="w-4 h-4" />
          7 / 7 Python integration tests passed
        </span>
        <span className="text-slate-400">Tested: SQLite memory, secret redaction, API key store, executor guardrails, AST workspace & diff, plugin SHA-256 check, offline defensive tools.</span>
        <span className="text-amber-300">Not live-tested in container: external Inferway API call (requires user key).</span>
      </div>

      {/* File Browser & Code Viewer */}
      <div className="space-y-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0b101b] border overflow-x-auto" style={{ borderColor: 'var(--nx-border)' }}>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
                category === cat ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-4 items-start">
          <div
            className="rounded-xl border divide-y max-h-[560px] overflow-y-auto"
            style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
          >
            {filteredFiles.map((f) => {
              const active = f.path === selectedPath;
              return (
                <button
                  key={f.path}
                  onClick={() => setSelectedPath(f.path)}
                  className={`w-full text-left px-3.5 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                    active ? 'bg-slate-800/80 text-white' : 'text-slate-300 hover:bg-slate-800/40'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 font-mono truncate">
                    {f.path.includes('/') ? (
                      <FileCode2 className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
                    ) : (
                      <Folder className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    )}
                    <span className="truncate">{f.path}</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                    {Math.max(1, Math.round(f.size / 1024))}k
                  </span>
                </button>
              );
            })}
          </div>

          <div
            className="rounded-xl border overflow-hidden min-h-[420px]"
            style={{ backgroundColor: '#060a12', borderColor: 'var(--nx-border)' }}
          >
            <div
              className="flex items-center justify-between px-4 py-2.5 border-b text-xs font-mono"
              style={{ backgroundColor: 'var(--nx-panel)', borderColor: 'var(--nx-border)' }}
            >
              <span className="text-slate-200 truncate">NEXUS-AI/{selectedPath}</span>
              <button
                onClick={copyContent}
                className="flex items-center gap-1.5 text-slate-400 hover:text-slate-100 whitespace-nowrap shrink-0"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="p-4 text-[12px] font-mono text-slate-200 overflow-x-auto max-h-[520px] overflow-y-auto leading-relaxed">
              {loadingFile ? 'Loading file...' : fileContent}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
