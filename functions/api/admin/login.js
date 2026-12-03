import { json, cleanText, securityHeaders, currentSession } from '../../_shared/security.js';

async function sha256Hex(input) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ env, request }) {
  const headers = {};
  securityHeaders(new Response(null, { headers }));
  const adminRaw = await env.SHADES_ADMIN.get('admin');
  if (!adminRaw) return json({ error: 'Admin setup has not been completed.' }, 409, headers);

  const input = await readJson(request);
  const email = cleanText(input.email, 180).toLowerCase();
  const password = typeof input.password === 'string' ? input.password : '';
  const adminRecord = JSON.parse(adminRaw);

  const expectedHash = await sha256Hex(password + adminRecord.salt);
  const valid = email === adminRecord.email && expectedHash === adminRecord.passwordHash;

  if (!valid) return json({ error: 'Email or password is incorrect.' }, 401, headers);

  const token = crypto.randomUUID().replace(/-/g, '');
  const csrfToken = crypto.randomUUID().replace(/-/g, '').slice(0, 48);
  const key = await sha256Hex(token);
  const session = { email, csrfToken, expiresAt: Date.now() + 12 * 60 * 60 * 1000 };
  await env.SHADES_ADMIN.put(`session:${key}`, JSON.stringify(session), { expirationTtl: 12 * 60 * 60 });

  const isSecure = String(request.headers.get('x-forwarded-proto') || '').split(',')[0].trim() === 'https';
  const secure = isSecure ? '; Secure' : '';
  headers['Set-Cookie'] = `shades360_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Strict; Max-Age=43200${secure}`;

  return json({ ok: true, email, csrfToken }, 200, headers);
}

async function readJson(request, maxBytes = 12 * 1024) {
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > maxBytes) {
    throw Object.assign(new Error('Request is too large.'), { status: 413 });
  }
  try { return JSON.parse(body || '{}'); } catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
}
