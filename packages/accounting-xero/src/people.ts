/**
 * WHO A DOCUMENT IS MADE OUT TO. A customer gets a number of ours at Xero, so
 * the second invoice finds the same contact. One that somebody typed in there
 * is used when the name is the same and no other e-mail address stands beside
 * it. A contact that is there is never changed.
 */
import type { Client } from './client.ts';
import { keyFrom, turned } from './client.ts';
import type { Answer, Party } from './contract.ts';
import { STOPPED, refuse, refused } from './refusal.ts';
import { isGuid, textOf, type Json } from './wire.ts';

const NAME_MAX = 255;
const low = (text: string | null): string => (text ?? '').trim().toLowerCase();

/** `key`: the document's own, another one after a refusal: Xero gives the same key the same refusal for some minutes, also where somebody has put it right there. */
export async function contactFor(client: Client, tenant: string, party: Party | null, key: string): Promise<Answer<{ contact: string }>> {
  const name = party === null ? 'Daily sales' : (textOf(party.name, NAME_MAX) ?? '');
  if (name === '') return refuse('NOT_MATCHED', { part: 'party' });
  const number = party === null ? 'adminium-daily-sales' : `adm-${(await keyFrom(low(name), low(party.email), low(party.taxNumber))).slice(0, 40)}`;
  const usable = (row: Json): Answer<{ contact: string }> | null => {
    const id = row['ContactID'];
    return isGuid(id) && (textOf(row['ContactStatus'], 20) ?? 'ACTIVE') === 'ACTIVE' ? { contact: id } : null;
  };

  const ours = await client.one('Contacts', tenant, number);
  if (refused(ours)) return ours;
  // Two contacts were made one there: the old one is archived and names the other. A few times at most.
  const mergedInto = async (row: Json): Promise<Answer<{ row: Json }>> => {
    let at = row;
    for (let steps = 0; steps < 5 && isGuid(at['MergedToContactID']); steps += 1) {
      const next = await client.one('Contacts', tenant, at['MergedToContactID']);
      if (refused(next)) return next;
      if (next.row === null) break;
      at = next.row;
    }
    return { row: at };
  };
  // Somebody archived it: an invoice to it would be refused, and only they can bring it back.
  if (ours.row !== null) {
    const now = await mergedInto(ours.row);
    return refused(now) ? now : (usable(now.row) ?? refuse('NOT_MATCHED', { part: 'party' }));
  }

  let free = true;
  if (!/["\\]/.test(name)) {
    const same = await client.list('Contacts', tenant, `?where=${encodeURIComponent(`Name=="${name}"`)}`);
    // A name the firewall does not let through cannot be looked for: like one with a quote mark in it.
    if (refused(same) && same !== STOPPED) return same;
    const typed = (refused(same) ? [] : same.rows).filter((row) => low(textOf(row['Name'])) === low(name));
    const theirs = typed.find((row) => { const email = low(textOf(row['EmailAddress'], 320)); return (party === null || email === '' || email === low(party.email)) && usable(row) !== null; });
    if (theirs !== undefined) return usable(theirs)!;
    free = typed.length === 0;
  }
  // Xero allows a name once.
  const beside = ` (${party?.email ?? number.slice(4, 10)})`;
  const called = free ? name : `${name.slice(0, NAME_MAX - beside.length)}${beside}`;
  const street = party?.address ?? [];
  const address = { AddressType: 'POBOX', ...Object.fromEntries([...street.slice(0, 3), street.slice(3).join(', ')].flatMap((line, at) => (line === undefined || line === '' ? [] : [[`AddressLine${String(at + 1)}`, line]]))), ...(party?.country ? { Country: party.country } : {}) };
  const body = { ContactNumber: number, Name: called, ...(party?.email ? { EmailAddress: party.email } : {}), ...(party?.taxNumber ? { TaxNumber: party.taxNumber } : {}), ...(Object.keys(address).length > 1 ? { Addresses: [address] } : {}) };
  const made = await client.create('Contacts', 'Contacts', tenant, body, await keyFrom('contact', key, JSON.stringify(body)));
  if (turned(made)) return refuse('NOT_MATCHED', { part: 'party' });
  if (refused(made)) return made;
  return usable(made.row) ?? refuse('UNAVAILABLE');
}
