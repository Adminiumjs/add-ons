import { describe, expect, it } from 'vitest';

import { COMPLETE } from '../testing/einvoice-samples.ts';
import provider from '../server.ts';
import { check } from './check.ts';
import { openInvoice } from './open.ts';

const pdfOf = async (name: keyof typeof COMPLETE): Promise<Uint8Array> => {
  const files = await provider.render(COMPLETE[name]!);
  if (!Array.isArray(files)) throw new Error(String(name));
  return files.find((file) => (file as { original?: unknown }).original !== undefined)!.bytes as Uint8Array;
};

describe('the e-invoices this add-on makes', () => {
  it.each(Object.keys(COMPLETE))('%s is read out of its PDF, with nothing left over and nothing to find', async (name) => {
    const opened = openInvoice(await pdfOf(name));
    expect(opened.from).toBe('pdf');
    expect(opened.repaired).toBe(false);
    expect(opened.others).toEqual([]);
    expect(opened.found.map((one) => one.name)).toEqual(['factur-x.xml']);
    const { invoice } = opened.found[0]!;
    expect(invoice.rest).toEqual([]);
    expect(invoice.doubts).toEqual([]);
    expect(check(invoice).filter((one) => one.code !== 'account')).toEqual([]);
  });
});
