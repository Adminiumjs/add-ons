/** Which of the business's own details an e-invoice still needs, for the settings to say before the switch and not after. */
import type { InvoiceSettings } from '../settings.ts';

export const NEEDED = ['business_name', 'seller_street', 'seller_postcode', 'seller_city', 'seller_country', 'vat_id'] as const;

export function ownGaps(settings: InvoiceSettings): {
  /** The settings to fill in. A tax number does where there is no VAT ID, so that one is named only when both are empty. */
  readonly missing: readonly (typeof NEEDED)[number][];
  /** The letterhead has address lines, and they name another place. */
  readonly address: boolean;
} {
  const { seller } = settings;
  const has: Readonly<Record<(typeof NEEDED)[number], boolean>> = {
    business_name: settings.businessName.trim() !== '',
    seller_street: seller.street !== '',
    seller_postcode: seller.postcode !== '',
    seller_city: seller.city !== '',
    seller_country: seller.country !== '',
    vat_id: seller.vatId !== '' || settings.taxNumber.trim() !== '',
  };
  const lines = settings.businessLines.join('\n').trim();
  return {
    missing: NEEDED.filter((key) => !has[key]),
    address: lines !== '' && has.seller_postcode && has.seller_city && !(lines.includes(seller.postcode) && lines.includes(seller.city)),
  };
}
