/**
 * Our own short look at an invoice somebody was sent: do its sums come out, is
 * there what German law asks for, do its numbers have the right form.
 *
 * It is not the official check and never says so: that one has some two
 * hundred rules and lists of codes. What it can say is worth having anyway,
 * because these are the points for which one writes back to the sender.
 *
 * Sums are held exactly, as the standard holds them, with its exceptions: the
 * tax of a rate, and the amount it is worked out from, may be off by less than
 * one whole unit (they may be sums of what was rounded line by line), and a
 * line by its rounding. Where no tax is charged there is nothing to round. An
 * invoice of the profile EXTENDED may be off by a cent for every line,
 * reduction and extra charge in a sum (BR-FXEXT-CO-10 to 15, S-08).
 *
 * A sum that cannot be worked out, because a part of it is missing, is said as
 * loudly as one that is wrong: an invoice without its total would otherwise
 * look better than one with a wrong one.
 */
import { compactVatId, isCreditorId, isEu, isIban, isVatId } from '../einvoice/codes.ts';
import { currencyDigits, isCurrencyCode } from '../render/format.ts';
import { differenceText, isPositive, isZero, ratioOf, roundedText } from '../shape-money.ts';
import { isDay, type ReadInvoice, type ReadLine, type ReadParty } from './model.ts';

/** `wrong` doesn't fit; `look` may be right and wants a look. */
export type Tone = 'wrong' | 'look';

export type FindingCode =
  | 'no-number' | 'no-issued' | 'no-currency' | 'no-lines' | 'no-total'
  | 'no-seller' | 'no-seller-address' | 'no-seller-tax' | 'no-seller-id' | 'no-buyer' | 'no-buyer-address'
  | 'no-service' | 'no-line-text' | 'no-reason'
  | 'no-sums' | 'line-gap' | 'line-unit' | 'no-rate' | 'tax-on-none'
  | 'sum-line' | 'sum-lines' | 'sum-less' | 'sum-more' | 'sum-net' | 'sum-bases' | 'sum-group' | 'sum-tax' | 'sum-taxes' | 'sum-gross' | 'sum-due'
  | 'vat-form' | 'iban-form' | 'iban-letter' | 'both-vat' | 'eu-vat' | 'currency-mix' | 'type' | 'short-profile' | 'due-before'
  | 'figure' | 'day' | 'twice' | 'hidden' | 'long' | 'account' | 'own-account';

/** What a sum could not be worked out without, in `values.missing` of `no-sums`. */
export type Missing = 'lines' | 'changes' | 'less' | 'more' | 'net' | 'taxes' | 'kinds' | 'tax' | 'gross';

export interface Finding {
  readonly code: FindingCode;
  readonly tone: Tone;
  /** What the sentence names: figures as decimal text, a name in the file, the lines it is about. */
  readonly values: Readonly<Record<string, string>>;
}

/** The kinds of document that ask for money or give it back; others (an order, a quote) are none of them. */
export const TYPES: ReadonlyMap<string, 'invoice' | 'credit' | 'corrected' | 'part' | 'deposit' | 'self' | 'self-credit'> = new Map(Object.entries({
  '380': 'invoice', '381': 'credit', '384': 'corrected', '326': 'part', '386': 'deposit', '389': 'self', '261': 'self-credit',
  '875': 'part', '876': 'part', '877': 'invoice', '396': 'credit', '383': 'invoice', '388': 'invoice', '390': 'invoice', '393': 'invoice', '751': 'invoice', '80': 'invoice', '82': 'invoice', '84': 'invoice', '81': 'credit', '83': 'credit', '325': 'invoice', '395': 'invoice', '575': 'invoice', '623': 'invoice', '780': 'invoice',
} as const));

/**
 * Which way the money goes, seen by whoever was sent the file. A credit note gives back. One the customer writes about
 * themself goes to the seller: the invoice of that kind brings the seller money, its credit note takes some back.
 */
export type Way = 'pay' | 'back' | 'paid' | 'return';
export function wayOf(type: string): Way {
  const kind = TYPES.get(type);
  return kind === 'credit' ? 'back' : kind === 'self' ? 'paid' : kind === 'self-credit' ? 'return' : 'pay';
}

/** The kinds of tax category in which none is charged: zero rate, exempt, reverse charge, inside the EU, export, outside the tax. */
const FREE: ReadonlySet<string> = new Set(['Z', 'E', 'AE', 'K', 'G', 'O']);

export type Profile = 'xrechnung' | 'peppol' | 'en16931' | 'extended' | 'basic' | 'basic-wl' | 'minimum' | 'other';

/** What the file says it follows, by the names in use. */
export function profileOf(guideline: string): Profile {
  const said = guideline.toLowerCase();
  if (said.includes('xrechnung') || said.includes('xeinkauf')) return 'xrechnung';
  if (said.includes('peppol')) return 'peppol';
  if (said.includes('basicwl')) return 'basic-wl';
  if (said.includes('minimum')) return 'minimum';
  if (said.includes('extended')) return 'extended';
  if (/basic\b/.test(said)) return 'basic';
  return /^urn:cen\.eu:en16931:2017$/.test(said) || said.includes('comfort') ? 'en16931' : 'other';
}

/**
 * What figures come to, exactly. All of them have the same twelve places here (no more are read): a fraction that grew
 * with every figure would take the longer for each, and an invoice may have a hundred thousand lines.
 */
const WHOLE = 10n ** 12n;
function sum(values: readonly string[]): string {
  let all = 0n;
  for (const value of values) {
    const ratio = ratioOf(value);
    if (ratio !== null) all += (ratio.n * WHOLE) / ratio.d;
  }
  return roundedText({ n: all, d: WHOLE }, 12);
}

/** Whether two figures differ by less than `room`. */
function within(a: string, b: string, room: string): boolean {
  const off = differenceText(a, b, 12);
  return isPositive(differenceText(room, off.startsWith('-') ? off.slice(1) : off, 12));
}

const times = (a: string, b: string): string => {
  const [x, y] = [ratioOf(a) ?? { n: 0n, d: 1n }, ratioOf(b) ?? { n: 0n, d: 1n }];
  return roundedText({ n: x.n * y.n, d: x.d * y.d }, 12);
};
const over = (a: string, b: string): string => {
  const [x, y] = [ratioOf(a) ?? { n: 0n, d: 1n }, ratioOf(b) ?? { n: 1n, d: 1n }];
  return roundedText({ n: x.n * y.d, d: x.d * y.n }, 12);
};

/**
 * `wrong` without a town or a postcode; without a street it may be a post box, or a large customer's own postcode.
 * Outside the EU a country may have no postcodes, or be one town: there it wants a look and no more. Ireland's are new.
 */
const unplaced = (one: ReadParty): Tone => {
  const anywhere = one.country !== '' && !isEu(one.country);
  return !anywhere && ((one.postcode === '' && one.country !== 'IE') || one.city === '') ? 'wrong' : 'look';
};
const placed = (one: ReadParty): boolean => one.street.length > 0 && one.postcode !== '' && one.city !== '';

/** A figure worked out to twelve places, without the zeros nobody wrote; two places stay. */
const plainly = (value: string): string => value.replace(/(\.\d\d\d*?)0+$/, '$1');

/** What the line's quantity, price and changes come to. */
function lineSum(line: ReadLine): string {
  const gross = line.per === '' || isZero(line.per) ? times(line.quantity, line.price) : over(times(line.quantity, line.price), line.per);
  return line.changes.reduce((so, one) => (one.added ? sum([so, one.amount]) : differenceText(so, one.amount, 12)), gross);
}

/** By kind of tax, and by rate where there is one: what the lines come to, and what the tax breakdown says. */
function groups({ changes, taxes }: ReadInvoice, lines: readonly ReadLine[]): { readonly category: string; readonly rate: string; readonly should: string; readonly is: string; readonly of: number }[] {
  const all = new Map<string, { readonly category: string; readonly rate: string; readonly should: string[]; readonly is: string[] }>();
  const at = ({ category, rate }: { readonly category: string; readonly rate: string }): { readonly should: string[]; readonly is: string[] } => {
    const its = FREE.has(category) ? '0' : roundedText(ratioOf(rate) ?? { n: 0n, d: 1n }, 12);
    const key = `${category} ${its}`;
    const known = all.get(key);
    if (known !== undefined) return known;
    const made = { category, rate: FREE.has(category) ? '0' : rate, should: [], is: [] };
    all.set(key, made);
    return made;
  };
  for (const line of lines) at(line).should.push(line.amount);
  for (const one of changes) at(one).should.push(one.added ? one.amount : differenceText('0', one.amount, 12));
  for (const one of taxes) at(one).is.push(one.net);
  return [...all.values()].map((one) => ({ category: one.category, rate: one.rate, should: sum(one.should), is: sum(one.is), of: one.should.length }));
}

export function check(invoice: ReadInvoice): readonly Finding[] {
  const out: Finding[] = [];
  const say = (holds: boolean, code: FindingCode, tone: Tone, values: Finding['values'] = {}): void => {
    if (!holds) out.push({ code, tone, values: values['is'] === undefined || values['should'] === undefined ? values : { ...values, is: plainly(values['is']), should: plainly(values['should']) } });
  };
  const { seller, buyer, totals, lines, taxes, changes } = invoice;
  const way = wayOf(invoice.type);
  // Of an invoice the customer writes about themself the seller is the one who was sent it: "your name" is the seller's.
  const [writer, reader] = way === 'paid' || way === 'return' ? [buyer, seller] : [seller, buyer];
  const profile = profileOf(invoice.guideline);
  // The two shortest profiles have no lines at all: that is said once, not point by point.
  const short = profile === 'minimum' || profile === 'basic-wl';
  const digits = currencyDigits(invoice.currency);
  /** Two of the last decimal: what rounding the price, and then the line, can come to. */
  const cents = roundedText({ n: 21n, d: 10n ** BigInt(digits + 1) }, digits + 1);
  const least = roundedText({ n: 1n, d: 10n ** BigInt(digits) }, digits);
  /** What a sum of so many amounts may be off by: less than this. */
  const room = (amounts: number): string => (profile === 'extended' ? sum([least, roundedText({ n: BigInt(amounts), d: 100n }, 2)]) : least);

  // ── is it one, and whose ──────────────────────────────────────────────────
  say(!short, 'short-profile', 'wrong');
  say(TYPES.has(invoice.type), 'type', 'look', { value: invoice.type });
  say(invoice.number !== '', 'no-number', 'wrong');
  say(invoice.issued !== '', 'no-issued', 'wrong');
  say(isCurrencyCode(invoice.currency), 'no-currency', 'wrong');
  say(writer.name !== '', 'no-seller', 'wrong');
  say(placed(writer), 'no-seller-address', unplaced(writer));
  say(seller.vatId !== '' || seller.taxNumber !== '' || (invoice.agent !== null && invoice.agent.vatId !== ''), 'no-seller-tax', seller.country === '' || isEu(seller.country) ? 'wrong' : 'look');
  // BR-CO-26: a tax number alone does not say to a program who it was. The official check refuses that, the law does not.
  // The number it takes direct debits with may stand among the seller's own, and is none.
  say(seller.taxNumber === '' || seller.vatId !== '' || seller.legalId !== '' || seller.ids.some((id) => !isCreditorId(id)), 'no-seller-id', 'look');
  say(reader.name !== '', 'no-buyer', 'wrong');
  say(placed(reader), 'no-buyer-address', unplaced(reader));
  const served = invoice.delivered !== '' || invoice.from !== '' || invoice.to !== '' || (lines.length > 0 && lines.every((line) => line.apart || line.from !== '' || line.to !== ''));
  say(served || short, 'no-service', 'look');
  if (!short) {
    say(lines.length > 0, 'no-lines', 'wrong');
    say(lines.every((line) => line.name !== ''), 'no-line-text', 'wrong');
  }

  // ── the sums ──────────────────────────────────────────────────────────────
  // What is not there cannot be compared, and what was not compared is never passed over in silence.
  const missing: Missing[] = [];
  const lack = (holds: boolean, what: Missing): void => void (holds || missing.includes(what) || missing.push(what));
  const counted = lines.filter((line) => !line.apart);
  const named = (those: readonly ReadLine[]): Finding['values'] => ({ lines: those.slice(0, 5).map((line) => line.id).join(', ') + (those.length > 5 ? ' …' : '') });
  const gaps = new Set(counted.filter((line) => line.quantity === '' || line.price === '' || line.amount === '' || line.changes.some((one) => one.amount === '')));
  say(gaps.size === 0, 'line-gap', 'wrong', named([...gaps]));
  const units = new Set(counted.filter((line) => line.unit !== '' && line.perUnit !== '' && line.unit !== line.perUnit));
  say(units.size === 0, 'line-unit', 'look', named([...units]));
  const off = counted.filter((line) => !gaps.has(line) && !units.has(line) && !within(lineSum(line), line.amount, cents));
  say(off.length === 0, 'sum-line', 'wrong', named(off));
  const same = (a: string, b: string, amounts = 0): boolean => within(a, b, room(amounts));
  const every = lines.length + changes.length;

  const lineTotal = sum(counted.map((line) => line.amount));
  if (counted.length > 0 && totals.lines !== '') say(same(lineTotal, totals.lines, lines.length), 'sum-lines', 'wrong', { is: totals.lines, should: lineTotal });
  lack(totals.lines !== '' || short, 'lines');
  const less = sum(changes.filter((one) => !one.added).map((one) => one.amount));
  const more = sum(changes.filter((one) => one.added).map((one) => one.amount));
  lack(changes.every((one) => one.amount !== ''), 'changes');
  // BR-CO-11 and 12: each kind has a sum of its own, and may leave it out only where there is none of that kind.
  if (totals.less !== '') say(same(less, totals.less, changes.filter((one) => !one.added).length), 'sum-less', 'wrong', { is: totals.less, should: less });
  else lack(isZero(less), 'less');
  if (totals.more !== '') say(same(more, totals.more, changes.filter((one) => one.added).length), 'sum-more', 'wrong', { is: totals.more, should: more });
  else lack(isZero(more), 'more');
  if (totals.lines !== '' && totals.net !== '') {
    const net = sum([differenceText(totals.lines, less, 12), more]);
    say(same(net, totals.net, every), 'sum-net', 'wrong', { is: totals.net, should: net });
  }
  lack(totals.net !== '', 'net');

  lack(profile === 'minimum' || (taxes.length > 0 && taxes.every((one) => one.category !== '' && one.net !== '' && one.tax !== '')), 'taxes');
  if (taxes.length > 0 && totals.net !== '') {
    const bases = sum(taxes.map((one) => one.net));
    say(same(bases, totals.net, every), 'sum-bases', 'wrong', { is: totals.net, should: bases });
  }
  // The normal rate is one above zero (BR-S-05), those of the Canaries, Ceuta and Melilla may be zero (BR-IG-05, BR-IP-05);
  // the kinds without tax have none, and none is charged (BR-AE-09 and its like).
  const rated = [...taxes, ...counted, ...changes].filter((one) => one.category !== '' && !FREE.has(one.category));
  const unrated = rated.some((one) => one.rate === '' || (isZero(one.rate) && one.category !== 'L' && one.category !== 'M'));
  say(!unrated, 'no-rate', 'wrong');
  for (const one of taxes) {
    if (FREE.has(one.category)) {
      say((one.rate === '' || isZero(one.rate)) && (one.tax === '' || isZero(one.tax)), 'tax-on-none', 'wrong', { is: one.tax, rate: one.rate === '' ? '0' : one.rate, category: one.category });
      continue;
    }
    if (one.rate === '' || one.net === '' || one.tax === '') continue;
    const should = over(times(one.net, one.rate), '100');
    say(within(should, one.tax, '1'), 'sum-tax', 'wrong', { is: one.tax, should, rate: one.rate });
  }
  // BR-S-08 and its like: what is taxed at a rate is what the lines, reductions and extra charges at that rate come to.
  if (counted.length > 0) {
    const kinds = [...counted, ...changes].every((one) => one.category !== '');
    lack(kinds, 'kinds');
    if (kinds && !unrated && taxes.length > 0)
      for (const { of, ...one } of groups(invoice, counted)) say(within(one.should, one.is, profile === 'extended' && of >= 100 ? room(of) : '1'), 'sum-group', 'wrong', one);
  }
  const taxSum = sum(taxes.map((one) => one.tax));
  if (totals.tax !== '') {
    if (taxes.length > 0) say(same(taxSum, totals.tax), 'sum-taxes', 'wrong', { is: totals.tax, should: taxSum });
  } else lack(isZero(taxSum), 'tax');

  if (totals.net !== '' && totals.gross !== '') {
    const gross = sum([totals.net, totals.tax === '' ? taxSum : totals.tax]);
    say(same(gross, totals.gross, every), 'sum-gross', 'wrong', { is: totals.gross, should: gross });
  }
  lack(totals.gross !== '', 'gross');
  say(totals.due !== '', 'no-total', 'wrong');
  if (totals.gross !== '' && totals.due !== '') {
    const due = sum([differenceText(totals.gross, totals.paid, 12), totals.rounding, ...invoice.collected.map((one) => one.amount)]);
    say(same(due, totals.due), 'sum-due', 'wrong', { is: totals.due, should: due });
  }
  say(missing.length === 0, 'no-sums', 'wrong', { missing: missing.join(' ') });

  // ── tax, numbers, days ────────────────────────────────────────────────────
  say(taxes.every((one) => !['E', 'AE', 'K', 'G', 'O'].includes(one.category) || one.reason !== '' || one.code !== ''), 'no-reason', 'wrong');
  const kind = (category: string): boolean => [...taxes, ...lines, ...changes].some((one) => one.category === category);
  const agentVat = invoice.agent?.vatId ?? '';
  // BR-AE-02 takes any number by which the two are known to a tax office or a register; BR-IC-02 only the VAT IDs.
  if (kind('AE')) say((seller.vatId !== '' || seller.taxNumber !== '' || agentVat !== '') && (buyer.vatId !== '' || buyer.legalId !== ''), 'both-vat', 'wrong');
  if (kind('K')) say((seller.vatId !== '' || agentVat !== '') && buyer.vatId !== '', 'eu-vat', 'wrong');
  for (const one of [seller, buyer]) {
    const vat = compactVatId(one.vatId);
    // Outside the EU a tax ID may look like anything.
    if (vat !== '' && (isEu(one.country) || one.country === '')) say(isVatId(vat), 'vat-form', 'look', { value: one.vatId });
  }
  for (const { iban } of invoice.payments) {
    const account = iban.replace(/\s+/g, '').toUpperCase();
    // No account number has a letter outside our alphabet. One that only looks like ours is there to be overlooked.
    if (/[^\x21-\x7e]/.test(account)) say(false, 'iban-letter', 'wrong', { value: iban });
    // What begins with a country and two digits means to be an IBAN; other accounts have other forms.
    else if (/^[A-Z]{2}\d{2}/.test(account)) say(isIban(account), 'iban-form', 'wrong', { value: iban });
  }
  if (isDay(invoice.due) && isDay(invoice.issued)) say(invoice.due >= invoice.issued, 'due-before', 'look');
  const strangers = invoice.currencies.filter((one) => one !== invoice.currency);
  say(strangers.length === 0, 'currency-mix', 'wrong', { value: strangers.slice(0, 5).join(', ') });

  // ── what the reading itself found odd ─────────────────────────────────────
  for (const what of ['figure', 'day', 'twice', 'hidden', 'long'] as const) {
    const those = invoice.doubts.filter((one) => one.what === what);
    if (those.length === 0) continue;
    const value = [...new Set(those.map((one) => (one.value === '' ? one.where : `${one.where}: ${one.value}`)))].slice(0, 5).join(' · ');
    say(false, what, what === 'long' ? 'look' : 'wrong', { value });
  }
  // No check can see whose account it is, and that is where the money goes.
  if (invoice.payments.some((one) => one.iban !== '') && isPositive(totals.due)) {
    if (way === 'pay') say(false, 'account', 'look');
    else if (way === 'paid') say(false, 'own-account', 'look');
  }
  return out.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'wrong' ? -1 : 1));
}
