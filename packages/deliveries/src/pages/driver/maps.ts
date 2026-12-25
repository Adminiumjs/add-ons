/**
 * THE WAY INTO THE PHONE'S OWN MAP. An address is written into a link and
 * goes nowhere until the driver presses it: no map of anybody's is asked from
 * here, and the page never learns where the phone is.
 */
export interface Whither {
  line1: string;
  postcode: string;
  town: string;
  country: string;
  place: { lat: number; lng: number } | null;
}

/** Phones that answer to `maps:`; all others answer to `geo:`. */
const APPLE = /iPhone|iPad|iPod|Macintosh/;

export function wayTo(stop: Whither, device: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): string {
  const address = [stop.line1, [stop.postcode, stop.town].filter(Boolean).join(' '), stop.country].filter(Boolean).join(', ');
  const point = stop.place === null ? null : `${String(stop.place.lat)},${String(stop.place.lng)}`;
  const target = encodeURIComponent(point ?? address);
  if (APPLE.test(device)) return `maps://?daddr=${target}&dirflg=d`;
  // The pin's own words are the address, so that the map says a street and not two numbers.
  return point === null ? `geo:0,0?q=${target}` : `geo:${point}?q=${target}(${encodeURIComponent(address.replace(/[()]/g, ' '))})`;
}

/** Digits, a plus and nothing else: what a phone dials. */
export function dial(phone: string): string | null {
  const digits = phone.replace(/(?!^\s*\+)[^\d]/g, '').trim();
  return /\d{3}/.test(digits) ? `tel:${digits}` : null;
}
