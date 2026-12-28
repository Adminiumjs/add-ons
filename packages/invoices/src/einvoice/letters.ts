/**
 * Which letters of an invoice the PDF has no letter for, and where they stand,
 * so whoever reads it knows what to change: a line, the customer's details, or
 * the business's own settings.
 */
import type { DocumentReason } from '@adminium/add-on-host/contracts';

import type { BoundDocument } from '../subject.ts';
import { reasonOf, type ReasonCode } from './reasons.ts';

/** A letter as it can be pointed at: itself, or its number in Unicode where it has no look of its own. */
export function named(character: string): string {
  if (!/[\p{M}\p{C}\p{Z}]/u.test(character)) return character;
  return `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;
}

/** The words around the first of them, short enough for a sentence. */
function around(text: string, bad: ReadonlySet<string>): string {
  const letters = [...text.replace(/\s+/g, ' ').trim()];
  const at = Math.max(0, letters.findIndex((letter) => bad.has(letter)));
  const from = at <= 24 ? 0 : at - 16;
  const cut = letters.slice(from, from + 40);
  return `${from > 0 ? '…' : ''}${cut.map((letter) => (bad.has(letter) ? named(letter) : letter)).join('')}${from + 40 < letters.length ? '…' : ''}`;
}

/** At most so many places in one sentence: the rest shows once these are changed. */
const PLACES = 4;

export function lettersIn(dropped: readonly string[], bound: BoundDocument): readonly DocumentReason[] {
  if (dropped.length === 0) return [];
  const bad = new Set(dropped);
  const seen = new Set<string>();
  const found = new Map<ReasonCode, string[]>();
  const look = (code: ReasonCode, text: string, before = ''): void => {
    const here = [...new Set(text)].filter((letter) => bad.has(letter));
    if (here.length === 0) return;
    for (const letter of here) seen.add(letter);
    const places = found.get(code) ?? [];
    const place = `${before}“${around(text, bad)}” (${here.slice(0, 8).map(named).join(' ')})`;
    if (!places.includes(place)) places.push(place);
    found.set(code, places);
  };

  const { body, facts } = bound;
  (facts.storedLines ?? []).forEach((line, at) => look('letters-lines', [line.desc, ...line.options, line.unit, line.exemptReason].filter((part) => part !== '').join(' · '), `${String(at + 1)}: `));
  for (const text of [body.customerName, ...body.customer, facts.customerContact, facts.customer.postcode, facts.customer.city, facts.customer.vatId, facts.customerTaxNumber]) look('letters-customer', text);
  for (const text of deepText(facts.letterhead)) look('letters-settings', text);
  for (const text of [facts.title, body.number, body.poNumber, body.notes, facts.taxNoteText, facts.terms, facts.preparedBy]) look('letters', text);
  // On the page all the same, from a place not looked at above: named without one.
  const rest = dropped.filter((letter) => !seen.has(letter));
  if (rest.length > 0) found.set('letters', [...(found.get('letters') ?? []), rest.slice(0, 20).map(named).join(' ')]);

  return [...found].map(([code, places]) => reasonOf(code, [...places.slice(0, PLACES), ...(places.length > PLACES ? ['…'] : [])].join(', ')));
}

function deepText(value: unknown): string[] {
  if (typeof value === 'string') return value.startsWith('data:') ? [] : value.split('\n');
  if (value === null || typeof value !== 'object') return [];
  return Object.values(value).flatMap(deepText);
}
