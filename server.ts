import dns from 'node:dns/promises';
import express from 'express';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const REPO_ROOT = __dirname;
const ALLOWED_REPO_ROOT_FILES = new Set(['nexus.py', 'requirements.txt', 'pyproject.toml', 'LICENSE', 'README.md', '.env.example', '.gitignore']);
const ALLOWED_REPO_DIRS = new Set(['core', 'terminal', 'tools', 'database', 'scripts', 'docs', 'tests']);
const ZIP_PATH = path.resolve(__dirname, 'public', 'downloads', 'NEXUS-AI.zip');
const INFERWAY_API_URL = 'https://api.inferway.ai/v1/agent/chat';
const DEFAULT_MODEL = 'qwen/qwen4-35b-a3b-uncensored';
const DEFAULT_REMOTE_TOOLS = [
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

const HOSTNAME_RE = /^[a-zA-Z0-9.-]{1,253}$/;
const RECOMMENDED_SECURITY_HEADERS: Record<string, string> = {
  'strict-transport-security': 'Enforces HTTPS via HSTS.',
  'content-security-policy': 'Mitigates XSS and script injection attacks.',
  'x-content-type-options': 'Prevents MIME-type sniffing.',
  'x-frame-options': 'Protects against clickjacking.',
  'referrer-policy': 'Controls Referer header exposure.',
  'permissions-policy': 'Restricts browser APIs.',
};

function isPrivateOrBlockedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    if (clean === '::1' || clean === '::' || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) {
      return true;
    }
    if (clean.startsWith('::ffff:')) {
      return isPrivateOrBlockedIp(clean.slice(7));
    }
  }
  return false;
}

function normalizeTargetHost(raw: string): string | null {
  const trimmed = String(raw || '').trim().toLowerCase();
  if (!trimmed) return null;
  let host = trimmed;
  if (host.startsWith('http://') || host.startsWith('https://')) {
    try {
      host = new URL(host).hostname;
    } catch {
      return null;
    }
  } else {
    host = host.split('/')[0].split(':')[0];
  }
  host = host.replace(/\.+$/, '');
  if (!HOSTNAME_RE.test(host) || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return null;
  }
  return host;
}

async function resolvePublicAddresses(host: string): Promise<{ ipv4: string[]; ipv6: string[]; blocked?: string }> {
  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      return { ipv4: [], ipv6: [], blocked: 'Private, loopback, or link-local addresses are blocked.' };
    }
    return {
      ipv4: net.isIPv4(host) ? [host] : [],
      ipv6: net.isIPv6(host) ? [host] : [],
    };
  }
  const [v4Res, v6Res] = await Promise.allSettled([dns.resolve4(host), dns.resolve6(host)]);
  const ipv4 = v4Res.status === 'fulfilled' ? v4Res.value : [];
  const ipv6 = v6Res.status === 'fulfilled' ? v6Res.value : [];
  const all = [...ipv4, ...ipv6];
  if (all.some(isPrivateOrBlockedIp)) {
    return { ipv4: [], ipv6: [], blocked: 'Resolved address falls inside a private or restricted network range.' };
  }
  return { ipv4, ipv6 };
}

function isAllowedRepoRelPath(rel: string): boolean {
  const clean = rel.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean || clean.includes('..')) return false;
  const parts = clean.split('/');
  if (parts.length === 1) return ALLOWED_REPO_ROOT_FILES.has(parts[0]);
  return ALLOWED_REPO_DIRS.has(parts[0]) && !clean.includes('__pycache__') && !clean.endsWith('.pyc') && !clean.endsWith('.db');
}

function collectRepoFiles(base: string) {
  const acc: Array<{ path: string; size: number; category: string }> = [];
  for (const rootFile of Array.from(ALLOWED_REPO_ROOT_FILES).sort()) {
    const full = path.join(base, rootFile);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      acc.push({ path: rootFile, size: fs.statSync(full).size, category: 'root' });
    }
  }
  const walk = (dir: string, top: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name === '__pycache__' || entry.name.endsWith('.pyc') || entry.name.endsWith('.db')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, top);
      } else {
        const rel = path.relative(base, full).split(path.sep).join('/');
        acc.push({ path: rel, size: fs.statSync(full).size, category: top });
      }
    }
  };
  for (const dirName of Array.from(ALLOWED_REPO_DIRS).sort()) {
    walk(path.join(base, dirName), dirName);
  }
  return acc;
}

function queryWhoisServer(server: string, query: string, timeoutMs = 6000): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: server, port: 43 });
    let data = '';
    socket.setTimeout(timeoutMs);
    socket.on('connect', () => {
      socket.write(`${query}\r\n`);
    });
    socket.on('data', (chunk) => {
      data += chunk.toString('utf8');
      if (data.length > 65536) {
        socket.destroy();
        resolve(data.slice(0, 65536));
      }
    });
    socket.on('end', () => resolve(data));
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error('WHOIS connection timed out.'));
    });
    socket.on('error', reject);
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // System information (safe non-secret metadata)
  app.get('/api/system/info', (_req, res) => {
    res.json({
      ok: true,
      os: `${os.type()} ${os.release()}`,
      platform: os.platform(),
      arch: os.arch(),
      node_version: process.version,
      cpu_count: os.cpus().length,
      uptime_seconds: Math.round(os.uptime()),
      api_provider: 'Inferway AI (api.inferway.ai)',
      default_model: DEFAULT_MODEL,
      tools_count: 17,
      remote_tools: DEFAULT_REMOTE_TOOLS,
    });
  });

  // Repository explorer (strictly allowlisted Python CLI files in root)
  app.get('/api/repo/files', (_req, res) => {
    const files = collectRepoFiles(REPO_ROOT);
    const zipExists = fs.existsSync(ZIP_PATH);
    const zipSize = zipExists ? fs.statSync(ZIP_PATH).size : 0;
    res.json({ ok: true, count: files.length, zip_available: zipExists, zip_size_bytes: zipSize, files });
  });

  app.get('/api/repo/file', (req, res) => {
    const rel = String(req.query.path || '').trim();
    if (!rel || !isAllowedRepoRelPath(rel)) {
      res.status(404).json({ ok: false, error: 'File not found in repository.' });
      return;
    }
    const resolved = path.resolve(REPO_ROOT, rel);
    if (!resolved.startsWith(REPO_ROOT + path.sep) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      res.status(404).json({ ok: false, error: 'File not found in repository.' });
      return;
    }
    const content = fs.readFileSync(resolved, 'utf8');
    res.json({ ok: true, path: path.relative(REPO_ROOT, resolved).split(path.sep).join('/'), size: Buffer.byteLength(content, 'utf8'), content });
  });

  app.get('/api/repo/download', (_req, res) => {
    if (!fs.existsSync(ZIP_PATH)) {
      res.status(404).json({ ok: false, error: 'ZIP archive is not available yet.' });
      return;
    }
    res.download(ZIP_PATH, 'NEXUS-AI.zip');
  });

  // Inferway AI connection test (user key passed via header, never persisted or logged)
  app.post('/api/inferway/test', async (req, res) => {
    const apiKey = String(req.header('x-inferway-api-key') || '').trim();
    const model = String(req.body?.model || DEFAULT_MODEL).trim();
    if (!apiKey) {
      res.status(400).json({ ok: false, error: 'Provide your Inferway API key first.' });
      return;
    }
    try {
      const upstream = await fetch(INFERWAY_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'X-API-Key': apiKey,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: 'Reply OK.' }],
          max_tokens: 16,
          stream: false,
          tools: DEFAULT_REMOTE_TOOLS,
        }),
        signal: AbortSignal.timeout(18000),
      });
      const text = await upstream.text();
      if (!upstream.ok) {
        res.status(upstream.status).json({
          ok: false,
          status: upstream.status,
          error: `Inferway returned HTTP ${upstream.status}: ${text.slice(0, 260)}`,
        });
        return;
      }
      res.json({ ok: true, status: upstream.status, model, message: `Connected (${upstream.status}) to ${model}` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed.';
      res.status(502).json({ ok: false, error: `Could not reach Inferway AI: ${msg}` });
    }
  });

  // Inferway AI streaming proxy (forwards SSE directly, never stores API key)
  app.post('/api/inferway/chat', async (req, res) => {
    const apiKey = String(req.header('x-inferway-api-key') || '').trim();
    if (!apiKey) {
      res.status(400).json({ ok: false, error: 'Inferway API key required. Configure it with /key set or the API Key panel.' });
      return;
    }
    const model = String(req.body?.model || DEFAULT_MODEL).trim();
    const maxTokens = Math.min(Math.max(Number(req.body?.max_tokens || 2133), 64), 8192);
    const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-40) : [];
    const tools = Array.isArray(req.body?.tools) ? req.body.tools : DEFAULT_REMOTE_TOOLS;
    const stream = req.body?.stream !== false;

    try {
      const upstream = await fetch(INFERWAY_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: stream ? 'text/event-stream, application/json' : 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'X-API-Key': apiKey,
        },
        body: JSON.stringify({ model, messages, max_tokens: maxTokens, stream, tools }),
        signal: AbortSignal.timeout(60000),
      });

      if (!upstream.ok) {
        const errBody = await upstream.text();
        res.status(upstream.status).json({
          ok: false,
          error: `Inferway API HTTP ${upstream.status}: ${errBody.slice(0, 320)}`,
        });
        return;
      }

      const contentType = upstream.headers.get('content-type') || '';
      if (!stream || !contentType.includes('text/event-stream') || !upstream.body) {
        const body = await upstream.text();
        res.setHeader('Content-Type', 'application/json');
        res.send(body);
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        res.write(decoder.decode(value, { stream: true }));
      }
      res.end();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Streaming failed.';
      if (!res.headersSent) {
        res.status(502).json({ ok: false, error: `Inferway streaming error: ${msg}` });
      } else {
        res.end();
      }
    }
  });

  // --- Defensive Cybersecurity Network Tool Routes (SSRF-protected) ---

  app.post('/api/tools/dns', async (req, res) => {
    const host = normalizeTargetHost(req.body?.host);
    if (!host) {
      res.status(400).json({ ok: false, error: 'Enter a valid public hostname or IP address.' });
      return;
    }
    try {
      const resolved = await resolvePublicAddresses(host);
      if (resolved.blocked) {
        res.status(403).json({ ok: false, error: resolved.blocked });
        return;
      }
      const [mxRes, txtRes, nsRes] = await Promise.allSettled([
        dns.resolveMx(host),
        dns.resolveTxt(host),
        dns.resolveNs(host),
      ]);
      res.json({
        ok: true,
        host,
        ipv4: resolved.ipv4,
        ipv6: resolved.ipv6,
        mx: mxRes.status === 'fulfilled' ? mxRes.value.map((m) => `${m.exchange} (prio ${m.priority})`) : [],
        ns: nsRes.status === 'fulfilled' ? nsRes.value : [],
        txt: txtRes.status === 'fulfilled' ? txtRes.value.map((r) => r.join('')).slice(0, 8) : [],
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'DNS lookup failed.' });
    }
  });

  app.post('/api/tools/whois', async (req, res) => {
    const host = normalizeTargetHost(req.body?.domain || req.body?.host);
    if (!host) {
      res.status(400).json({ ok: false, error: 'Enter a valid public domain name.' });
      return;
    }
    try {
      const iana = await queryWhoisServer('whois.iana.org', host);
      const referMatch = iana.match(/^refer:\s*(.+)$/im);
      const server = referMatch ? referMatch[1].trim() : 'whois.iana.org';
      let raw = iana;
      if (referMatch && HOSTNAME_RE.test(server)) {
        try {
          raw = await queryWhoisServer(server, host);
        } catch {
          raw = iana;
        }
      }
      const fields: Record<string, string> = {};
      const wanted = ['registrar', 'creation date', 'registry expiry date', 'updated date', 'name server', 'domain status'];
      for (const line of raw.split(/\r?\n/)) {
        const idx = line.indexOf(':');
        if (idx === -1) continue;
        const k = line.slice(0, idx).trim().toLowerCase();
        const v = line.slice(idx + 1).trim();
        if (wanted.includes(k) && v) {
          fields[k] = fields[k] ? `${fields[k]}, ${v}` : v;
        }
      }
      res.json({ ok: true, domain: host, server, fields, excerpt: raw.slice(0, 1600) });
    } catch (err) {
      res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'WHOIS query failed.' });
    }
  });

  app.post('/api/tools/ssl', async (req, res) => {
    const host = normalizeTargetHost(req.body?.host);
    const port = Math.min(Math.max(Number(req.body?.port || 443), 1), 65535);
    if (!host) {
      res.status(400).json({ ok: false, error: 'Enter a valid public hostname.' });
      return;
    }
    const resolved = await resolvePublicAddresses(host);
    if (resolved.blocked || (!resolved.ipv4.length && !resolved.ipv6.length)) {
      res.status(resolved.blocked ? 403 : 400).json({ ok: false, error: resolved.blocked || 'Could not resolve hostname.' });
      return;
    }
    const targetIp = resolved.ipv4[0] || resolved.ipv6[0];
    try {
      const result = await new Promise<Record<string, unknown>>((resolve, reject) => {
        const socket = tls.connect({ host: targetIp, port, servername: host, rejectUnauthorized: false }, () => {
          const cert = socket.getPeerCertificate();
          const protocol = socket.getProtocol();
          const cipher = socket.getCipher();
          const validTo = cert.valid_to ? new Date(cert.valid_to) : null;
          const daysRemaining = validTo ? Math.floor((validTo.getTime() - Date.now()) / 86400000) : null;
          socket.end();
          resolve({
            ok: true,
            host,
            port,
            authorized: socket.authorized,
            protocol,
            cipher: cipher?.name || null,
            subject_cn: cert.subject?.CN || null,
            issuer_cn: cert.issuer?.CN || null,
            issuer_org: cert.issuer?.O || null,
            valid_from: cert.valid_from || null,
            valid_to: cert.valid_to || null,
            days_remaining: daysRemaining,
            san: cert.subjectaltname || null,
          });
        });
        socket.setTimeout(7000, () => {
          socket.destroy();
          reject(new Error('TLS handshake timed out.'));
        });
        socket.on('error', reject);
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'TLS inspection failed.' });
    }
  });

  app.post('/api/tools/headers', async (req, res) => {
    const rawUrl = String(req.body?.url || '').trim();
    const withScheme = rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : `https://${rawUrl}`;
    let parsed: URL;
    try {
      parsed = new URL(withScheme);
    } catch {
      res.status(400).json({ ok: false, error: 'Invalid URL.' });
      return;
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      res.status(400).json({ ok: false, error: 'Only http and https URLs are allowed.' });
      return;
    }
    const host = normalizeTargetHost(parsed.hostname);
    if (!host) {
      res.status(403).json({ ok: false, error: 'Private or invalid hostnames are not permitted.' });
      return;
    }
    const resolved = await resolvePublicAddresses(host);
    if (resolved.blocked) {
      res.status(403).json({ ok: false, error: resolved.blocked });
      return;
    }
    try {
      const resp = await fetch(parsed.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      const headersObj: Record<string, string> = {};
      resp.headers.forEach((v, k) => {
        headersObj[k.toLowerCase()] = v;
      });
      const present: Record<string, string> = {};
      const missing: Array<{ header: string; purpose: string }> = [];
      for (const [hdr, purpose] of Object.entries(RECOMMENDED_SECURITY_HEADERS)) {
        if (headersObj[hdr]) {
          present[hdr] = headersObj[hdr];
        } else {
          missing.push({ header: hdr, purpose });
        }
      }
      const score = Math.round((Object.keys(present).length / Object.keys(RECOMMENDED_SECURITY_HEADERS).length) * 100);
      res.json({
        ok: true,
        url: parsed.toString(),
        status_code: resp.status,
        security_score: `${score}%`,
        present_headers: present,
        missing_headers: missing,
        server: headersObj['server'] || 'hidden',
        all_headers: headersObj,
      });
    } catch (err) {
      res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Header fetch failed.' });
    }
  });

  app.post('/api/tools/port-check', async (req, res) => {
    const host = normalizeTargetHost(req.body?.host);
    if (!host) {
      res.status(400).json({ ok: false, error: 'Provide a valid public hostname or IP.' });
      return;
    }
    const resolved = await resolvePublicAddresses(host);
    if (resolved.blocked || !resolved.ipv4.length) {
      res.status(resolved.blocked ? 403 : 400).json({ ok: false, error: resolved.blocked || 'Could not resolve public IPv4 address.' });
      return;
    }
    const requestedPorts: number[] = Array.isArray(req.body?.ports)
      ? req.body.ports.map((p: unknown) => Number(p)).filter((p: number) => Number.isInteger(p) && p >= 1 && p <= 65535).slice(0, 8)
      : [22, 53, 80, 443, 8080, 8443];
    const targetIp = resolved.ipv4[0];
    const checks = await Promise.all(
      requestedPorts.map(
        (port) =>
          new Promise<{ port: number; state: string; latency_ms: number | null }>((resolve) => {
            const start = Date.now();
            const sock = new net.Socket();
            let done = false;
            const finish = (state: string) => {
              if (done) return;
              done = true;
              sock.destroy();
              resolve({ port, state, latency_ms: state === 'open' ? Date.now() - start : null });
            };
            sock.setTimeout(1500);
            sock.once('connect', () => finish('open'));
            sock.once('timeout', () => finish('filtered/timeout'));
            sock.once('error', () => finish('closed'));
            sock.connect(port, targetIp);
          })
      )
    );
    res.json({ ok: true, host, ip: targetIp, results: checks });
  });

  app.post('/api/tools/net-diag', async (req, res) => {
    const host = normalizeTargetHost(req.body?.host || '1.1.1.1');
    const port = Math.min(Math.max(Number(req.body?.port || 443), 1), 65535);
    if (!host) {
      res.status(400).json({ ok: false, error: 'Provide a valid public host.' });
      return;
    }
    const t0 = Date.now();
    const resolved = await resolvePublicAddresses(host);
    const dnsMs = Date.now() - t0;
    if (resolved.blocked) {
      res.status(403).json({ ok: false, error: resolved.blocked });
      return;
    }
    const ip = resolved.ipv4[0] || resolved.ipv6[0] || null;
    let tcpReachable = false;
    let tcpMs: number | null = null;
    if (ip) {
      const tcpResult = await new Promise<{ ok: boolean; ms: number | null }>((resolve) => {
        const s = Date.now();
        const sock = net.createConnection({ host: ip, port });
        sock.setTimeout(2500);
        sock.once('connect', () => {
          sock.destroy();
          resolve({ ok: true, ms: Date.now() - s });
        });
        sock.once('timeout', () => {
          sock.destroy();
          resolve({ ok: false, ms: null });
        });
        sock.once('error', () => {
          sock.destroy();
          resolve({ ok: false, ms: null });
        });
      });
      tcpReachable = tcpResult.ok;
      tcpMs = tcpResult.ms;
    }
    res.json({
      ok: true,
      target: host,
      port,
      resolved_ip: ip,
      dns_latency_ms: dnsMs,
      tcp_reachable: tcpReachable,
      tcp_latency_ms: tcpMs,
    });
  });

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXUS AI workbench server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NEXUS AI server:', err);
  process.exit(1);
});
