/**
 * Writes every complete sample as the files a customer gets, for the official
 * checkers to read: `<name>.pdf`, and the invoice inside it as `<name>.xml`.
 *
 *   node --experimental-strip-types scripts/write-einvoices.mjs <empty folder>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import provider from '../dist/server.js';
import { COMPLETE } from '../src/testing/einvoice-samples.ts';

const out = process.argv[2];
mkdirSync(out, { recursive: true });
for (const [name, input] of Object.entries(COMPLETE)) {
  const files = await provider.render(input);
  const pdf = Array.isArray(files) ? files.find((file) => file.original?.format === 'zugferd') : undefined;
  if (pdf === undefined) throw new Error(`${name} is no e-invoice: ${Array.isArray(files) ? 'drawn plain' : files.detail}`);
  writeFileSync(join(out, `${name}.pdf`), pdf.bytes);
  const text = Buffer.from(pdf.bytes).toString('latin1');
  const from = text.indexOf('<?xml');
  writeFileSync(join(out, `${name}.xml`), Buffer.from(pdf.bytes).subarray(from, text.indexOf('</rsm:CrossIndustryInvoice>') + 27));
}
console.log(`${Object.keys(COMPLETE).length} e-invoices written to ${out}`);
