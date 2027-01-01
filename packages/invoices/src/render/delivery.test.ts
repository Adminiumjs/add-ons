/**
 * What the delivery of an order cost, on an invoice and on what takes one
 * back: a row of its own under the subtotal, so the lines, the delivery and
 * the tax come to the total; in the data of an e-invoice, a charge with its
 * tax. (A receipt's is held in `receipt.test.ts`.)
 */
import type { RenderedDocument, RenderInput } from '@adminium/add-on-host/contracts';
import { isDocumentError } from '@adminium/add-on-host/contracts';
import { describe, expect, it } from 'vitest';

import { describe as outlineOf } from '../kinds.ts';
import provider, { renderSync } from '../server.ts';
import { ask, COMPLETE, DELIVERED, DELIVERED_TWO_RATES, ownCredit, partCredit, subject, TWO_RATES } from '../testing/einvoice-samples.ts';

const DECODE = new TextDecoder();
async function draw(input: RenderInput): Promise<{ html: string; xml: string; files: readonly RenderedDocument[] }> {
  const files = await provider.render(input);
  if (isDocumentError(files)) throw new Error(files.detail);
  const pdf = DECODE.decode(files.find((file) => file.format === 'pdf')!.bytes);
  return { html: DECODE.decode(files.find((file) => file.format === 'html')!.bytes).replace(/[\u00a0\u202f]/g, ' '), xml: pdf.slice(pdf.indexOf('<?xml'), pdf.indexOf('</rsm:CrossIndustryInvoice>')), files };
}
/** The figures under the lines, in the order they are drawn. */
const ladder = (html: string) => [...html.matchAll(/<div class="row[^"]*"><span class="k">(.*?)<\/span><span class="fig">(.*?)<\/span><\/div>/g)].map((match) => [match[1], match[2]]);
/** Ten times as much: one of up to 250.00 is never held back. */
const tenfold = <T extends Record<string, unknown>>(row: T): T => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'number' && !/rate$/i.test(key) ? value * 10 : key === 'rate' ? (value as number) * 10 : value])) as T;
const codes = async (input: RenderInput) => ((await provider.check!(input)) ?? []).filter((one) => one.hint !== true && one.code !== 'issued-wrong').map((one) => one.code);

describe('the delivery on an invoice', () => {
  it.each(['invoice', 'credit-note'])('is a slot of the kind %s, with a rate of its own, both optional and in eight languages', (kind) => {
    for (const id of ['delivery', 'deliveryTaxRate']) {
      const slot = outlineOf(kind).slots.find((one) => one.id === id)!;
      expect(slot.required).toBe(false);
      for (const text of [slot.label, slot.help!]) expect(Object.values(text).filter((line) => line!.trim() !== '')).toHaveLength(8);
    }
  });

  it('is no slot of a quote', () => {
    expect(outlineOf('quote').slots.some((one) => one.id.startsWith('delivery'))).toBe(false);
  });

  it('leaves a quote alone whose record has figures of those names', () => {
    const page = (more: Record<string, unknown>) => {
      const files = renderSync({ kind: 'quote', subject: subject({ ...more, taxRate: 1900, subtotal: 7096, tax: 1348, total: 8444 }, { items: DELIVERED.lines }), formats: ['html'], paper: 'a4', settings: {} });
      if (isDocumentError(files)) throw new Error(files.detail);
      return DECODE.decode(files[0]!.bytes);
    };
    expect(page({ delivery: 650, deliveryTaxRate: 700 })).toBe(page({}));
  });

  it('has a row between the subtotal and the tax, and the rows come to the total', async () => {
    const { html } = await draw(COMPLETE['delivery']!);
    expect(ladder(html)).toEqual([['Zwischensumme', '70,96 €'], ['Versand', '6,50 €'], ['USt. 19 %', '14,72 €'], ['Gesamt', '92,18 €']]);
  });

  it('says its own rate where it has one, and the lines theirs', async () => {
    const { html } = await draw(COMPLETE['delivery-at-a-rate-of-its-own']!);
    expect(ladder(html)).toEqual([['Zwischensumme', '100,00 €'], ['Versand (USt. 19 %)', '6,50 €'], ['USt. 19 % auf 6,50 €', '1,24 €'], ['USt. 7 % auf 100,00 €', '7,00 €'], ['Gesamt', '114,74 €']]);
    expect(html).toContain('USt. 7 %</');
  });

  it.each(['delivery-among-two-rates', 'delivery-among-two-rates-by-line'])('is counted at its rate: %s', async (name) => {
    const { html } = await draw(COMPLETE[name]!);
    expect(ladder(html)).toEqual([['Zwischensumme', '200,00 €'], ['Versand (USt. 19 %)', '6,50 €'], ['USt. 19 % auf 106,50 €', '20,24 €'], ['USt. 7 % auf 100,00 €', '7,00 €'], ['Gesamt', '233,74 €']]);
  });

  it('prints the tax in one sum where nobody says how the delivery is taxed, and is no e-invoice then', async () => {
    const unsaid = ask(subject({ taxRate: null, ...tenfold({ ...DELIVERED_TWO_RATES, deliveryTaxRate: null }) }, { items: TWO_RATES.lines.map(({ qty, ...line }) => ({ ...tenfold(line), qty })) }));
    const { original: _, ...plain } = unsaid;
    expect(ladder((await draw(plain)).html)).toEqual([['Zwischensumme', '2.000,00 €'], ['Versand', '65,00 €'], ['USt.', '272,40 €'], ['Gesamt', '2.337,40 €']]);
    expect(await codes(unsaid)).toContain('line-tax');
    const reason = (await provider.check!(unsaid)).find((one) => one.code === 'line-tax');
    expect(reason!.text['de-DE']).toContain('Versand');
  });

  it('is not asked for its rate where all lines have one and the same', async () => {
    const lines = TWO_RATES.lines.map((line) => ({ ...line, taxRate: 1900, tax: 1900 }));
    const input = ask(subject({ taxRate: null, subtotal: 20_000, delivery: 650, tax: 3924, total: 24_574 }, { items: lines }));
    expect(await codes(input)).toEqual([]);
    expect(ladder((await draw(input)).html)[2]).toEqual(['USt. 19 % auf 206,50 €', '39,24 €']);
  });

  it('changes not one byte where there is none', () => {
    const bytes = (fields: Record<string, unknown>) => {
      const files = renderSync({ kind: 'invoice', subject: subject(fields), formats: ['html', 'pdf'], paper: 'a4', settings: {} });
      if (isDocumentError(files)) throw new Error(files.detail);
      return files.map((file) => DECODE.decode(file.bytes));
    };
    for (const delivery of [null, 0, '']) expect(bytes({ delivery, deliveryTaxRate: 1900 })).toEqual(bytes({}));
  });
});

describe('the delivery in the data of an e-invoice', () => {
  it('is a charge with its tax, in the net the tax is on and not in the sum of the lines', async () => {
    const { xml } = await draw(COMPLETE['delivery']!);
    expect(xml).toContain(
      '<ram:SpecifiedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>true</udt:Indicator></ram:ChargeIndicator><ram:ActualAmount>6.50</ram:ActualAmount><ram:ReasonCode>DL</ram:ReasonCode><ram:Reason>Versand</ram:Reason><ram:CategoryTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>19</ram:RateApplicablePercent></ram:CategoryTradeTax></ram:SpecifiedTradeAllowanceCharge>',
    );
    expect(xml).toContain('<ram:LineTotalAmount>70.96</ram:LineTotalAmount><ram:ChargeTotalAmount>6.50</ram:ChargeTotalAmount><ram:TaxBasisTotalAmount>77.46</ram:TaxBasisTotalAmount>');
    expect(xml).toContain('<ram:CalculatedAmount>14.72</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode><ram:BasisAmount>77.46</ram:BasisAmount>');
  });

  it('says what is taken off as that', async () => {
    const { xml } = await draw(COMPLETE['delivery-below-nothing']!);
    expect(xml).toContain('<udt:Indicator>false</udt:Indicator></ram:ChargeIndicator><ram:ActualAmount>5.00</ram:ActualAmount><ram:Reason>');
    expect(xml).toContain('<ram:AllowanceTotalAmount>5.00</ram:AllowanceTotalAmount>');
  });

  it('says none where there is none', async () => {
    expect((await draw(COMPLETE['usual']!)).xml).not.toMatch(/ChargeTotalAmount|AllowanceTotalAmount/);
  });

  it('is held back where the delivery is in the subtotal as well, or not in the total', async () => {
    const of = (fields: Record<string, unknown>) => codes(ask(subject({ ...tenfold(DELIVERED.figures), ...fields }, { items: DELIVERED.lines.map(tenfold) })));
    expect(await of({})).toEqual([]);
    expect(await of({ subtotal: 77_460 })).toEqual(['sum', 'total']);
    expect(await of({ total: 85_680 })).toEqual(['total']);
    // Its tax does not follow from its rate: 7 % of 65.00 is 4.55.
    const two = tenfold({ ...DELIVERED_TWO_RATES, deliveryTaxRate: 700, taxBy: undefined, tax: 2900, total: 23_550 });
    expect(await codes(ask(subject({ taxRate: null, ...two }, { items: TWO_RATES.lines.map(({ qty, ...line }) => ({ ...tenfold(line), qty })) })))).toEqual(['tax']);
  });
});

describe('what takes back an invoice with a delivery', () => {
  it('takes it back whole as it was', async () => {
    const { html, xml } = await draw(COMPLETE['cancellation-with-delivery']!);
    expect(ladder(html).slice(0, 3)).toEqual([['Zwischensumme', '70,96 €'], ['Versand', '6,50 €'], ['USt. 19 %', '14,72 €']]);
    expect(xml).toContain('<ram:ChargeTotalAmount>6.50</ram:ChargeTotalAmount>');
  });

  it('counts it at its rate in a note on a part, and the notes come to the invoice in the end', async () => {
    const notes = [{ number: 'CN-0001', issuedOn: '2027-01-14', amount: 5000 }, { number: 'CN-0002', issuedOn: '2027-01-15', amount: 18_374 }];
    const sums = { '19': 0, '7': 0 } as Record<string, number>;
    for (const at of [0, 1]) {
      const { html } = await draw(ask(partCredit(at, notes, { lines: TWO_RATES.lines, figures: DELIVERED_TWO_RATES }), { kind: 'credit-note', original: { others: [{ kind: 'invoice', format: 'zugferd', profile: 'en16931', number: 'INV-0042' }] } }));
      // Its lines say what goes back at each rate; the delivery is in them and has no row of its own.
      expect(html).not.toContain('Versand');
      for (const [, rate, net] of html.matchAll(/USt\. (\d+) % auf ([\d.,]+) €/g)) sums[rate!]! += Math.round(Number(net!.replace('.', '').replace(',', '.')) * 100);
    }
    expect(sums).toEqual({ '19': 10_650, '7': 10_000 });
  });

  it('allows a coin for the delivery in an app’s own figures, and none for the note itself', async () => {
    const own = (tax1: number, credits: Record<string, unknown>[] | undefined, figures = TWO_RATES.figures) => {
      const one = ownCredit({ net1: 6000, tax1, taxRate1: 1900 }, 6000 + tax1, { lines: TWO_RATES.lines, figures });
      return ask(credits === undefined ? one : { ...one, collections: { ...one.collections, credits } }, { kind: 'credit-note', original: { others: [{ kind: 'invoice', format: 'zugferd', profile: 'en16931', number: 'INV-0042' }] } });
    };
    const itself = { number: 'CN-0001', issuedOn: '2027-01-14', amount: 7142 };
    expect(await codes(own(1141, [itself]))).toEqual([]);
    expect(await codes(own(1142, [itself]))).toEqual(['tax']);
    expect(await codes(own(1142, [itself, { ...itself, number: 'CN-0002' }]))).toEqual([]);
    expect(await codes(own(1142, [itself], DELIVERED_TWO_RATES))).toEqual([]);
  });
});
