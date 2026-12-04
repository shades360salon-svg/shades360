import { json, currentSession, securityHeaders } from '../../_shared/security.js';

export async function onRequestPost({ env, request }) {
  const headers = {};
  securityHeaders(new Response(null, { headers }));
  const session = await currentSession(request, env);
  if (!session) return json({ error: 'Please sign in again.' }, 401, headers);

  await env.SHADES_ADMIN.delete(`session:${session.key}`);

  const isSecure = String(request.headers.get('x-forwarded-proto') || '').split(',')[0].trim() === 'https';
  const secure = isSecure ? '; Secure' : '';
  headers['Set-Cookie'] = `shades360_session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secure}`;

  return json({ ok: true }, 200, headers);
}
