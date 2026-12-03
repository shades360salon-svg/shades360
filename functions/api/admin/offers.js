import { json, requireSession, securityHeaders, readJson, normalizeOffer } from '../../_shared/security.js';
import { todayInChennai } from '../../../_shared/date.js';

export async function onRequestGet({ env, request }) {
  const headers = {};
  securityHeaders(new Response(null, { headers }));
  const session = requireSession(request, env);
  if (!session) return json(session.error, session.status, headers);

  const raw = await env.SHADES_OFFERS.get('offers');
  const offers = raw ? JSON.parse(raw) : [];
  return json(offers, 200, headers);
}

export async function onRequestPost({ env, request }) {
  const headers = {};
  securityHeaders(new Response(null, { headers }));
  const session = requireSession(request, env);
  if (!session) return json(session.error, session.status, headers);

  const input = await readJson(request);
  const raw = await env.SHADES_OFFERS.get('offers');
  const offers = raw ? JSON.parse(raw) : [];
  const offer = normalizeOffer(input);
  offers.unshift(offer);
  await env.SHADES_OFFERS.put('offers', JSON.stringify(offers));
  return json(offer, 201, headers);
}

export async function onRequestPut() {
  return new Response(null, { status: 405 });
}

export async function onRequestDelete() {
  return new Response(null, { status: 405 });
}
