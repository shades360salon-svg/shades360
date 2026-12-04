import { json, currentSession, securityHeaders } from '../../_shared/security.js';

export async function onRequestGet({ env, request }) {
  const headers = {};
  securityHeaders(new Response(null, { headers }));
  const adminRaw = await env.SHADES_ADMIN.get('admin');
  const configured = !!adminRaw;
  if (!configured) return json({ configured: false }, 200, headers);
  const session = await currentSession(request, env);
  if (!session) return json({ configured: true, authenticated: false }, 200, headers);
  return json({ configured: true, authenticated: true, email: session.email, csrfToken: session.csrfToken }, 200, headers);
}

export async function onRequestHead() {
  return new Response(null, { status: 200 });
}
