const offersSection = document.querySelector('#offers');
const offersGrid = document.querySelector('#offers-grid');

function formatOfferDate(value) {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00+05:30`);
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(date);
}

function offerLinkIsSafe(value) {
  if (typeof value !== 'string') return false;
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) return true;
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}

function renderOffer(offer) {
  const card = document.createElement('article');
  card.className = 'offer-card';
  if (offer.imageUrl && offerLinkIsSafe(offer.imageUrl)) {
    const image = document.createElement('img');
    image.className = 'offer-card-image';
    image.src = offer.imageUrl;
    image.alt = '';
    image.loading = 'lazy';
    card.append(image);
  } else {
    const artwork = document.createElement('div');
    artwork.className = 'offer-card-art';
    artwork.setAttribute('aria-hidden', 'true');
    artwork.textContent = '360°';
    card.append(artwork);
  }

  const body = document.createElement('div');
  body.className = 'offer-card-content';
  const eyebrow = document.createElement('p');
  eyebrow.className = 'eyebrow';
  eyebrow.textContent = offer.eyebrow || 'SPECIAL OFFER';
  const title = document.createElement('h3');
  title.textContent = offer.title;
  const description = document.createElement('p');
  description.className = 'offer-card-description';
  description.textContent = offer.description;
  body.append(eyebrow, title, description);

  if (offer.endsOn) {
    const date = document.createElement('p');
    date.className = 'offer-card-validity';
    date.textContent = `Available until ${formatOfferDate(offer.endsOn)}`;
    body.append(date);
  }
  if (offer.voucherCode) {
    const voucher = document.createElement('div');
    voucher.className = 'offer-card-voucher';
    const voucherLabel = document.createElement('span');
    voucherLabel.textContent = 'YOUR VOUCHER';
    const code = document.createElement('strong');
    code.textContent = offer.voucherCode;
    const copy = document.createElement('button');
    copy.className = 'offer-card-copy';
    copy.type = 'button';
    copy.textContent = 'Copy code';
    copy.setAttribute('aria-label', `Copy voucher code ${offer.voucherCode}`);
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(offer.voucherCode);
        copy.textContent = 'Copied';
        window.setTimeout(() => { copy.textContent = 'Copy code'; }, 1800);
      } catch {
        copy.textContent = offer.voucherCode;
      }
    });
    voucher.append(voucherLabel, code, copy);
    body.append(voucher);
  }
  const actions = document.createElement('div');
  actions.className = 'offer-card-actions';
  if (offer.ctaText && offerLinkIsSafe(offer.ctaUrl)) {
    const link = document.createElement('a');
    link.className = 'button button-gold offer-card-link';
    link.href = offer.ctaUrl;
    link.textContent = offer.ctaText;
    if (/^https:\/\//i.test(offer.ctaUrl)) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const arrow = document.createElement('span');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      link.append(' ', arrow);
    }
    actions.append(link);
  }
  if (offer.secondaryCtaText && offerLinkIsSafe(offer.secondaryCtaUrl)) {
    const secondary = document.createElement('a');
    secondary.className = 'button offer-card-secondary';
    secondary.href = offer.secondaryCtaUrl;
    secondary.textContent = offer.secondaryCtaText;
    if (/^https:\/\//i.test(offer.secondaryCtaUrl)) {
      secondary.target = '_blank';
      secondary.rel = 'noopener noreferrer';
      const arrow = document.createElement('span');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      secondary.append(' ', arrow);
    }
    actions.append(secondary);
  }
  if (actions.childElementCount) body.append(actions);
  card.append(body);
  return card;
}

async function loadOffers() {
  try {
    const response = await fetch('/api/offers', { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (!response.ok) return;
    const offers = await response.json();
    if (!Array.isArray(offers) || offers.length === 0) return;
    offersGrid.replaceChildren(...offers.map(renderOffer));
    offersSection.hidden = false;
  } catch {
    // The public site remains usable when opened on a static-only preview.
  }
}

if (offersSection && offersGrid) loadOffers();
