import {
  DEFAULT_REMOTE_TOOLS,
  INFERWAY_API_URL,
  type ToolTraceStep,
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
} from './localTools';

export function formatApiErrorWithFix(status: number, rawMessage: string): string {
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

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  return (
    Boolean(w.Capacitor?.isNativePlatform?.()) ||
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'file:'
  );
}

function looksLikeHtml(contentType: string, bodyText: string): boolean {
  const ct = contentType.toLowerCase();
  const sample = bodyText.trimStart().slice(0, 64).toLowerCase();
  return ct.includes('text/html') || sample.startsWith('<!doctype') || sample.startsWith('<html');
}

function extractChatText(data: Record<string, unknown>): string {
  const choices = data?.choices as Array<Record<string, unknown>> | undefined;
  const msg = choices?.[0]?.message as Record<string, unknown> | undefined;
  const candidates = [msg?.content, choices?.[0]?.text, data?.content, data?.output, data?.response];
  for (const c of candidates) {
    if (typeof c === 'string' && c.length > 0) return c;
  }
  return JSON.stringify(data, null, 2);
}

function parseSseBufferToText(raw: string): string {
  let out = '';
  for (const rawLine of raw.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const dataStr = line.startsWith('data:') ? line.slice(5).trim() : line;
    if (!dataStr || dataStr === '[DONE]') continue;
    try {
      const parsed = JSON.parse(dataStr);
      const chunk =
        parsed?.choices?.[0]?.delta?.content ??
        parsed?.choices?.[0]?.message?.content ??
        parsed?.delta ??
        parsed?.content ??
        parsed?.text ??
        '';
      if (typeof chunk === 'string' && chunk) out += chunk;
    } catch {
      // ignore non-JSON SSE comments/heartbeats
    }
  }
  return out;
}

export async function fetchServerJson(
  url: string,
  init: RequestInit | undefined,
  toolLabel: string
): Promise<Record<string, unknown>> {
  if (isCapacitorNative()) {
    throw new Error(
      `"${toolLabel}" requires the web backend server and is unavailable in offline APK mode. Run it via the hosted web app or Termux Python CLI (\`python3 nexus.py --tool ${toolLabel}\`).`
    );
  }
  const resp = await fetch(url, init);
  const ct = resp.headers.get('content-type') || '';
  const text = await resp.text();
  if (looksLikeHtml(ct, text) || resp.status === 404 || resp.status === 405) {
    throw new Error(
      `"${toolLabel}" server endpoint is unavailable on this host. Run it via the hosted web app or Termux Python CLI (\`python3 nexus.py --tool ${toolLabel}\`).`
    );
  }
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(text.slice(0, 220) || `HTTP ${resp.status} returned invalid JSON.`);
  }
}

export async function runUnifiedTool(
  toolName: string,
  args: Record<string, unknown>
): Promise<{ result: Record<string, unknown>; trace: ToolTraceStep }> {
  const started = performance.now();
  const isServer = ['dns_lookup', 'whois_lookup', 'ssl_checker', 'http_headers', 'port_checker', 'network_diagnostics', 'system_info'].includes(toolName);
  let result: Record<string, unknown>;

  try {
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
        result = await fetchServerJson(
          endpointMap[toolName],
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(args),
          },
          toolName
        );
        break;
      }
      case 'system_info': {
        try {
          result = await fetchServerJson('/api/system/info', undefined, 'system_info');
        } catch {
          result = {
            ok: true,
            mode: isCapacitorNative() ? 'android-apk' : 'standalone-client',
            user_agent: navigator.userAgent.slice(0, 120),
            online: navigator.onLine,
            platform: navigator.platform || 'mobile',
            cpu_cores: navigator.hardwareConcurrency || 1,
          };
        }
        break;
      }
      default:
        result = { ok: false, error: `Unknown tool "${toolName}".` };
    }
  } catch (err) {
    result = { ok: false, error: err instanceof Error ? err.message : 'Tool execution error.' };
  }

  const durationMs = Math.round(performance.now() - started);
  const safeArgs = toolName === 'password_checker' ? '{"password":"[redacted]"}' : redactSecrets(JSON.stringify(args)).slice(0, 120);
  const trace: ToolTraceStep = {
    id: Math.random().toString(36).slice(2, 10),
    toolName,
    mode: isServer ? 'server' : 'local',
    argsPreview: safeArgs,
    status: result.ok === false ? 'error' : 'ok',
    durationMs,
    outputJson: JSON.stringify(result, null, 2),
    timestamp: new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  };

  return { result, trace };
}

/**
 * Detect natural-language defensive cybersecurity tool intents in Chat Mode
 * (so Chat Mode executes tools like Claude even without a separate button click).
 */
export function detectToolIntent(text: string): { tool: string; args: Record<string, unknown> } | null {
  const raw = text.trim();
  const low = raw.toLowerCase();

  // Direct JWT token detection
  const jwtMatch = raw.match(/\b(eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*)\b/);
  if (jwtMatch && (low.includes('jwt') || low.includes('decode') || raw.split(/\s+/).length <= 3)) {
    return { tool: 'jwt_decoder', args: { token: jwtMatch[1] } };
  }

  // Hash intent
  const hashMatch = /^(?:hash|sha256|sha512|sha1|digest)\s+(.+)$/i.exec(raw);
  if (hashMatch) {
    const algo = low.startsWith('sha512') ? 'sha512' : low.startsWith('sha1') ? 'sha1' : 'sha256';
    return { tool: 'hash_generator', args: { text: hashMatch[1].trim(), algorithm: algo } };
  }

  // Base64 encode/decode intent
  const b64Enc = /^(?:base64\s+encode|b64\s+encode|encode\s+base64)\s+(.+)$/i.exec(raw);
  if (b64Enc) return { tool: 'base64_codec', args: { text: b64Enc[1].trim(), mode: 'encode' } };
  const b64Dec = /^(?:base64\s+decode|b64\s+decode|decode\s+base64)\s+(.+)$/i.exec(raw);
  if (b64Dec) return { tool: 'base64_codec', args: { text: b64Dec[1].trim(), mode: 'decode' } };

  // DNS Lookup
  const dnsMatch = /^(?:dns(?:\s+lookup)?|check\s+dns)\s+([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/i.exec(raw);
  if (dnsMatch) return { tool: 'dns_lookup', args: { host: dnsMatch[1] } };

  // WHOIS Lookup
  const whoisMatch = /^(?:whois(?:\s+lookup)?)\s+([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/i.exec(raw);
  if (whoisMatch) return { tool: 'whois_lookup', args: { domain: whoisMatch[1] } };

  // SSL check
  const sslMatch = /^(?:ssl|tls|check\s+ssl|cert)\s+([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/i.exec(raw);
  if (sslMatch) return { tool: 'ssl_checker', args: { host: sslMatch[1], port: 443 } };

  // HTTP Headers
  const hdrMatch = /^(?:headers?|check\s+headers?|audit\s+headers?)\s+(https?:\/\/\S+|[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\S*)$/i.exec(raw);
  if (hdrMatch) return { tool: 'http_headers', args: { url: hdrMatch[1] } };

  // URL Analyzer
  const urlMatch = /^(?:analyze\s+url|check\s+url|url)\s+(https?:\/\/\S+)$/i.exec(raw);
  if (urlMatch) return { tool: 'url_analyzer', args: { url: urlMatch[1] } };

  // IP info
  const ipMatch = /^(?:ip(?:\s+info)?|check\s+ip)\s+(\d{1,3}(?:\.\d{1,3}){3}|[0-9a-fA-F:]{3,})$/i.exec(raw);
  if (ipMatch) return { tool: 'ip_info', args: { target: ipMatch[1] } };

  // Password check
  const pwMatch = /^(?:check\s+password|password(?:\s+strength)?)\s+(.+)$/i.exec(raw);
  if (pwMatch) return { tool: 'password_checker', args: { password: pwMatch[1] } };

  // Network diagnostics
  if (/^(?:diagnostics|net\s+diag|ping\s+check)$/i.test(raw)) {
    return { tool: 'network_diagnostics', args: { host: '1.1.1.1', port: 443 } };
  }

  // System info
  if (/^(?:sysinfo|system\s+info|device\s+info)$/i.test(raw)) {
    return { tool: 'system_info', args: {} };
  }

  // JSON analyzer
  if ((raw.startsWith('{') && raw.endsWith('}')) || (raw.startsWith('[') && raw.endsWith(']'))) {
    return { tool: 'json_analyzer', args: { raw_json: raw } };
  }

  // Multi-line log analyzer
  if (raw.includes('\n') && /(error|warn|info|failed|unauthorized|401|403|500)/i.test(raw)) {
    return { tool: 'log_analyzer', args: { log_text: raw } };
  }

  return null;
}

async function callInferwayDirect(
  apiKey: string,
  payload: Record<string, unknown>,
  wantsStream: boolean
): Promise<Response> {
  const key = apiKey.trim();
  return fetch(INFERWAY_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: wantsStream ? 'text/event-stream, application/json' : 'application/json',
      Authorization: `Bearer ${key}`,
      'X-API-Key': key,
    },
    body: JSON.stringify(payload),
  });
}

async function callInferwayWithFallback(
  apiKey: string,
  payload: Record<string, unknown>,
  proxyPath: string,
  wantsStream: boolean
): Promise<Response> {
  const key = apiKey.trim();
  // Inside Capacitor Android APK, local origin (https://localhost) has no Express proxy — call Inferway directly.
  if (isCapacitorNative()) {
    return callInferwayDirect(key, payload, wantsStream);
  }

  try {
    const resp = await fetch(proxyPath, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Inferway-Api-Key': key,
      },
      body: JSON.stringify(payload),
    });

    const ct = resp.headers.get('content-type') || '';
    if (resp.status === 404 || resp.status === 405 || ct.toLowerCase().includes('text/html')) {
      return callInferwayDirect(key, payload, wantsStream);
    }

    // Double-check cloned body only if status looks like static SPA 200 index.html
    if (resp.ok && !ct.toLowerCase().includes('json') && !ct.toLowerCase().includes('event-stream')) {
      const peek = await resp.clone().text();
      if (looksLikeHtml(ct, peek)) {
        return callInferwayDirect(key, payload, wantsStream);
      }
    }
    return resp;
  } catch {
    return callInferwayDirect(key, payload, wantsStream);
  }
}

export async function testInferwayConnection(
  apiKey: string,
  model: string
): Promise<{ ok: boolean; status: number; message?: string; error?: string }> {
  const key = apiKey.trim();
  if (!key) {
    return { ok: false, status: 400, error: 'Provide your Inferway API key first.' };
  }

  const testPayload = {
    model,
    messages: [{ role: 'user', content: 'Reply OK.' }],
    max_tokens: 16,
    stream: false,
    tools: DEFAULT_REMOTE_TOOLS,
  };

  let resp: Response;
  if (isCapacitorNative()) {
    resp = await callInferwayDirect(key, testPayload, false);
  } else {
    try {
      const proxyResp = await fetch('/api/inferway/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Inferway-Api-Key': key },
        body: JSON.stringify({ model }),
      });
      const ct = proxyResp.headers.get('content-type') || '';
      if (proxyResp.status === 404 || proxyResp.status === 405 || ct.toLowerCase().includes('text/html')) {
        resp = await callInferwayDirect(key, testPayload, false);
      } else {
        resp = proxyResp;
      }
    } catch {
      resp = await callInferwayDirect(key, testPayload, false);
    }
  }

  const ct = resp.headers.get('content-type') || '';
  const bodyText = await resp.text();
  if (looksLikeHtml(ct, bodyText)) {
    return {
      ok: false,
      status: resp.status,
      error: 'Received HTML page instead of API JSON. Check your network or API endpoint configuration.',
    };
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(bodyText) as Record<string, unknown>;
  } catch {
    // non-JSON plain text response
  }

  if (!resp.ok || parsed.ok === false) {
    const errObj = parsed.error as Record<string, unknown> | string | undefined;
    const msg =
      (typeof errObj === 'object' ? String(errObj?.message || '') : errObj) ||
      String(parsed.message || '') ||
      bodyText.slice(0, 260) ||
      `HTTP ${resp.status}`;
    return { ok: false, status: resp.status, error: msg };
  }

  return {
    ok: true,
    status: resp.status,
    message: typeof parsed.message === 'string' ? parsed.message : `Connected (${resp.status}) to ${model}`,
  };
}

/**
 * Call Inferway AI via backend proxy first, falling back to direct HTTPS when running inside standalone APK or static hosts.
 */
export async function streamInferwayChat(options: {
  apiKey: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
  maxTokens: number;
  stream: boolean;
  onDelta: (textSoFar: string) => void;
}): Promise<string> {
  // CapacitorHttp buffers native HTTP responses, so non-stream JSON is cleaner and more reliable inside the APK.
  const useStream = options.stream && !isCapacitorNative();
  const payload = {
    model: options.model,
    messages: options.messages,
    max_tokens: options.maxTokens,
    stream: useStream,
    tools: DEFAULT_REMOTE_TOOLS,
  };

  let resp: Response;
  try {
    resp = await callInferwayWithFallback(options.apiKey, payload, '/api/inferway/chat', useStream);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    throw new Error(`Could not reach Inferway AI (${msg}). Check internet connection and try again.\n\nFix commands:\n  /api test`);
  }

  if (!resp.ok) {
    const errText = await resp.text();
    let msg = looksLikeHtml(resp.headers.get('content-type') || '', errText)
      ? `Endpoint returned an HTML page (HTTP ${resp.status}) instead of JSON.`
      : errText;
    try {
      const parsed = JSON.parse(errText);
      msg = parsed?.error?.message || parsed?.error || parsed?.message || msg;
    } catch {
      // keep safe text
    }
    throw new Error(formatApiErrorWithFix(resp.status, String(msg)));
  }

  const contentType = resp.headers.get('content-type') || '';
  if (!useStream || !contentType.includes('text/event-stream') || !resp.body) {
    const rawText = await resp.text();
    if (looksLikeHtml(contentType, rawText)) {
      throw new Error(
        formatApiErrorWithFix(
          502,
          'Received an HTML page instead of JSON from the API endpoint. Ensure internet access is active and retry.'
        )
      );
    }

    let text = '';
    try {
      const data = JSON.parse(rawText) as Record<string, unknown>;
      text = extractChatText(data);
    } catch {
      const sseText = parseSseBufferToText(rawText);
      text = sseText || rawText.trim();
    }
    options.onDelta(text);
    return text;
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';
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
          full += chunk;
          options.onDelta(full);
        }
      } catch {
        if (!looksLikeHtml('', dataStr)) {
          full += dataStr;
          options.onDelta(full);
        }
      }
    }
  }
  return full;
}
