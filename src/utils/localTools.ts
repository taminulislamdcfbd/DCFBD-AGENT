const SECRET_PATTERNS = [
  /(api[_-]?key|secret|password|passwd|token|authorization)\s*[:=]\s*['"]?[A-Za-z0-9_\-.]{8,}/gi,
  /\bsk-[A-Za-z0-9_\-]{16,}\b/g,
  /\bghp_[A-Za-z0-9]{20,}\b/g,
  /\bAIza[0-9A-Za-z_\-]{20,}\b/g,
  /\beyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\b/g,
];

export function redactSecrets(input: string): string {
  let out = input;
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, '[REDACTED_SECRET]');
  }
  return out;
}

export async function runHashGenerator(text: string, algorithm = 'sha256') {
  const algoMap: Record<string, string> = {
    sha256: 'SHA-256',
    'sha-256': 'SHA-256',
    sha384: 'SHA-384',
    'sha-384': 'SHA-384',
    sha512: 'SHA-512',
    'sha-512': 'SHA-512',
    sha1: 'SHA-1',
    'sha-1': 'SHA-1',
  };
  const key = algorithm.trim().toLowerCase();
  const webAlgo = algoMap[key];
  if (!webAlgo) {
    return { ok: false, error: `Unsupported browser algorithm "${algorithm}". Use sha256, sha384, sha512, or sha1.` };
  }
  const data = new TextEncoder().encode(text);
  const digestBuf = await crypto.subtle.digest(webAlgo, data);
  const digest = Array.from(new Uint8Array(digestBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return { ok: true, algorithm: webAlgo, length_bytes: data.byteLength, digest };
}

export async function hashFileSha256(file: File, expectedHash?: string) {
  const buf = await file.arrayBuffer();
  const digestBuf = await crypto.subtle.digest('SHA-256', buf);
  const digest = Array.from(new Uint8Array(digestBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const result: Record<string, unknown> = {
    ok: true,
    file: file.name,
    size_bytes: file.size,
    algorithm: 'SHA-256',
    digest,
  };
  if (expectedHash && expectedHash.trim()) {
    const cleanExpected = expectedHash.trim().toLowerCase();
    result.expected = cleanExpected;
    result.verified = digest === cleanExpected;
  }
  return result;
}

export function runBase64Codec(text: string, mode = 'encode') {
  const action = mode.trim().toLowerCase();
  try {
    if (action === 'encode') {
      const bytes = new TextEncoder().encode(text);
      let bin = '';
      bytes.forEach((b) => {
        bin += String.fromCharCode(b);
      });
      return { ok: true, mode: 'encode', output: btoa(bin) };
    }
    if (action === 'decode') {
      const clean = text.trim().replace(/-/g, '+').replace(/_/g, '/');
      const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
      const bin = atob(padded);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return { ok: true, mode: 'decode', output: new TextDecoder().decode(bytes) };
    }
    return { ok: false, error: 'Mode must be "encode" or "decode".' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Base64 operation failed.' };
  }
}

export function runJwtDecoder(token: string) {
  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    return { ok: false, error: 'Invalid JWT format. Expected 3 dot-separated segments.' };
  }
  const decodeSeg = (seg: string) => {
    const clean = seg.replace(/-/g, '+').replace(/_/g, '/');
    const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  };
  try {
    const header = decodeSeg(parts[0]);
    const payload = decodeSeg(parts[1]);
    const warnings: string[] = [];
    const alg = String(header?.alg || '').toLowerCase();
    if (!alg || alg === 'none') {
      warnings.push('Insecure or missing "alg" header ("none" must be rejected).');
    }
    let expiration: { iso: string; expired: boolean } | null = null;
    if (typeof payload?.exp === 'number') {
      const dt = new Date(payload.exp * 1000);
      const expired = dt.getTime() < Date.now();
      expiration = { iso: dt.toISOString(), expired };
      if (expired) warnings.push('Token has expired (exp claim is in the past).');
    } else {
      warnings.push('Token has no expiration ("exp") claim.');
    }
    return {
      ok: true,
      header,
      payload,
      signature_present: Boolean(parts[2]),
      expiration,
      security_warnings: warnings,
      note: 'Decoded locally without cryptographic signature verification.',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to decode JWT.' };
  }
}

export function runRegexTester(pattern: string, text: string) {
  try {
    const re = new RegExp(pattern, 'g');
    const matches: Array<{ match: string; index: number; groups: string[] }> = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      matches.push({ match: m[0], index: m.index, groups: m.slice(1) });
      if (m[0].length === 0) re.lastIndex++;
      if (matches.length >= 100) break;
    }
    return { ok: true, pattern, match_count: matches.length, matches };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid regex.' };
  }
}

export function runPasswordChecker(password: string) {
  if (!password) return { ok: false, error: 'Password input cannot be empty.' };
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^a-zA-Z0-9]/.test(password);
  const pool = (hasLower ? 26 : 0) + (hasUpper ? 26 : 0) + (hasDigit ? 10 : 0) + (hasSymbol ? 33 : 0);
  const entropyBits = Number((password.length * Math.log2(Math.max(pool, 1))).toFixed(1));
  const recommendations: string[] = [];
  if (password.length < 12) recommendations.push('Use at least 12 characters.');
  if (!hasLower || !hasUpper) recommendations.push('Mix uppercase and lowercase letters.');
  if (!hasDigit) recommendations.push('Include digits.');
  if (!hasSymbol) recommendations.push('Include symbols.');
  if (/(password|123456|qwerty|admin|letmein|welcome)/i.test(password)) {
    recommendations.push('Avoid common dictionary words or sequences.');
  }
  const rating =
    entropyBits >= 80 && recommendations.length === 0
      ? 'Very Strong'
      : entropyBits >= 60
      ? 'Strong'
      : entropyBits >= 40
      ? 'Moderate'
      : 'Weak';
  return {
    ok: true,
    length: password.length,
    entropy_bits: entropyBits,
    rating,
    character_classes: { lowercase: hasLower, uppercase: hasUpper, digits: hasDigit, symbols: hasSymbol },
    recommendations,
    privacy: 'Evaluated locally in browser memory. Never saved or transmitted.',
  };
}

export function runLogAnalyzer(logText: string) {
  const lines = logText.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { ok: false, error: 'No log lines provided.' };
  const levels: Record<string, number> = {};
  const ips: Record<string, number> = {};
  const statuses: Record<string, number> = {};
  const flagged: string[] = [];
  const levelRe = /\b(ERROR|ERR|CRITICAL|WARN|WARNING|INFO|DEBUG|FAILED|UNAUTHORIZED|DENIED|FORBIDDEN)\b/gi;
  const ipRe = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
  const statusRe = /\s(401|403|404|429|500|502|503)\s/g;
  for (const line of lines.slice(0, 5000)) {
    for (const m of line.match(levelRe) || []) {
      const k = m.toUpperCase();
      levels[k] = (levels[k] || 0) + 1;
    }
    for (const ip of line.match(ipRe) || []) {
      ips[ip] = (ips[ip] || 0) + 1;
    }
    let sm: RegExpExecArray | null;
    while ((sm = statusRe.exec(line)) !== null) {
      statuses[sm[1]] = (statuses[sm[1]] || 0) + 1;
    }
    statusRe.lastIndex = 0;
    if (/(failed password|unauthorized|invalid user|denied|sql injection|xss|brute)/i.test(line) && flagged.length < 15) {
      flagged.push(line.slice(0, 200));
    }
  }
  const topIps = Object.entries(ips)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([ip, count]) => ({ ip, count }));
  return {
    ok: true,
    total_lines: lines.length,
    level_counts: levels,
    http_error_statuses: statuses,
    top_ips: topIps,
    flagged_event_count: flagged.length,
    flagged_samples: flagged,
  };
}

export function runUrlAnalyzer(rawUrl: string) {
  const input = rawUrl.trim();
  if (!input) return { ok: false, error: 'URL cannot be empty.' };
  let parsed: URL;
  try {
    parsed = new URL(input.includes('://') ? input : `https://${input}`);
  } catch {
    return { ok: false, error: 'Could not parse URL.' };
  }
  const host = parsed.hostname.toLowerCase();
  const findings: string[] = [];
  if (parsed.protocol !== 'https:') findings.push('Uses unencrypted scheme (non-HTTPS).');
  if (input.includes('@')) findings.push('Contains "@" authority separator.');
  if (host.includes('xn--')) findings.push('Contains Punycode/IDN label.');
  if (host.split('.').length >= 5) findings.push('Deeply nested subdomain chain.');
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) findings.push('Uses raw IPv4 address instead of domain name.');
  if (input.length > 120) findings.push('Unusually long URL (>120 chars).');
  if (/%[0-9a-fA-F]{2}/.test(parsed.pathname)) findings.push('Contains percent-encoded characters in path.');
  const keywords = ['login', 'verify', 'account', 'update', 'secure', 'signin', 'bank', 'confirm', 'password', 'reset'].filter((k) =>
    input.toLowerCase().includes(k)
  );
  if (keywords.length) findings.push(`Sensitive keywords detected: ${keywords.join(', ')}`);
  return {
    ok: true,
    scheme: parsed.protocol.replace(':', ''),
    host,
    port: parsed.port || null,
    path: parsed.pathname || '/',
    query_param_keys: Array.from(new Set(parsed.searchParams.keys())).sort(),
    risk_indicators: findings,
    risk_level: findings.length >= 2 ? 'elevated' : findings.length === 1 ? 'low' : 'nominal',
  };
}

export function runIpInfoLocal(input: string) {
  const raw = input.trim();
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(raw);
  if (v4) {
    const octets = v4.slice(1).map(Number);
    if (octets.some((o) => o < 0 || o > 255)) {
      return { ok: false, error: 'Invalid IPv4 octet range.' };
    }
    const [a, b] = octets;
    const isLoopback = a === 127;
    const isPrivate = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
    const isLinkLocal = a === 169 && b === 254;
    const isMulticast = a >= 224 && a <= 239;
    const isDoc =
      (a === 192 && b === 0 && octets[2] === 2) ||
      (a === 198 && b === 51 && octets[2] === 100) ||
      (a === 203 && b === 0 && octets[2] === 113);
    return {
      ok: true,
      ip: raw,
      version: 'IPv4',
      is_private: isPrivate,
      is_loopback: isLoopback,
      is_link_local: isLinkLocal,
      is_multicast: isMulticast,
      is_documentation_range: isDoc,
      is_global: !isPrivate && !isLoopback && !isLinkLocal && !isMulticast && !isDoc && a !== 0,
      binary: octets.map((o) => o.toString(2).padStart(8, '0')).join('.'),
    };
  }
  if (raw.includes(':')) {
    const lower = raw.toLowerCase();
    const isLoopback = lower === '::1';
    const isPrivate = lower.startsWith('fc') || lower.startsWith('fd');
    const isLinkLocal = lower.startsWith('fe80:');
    return {
      ok: true,
      ip: raw,
      version: 'IPv6',
      is_loopback: isLoopback,
      is_private: isPrivate,
      is_link_local: isLinkLocal,
      is_global: !isLoopback && !isPrivate && !isLinkLocal,
    };
  }
  return { ok: false, error: 'Enter a valid IPv4 or IPv6 address.' };
}

export function runJsonAnalyzer(rawJson: string) {
  try {
    const parsed = JSON.parse(rawJson);
    const depth = (val: unknown, d = 1): number => {
      if (Array.isArray(val) && val.length) return Math.max(...val.map((v) => depth(v, d + 1)));
      if (val && typeof val === 'object') {
        const vals = Object.values(val as Record<string, unknown>);
        if (vals.length) return Math.max(...vals.map((v) => depth(v, d + 1)));
      }
      return d;
    };
    return {
      ok: true,
      valid: true,
      root_type: Array.isArray(parsed) ? 'array' : typeof parsed,
      item_count: Array.isArray(parsed) ? parsed.length : parsed && typeof parsed === 'object' ? Object.keys(parsed).length : 1,
      max_depth: depth(parsed),
      top_keys: parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? Object.keys(parsed).sort().slice(0, 40) : [],
      formatted: JSON.stringify(parsed, null, 2).slice(0, 8000),
    };
  } catch (err) {
    return { ok: false, valid: false, error: err instanceof Error ? err.message : 'Invalid JSON.' };
  }
}
