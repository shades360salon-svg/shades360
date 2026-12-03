export function todayInChennai() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function activeOffer(offer, today) {
  return offer.published === true &&
    (!offer.startsOn || offer.startsOn <= today) &&
    (!offer.endsOn || offer.endsOn >= today);
}
