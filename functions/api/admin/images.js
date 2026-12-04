import { json, requireSession, securityHeaders } from '../../_shared/security.js';

export async function onRequestPost({ env, request }) {
  const headers = {};
  securityHeaders(new Response(null, { headers }));
  const session = await requireSession(request, env);
  if (!session) return json(session.error, session.status, headers);

  const input = await readJson(request, 4_300_000);
  const allowedTypes = {
    'image/jpeg': { extension: 'jpg', signature: buffer => buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
    'image/png': { extension: 'png', signature: buffer => buffer.length > 8 && buffer.subarray(0, 8).equals(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
    'image/webp': { extension: 'webp', signature: buffer => buffer.length > 12 && new TextDecoder().decode(buffer.subarray(0, 4)) === 'RIFF' && new TextDecoder().decode(buffer.subarray(8, 12)) === 'WEBP' }
  };
  const imageType = allowedTypes[input.type];
  if (!imageType || typeof input.data !== 'string' || input.data.length > 4_194_304 || !/^[A-Za-z0-9+/]*={0,2}$/.test(input.data)) {
    return json({ error: 'Choose a JPG, PNG, or WebP image under 3 MB.' }, 400, headers);
  }
  const image = Uint8Array.from(atob(input.data), c => c.charCodeAt(0));
  if (image.length > 3 * 1024 * 1024 || !imageType.signature(image)) {
    return json({ error: 'The image file is not valid or is larger than 3 MB.' }, 400, headers);
  }
  const fileName = `${crypto.randomUUID()}.${imageType.extension}`;
  const key = `images/offers/${fileName}`;
  await env.SHADES_OFFERS.put(key, await arrayBufferFromUint8(image), { metadata: { contentType: input.type } });
  return json({ path: `/images/offers/${fileName}` }, 201, headers);
}

async function readJson(request, maxBytes) {
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > maxBytes) {
    throw Object.assign(new Error('Request is too large.'), { status: 413 });
  }
  try { return JSON.parse(body || '{}'); } catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
}

function arrayBufferFromUint8(uint8) {
  return uint8.buffer.slice(uint8.byteOffset, uint8.byteOffset + uint8.byteLength);
}
