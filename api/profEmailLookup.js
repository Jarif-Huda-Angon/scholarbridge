import dns from 'node:dns/promises';
import net from 'node:net';

const FETCH_TIMEOUT_MS = 6500;
const MAX_HTML_BYTES = 1_500_000;
const MAX_REDIRECTS = 2;

const GENERIC_LOCAL_PARTS = new Set([
  'info', 'admissions', 'admission', 'webmaster', 'noreply', 'no-reply', 'donotreply',
  'support', 'help', 'helpdesk', 'press', 'privacy', 'admin', 'administrator', 'contact',
  'office', 'chair', 'dept', 'department', 'dean', 'security', 'copyright', 'accessibility',
  'media', 'news', 'events', 'communications', 'comm', 'hr', 'careers', 'jobs', 'grad',
  'graduate', 'undergrad', 'feedback', 'general', 'hello', 'team', 'mail', 'email',
  'registrar', 'library', 'it', 'its', 'tech', 'sales', 'billing', 'legal', 'dmca',
  'abuse', 'postmaster', 'hostmaster', 'root', 'service', 'services', 'enquiries', 'inquiries',
  'inquiry', 'apply', 'recruitment', 'scholarships', 'fellowships', 'international',
]);

function isPrivateOrReservedIp(ip) {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

function isLikelyAcademicHost(hostname, expectedDomain = '') {
  const host = String(hostname || '').toLowerCase().trim();
  if (!host || !host.includes('.')) return false;
  const cleanExpected = String(expectedDomain || '').toLowerCase().replace(/^www\./, '').trim();
  if (cleanExpected && (host === cleanExpected || host.endsWith(`.${cleanExpected}`))) {
    return true;
  }
  if (
    host.endsWith('.edu') ||
    /\.edu\.[a-z]{2,3}$/.test(host) ||
    /\.ac\.[a-z]{2,3}$/.test(host) ||
    host.endsWith('.uni-muenchen.de') ||
    host.endsWith('.de') ||
    host.endsWith('.ch') ||
    host.endsWith('.fr') ||
    host.endsWith('.nl') ||
    host.endsWith('.se') ||
    host.endsWith('.fi') ||
    host.endsWith('.no') ||
    host.endsWith('.dk') ||
    host.endsWith('.it') ||
    host.endsWith('.es') ||
    host.endsWith('.ca') ||
    host.endsWith('.org')
  ) {
    return true;
  }
  return false;
}

async function validateSafePublicHttpsUrl(rawUrl, expectedDomain = '') {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || net.isIP(hostname) !== 0) {
    return null;
  }
  if (!isLikelyAcademicHost(hostname, expectedDomain)) {
    return null;
  }

  try {
    const records = await dns.lookup(hostname, { all: true, verbatim: true });
    if (!Array.isArray(records) || records.length === 0) return null;
    if (records.some((r) => isPrivateOrReservedIp(r.address))) return null;
  } catch {
    return null;
  }

  return parsed.toString();
}

async function fetchSafeHtml(initialUrl, expectedDomain = '') {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const safeUrl = await validateSafePublicHttpsUrl(currentUrl, expectedDomain);
    if (!safeUrl) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(safeUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ScholarBridgeDirectoryVerifier/1.0)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) return null;
        currentUrl = new URL(location, safeUrl).toString();
        continue;
      }

      if (!response.ok) return null;
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType && !contentType.includes('text/html') && !contentType.includes('text/plain') && !contentType.includes('xhtml')) {
        return null;
      }

      const buffer = await response.arrayBuffer();
      const sliced = buffer.byteLength > MAX_HTML_BYTES ? buffer.slice(0, MAX_HTML_BYTES) : buffer;
      const html = new TextDecoder('utf-8', { fatal: false }).decode(sliced);
      return { url: safeUrl, html };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function decodeHtmlEntities(str = '') {
  return String(str || '')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

function extractPageTitle(html = '') {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!m) return 'Official University Page';
  return decodeHtmlEntities(m[1]).replace(/\s+/g, ' ').trim().slice(0, 120) || 'Official University Page';
}

function getNameTokens(fullName = '') {
  const cleaned = String(fullName || '')
    .replace(/\b(dr|prof|professor|mr|ms|mrs|phd|md)\.?\b/gi, ' ')
    .replace(/[^a-zA-Z\s'-]/g, ' ')
    .toLowerCase()
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const lastName = parts.length > 0 ? parts[parts.length - 1] : '';
  const firstParts = parts.slice(0, -1).filter((p) => p.length >= 1);
  return { lastName, firstParts, all: parts };
}

function rootDomainOf(hostname = '') {
  const h = String(hostname || '').toLowerCase().replace(/^www\./, '');
  const parts = h.split('.').filter(Boolean);
  if (parts.length <= 2) return h;
  const lastTwo = parts.slice(-2).join('.');
  if (/^(ac|edu|co|org|gov)\.[a-z]{2,3}$/.test(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

function isValidPersonalEmail(email = '') {
  const e = String(email || '').trim().toLowerCase();
  if (!e || e.length > 100) return false;
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e)) return false;
  if (/\.(png|jpg|jpeg|gif|svg|webp|css|js|woff|woff2|ico|pdf)$/i.test(e)) return false;
  if (e.includes('example.com') || e.includes('example.edu') || e.includes('sentry.') || e.includes('wixpress.')) return false;
  const local = e.split('@')[0];
  if (GENERIC_LOCAL_PARTS.has(local)) return false;
  if (local.startsWith('noreply') || local.startsWith('no-reply') || local.startsWith('webmaster')) return false;
  return true;
}

function extractCandidateEmailsFromHtml(html, pageUrl, nameTokens, expectedDomain) {
  const pageHost = new URL(pageUrl).hostname.toLowerCase();
  const uniRoot = expectedDomain
    ? rootDomainOf(expectedDomain)
    : rootDomainOf(pageHost);

  const candidates = new Map(); // email -> { email, score, isMailto }
  const register = (rawEmail, isMailto = false) => {
    const email = decodeHtmlEntities(String(rawEmail || ''))
      .replace(/^mailto:/i, '')
      .split('?')[0]
      .trim()
      .toLowerCase();
    if (!isValidPersonalEmail(email)) return;

    const [local, domain] = email.split('@');
    const domainMatchesUni =
      Boolean(uniRoot) && (domain === uniRoot || domain.endsWith(`.${uniRoot}`));
    const domainMatchesPage =
      domain === rootDomainOf(pageHost) || domain.endsWith(`.${rootDomainOf(pageHost)}`);

    let score = 0;
    if (isMailto) score += 6;
    if (domainMatchesUni) score += 6;
    else if (domainMatchesPage) score += 4;
    else if (domain.endsWith('.edu') || /\.ac\.[a-z]{2,3}$/.test(domain)) score += 2;
    else score -= 3;

    const { lastName, firstParts } = nameTokens;
    if (lastName && lastName.length >= 2 && local.includes(lastName)) {
      score += 8;
    }
    if (firstParts.some((fp) => fp.length >= 2 && local.includes(fp))) {
      score += 4;
    }
    if (lastName && firstParts.some((fp) => local.startsWith(fp[0]) && local.includes(lastName))) {
      score += 3;
    }
    // Slight bonus if exact email sits in the same domain and looks academic
    if (/^[a-z0-9._-]+$/.test(local) && !/\d{5,}/.test(local)) {
      score += 1;
    }

    const prev = candidates.get(email);
    if (!prev || score > prev.score || (isMailto && !prev.isMailto)) {
      candidates.set(email, { email, score, isMailto });
    }
  };

  // 1) Mailto links (strongest signal, before stripping HTML tags)
  const mailtoRegex = /href\s*=\s*["']\s*mailto:([^"'>\s]+)/gi;
  let m;
  while ((m = mailtoRegex.exec(html)) !== null) {
    register(decodeURIComponent(m[1]), true);
  }

  // 2) Visible text (strip scripts, styles, comments, tags)
  const stripped = decodeHtmlEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );

  // Confirm the professor's last name actually appears on this live page
  const pageTextLower = stripped.toLowerCase();
  const hasLastName = nameTokens.lastName && nameTokens.lastName.length >= 2 && pageTextLower.includes(nameTokens.lastName);
  if (!hasLastName) {
    return [];
  }

  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  while ((m = emailRegex.exec(stripped)) !== null) {
    register(m[0], false);
  }

  // 3) Common light obfuscations: "wckarl [at] bu [dot] edu" or "wckarl (at) bu.edu"
  const obfRegex = /([a-zA-Z0-9._%+-]+)\s*(?:\[at\]|\(at\)|\s+at\s+)\s*([a-zA-Z0-9-]+(?:\s*(?:\[dot\]|\(dot\)|\s+dot\s+|\.)\s*[a-zA-Z0-9-]+)+)/gi;
  while ((m = obfRegex.exec(stripped)) !== null) {
    const reconstructedDomain = m[2]
      .replace(/\s*(?:\[dot\]|\(dot\)|\s+dot\s+)\s*/gi, '.')
      .replace(/\s+/g, '')
      .toLowerCase();
    if (reconstructedDomain.includes('.')) {
      register(`${m[1]}@${reconstructedDomain}`, false);
    }
  }

  return Array.from(candidates.values()).sort((a, b) => b.score - a.score);
}

/**
 * Fetches candidate official university faculty URLs in parallel (SSRF-safe HTTPS only)
 * and extracts the highest-confidence real email address directly from the live HTML.
 */
export async function verifyProfEmailFromOfficialPages({
  name,
  expectedDomain = '',
  candidateUrls = [],
}) {
  const nameTokens = getNameTokens(name);
  if (!nameTokens.lastName || nameTokens.lastName.length < 2) {
    return null;
  }

  const uniqueUrls = Array.from(
    new Set(
      (Array.isArray(candidateUrls) ? candidateUrls : [])
        .map((u) => String(u || '').trim())
        .filter((u) => /^https:\/\//i.test(u))
    )
  ).slice(0, 7);

  if (uniqueUrls.length === 0) return null;

  const settled = await Promise.allSettled(
    uniqueUrls.map((url) => fetchSafeHtml(url, expectedDomain))
  );

  let best = null;
  for (const item of settled) {
    if (item.status !== 'fulfilled' || !item.value) continue;
    const { url, html } = item.value;
    const matches = extractCandidateEmailsFromHtml(html, url, nameTokens, expectedDomain);
    if (matches.length === 0) continue;

    const top = matches[0];
    // Require a reasonable confidence score (at least matching university domain or name + mailto)
    if (top.score < 6) continue;

    const pageTitle = extractPageTitle(html);
    if (!best || top.score > best.score) {
      best = {
        email: top.email,
        score: top.score,
        isMailto: top.isMailto,
        sourceUrl: url,
        sourceTitle: pageTitle,
      };
    }
  }

  return best;
}
