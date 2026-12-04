export function securityHeaders(res) {
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.headers.set('Content-Security-Policy', "default-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
}

export function json(data, status = 200, extraHeaders = {}) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  };
  return new Response(JSON.stringify(data), { status, headers });
}

export function cookieValue(cookieHeader, name) {
  const cookies = (cookieHeader || '').split(';');
  for (const cookie of cookies) {
    const [key, ...rest] = cookie.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

export async function currentSession(request, env) {
  const token = cookieValue(request.headers.get('cookie'), 'shades360_session');
  if (!token) return null;
  const key = await sha256Hex(token);
  const raw = await env.SHADES_ADMIN.get(`session:${key}`);
  if (!raw) return null;
  const session = JSON.parse(raw);
  if (session.expiresAt <= Date.now()) {
    await env.SHADES_ADMIN.delete(`session:${key}`);
    return null;
  }
  return { ...session, key };
}

export async function requireSession(request, env) {
  const session = await currentSession(request, env);
  if (!session) return { error: 'Please sign in again.', status: 401 };
  const csrf = request.headers.get('x-csrf-token');
  if (typeof csrf !== 'string' || csrf.length !== session.csrfToken.length ||
    !timingSafeEqual(csrf, session.csrfToken)) {
    return { error: 'Your session expired. Refresh and try again.', status: 403 };
  }
  return session;
}

export function setSessionCookie(response, token, maxAge, isSecure) {
  const secure = isSecure ? '; Secure' : '';
  response.headers.set('Set-Cookie', `shades360_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${maxAge}${secure}`);
}

export function clearSessionCookie(response, isSecure) {
  const secure = isSecure ? '; Secure' : '';
  response.headers.set('Set-Cookie', `shades360_session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secure}`);
}

async function sha256Hex(input) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

export function isSecureRequest(request) {
  return String(request.headers.get('x-forwarded-proto') || '').split(',')[0].trim() === 'https';
}

export async function readJson(request, maxBytes = 48 * 1024) {
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > maxBytes) {
    throw Object.assign(new Error('Request is too large.'), { status: 413 });
  }
  try { return JSON.parse(body || '{}'); } catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
}

export function cleanText(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function safeLocalOrHttpsUrl(value, fallback = '') {
  const url = cleanText(value, 500);
  if (!url) return fallback;
  if (url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') return parsed.href;
  } catch {}
  return null;
}

export function normalizeOffer(input, existing = {}) {
  const title = cleanText(input.title, 90);
  const description = cleanText(input.description, 320);
  const imageUrl = safeLocalOrHttpsUrl(input.imageUrl, '');
  const ctaUrl = safeLocalOrHttpsUrl(input.ctaUrl, '/contact.html');
  const secondaryCtaUrl = safeLocalOrHttpsUrl(input.secondaryCtaUrl, '');
  const startsOn = cleanText(input.startsOn, 10);
  const endsOn = cleanText(input.endsOn, 10);
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!title || !description) throw Object.assign(new Error('Add an offer title and description.'), { status: 400 });
  if (imageUrl === null || ctaUrl === null || secondaryCtaUrl === null) throw Object.assign(new Error('Use an https:// address or a site path beginning with / for links and images.'), { status: 400 });
  if ((startsOn && !datePattern.test(startsOn)) || (endsOn && !datePattern.test(endsOn)) || (startsOn && endsOn && startsOn > endsOn)) {
    throw Object.assign(new Error('Check the offer start and end dates.'), { status: 400 });
  }
  const now = new Date().toISOString();
  return {
    id: existing.id || crypto.randomUUID(),
    title,
    eyebrow: cleanText(input.eyebrow, 36) || 'SPECIAL OFFER',
    description,
    imageUrl,
    ctaText: cleanText(input.ctaText, 32) || 'Ask us about this offer',
    ctaUrl,
    secondaryCtaText: cleanText(input.secondaryCtaText, 32),
    secondaryCtaUrl,
    voucherCode: cleanText(input.voucherCode, 24).toUpperCase().replace(/[^A-Z0-9-]/g, ''),
    startsOn,
    endsOn,
    published: input.published === true,
    createdAt: existing.createdAt || now,
    updatedAt: now
  };
}

export function todayInChennai() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function activeOffer(offer, today) {
  return offer.published === true &&
    (!offer.startsOn || offer.startsOn <= today) &&
    (!offer.endsOn || offer.endsOn >= today);
}

export const SESSION_TTL = 12 * 60 * 60 * 1000;
