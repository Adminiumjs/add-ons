/** An app by the key it writes itself down with, as a person knows it. A name is the same in every language. */
const NAMES: Readonly<Record<string, string>> = { pos: 'Point of Sale', ordering: 'Online Ordering', 'ecommerce-shop': 'Online Shop', bookings: 'Bookings', offers: 'Offers' };

export function appNamed(key: unknown): string {
  if (typeof key !== 'string' || key === '') return '';
  const known = NAMES[key];
  if (known !== undefined) return known;
  const words = key.replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
