import { todayInChennai, activeOffer } from '../_shared/security.js';

export async function onRequestGet({ env }) {
  const raw = await env.SHADES_OFFERS.get('offers');
  const offers = raw ? JSON.parse(raw) : [];
  const today = todayInChennai();
  const filtered = offers
    .filter(offer => activeOffer(offer, today))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 12);
  return Response.json(filtered, {
    headers: { 'Cache-Control': 'no-store' }
  });
}

export async function onRequestPost({ env, request }) {
  return Response.json({ error: 'Method not allowed.' }, { status: 405 });
}

export async function onRequestPut({ env, request }) {
  return Response.json({ error: 'Method not allowed.' }, { status: 405 });
}

export async function onRequestDelete({ env, request }) {
  return Response.json({ error: 'Method not allowed.' }, { status: 405 });
}

export async function onRequestHead({ env }) {
  const raw = await env.SHADES_OFFERS.get('offers');
  const offers = raw ? JSON.parse(raw) : [];
  const today = todayInChennai();
  const filtered = offers.filter(offer => activeOffer(offer, today));
  return new Response(null, {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Total-Count': String(filtered.length)
    }
  });
}
