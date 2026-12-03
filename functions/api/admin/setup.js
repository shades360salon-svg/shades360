import { json, cleanText, securityHeaders } from '../../_shared/security.js';

export async function onRequestPost({ env, request }) {
  const headers = {};
  securityHeaders(new Response(null, { headers }));
  const adminRaw = await env.SHADES_ADMIN.get('admin');
  const setupRaw = await env.SHADES_SETUP.get('token');
  if (adminRaw || !setupRaw) return json({ error: 'Admin setup is already complete. Sign in instead.' }, 409, headers);

  const input = await readJson(request);
  const suppliedToken = cleanText(input.setupToken, 120);
  const email = cleanText(input.email, 180).toLowerCase();
  const password = typeof input.password === 'string' ? input.password : '';

  if (suppliedToken.length !== setupRaw.length || suppliedToken !== setupRaw) {
    return json({ error: 'That setup code is not valid. Check the server terminal.' }, 403, headers);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Enter a valid admin email.' }, 400, headers);
  if (password.length < 12 || password.length > 200) return json({ error: 'Use a password between 12 and 200 characters.' }, 400, headers);

  const salt = crypto.randomUUID().replace(/-/g, '').slice(0, 32);
  const passwordHash = await sha256Hex(password + salt);
  const adminRecord = { email, salt, passwordHash, createdAt: new Date().toISOString() };
  await env.SHADES_ADMIN.put('admin', JSON.stringify(adminRecord));
  await env.SHADES_SETUP.delete('token');
  return json({ ok: true }, 201, headers);
}

async function readJson(request, maxBytes = 12 * 1024) {
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > maxBytes) {
    throw Object.assign(new Error('Request is too large.'), { status: 413 });
  }
  try { return JSON.parse(body || '{}'); } catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
}

async function sha256Hex(input) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
