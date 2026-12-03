import { json, currentSession, securityHeaders, clearSessionCookie } from '../../_shared/security.js';

export async function onRequestPost({ env, request }) {
  const headers = {};
  securityHeaders(new Response(null, { headers }));
  const session = currentSession(request, env);
  if (!session) return json({ error: 'Please sign in again.' }, 401, headers);

  await env.SHADES_ADMIN.delete(`session:${session.key}`);

  const isSecure = String(request.headers.get('x-forwarded-proto') || '').split(',')[0].trim() === 'https';
  clearSessionCookie(new Response(null, { headers }), isSecure);

  return json({ ok: true }, 200, headers);
}
