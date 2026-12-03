const intro = document.querySelector('#brand-intro');
const introSkip = intro?.querySelector('.intro-skip');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const navigationType = performance.getEntriesByType('navigation')[0]?.type || 'navigate';
let sameSiteReferrer = false;
let introSeen = false;
try {
  sameSiteReferrer = Boolean(document.referrer) && new URL(document.referrer).origin === location.origin;
  introSeen = sessionStorage.getItem('shades360-intro-seen') === 'true';
} catch {}
const shouldPlayIntro = Boolean(intro) && (document.documentElement.classList.contains('intro-pending') || navigationType === 'reload' || (!sameSiteReferrer && !introSeen));
const introLayers = [...document.body.children].filter(layer => layer !== intro);
let introTimer;

function finishIntro() {
  if (!intro || intro.dataset.leaving === 'true') return;
  intro.dataset.leaving = 'true';
  intro.classList.add('is-leaving');
  introLayers.forEach(layer => { layer.inert = false; });
  document.body.classList.remove('intro-active');
  document.documentElement.classList.remove('intro-pending');
  window.clearTimeout(introTimer);
  window.setTimeout(() => intro.remove(), reducedMotion ? 180 : 520);
}

if (shouldPlayIntro) {
  document.body.classList.add('intro-active');
  try { sessionStorage.setItem('shades360-intro-seen', 'true'); } catch {}
  introLayers.forEach(layer => { layer.inert = true; });
  introSkip?.addEventListener('click', finishIntro);
  introTimer = window.setTimeout(finishIntro, reducedMotion ? 500 : 2500);
} else {
  intro?.remove();
  document.body.classList.remove('intro-active');
  document.documentElement.classList.remove('intro-pending');
}

const services = [
  { name: 'Cut & style', kicker: '01 / CUT & STYLE', photo: '/images/men-haircut.webp', photoAlt: "A barber carefully styles a man's hair in a warm salon", label: 'HAIR · STYLE', groups: [
    { title: 'Haircut & style · women', rows: [['One Length', '700'], ['Creative Haircut', '1500'], ['Kidscut Girl', '700'], ['Fringes/Bangs', '300']] },
    { title: 'Men’s cut & beard', rows: [['Basic Haircut', '500'], ['Creative Haircut', '1000'], ['Kidscut Boys', '500'], ['Beard Design', '300'], ['Shave', '200'], ['Zero Trim', '100']] },
    { title: 'Style bar', rows: [['Hairwash & Blastdry', '500'], ['Straight Blow Dry', '700'], ['In Curl / Out Curl', '800'], ['Ironing', '1000 Onwards'], ['Tongs', '1000 Onwards']] }
  ]},
  { name: 'Colour & relaxation', kicker: '02 / COLOUR & RELAXATION', photo: '/images/grooming-tools.webp', label: 'COLOUR · CARE', groups: [
    { title: 'Color bar · men’s', rows: [['Grey Coverage', '1200'], ['Fashion Color', '1800'], ['Cap Highlights', '3000'], ['Beard & Mustache', '500']] },
    { title: 'Color bar · women’s', rows: [['Root Touch', '2000'], ['Global', '4000 Onwards'], ['Highlights Half Head', '4000'], ['Highlights Full Head', '6000 Onwards'], ['Balayage', '4000 Onwards'], ['Per Streaks', '500']] },
    { title: 'Hair relaxation · short / medium / long', rows: [['Hair Smoothening', '4000 / 6000 / 8000'], ['Straightening', '5000 / 7000 / 9000'], ['Keratin', '7000 / 9000 / 11000'], ['Botox', '7000 / 9000 / 11000']] }
  ]},
  { name: 'Scalp & hairspa', kicker: '03 / SCALP & HAIRSPA', photo: '/images/men-scalp-treatment.webp', photoAlt: 'A man relaxes while receiving a professional scalp and hair wash treatment', label: 'SCALP · HAIRSPA', groups: [
    { title: 'Healthy scalp · men / women', rows: [['Anti Dandruff Treatment', '800 / 1200'], ['Anti Hairfall Treatment', '800 / 1200'], ['Oil Massage', '600 / 800']] },
    { title: 'Healthy hairspa · small / medium / long', rows: [['Moisturizing', '1000 / 1500 / 2000'], ['Frizz Free', '1000 / 1500 / 2000'], ['Color Saving', '1500 / 2000 / 2500'], ['Repairing', '1500 / 2000 / 2500'], ['Keratin', '1800 / 2200 / 2800']] },
    { title: 'Healthy hairspa · men', rows: [['Rejuvenating Hairspa', '700']] }
  ]},
  { name: 'Threading & waxing', kicker: '04 / THREADING & WAXING', photo: '/images/threading.webp', label: 'GROOMING · CARE', groups: [
    { title: 'Threading', rows: [['Eye Brows', '70'], ['Upper Lip', '60'], ['Forehead', '60'], ['Chin', '60'], ['Side', '60'], ['Full Face', '200']] },
    { title: 'Waxing · flavoured', rows: [['Full Arms', '1000'], ['Half Arms', '600'], ['Full Legs', '1200'], ['Half Legs', '700'], ['Underarms', '300'], ['Full Back', '1500'], ['Front', '1200'], ['Chin', '100'], ['Upper Lip', '100'], ['Full Face', '300'], ['Full Body', '5000']] }
  ]},
  { name: 'Detan', kicker: '05 / DETAN', photo: '/images/face-treatment.webp', label: 'SKIN · CARE', groups: [
    { title: 'Detan', rows: [['Face', '500'], ['Neck', '300'], ['Full Arms', '800'], ['Half Arms', '600'], ['Full Legs', '1100'], ['Half Legs', '600'], ['Underarms', '300'], ['Feet', '300'], ['Full Front', '800'], ['Full Back', '800'], ['Blouseline Back', '500']] }
  ]},
  { name: 'Hand & foot care', kicker: '06 / HAND & FOOT CARE', photo: '/images/hand-care.webp', label: 'HAND · FOOT CARE', groups: [
    { title: 'Pedicure', rows: [['Classic', '800'], ['Deluxe', '1500'], ['Luxury', '2000']] },
    { title: 'Manicure', rows: [['Classic', '600'], ['Deluxe', '900'], ['Luxury', '1000']] }
  ]}
];

const tabs = document.querySelector('#service-tabs');
const list = document.querySelector('#service-list');
const photo = document.querySelector('#service-photo');
const kicker = document.querySelector('#service-kicker');
const photoLabel = document.querySelector('#photo-label');

function renderServices(index) {
  const item = services[index];
  tabs.querySelectorAll('[role="tab"]').forEach((tab, i) => {
    const active = i === index;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  kicker.textContent = item.kicker;
  photoLabel.textContent = item.label;
  photo.src = item.photo;
  photo.alt = item.photoAlt || `${item.name} at Shades 360`;
  list.innerHTML = item.groups.map(group => `<section class="service-group"><h3>${group.title}</h3>${group.rows.map(([name, price]) => `<div class="service-row"><span>${name}</span><span>${price}</span></div>`).join('')}</section>`).join('');
}

if (tabs && list && photo && kicker && photoLabel) services.forEach((service, index) => {
  const button = document.createElement('button');
  button.className = 'service-tab';
  button.type = 'button';
  button.setAttribute('role', 'tab');
  button.setAttribute('aria-controls', 'service-list');
  button.setAttribute('aria-selected', String(index === 0));
  button.tabIndex = index === 0 ? 0 : -1;
  button.innerHTML = `<span class="tab-number">0${index + 1}</span><span>${service.name}</span><span class="tab-arrow" aria-hidden="true">↗</span>`;
  button.addEventListener('click', () => {
    renderServices(index);
    document.querySelector('.service-categories')?.scrollIntoView({
      behavior: 'instant',
      block: 'start'
    });
  });
  button.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = (index + (event.key === 'ArrowDown' ? 1 : services.length - 1)) % services.length;
      tabs.children[next].focus();
      renderServices(next);
    }
  });
  tabs.append(button);
});
if (tabs && list && photo && kicker && photoLabel) renderServices(0);

const header = document.querySelector('.site-header');
const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.main-nav');
const pageHero = document.querySelector('.hero, .inner-hero');
function updateHeader() {
  if (!header) return;
  const heroBottom = pageHero ? pageHero.getBoundingClientRect().bottom : 0;
  header.classList.toggle('scrolled', !pageHero || heroBottom <= header.offsetHeight);
}
window.addEventListener('scroll', updateHeader, { passive: true });
updateHeader();
toggle.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  nav.classList.toggle('is-open', open);
  document.body.classList.toggle('nav-open', open);
});
nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('is-open'); document.body.classList.remove('nav-open');
  toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Open navigation');
}));

const year = document.querySelector('#year');
if (year) year.textContent = new Date().getFullYear();

const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) { entry.target.classList.add('is-visible'); revealObserver.unobserve(entry.target); }
}), { threshold: 0.12 });
document.querySelectorAll('.intro-main, .intro-stamp, .section-heading, .services-layout, .space-copy, .gallery-heading, .reasons-inner, .instagram-section, .contact-inner').forEach(el => {
  el.classList.add('reveal'); revealObserver.observe(el);
});
