/** How long each text may be: the code cuts what is longer, because a refused row would stop the order's own save. A test holds it against the tables. */
export const LENGTHS = { reference: 80, name: 120, phone: 40, email: 254, line1: 200, line2: 200, postcode: 20, town: 120, note: 500, language: 12, unit: 40, item: 200, item_note: 300 } as const;
