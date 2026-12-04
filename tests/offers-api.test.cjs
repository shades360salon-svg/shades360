const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

async function getPort() {
  const listener = net.createServer();
  await new Promise((resolve, reject) => listener.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  return port;
}

test('offer admin and public offer lifecycle stay in sync', async t => {
  const root = path.resolve(__dirname, '..');
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'shades360-api-'));
  const port = await getPort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      SHADES_DATA_DIR: path.join(temp, 'data'),
      SHADES_MEDIA_DIR: path.join(temp, 'media'),
      SHADES_PUBLIC_MEDIA_DIR: path.join(temp, 'public-media'),
      SHADES_BUILD_DIR: path.join(temp, 'dist')
    },
    stdio: 'ignore'
  });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill();
      await new Promise(resolve => child.once('exit', resolve));
    }
    await fs.rm(temp, { recursive: true, force: true });
  });

  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('API process exited before it was ready.');
    try { if ((await fetch(`${base}/api/admin/session`)).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
    if (i === 99) throw new Error('API did not become ready.');
  }

  const setupToken = (await fs.readFile(path.join(temp, 'data', 'setup-token'), 'utf8')).trim();
  const postJson = (url, body, headers = {}) => fetch(`${base}${url}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  assert.equal((await postJson('/api/admin/setup', { setupToken, email: 'test@example.com', password: 'test-password-1234' })).status, 201);

  const login = await postJson('/api/admin/login', { email: 'test@example.com', password: 'test-password-1234' });
  assert.equal(login.status, 200);
  const { csrfToken } = await login.json();
  const cookie = login.headers.get('set-cookie').split(';', 1)[0];
  const admin = (url, { method = 'GET', body } = {}) => fetch(`${base}${url}`, {
    method,
    headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });

  assert.deepEqual(await (await fetch(`${base}/api/offers`)).json(), []);
  const pixelPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pS8AAAAASUVORK5CYII=';
  const imageResponse = await admin('/api/admin/images', { method: 'POST', body: { type: 'image/png', data: pixelPng } });
  assert.equal(imageResponse.status, 201, 'authenticated image upload succeeds');
  const imagePath = (await imageResponse.json()).path;
  const imageName = path.basename(imagePath);
  await fs.access(path.join(temp, 'media', 'offers', imageName));
  await fs.access(path.join(temp, 'public-media', 'offers', imageName));
  const persistedImage = await fetch(`${base}${imagePath}`);
  assert.equal(persistedImage.status, 200, 'uploaded offer images remain available from persistent media storage');
  assert.deepEqual(Buffer.from(await persistedImage.arrayBuffer()), Buffer.from(pixelPng, 'base64'));

  const draftResponse = await admin('/api/admin/offers', { method: 'POST', body: { title: 'Draft', description: 'Hidden', published: false } });
  assert.equal(draftResponse.status, 201);
  const draft = await draftResponse.json();
  assert.deepEqual(await (await fetch(`${base}/api/offers`)).json(), []);

  const liveResponse = await admin('/api/admin/offers', { method: 'POST', body: { title: 'Live', description: 'Visible', published: true } });
  assert.equal(liveResponse.status, 201);
  const live = await liveResponse.json();
  assert.deepEqual((await (await fetch(`${base}/api/offers`)).json()).map(offer => offer.id), [live.id]);
  assert.deepEqual((await (await admin('/api/admin/offers')).json()).map(offer => offer.title), ['Live', 'Draft']);

  assert.equal((await admin(`/api/admin/offers/${draft.id}`, { method: 'PUT', body: { title: 'Draft edited', description: 'Still hidden', published: false } })).status, 200);
  assert.equal((await admin(`/api/admin/offers/${live.id}`, { method: 'DELETE' })).status, 200);
  assert.deepEqual(await (await fetch(`${base}/api/offers`)).json(), []);
  assert.equal((await admin('/api/admin/logout', { method: 'POST' })).status, 200);
  assert.equal((await admin('/api/admin/offers')).status, 401);
});
