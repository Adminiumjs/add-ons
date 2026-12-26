type Written = string | null | undefined;
/**
 * An address in short, as Adminium writes a code: capitals, without spaces and
 * dashes. The same street stands in many towns: without a postcode the town
 * says which, and without either, or without a street, there is no short
 * address and nothing is shared by it.
 */
export function shortOf(door: { postcode: Written; line1: Written; town?: Written }): string {
  const [postcode, line1, town] = [door.postcode, door.line1, door.town].map((one) => (one ?? '').trim());
  const where = postcode === '' ? town : postcode;
  return line1 === '' || where === '' ? '' : `${where} ${line1}`.toUpperCase().replace(/[\s-]+/g, '').slice(0, 160);
}
/** As a stop keeps it. */
export const keyOf = (door: { postcode: Written; line1: Written; town?: Written }): string | null => shortOf(door) || null;
