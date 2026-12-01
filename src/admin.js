const $ = (selector, scope = document) => scope.querySelector(selector);
const authPanel = $('#admin-auth');
const dashboard = $('#admin-dashboard');
const authMessage = $('#auth-message');
const dashboardMessage = $('#dashboard-message');
const setupForm = $('#setup-form');
const loginForm = $('#login-form');
const offerForm = $('#offer-form');
const offerList = $('#offer-list');
let csrfToken = '';
let offers = [];

function showMessage(element, message, kind = 'error') {
  element.textContent = message;
  element.dataset.kind = kind;
  element.hidden = !message;
}

async function api(url, { method = 'GET', body, authenticated = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authenticated && csrfToken) headers['X-CSRF-Token'] = csrfToken;
  const response = await fetch(url, {
    method,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  let result = {};
  try { result = await response.json(); } catch {}
  if (!response.ok) {
    if (response.status === 401) showLogin();
    throw new Error(result.error || 'The request could not be completed.');
  }
  return result;
}

function showLogin() {
  csrfToken = '';
  dashboard.hidden = true;
  authPanel.hidden = false;
  setupForm.hidden = true;
  loginForm.hidden = false;
  $('#auth-title').textContent = 'Sign in';
  $('#auth-copy').textContent = 'Sign in to manage the offers shown on the Shades 360 home page.';
}

function showSetup() {
  dashboard.hidden = true;
  authPanel.hidden = false;
  setupForm.hidden = false;
  loginForm.hidden = true;
  $('#auth-title').textContent = 'Set up your admin';
  $('#auth-copy').textContent = 'Enter the one-time setup code shown in the server terminal, then create your private admin login.';
}

function showDashboard() {
  authPanel.hidden = true;
  dashboard.hidden = false;
}

function resetOfferForm() {
  offerForm.reset();
  offerForm.elements.id.value = '';
  $('#editor-title').textContent = 'New offer';
  $('#save-offer').innerHTML = 'Save offer <span aria-hidden="true">↗</span>';
}

function localDate(value) {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00+05:30`);
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(date);
}

function fileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result));
    reader.addEventListener('error', () => reject(new Error('The selected image could not be read.')));
    reader.readAsDataURL(file);
  });
}

function renderOffers() {
  $('#offer-count').textContent = String(offers.length);
  offerList.replaceChildren();
  if (!offers.length) {
    const empty = document.createElement('p');
    empty.className = 'admin-empty';
    empty.textContent = 'No offers yet. Add one using the form.';
    offerList.append(empty);
    return;
  }
  for (const offer of offers) {
    const row = document.createElement('article');
    row.className = 'admin-offer-row';
    const detail = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = offer.title;
    const description = document.createElement('p');
    description.textContent = offer.description;
    const status = document.createElement('span');
    status.className = `admin-status${offer.published ? ' is-published' : ''}`;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const active = offer.published && (!offer.startsOn || offer.startsOn <= today) && (!offer.endsOn || offer.endsOn >= today);
    status.textContent = active ? 'Live on home page' : offer.published ? 'Scheduled / outside dates' : 'Draft';
    detail.append(title, description, status);
    const actions = document.createElement('div');
    actions.className = 'admin-row-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Edit';
    edit.addEventListener('click', () => editOffer(offer));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Delete';
    remove.addEventListener('click', () => deleteOffer(offer));
    actions.append(edit, remove);
    row.append(detail, actions);
    offerList.append(row);
  }
}

function editOffer(offer) {
  offerForm.elements.id.value = offer.id;
  for (const key of ['title', 'eyebrow', 'description', 'imageUrl', 'startsOn', 'endsOn', 'ctaText', 'ctaUrl', 'secondaryCtaText', 'secondaryCtaUrl', 'voucherCode']) {
    offerForm.elements[key].value = offer[key] || '';
  }
  offerForm.elements.published.checked = offer.published === true;
  $('#editor-title').textContent = 'Edit offer';
  $('#save-offer').innerHTML = 'Update offer <span aria-hidden="true">↗</span>';
  dashboardMessage.hidden = true;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteOffer(offer) {
  if (!window.confirm(`Delete “${offer.title}”? This cannot be undone.`)) return;
  try {
    await api(`/api/admin/offers/${encodeURIComponent(offer.id)}`, { method: 'DELETE', authenticated: true });
    offers = offers.filter(item => item.id !== offer.id);
    renderOffers();
    showMessage(dashboardMessage, 'Offer deleted.', 'success');
  } catch (error) {
    showMessage(dashboardMessage, error.message);
  }
}

async function loadOffers() {
  offers = await api('/api/admin/offers', { authenticated: true });
  renderOffers();
}

setupForm.addEventListener('submit', async event => {
  event.preventDefault();
  showMessage(authMessage, '');
  const form = new FormData(setupForm);
  if (form.get('password') !== form.get('confirmPassword')) return showMessage(authMessage, 'The passwords do not match.');
  const submit = setupForm.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    await api('/api/admin/setup', {
      method: 'POST',
      body: { setupToken: form.get('setupToken'), email: form.get('email'), password: form.get('password') }
    });
    setupForm.reset();
    showLogin();
    showMessage(authMessage, 'Admin account created. Sign in to continue.', 'success');
  } catch (error) {
    showMessage(authMessage, error.message);
  } finally {
    submit.disabled = false;
  }
});

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  showMessage(authMessage, '');
  const submit = loginForm.querySelector('[type=submit]');
  submit.disabled = true;
  const form = new FormData(loginForm);
  try {
    const result = await api('/api/admin/login', { method: 'POST', body: { email: form.get('email'), password: form.get('password') } });
    csrfToken = result.csrfToken;
    loginForm.reset();
    showDashboard();
    await loadOffers();
  } catch (error) {
    showMessage(authMessage, error.message);
  } finally {
    submit.disabled = false;
  }
});

offerForm.addEventListener('submit', async event => {
  event.preventDefault();
  showMessage(dashboardMessage, '');
  const submit = $('#save-offer');
  const form = new FormData(offerForm);
  const id = form.get('id');
  let imageUrl = form.get('imageUrl');
  const offer = {
    title: form.get('title'), eyebrow: form.get('eyebrow'), description: form.get('description'),
    imageUrl: form.get('imageUrl'), startsOn: form.get('startsOn'), endsOn: form.get('endsOn'),
    ctaText: form.get('ctaText'), ctaUrl: form.get('ctaUrl'),
    secondaryCtaText: form.get('secondaryCtaText'), secondaryCtaUrl: form.get('secondaryCtaUrl'), voucherCode: form.get('voucherCode'),
    published: form.get('published') === 'on'
  };
  submit.disabled = true;
  try {
    const imageFile = form.get('promotionImage');
    if (imageFile instanceof File && imageFile.size > 0) {
      if (imageFile.size > 3 * 1024 * 1024) throw new Error('Choose an image smaller than 3 MB.');
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(imageFile.type)) throw new Error('Choose a JPG, PNG, or WebP image.');
      const dataUrl = await fileAsDataUrl(imageFile);
      const uploaded = await api('/api/admin/images', {
        method: 'POST',
        body: { type: imageFile.type, data: dataUrl.slice(dataUrl.indexOf(',') + 1) },
        authenticated: true
      });
      imageUrl = uploaded.path;
    }
    offer.imageUrl = imageUrl;
    const saved = await api(id ? `/api/admin/offers/${encodeURIComponent(id)}` : '/api/admin/offers', {
      method: id ? 'PUT' : 'POST', body: offer, authenticated: true
    });
    if (id) offers = offers.map(item => item.id === id ? saved : item);
    else offers.unshift(saved);
    offers.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    renderOffers();
    resetOfferForm();
    showMessage(dashboardMessage, id ? 'Offer updated.' : 'Offer saved.', 'success');
  } catch (error) {
    showMessage(dashboardMessage, error.message);
  } finally {
    submit.disabled = false;
  }
});

$('#reset-form').addEventListener('click', () => {
  resetOfferForm();
  showMessage(dashboardMessage, '');
});

$('#sign-out').addEventListener('click', async () => {
  try { await api('/api/admin/logout', { method: 'POST', authenticated: true }); } catch {}
  showLogin();
});

async function initializeAdmin() {
  try {
    const state = await api('/api/admin/session');
    if (!state.configured) return showSetup();
    if (!state.authenticated) return showLogin();
    csrfToken = state.csrfToken;
    showDashboard();
    await loadOffers();
  } catch (error) {
    authPanel.hidden = false;
    showMessage(authMessage, `${error.message} Start the Shades 360 server with npm start, then refresh this page.`);
  }
}

initializeAdmin();
