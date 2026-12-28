/**
 * TAX, WRITTEN SO THAT OUR FIGURE STANDS TO THE CENT.
 *
 * QuickBooks works tax out by itself unless it is told. Outside the United
 * States every line names a tax code, and each rate behind the codes gets the
 * amount we worked out. In the United States a line only says whether it is
 * taxed; the document names one code for all of them, and the whole tax.
 */
import { written } from './amounts.ts';
import type { Client } from './client.ts';
import type { Answer, BooksDocument, Refused, TaxCode } from './contract.ts';
import { refuse, refused } from './refusal.ts';
import { inside, isId, refOf, rowsOf, textOf, type Json, type Rules } from './wire.ts';

interface Rate {
  id: string;
  percent: number;
  /** QuickBooks set it up and lets nobody give it another amount. */
  fixed: boolean;
}
export interface Code extends TaxCode {
  rates: readonly Rate[];
  /** Said by QuickBooks itself: nothing on it is taxed. */
  untaxed: boolean;
}

const percentOf = (row: Json, day: string | null): number | null => {
  const said = row['RateValue'];
  if (typeof said === 'number' && Number.isFinite(said)) return said;
  const spans = (rowsOf(row['EffectiveTaxRate']) ?? []).filter((one) => typeof one['RateValue'] === 'number');
  const on = (one: Json, name: string): string => textOf(one[name], 40)?.slice(0, 10) ?? '';
  const now = day === null ? spans.find((one) => on(one, 'EndDate') === '') : spans.find((one) => on(one, 'EffectiveDate') <= day && (on(one, 'EndDate') === '' || day <= on(one, 'EndDate')));
  return now === undefined ? null : Number(now['RateValue']);
};

/** The codes a sale can have. `day`: with the rates of that day. */
export async function codesOf(client: Client, company: string, us: boolean, day: string | null = null): Promise<Answer<{ codes: Code[] }>> {
  const [rows, rates] = [await client.all(company, 'TaxCode', '', ''), await client.all(company, 'TaxRate', '', '')];
  if (refused(rows)) return rows;
  if (refused(rates)) return rates;
  const known = new Map(rates.rows.map((row) => [String(row['Id']), row]));
  const codes = rows.rows.flatMap((row): Code[] => {
    const id = textOf(row['Id'], 60);
    // Two words that only say taxed or not, and the leftover of an older way that takes no new document.
    if (id === null || !isId(id) || (us && row['TaxGroup'] !== true)) return [];
    const [sale, bought] = ['SalesTaxRateList', 'PurchaseTaxRateList'].map((name) => rowsOf(inside(row, name)['TaxRateDetail']) ?? []);
    if (sale!.length === 0 && (bought!.length > 0 || us)) return [];
    const parts = sale!.map((one): Rate | null => {
      const rate = known.get(refOf(one, 'TaxRateRef') ?? '');
      const percent = rate === undefined ? null : percentOf(rate, day);
      return rate === undefined || percent === null ? null : { id: String(rate['Id']), percent, fixed: textOf(rate['DisplayType'], 40) === 'ReadOnly' };
    });
    const whole = parts.every((one) => one !== null);
    const bp = whole ? Math.round(parts.reduce((sum, one) => sum + one.percent, 0) * 100) : null;
    const exact = whole && bp !== null && bp >= 0 && bp <= 100_000 && sale!.every((one) => (textOf(one['TaxTypeApplicable'], 40) ?? 'TaxOnAmount') === 'TaxOnAmount') && Math.abs(parts.reduce((sum, one) => sum + one.percent, 0) * 100 - bp) < 1e-6;
    return [{ id, name: textOf(row['Name'], 200) ?? id, rateBp: exact ? bp : null, active: row['Active'] !== false && row['Hidden'] !== true && whole, rates: whole ? parts : [], untaxed: row['Taxable'] === false }];
  });
  return { codes };
}

/** The code of a line that has nothing to do with tax, such as where the money went. Best the one that is on no tax return. */
export function outsideOf(codes: readonly Code[]): string | null {
  const free = codes.filter((one) => one.active && one.rateBp === 0);
  const found = free.find((one) => /\b(?:no|non)[ -]?(?:vat|gst|hst|tax)\b|out of scope|outside (?:the )?scope/i.test(one.name)) ?? free.find((one) => one.untaxed) ?? free.find((one) => /exempt/i.test(one.name));
  return found?.id ?? null;
}

/** An amount in as many parts as there are weights, to the cent; the last cents go where most was cut off. */
export function shared(amount: number, weights: readonly number[]): number[] {
  const all = weights.reduce((sum, one) => sum + one, 0);
  if (all === 0) return weights.map((_, at) => (at === 0 ? amount : 0));
  const exact = weights.map((one) => (amount * one) / all);
  const parts = exact.map(Math.trunc);
  const order = exact.map((one, at) => ({ at, cut: Math.abs(one - parts[at]!) })).sort((a, b) => b.cut - a.cut || a.at - b.at);
  for (let left = amount - parts.reduce((sum, one) => sum + one, 0), turn = 0; left !== 0; left -= Math.sign(left), turn += 1) parts[order[turn % order.length]!.at]! += Math.sign(left);
  return parts;
}

export interface Taxed {
  /** What each line names. Null: it says nothing of tax. */
  lines: readonly (string | null)[];
  /** Said for the whole document. */
  whole: Json;
}
const tax = (ref?: string): Refused => refuse('NOT_MATCHED', { part: 'tax', ...(ref === undefined ? {} : { ref }) });

/**
 * How the tax of these lines is written, or why it cannot be. Nothing has been
 * made yet. A line without a code is on no tax, such as where the money went.
 */
export async function taxOf(client: Client, company: string, rules: Rules, { day, decimals }: Pick<BooksDocument, 'day' | 'decimals'>, lines: readonly { net: number; tax: number; taxCode: string | null }[]): Promise<Answer<Taxed>> {
  const sum = lines.reduce((all, one) => all + one.tax, 0);
  const us = rules.country === 'US';
  const none = lines.map(() => null);
  if (!rules.taxes) {
    // Tax is not set up there: it would leave the tax out.
    const some = lines.find((one) => one.tax !== 0);
    if (some !== undefined) return tax(some.taxCode ?? undefined);
    return { lines: none, whole: us ? {} : { GlobalTaxCalculation: 'NotApplicable' } };
  }
  const said = await codesOf(client, company, us, day);
  if (refused(said)) return said;
  const codes = new Map(said.codes.filter((one) => one.active).map((one) => [one.id, one]));
  const wrong = lines.find((one) => one.taxCode !== null && !codes.has(one.taxCode));
  if (wrong !== undefined) return tax(wrong.taxCode!);

  if (us) {
    if (lines.some((one) => one.taxCode === null && one.tax !== 0)) return tax();
    const named = [...new Set(lines.flatMap((one) => one.taxCode ?? []))];
    // One document names one code there.
    if (named.length > 1) return tax(named[1]);
    const total = written(sum, decimals);
    if (total === null) return refuse('REFUSED');
    return { lines: lines.map((one) => (one.taxCode === null ? 'NON' : 'TAX')), whole: named.length === 0 ? {} : { TxnTaxDetail: { TxnTaxCodeRef: { value: named[0] }, TotalTax: total } } };
  }

  const outside = outsideOf(said.codes);
  if (outside === null) return tax();
  if (lines.some((one) => one.taxCode === null && one.tax !== 0)) return tax();
  /** What each rate comes to over the whole document: a rate is named once. */
  const rates = new Map<string, { rate: Rate; net: number; tax: number; code: string }>();
  for (const line of lines) {
    // Every rate of every code is named, also where it comes to nothing.
    const code = codes.get(line.taxCode ?? outside)!;
    if (code.rates.length === 0 && line.tax !== 0) return tax(code.id);
    const parts = shared(line.tax, code.rates.map((one) => one.percent));
    code.rates.forEach((rate, at) => {
      const held = rates.get(rate.id) ?? { rate, net: 0, tax: 0, code: code.id };
      rates.set(rate.id, { ...held, net: held.net + line.net, tax: held.tax + parts[at]! });
    });
  }
  const all = [...rates.values()];
  const whole = { GlobalTaxCalculation: 'TaxExcluded' };
  const named = lines.map((one) => one.taxCode ?? outside);
  if (all.some((one) => one.rate.fixed)) {
    // Its own sum is the only one it takes. Where ours is another, a person has to look.
    const off = all.find((one) => Math.sign(one.net) * Math.round((Math.abs(one.net) * one.rate.percent) / 100) !== one.tax);
    return off === undefined ? { lines: named, whole } : tax(off.code);
  }
  const TaxLine = all.map((one) => ({ Amount: written(one.tax, decimals), DetailType: 'TaxLineDetail', TaxLineDetail: { TaxRateRef: { value: one.rate.id }, PercentBased: true, TaxPercent: one.rate.percent, NetAmountTaxable: written(one.net, decimals) } }));
  const TotalTax = written(sum, decimals);
  if (TotalTax === null || TaxLine.some((one) => one.Amount === null || one.TaxLineDetail.NetAmountTaxable === null)) return refuse('REFUSED');
  return { lines: named, whole: all.length === 0 ? whole : { ...whole, TxnTaxDetail: { TotalTax, TaxLine } } };
}
