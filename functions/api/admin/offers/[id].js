import { json, requireSession, securityHeaders, readJson, normalizeOffer } from '../../../_shared/security.js';

export async function onRequestGet({ env, request, params }) {
  const headers = {};
  securityHeaders(new Response(null, { headers }));
  const session = await requireSession(request, env);
  if (!session) return json(session.error, session.status, headers);

  const raw = await env.SHADES_OFFERS.get('offers');
  const offers = raw ? JSON.parse(raw) : [];
  const offer = offers.find(o => o.id === params.id);
  if (!offer) return json({ error: 'Offer not found.' }, 404, headers);
  return json(offer, 200, headers);
}

export async function onRequestPut({ env, request, params }) {
  const headers = {};
  securityHeaders(new Response(null, { headers }));
  const session = await requireSession(request, env);
  if (!session) return json(session.error, session.status, headers);

  const raw = await env.SHADES_OFFERS.get('offers');
  const offers = raw ? JSON.parse(raw) : [];
  const index = offers.findIndex(offer => offer.id === params.id);
  if (index < 0) return json({ error: 'Offer not found.' }, 404, headers);

  const input = await readJson(request);
  const updated = normalizeOffer(input, offers[index]);
  offers[index] = updated;
  await env.SHADES_OFFERS.put('offers', JSON.stringify(offers));
  return json(updated, 200, headers);
}

export async function onRequestDelete({ env, request, params }) {
  const headers = {};
  securityHeaders(new Response(null, { headers }));
  const session = await requireSession(request, env);
  if (!session) return json(session.error, session.status, headers);

  const raw = await env.SHADES_OFFERS.get('offers');
  const offers = raw ? JSON.parse(raw) : [];
  const remaining = offers.filter(offer => offer.id !== params.id);
  if (remaining.length === offers.length) return json({ error: 'Offer not found.' }, 404, headers);
  await env.SHADES_OFFERS.put('offers', JSON.stringify(remaining));
  return json({ ok: true }, 200, headers);
}
