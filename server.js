const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);
const ROOT = __dirname;
const BUILD_DIR = process.env.SHADES_BUILD_DIR ? path.resolve(process.env.SHADES_BUILD_DIR) : path.join(ROOT, 'dist');
const DATA_DIR = process.env.SHADES_DATA_DIR ? path.resolve(process.env.SHADES_DATA_DIR) : path.join(ROOT, 'data');
const MEDIA_DIR = process.env.SHADES_MEDIA_DIR ? path.resolve(process.env.SHADES_MEDIA_DIR) : path.join(ROOT, 'images');
const PUBLIC_MEDIA_DIR = process.env.SHADES_PUBLIC_MEDIA_DIR ? path.resolve(process.env.SHADES_PUBLIC_MEDIA_DIR) : path.join(ROOT, 'public', 'images');
const OFFERS_FILE = path.join(DATA_DIR, 'offers.json');
const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');
const SETUP_TOKEN_FILE = path.join(DATA_DIR, 'setup-token');
const PORT = Number(process.env.PORT) || 4174;
const SESSION_TTL = 12 * 60 * 60 * 1000;
const sessions = new Map();
const loginAttempts = new Map();
let adminRecord = null;
let setupToken = null;

const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

function json(res, status, value, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(value));
}

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
}

function cookieValue(req, name) {
  const cookies = (req.headers.cookie || '').split(';');
  for (const cookie of cookies) {
    const [key, ...rest] = cookie.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

function currentSession(req) {
  const token = cookieValue(req, 'shades360_session');
  if (!token) return null;
  const key = crypto.createHash('sha256').update(token).digest('hex');
  const session = sessions.get(key);
  if (!session || session.expiresAt <= Date.now()) {
    sessions.delete(key);
    return null;
  }
  return { ...session, key };
}

function isSecureRequest(req) {
  return process.env.NODE_ENV === 'production' ||
    String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}

function setSessionCookie(req, res, token, maxAge) {
  const secure = isSecureRequest(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', `shades360_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${maxAge}${secure}`);
}

function clearSessionCookie(req, res) {
  const secure = isSecureRequest(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', `shades360_session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secure}`);
}

function requireSession(req, res) {
  const session = currentSession(req);
  if (!session) {
    json(res, 401, { error: 'Please sign in again.' });
    return null;
  }
  const csrf = req.headers['x-csrf-token'];
  if (typeof csrf !== 'string' || csrf.length !== session.csrfToken.length ||
      !crypto.timingSafeEqual(Buffer.from(csrf), Buffer.from(session.csrfToken))) {
    json(res, 403, { error: 'Your session expired. Refresh and try again.' });
    return null;
  }
  return session;
}

async function readJson(req, maxBytes = 48 * 1024) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > maxBytes) throw Object.assign(new Error('Request is too large.'), { status: 413 });
  }
  try { return JSON.parse(body || '{}'); }
  catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
}

async function writeJsonAtomic(file, value) {
  const temp = `${file}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  await fs.writeFile(temp, JSON.stringify(value, null, 2), { mode: 0o600 });
  await fs.rename(temp, file);
}

async function readOffers() {
  try {
    const data = JSON.parse(await fs.readFile(OFFERS_FILE, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function todayInChennai() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function activeOffer(offer, today) {
  return offer.published === true &&
    (!offer.startsOn || offer.startsOn <= today) &&
    (!offer.endsOn || offer.endsOn >= today);
}

function cleanText(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function safeLocalOrHttpsUrl(value, fallback = '') {
  const url = cleanText(value, 500);
  if (!url) return fallback;
  if (url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') return parsed.href;
  } catch {}
  return null;
}

function normalizeOffer(input, existing = {}) {
  const title = cleanText(input.title, 90);
  const description = cleanText(input.description, 320);
  const imageUrl = safeLocalOrHttpsUrl(input.imageUrl, '');
  const ctaUrl = safeLocalOrHttpsUrl(input.ctaUrl, '/contact.html');
  const secondaryCtaUrl = safeLocalOrHttpsUrl(input.secondaryCtaUrl, '');
  const startsOn = cleanText(input.startsOn, 10);
  const endsOn = cleanText(input.endsOn, 10);
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!title || !description) throw Object.assign(new Error('Add an offer title and description.'), { status: 400 });
  if (imageUrl === null || ctaUrl === null || secondaryCtaUrl === null) throw Object.assign(new Error('Use an https:// address or a site path beginning with / for links and images.'), { status: 400 });
  if ((startsOn && !datePattern.test(startsOn)) || (endsOn && !datePattern.test(endsOn)) || (startsOn && endsOn && startsOn > endsOn)) {
    throw Object.assign(new Error('Check the offer start and end dates.'), { status: 400 });
  }
  return {
    id: existing.id || crypto.randomUUID(),
    title,
    eyebrow: cleanText(input.eyebrow, 36) || 'SPECIAL OFFER',
    description,
    imageUrl,
    ctaText: cleanText(input.ctaText, 32) || 'Ask us about this offer',
    ctaUrl,
    secondaryCtaText: cleanText(input.secondaryCtaText, 32),
    secondaryCtaUrl,
    voucherCode: cleanText(input.voucherCode, 24).toUpperCase().replace(/[^A-Z0-9-]/g, ''),
    startsOn,
    endsOn,
    published: input.published === true,
    createdAt: existing.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function loginRateLimit(req) {
  const ip = req.socket.remoteAddress || 'unknown';
  const current = loginAttempts.get(ip) || { count: 0, startedAt: Date.now(), blockedUntil: 0 };
  if (current.blockedUntil > Date.now()) return { limited: true, ip, current };
  if (Date.now() - current.startedAt > 15 * 60 * 1000) {
    current.count = 0;
    current.startedAt = Date.now();
    current.blockedUntil = 0;
  }
  return { limited: false, ip, current };
}

async function serveFile(res, file) {
  const data = await fs.readFile(file);
  res.writeHead(200, {
    'Content-Type': mimeTypes[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': path.extname(file) === '.html' ? 'no-cache' : 'public, max-age=3600'
  });
  res.end(data);
}

async function handleApi(req, res, url) {
  const route = url.pathname;
  if (req.method === 'GET' && route === '/api/offers') {
    const offers = await readOffers();
    return json(res, 200, offers.filter(offer => activeOffer(offer, todayInChennai()))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12));
  }
  if (req.method === 'GET' && route === '/api/admin/session') {
    if (!adminRecord) return json(res, 200, { configured: false });
    const session = currentSession(req);
    if (!session) return json(res, 200, { configured: true, authenticated: false });
    return json(res, 200, { configured: true, authenticated: true, email: session.email, csrfToken: session.csrfToken });
  }
  if (req.method === 'POST' && route === '/api/admin/setup') {
    if (adminRecord || !setupToken) return json(res, 409, { error: 'Admin setup is already complete. Sign in instead.' });
    const input = await readJson(req, 12 * 1024);
    const suppliedToken = cleanText(input.setupToken, 120);
    const email = cleanText(input.email, 180).toLowerCase();
    const password = typeof input.password === 'string' ? input.password : '';
    if (suppliedToken.length !== setupToken.length || !crypto.timingSafeEqual(Buffer.from(suppliedToken), Buffer.from(setupToken))) {
      return json(res, 403, { error: 'That setup code is not valid. Check the server terminal.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 400, { error: 'Enter a valid admin email.' });
    if (password.length < 12 || password.length > 200) return json(res, 400, { error: 'Use a password between 12 and 200 characters.' });
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = (await scrypt(password, salt, 64)).toString('hex');
    adminRecord = { email, salt, passwordHash, createdAt: new Date().toISOString() };
    await writeJsonAtomic(ADMIN_FILE, adminRecord);
    setupToken = null;
    await fs.rm(SETUP_TOKEN_FILE, { force: true });
    return json(res, 201, { ok: true });
  }
  if (req.method === 'POST' && route === '/api/admin/login') {
    const rate = loginRateLimit(req);
    if (rate.limited) return json(res, 429, { error: 'Too many sign-in attempts. Wait 15 minutes and try again.' });
    const input = await readJson(req, 12 * 1024);
    const email = cleanText(input.email, 180).toLowerCase();
    const password = typeof input.password === 'string' ? input.password : '';
    if (!adminRecord) return json(res, 409, { error: 'Admin setup has not been completed.' });
    let candidate = Buffer.alloc(64);
    try { candidate = await scrypt(password, adminRecord.salt, 64); } catch {}
    const expected = Buffer.from(adminRecord.passwordHash, 'hex');
    const valid = email === adminRecord.email && expected.length === candidate.length && crypto.timingSafeEqual(candidate, expected);
    if (!valid) {
      rate.current.count += 1;
      if (rate.current.count >= 8) rate.current.blockedUntil = Date.now() + 15 * 60 * 1000;
      loginAttempts.set(rate.ip, rate.current);
      return json(res, 401, { error: 'Email or password is incorrect.' });
    }
    loginAttempts.delete(rate.ip);
    const token = crypto.randomBytes(32).toString('base64url');
    const csrfToken = crypto.randomBytes(24).toString('base64url');
    const key = crypto.createHash('sha256').update(token).digest('hex');
    sessions.set(key, { email, csrfToken, expiresAt: Date.now() + SESSION_TTL });
    setSessionCookie(req, res, token, Math.floor(SESSION_TTL / 1000));
    return json(res, 200, { ok: true, email, csrfToken });
  }
  if (req.method === 'POST' && route === '/api/admin/logout') {
    const session = requireSession(req, res);
    if (!session) return;
    sessions.delete(session.key);
    clearSessionCookie(req, res);
    return json(res, 200, { ok: true });
  }
  if (req.method === 'POST' && route === '/api/admin/images') {
    const session = requireSession(req, res);
    if (!session) return;
    const input = await readJson(req, 4_300_000);
    const allowedTypes = {
      'image/jpeg': { extension: 'jpg', signature: buffer => buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
      'image/png': { extension: 'png', signature: buffer => buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
      'image/webp': { extension: 'webp', signature: buffer => buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP' }
    };
    const imageType = allowedTypes[input.type];
    if (!imageType || typeof input.data !== 'string' || input.data.length > 4_194_304 || !/^[A-Za-z0-9+/]*={0,2}$/.test(input.data)) {
      return json(res, 400, { error: 'Choose a JPG, PNG, or WebP image under 3 MB.' });
    }
    const image = Buffer.from(input.data, 'base64');
    if (image.length > 3 * 1024 * 1024 || !imageType.signature(image)) {
      return json(res, 400, { error: 'The image file is not valid or is larger than 3 MB.' });
    }
    const fileName = `${crypto.randomUUID()}.${imageType.extension}`;
    const imageDir = path.join(MEDIA_DIR, 'offers');
    const viteImageDir = path.join(PUBLIC_MEDIA_DIR, 'offers');
    const buildImageDir = path.join(BUILD_DIR, 'images', 'offers');
    await fs.mkdir(imageDir, { recursive: true });
    await fs.mkdir(viteImageDir, { recursive: true });
    await fs.writeFile(path.join(imageDir, fileName), image, { mode: 0o644, flag: 'wx' });
    await fs.writeFile(path.join(viteImageDir, fileName), image, { mode: 0o644, flag: 'wx' });
    await fs.mkdir(buildImageDir, { recursive: true }).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await fs.writeFile(path.join(buildImageDir, fileName), image, { mode: 0o644, flag: 'wx' }).catch(error => { if (error.code !== 'ENOENT') throw error; });
    return json(res, 201, { path: `/images/offers/${fileName}` });
  }
  if (route.startsWith('/api/admin/offers')) {
    const session = requireSession(req, res);
    if (!session) return;
    if (req.method === 'GET' && route === '/api/admin/offers') {
      return json(res, 200, await readOffers());
    }
    if (req.method === 'POST' && route === '/api/admin/offers') {
      const offers = await readOffers();
      const offer = normalizeOffer(await readJson(req));
      offers.unshift(offer);
      await writeJsonAtomic(OFFERS_FILE, offers);
      return json(res, 201, offer);
    }
    const match = route.match(/^\/api\/admin\/offers\/([\w-]+)$/);
    if (match && req.method === 'PUT') {
      const offers = await readOffers();
      const index = offers.findIndex(offer => offer.id === match[1]);
      if (index < 0) return json(res, 404, { error: 'Offer not found.' });
      offers[index] = normalizeOffer(await readJson(req), offers[index]);
      await writeJsonAtomic(OFFERS_FILE, offers);
      return json(res, 200, offers[index]);
    }
    if (match && req.method === 'DELETE') {
      const offers = await readOffers();
      const remaining = offers.filter(offer => offer.id !== match[1]);
      if (remaining.length === offers.length) return json(res, 404, { error: 'Offer not found.' });
      await writeJsonAtomic(OFFERS_FILE, remaining);
      return json(res, 200, { ok: true });
    }
  }
  return json(res, 404, { error: 'Not found.' });
}

async function initialize() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    adminRecord = JSON.parse(await fs.readFile(ADMIN_FILE, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  try {
    await fs.access(OFFERS_FILE);
  } catch {
    await writeJsonAtomic(OFFERS_FILE, []);
  }
  if (!adminRecord) {
    try { setupToken = (await fs.readFile(SETUP_TOKEN_FILE, 'utf8')).trim(); } catch {}
    if (!setupToken) {
      setupToken = process.env.SHADES_SETUP_TOKEN || crypto.randomBytes(24).toString('base64url');
      await fs.writeFile(SETUP_TOKEN_FILE, setupToken, { mode: 0o600, flag: 'wx' }).catch(async error => {
        if (error.code === 'EEXIST') setupToken = (await fs.readFile(SETUP_TOKEN_FILE, 'utf8')).trim();
        else throw error;
      });
    }
    console.log('\nFirst-time admin setup code (enter this at /admin):');
    console.log(`${setupToken}\n`);
  }

  const server = http.createServer(async (req, res) => {
    securityHeaders(res);
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
      if (!['GET', 'HEAD'].includes(req.method)) return json(res, 405, { error: 'Method not allowed.' });
      let pathname = decodeURIComponent(url.pathname);
      try {
        await fs.access(path.join(BUILD_DIR, 'index.html'));
        if (pathname === '/' || pathname === '/admin' || pathname === '/admin/' || /^\/(index|services|gallery|contact|admin)\.html$/.test(pathname)) pathname = '/index.html';
        const builtFile = path.resolve(BUILD_DIR, `.${pathname}`);
        const builtRelative = path.relative(BUILD_DIR, builtFile);
        if (builtRelative.startsWith('..') || path.isAbsolute(builtRelative)) return json(res, 404, { error: 'Not found.' });
        const stat = await fs.stat(builtFile);
        if (!stat.isFile()) return json(res, 404, { error: 'Not found.' });
        if (req.method === 'HEAD') {
          res.writeHead(200, { 'Content-Type': mimeTypes[path.extname(builtFile).toLowerCase()] || 'application/octet-stream' });
          return res.end();
        }
        return await serveFile(res, builtFile);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      const uploadedImage = pathname.match(/^\/images\/offers\/([A-Za-z0-9._-]+)$/);
      if (uploadedImage) {
        const mediaFile = path.join(MEDIA_DIR, 'offers', uploadedImage[1]);
        try {
          const stat = await fs.stat(mediaFile);
          if (stat.isFile()) {
            if (req.method === 'HEAD') {
              res.writeHead(200, { 'Content-Type': mimeTypes[path.extname(mediaFile).toLowerCase()] || 'application/octet-stream' });
              return res.end();
            }
            return await serveFile(res, mediaFile);
          }
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
      if (pathname === '/') pathname = '/index.html';
      if (pathname === '/admin' || pathname === '/admin/') return await serveFile(res, path.join(ROOT, 'admin.html'));
      const filePath = path.resolve(ROOT, `.${pathname}`);
      const relative = path.relative(ROOT, filePath);
      const publicRootFiles = new Set(['index.html', 'services.html', 'gallery.html', 'contact.html', 'admin.html']);
      const isPublicAsset = /^(images|src)[\\/]/i.test(relative);
      if (relative.startsWith('..') || path.isAbsolute(relative) || relative.startsWith('.') ||
          (!publicRootFiles.has(relative) && !isPublicAsset)) {
        return json(res, 404, { error: 'Not found.' });
      }
      const stat = await fs.stat(filePath);
      if (!stat.isFile()) return json(res, 404, { error: 'Not found.' });
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': mimeTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
        return res.end();
      }
      return await serveFile(res, filePath);
    } catch (error) {
      if (res.headersSent) return res.destroy();
      if (error.code === 'ENOENT' || error instanceof URIError) return json(res, 404, { error: 'Not found.' });
      return json(res, error.status || 500, { error: error.status ? error.message : 'The server could not complete that request.' });
    }
  });
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Shades 360 is running at http://localhost:${PORT}`);
    console.log(`Admin panel: http://localhost:${PORT}/admin`);
  });
}

initialize().catch(error => {
  console.error('Could not start Shades 360:', error.message);
  process.exitCode = 1;
});
