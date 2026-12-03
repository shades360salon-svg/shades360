(() => {
  document.documentElement.classList.add('hero-header-controlled');
  const navigationType = performance.getEntriesByType('navigation')[0]?.type || 'navigate';
  let sameSiteReferrer = false;
  let introSeen = false;
  try {
    sameSiteReferrer = Boolean(document.referrer) && new URL(document.referrer).origin === location.origin;
    introSeen = sessionStorage.getItem('shades360-intro-seen') === 'true';
  } catch {}
  if (navigationType === 'reload' || (!sameSiteReferrer && !introSeen)) {
    document.documentElement.classList.add('intro-pending');
  }
})();
