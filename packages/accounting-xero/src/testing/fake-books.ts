/**
 * THE BOOKS INSIDE THE STAND-IN: contacts, sales invoices, credit notes and
 * payments of one organisation, with the rules Xero's reference pages state.
 * The sentences of a refusal are ones Xero is known to use; their exact words
 * are to be proved there.
 */
import type { FakeOrganisation } from './fake-xero.ts';

type Row = Record<string, unknown>;
const id = (serial: number): string => `5f0c1a7e-0000-4000-8000-${String(serial).padStart(12, '0')}`;
const cents = (value: unknown): number => Math.round(Number(value ?? 0) * 100);
const dateOf = (day: string): string => `/Date(${String(Date.parse(`${day.slice(0, 10)}T00:00:00Z`))}+0000)/`;
const lockOf = (value: string | undefined): string => (value === undefined ? '' : new Date(Number(/-?\d+/.exec(value)![0])).toISOString().slice(0, 10));

/** An account keeps its id, whatever becomes of its code. */
const accountIds = new WeakMap<object, string>();
export const accountIdOf = (of: FakeOrganisation, account: FakeOrganisation['accounts'][number]): string => {
  const id = accountIds.get(account) ?? `ebd06280-af70-4bed-97c6-7451a454ad${String(10 + of.accounts.indexOf(account))}`;
  accountIds.set(account, id);
  return id;
};

export class Turned extends Error {}
const turn = (sentence: string): never => {
  throw new Turned(sentence);
};

export class FakeBooks {
  contacts: Row[] = [];
  invoices: Row[] = [];
  notes: Row[] = [];
  payments: Row[] = [];
  readonly of: FakeOrganisation;
  #serial = 0;
  constructor(of: FakeOrganisation) {
    this.of = of;
  }

  #new(): string {
    this.#serial += 1;
    return id(this.#serial);
  }
  touch(row: Row): void {
    row['UpdatedDateUTC'] = `/Date(${String(Date.now())}+0000)/`;
    row['at'] = Date.now();
  }
  /** Named by its id or its code; the id counts where both are there. */
  #account(said: Row, pays: boolean): { AccountID: string; Code: string } {
    const [id, code] = [said['AccountID'], said['AccountCode'] ?? said['Code']];
    const row = this.of.accounts.find((one) => (id === undefined ? one.Code === code : accountIdOf(this.of, one) === id));
    if (row === undefined && id !== undefined) return turn(pays ? 'Account could not be found' : `Account id '${String(id)}' is not a valid id for this document.`);
    if (row === undefined || row.Status === 'ARCHIVED' || (pays ? row.Type !== 'BANK' && row.EnablePaymentsToAccount !== true : row.Type === 'BANK')) turn(`Account code '${String(code)}' is not a valid code for this document.`);
    return { AccountID: accountIdOf(this.of, row!), Code: row!.Code ?? '' };
  }
  #open(day: string): void {
    for (const [lock, name] of [[lockOf(this.of.EndOfYearLockDate), 'end of year'], [lockOf(this.of.PeriodLockDate), 'period']] as const) if (day <= lock) turn(`The document date cannot be before the ${name} lock date, currently set at ${lock}`);
  }
  #lines(body: Row): { LineItems: Row[]; SubTotal: number; TotalTax: number; Total: number } {
    const items = (body['LineItems'] as Row[] | undefined) ?? [];
    if (items.length === 0) turn('One or more line items must be specified');
    let [net, tax] = [0, 0];
    const LineItems = items.map((one) => {
      const account = this.#account(one, false);
      const TaxType = one['TaxType'] ?? 'NONE';
      const rate = this.of.taxRates.find((other) => other['TaxType'] === TaxType && other['Status'] === 'ACTIVE');
      if (rate === undefined || rate['CanApplyToRevenue'] !== 'true') turn(`The TaxType code '${String(TaxType)}' does not exist or cannot be used for this type of transaction`);
      const amount = Math.round(cents(one['UnitAmount']) * Number(one['Quantity'] ?? 1));
      const taxed = one['TaxAmount'] === undefined ? Math.round((amount * Number(rate!['EffectiveRate'])) / 100) : cents(one['TaxAmount']);
      // Xero says so of what is approved.
      if (body['Status'] === 'AUTHORISED' && taxed !== 0 && (Math.sign(taxed) !== Math.sign(amount) || Math.abs(taxed) > Math.abs(amount))) turn('Tax amount must be between 0 and the line amount');
      net += amount;
      tax += taxed;
      return { LineItemID: this.#new(), Description: one['Description'], Quantity: Number(one['Quantity'] ?? 1), UnitAmount: cents(one['UnitAmount']) / 100, TaxType, TaxAmount: taxed / 100, LineAmount: amount / 100, AccountCode: account.Code, AccountID: account.AccountID, Tracking: [] };
    });
    if (net + tax < 0) turn('The invoice total must be greater than or equal to zero');
    return { LineItems, SubTotal: net / 100, TotalTax: tax / 100, Total: (net + tax) / 100 };
  }
  #contact(body: Row): Row {
    const asked = body['Contact'] as Row | undefined;
    // Named without an id: the one of that name, or a new one.
    const found = asked?.['ContactID'] === undefined && asked?.['Name'] !== undefined ? (this.contacts.find((one) => one['Name'] === asked['Name']) ?? this.contact({ Name: asked['Name'] })) : this.contacts.find((one) => one['ContactID'] === asked?.['ContactID']);
    if (found === undefined || found['ContactStatus'] !== 'ACTIVE') turn('The contact could not be found or is archived');
    return { ContactID: found!['ContactID'], ContactStatus: 'ACTIVE', Name: found!['Name'] };
  }

  contact(body: Row): Row {
    const same = (key: string) => body[key] !== undefined && this.contacts.some((one) => String(one[key] ?? '').toLowerCase() === String(body[key]).toLowerCase());
    if (same('Name') || same('ContactNumber')) turn(`The contact name ${String(body['Name'])} is already assigned to another contact. The contact name must be unique across all active contacts.`);
    if (body['EmailAddress'] !== undefined && !/^\S+@\S+\.\S+$/.test(String(body['EmailAddress']))) turn('Email address must be valid.');
    const row: Row = { ContactID: this.#new(), ContactStatus: 'ACTIVE', EmailAddress: '', ...body };
    this.touch(row);
    this.contacts.push(row);
    return row;
  }
  invoice(body: Row): Row {
    const day = String(body['Date']);
    if (this.invoices.some((one) => String(one['InvoiceNumber']).toLowerCase() === String(body['InvoiceNumber']).toLowerCase())) turn('Invoice # must be unique.');
    const Contact = this.#contact(body);
    if ((body['CurrencyCode'] ?? this.of.BaseCurrency) !== this.of.BaseCurrency) turn('Organisation is not subscribed to currency ' + String(body['CurrencyCode']));
    const sums = this.#lines(body);
    this.#open(day);
    const draft = body['Status'] !== 'AUTHORISED';
    const paid = !draft && sums.Total === 0;
    const row: Row = { Type: 'ACCREC', InvoiceID: this.#new(), InvoiceNumber: body['InvoiceNumber'], Reference: body['Reference'] ?? '', Payments: [], CreditNotes: [], AmountDue: sums.Total, AmountPaid: 0, AmountCredited: 0, SentToContact: false, CurrencyRate: 1, Contact, DateString: `${day}T00:00:00`, Date: dateOf(day), DueDate: dateOf(String(body['DueDate'] ?? day)), Status: draft ? 'DRAFT' : paid ? 'PAID' : 'AUTHORISED', LineAmountTypes: 'Exclusive', ...sums, CurrencyCode: body['CurrencyCode'] ?? this.of.BaseCurrency };
    this.touch(row);
    this.invoices.push(row);
    return row;
  }
  note(body: Row): Row {
    const day = String(body['Date']);
    if (this.notes.some((one) => String(one['CreditNoteNumber']).toLowerCase() === String(body['CreditNoteNumber']).toLowerCase())) turn('Credit Note # must be unique.');
    const Contact = this.#contact(body);
    const sums = this.#lines(body);
    this.#open(day);
    const row: Row = { CreditNoteID: this.#new(), CreditNoteNumber: body['CreditNoteNumber'], Type: 'ACCRECCREDIT', Reference: body['Reference'] ?? '', RemainingCredit: sums.Total, Allocations: [], Payments: [], Contact, DateString: `${day}T00:00:00`, Date: dateOf(day), Status: 'AUTHORISED', LineAmountTypes: 'Exclusive', ...sums, CurrencyCode: body['CurrencyCode'] };
    this.touch(row);
    this.notes.push(row);
    return row;
  }
  #less(row: Row, key: 'AmountDue' | 'RemainingCredit', amount: unknown, sentence: string): void {
    const left = cents(row[key]) - cents(amount);
    if (row['Status'] !== 'AUTHORISED' || left < 0 || cents(amount) <= 0) turn(sentence);
    row[key] = left / 100;
    if (left === 0) row['Status'] = 'PAID';
    this.touch(row);
  }
  allocate(note: string, body: Row): Row {
    const from = this.notes.find((one) => one['CreditNoteID'] === note);
    const to = this.invoices.find((one) => one['InvoiceID'] === (body['Invoice'] as Row)['InvoiceID']);
    if (from === undefined || to === undefined || (from['Contact'] as Row)['ContactID'] !== (to['Contact'] as Row)['ContactID']) return turn('The credit note could not be allocated');
    if (cents(from['RemainingCredit']) < cents(body['Amount'])) turn('The amount is greater than the remaining credit');
    this.#less(to, 'AmountDue', body['Amount'], 'The amount is greater than the amount outstanding');
    this.#less(from, 'RemainingCredit', body['Amount'], 'The amount is greater than the remaining credit');
    const row = { AllocationID: this.#new(), Amount: Number(body['Amount']), Date: from['Date'], Invoice: { InvoiceID: to['InvoiceID'], InvoiceNumber: to['InvoiceNumber'] } };
    (from['Allocations'] as Row[]).push(row);
    return row;
  }
  payment(body: Row): Row {
    const [invoice, note] = [body['Invoice'] as Row | undefined, body['CreditNote'] as Row | undefined];
    const on = invoice === undefined ? this.notes.find((one) => one['CreditNoteID'] === note?.['CreditNoteID']) : this.invoices.find((one) => one['InvoiceID'] === invoice['InvoiceID']);
    if (on === undefined) return turn('The invoice or credit note could not be found');
    const Account = this.#account(body['Account'] as Row, true);
    this.#open(String(body['Date']));
    this.#less(on, invoice === undefined ? 'RemainingCredit' : 'AmountDue', body['Amount'], 'Payment amount exceeds the amount outstanding on this document');
    const { LineItems: _lines, at: _at, ...short } = on;
    const row: Row = { PaymentID: this.#new(), Date: dateOf(String(body['Date'])), BankAmount: Number(body['Amount']), Amount: Number(body['Amount']), ...(body['Reference'] === undefined ? {} : { Reference: body['Reference'] }), CurrencyRate: 1, PaymentType: invoice === undefined ? 'ARCREDITPAYMENT' : 'ACCRECPAYMENT', Status: 'AUTHORISED', HasAccount: true, IsReconciled: false, Account, ...(invoice === undefined ? { CreditNote: short } : { Invoice: short }) };
    this.touch(row);
    this.payments.push(row);
    return row;
  }
  void(invoice: string): void {
    this.end(invoice, 'VOIDED');
  }
  /** Xero voids an approved invoice nothing was paid on, a day that comes to zero too, and deletes a draft. */
  end(invoice: string, status: unknown): Row {
    const row = this.invoices.find((one) => one['InvoiceID'] === invoice);
    if (row === undefined || (row['Status'] !== (status === 'VOIDED' ? 'AUTHORISED' : 'DRAFT') && !(status === 'VOIDED' && row['Status'] === 'PAID' && row['Total'] === 0)) || row['AmountDue'] !== row['Total']) return turn('Invoice not of valid status for modification');
    row['Status'] = status;
    row['AmountDue'] = 0;
    this.touch(row);
    return row;
  }
  /** Somebody typed one in there. */
  typed(input: { number: string; day: string; total: number; reference?: string }): Row {
    const contact = this.contacts.find((one) => one['Name'] === 'Somebody Typed In') ?? this.contact({ Name: 'Somebody Typed In' });
    return this.invoice({ InvoiceNumber: input.number, Reference: input.reference ?? 'by hand', Contact: contact, Status: 'AUTHORISED', Date: input.day, DueDate: input.day, CurrencyCode: this.of.BaseCurrency, LineItems: [{ Description: 'By hand', UnitAmount: input.total / 100, AccountCode: '200', TaxType: this.of.Version === 'AU' ? 'BASEXCLUDED' : 'NONE' }] });
  }
}

/** The few filters this add-on writes, as Xero reads them; any other is refused loudly. */
export function filtered(rows: readonly Row[], where: string | null): Row[] {
  if (where === null) return [...rows];
  const guarded = (path: string): boolean => where.includes(`${path}!=null AND`);
  const field = (row: Row, path: string): unknown => path.split('.').reduce<unknown>((at, key) => (at as Row | undefined)?.[key], row);
  const term = (text: string): ((row: Row) => boolean) => {
    const there = /^([A-Za-z.]+)!=null$/.exec(text.trim());
    if (there !== null) return (row) => (field(row, there[1]!) ?? '') !== '';
    const said = /^([A-Za-z.]+?)(?:==(?:guid\("([^"]*)"\)|"([^"]*)")|\.StartsWith\("([^"]*)"\))$/.exec(text.trim());
    if (said === null) throw new Error(`The stand-in does not know this filter: ${text}`);
    const [, path = '', guid, text2, start] = said;
    if (start !== undefined && !guarded(path) && rows.some((row) => (field(row, path) ?? '') === '')) turn('Where clause invocation error: Operations on optional fields must be preceded by a null guard, e.g. "[FieldName] != null AND [FieldName]..."');
    return (row) => (start !== undefined ? String(field(row, path) ?? '').startsWith(start) : String(field(row, path) ?? '').toLowerCase() === (guid ?? text2 ?? '').toLowerCase());
  };
  // Outside quotes only: a number may hold any of these.
  const split = (text: string, word: string): string[] => {
    const parts = [''];
    let quoted = false;
    for (let at = 0; at < text.length; at += 1) {
      if (text[at] === '"') quoted = !quoted;
      if (!quoted && text.startsWith(word, at)) {
        parts.push('');
        at += word.length - 1;
      } else parts[parts.length - 1] += text[at]!;
    }
    return parts;
  };
  const all = split(where, ' AND ').map((part) => {
    const bare = part.startsWith('(') && part.endsWith(')') ? part.slice(1, -1) : part;
    const any = split(bare, ' OR ').map(term);
    return (row: Row) => any.some((one) => one(row));
  });
  return rows.filter((row) => all.every((one) => one(row)));
}
