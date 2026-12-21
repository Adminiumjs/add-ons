/**
 * WHERE A PACK IS GOOD.
 *
 * A pack covers a thing — a class, a group of classes — and may be good at
 * some places only: a studio's two locations of five. The places are kept on
 * the pack as it was sold, as one text of keys with commas between them, and
 * each is compared with the tags of a line (`as: "tag"`), which is how an app
 * says where a line takes place. No text: good everywhere.
 *
 * A text that names no place is not "everywhere": such a pack covers nothing.
 */

/** The most places one pack names, the longest key of one, and the most the column holds. */
export const PLACES_MAX = 40;
const KEY_MAX = 64;
const TEXT_MAX = 500;

/** The places a text names, each once, in the order given; null for no text at all. */
export function placesOf(value: unknown): string[] | null {
  if (value === null || value === undefined || value === '') return null;
  return [...new Set(String(value).split(',').map((key) => key.trim()).filter((key) => key !== ''))];
}

/** The text a pack keeps; null when a text names no place, or more than a pack can hold. */
export function placesText(value: unknown): string | null {
  const places = placesOf(value);
  if (places === null || places.length === 0 || places.length > PLACES_MAX || places.some((key) => [...key].length > KEY_MAX)) return null;
  const text = places.join(',');
  return [...text].length > TEXT_MAX ? null : text;
}
