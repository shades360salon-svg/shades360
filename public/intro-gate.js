(() => {
  if (/\/admin\/?$/.test(location.pathname)) return;
  const navigationType = performance.getEntriesByType('navigation')[0]?.type || 'navigate';
  let sameSiteReferrer = false;
  try {
    sameSiteReferrer = Boolean(document.referrer) && new URL(document.referrer).origin === location.origin;
  } catch {}
  if (navigationType === 'reload' || !sameSiteReferrer) {
    document.documentElement.classList.add('intro-pending');
  }
})();
