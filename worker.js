import * as offers from './functions/api/offers.js';
import * as session from './functions/api/admin/session.js';
import * as setup from './functions/api/admin/setup.js';
import * as login from './functions/api/admin/login.js';
import * as logout from './functions/api/admin/logout.js';
import * as images from './functions/api/admin/images.js';
import * as adminOffers from './functions/api/admin/offers.js';
import * as adminOffer from './functions/api/admin/offers/[id].js';

const routes = new Map([
  ['/api/offers', offers],
  ['/api/admin/session', session],
  ['/api/admin/setup', setup],
  ['/api/admin/login', login],
  ['/api/admin/logout', logout],
  ['/api/admin/images', images],
  ['/api/admin/offers', adminOffers]
]);

const imageTypes = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
};

function handlerFor(module, method) {
  return module[`onRequest${method.charAt(0)}${method.slice(1).toLowerCase()}`];
}

function methodNotAllowed() {
  return new Response(JSON.stringify({ error: 'Method not allowed.' }), {
    status: 405,
    headers: { 'Content-Type': 'application/json; charset=utf-8', Allow: 'GET, HEAD, POST, PUT, DELETE' }
  });
}

async function serveOfferImage(request, env, fileName) {
  if (!/^[A-Za-z0-9._-]+$/.test(fileName)) {
    return new Response('Not found.', { status: 404 });
  }
  const image = await env.SHADES_OFFERS.get(`images/offers/${fileName}`, { type: 'arrayBuffer' });
  if (!image) return new Response('Not found.', { status: 404 });
  const extension = fileName.split('.').pop().toLowerCase();
  return new Response(request.method === 'HEAD' ? null : image, {
    headers: {
      'Content-Type': imageTypes[extension] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable'
    }
  });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname.startsWith('/images/offers/')) {
      if (request.method !== 'GET' && request.method !== 'HEAD') return methodNotAllowed();
      return serveOfferImage(request, env, pathname.slice('/images/offers/'.length));
    }

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    const offerMatch = pathname.match(/^\/api\/admin\/offers\/([^/]+)$/);
    if (offerMatch) {
      const handler = handlerFor(adminOffer, request.method);
      if (!handler) return methodNotAllowed();
      return handler({ env, request, params: { id: decodeURIComponent(offerMatch[1]) } });
    }

    const module = routes.get(pathname);
    if (!module) {
      return Response.json({ error: 'Not found.' }, { status: 404 });
    }
    const handler = handlerFor(module, request.method);
    return handler ? handler({ env, request }) : methodNotAllowed();
  }
};
