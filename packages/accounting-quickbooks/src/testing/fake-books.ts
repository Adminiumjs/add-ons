/**
 * THE BOOKS INSIDE THE STAND-IN: one company's customers, items, invoices,
 * sales receipts, credit memos and payments, with the rules Intuit's reference
 * states. What its pages leave open is a guess here, and on the list of what
 * only the real service can prove.
 */
import type { FakeCompany } from './fake-quickbooks.ts';

export type Row = Record<string, unknown>;
const cents = (value: unknown): number => Math.round(Number(value ?? 0) * 100);
const ref = (row: Row | undefined, name: string): string | undefined => (row?.[name] as Row | undefined)?.['value'] as string | undefined;

export class Turned extends Error {
  readonly code: string;
  constructor(code: string, sentence: string) {
    super(sentence);
    this.code = code;
  }
}
const turn = (code: string, sentence: string): never => {
  throw new Turned(code, sentence);
};
export type Form = 'Invoice' | 'SalesReceipt' | 'CreditMemo' | 'Payment';

export class FakeBooks {
  readonly of: FakeCompany;
  readonly lists: Record<Form | 'Customer' | 'Item', Row[]> = { Customer: [], Item: [], Invoice: [], SalesReceipt: [], CreditMemo: [], Payment: [] };
  #serial = 100;
  constructor(of: FakeCompany) {
    this.of = of;
  }

  #new(body: Row): Row {
    this.#serial += 1;
    const now = new Date().toISOString().replace(/\.\d+Z$/, '-00:00');
    return { domain: 'QBO', sparse: false, Id: String(this.#serial), SyncToken: '0', MetaData: { CreateTime: now, LastUpdatedTime: now }, ...body };
  }
  touch(row: Row): void {
    row['SyncToken'] = String(Number(row['SyncToken']) + 1);
    row['MetaData'] = { ...(row['MetaData'] as Row), LastUpdatedTime: new Date().toISOString().replace(/\.\d+Z$/, '-00:00') };
  }
  row(list: Form | 'Customer' | 'Item', id: string | undefined): Row | undefined {
    return this.lists[list].find((one) => one['Id'] === id);
  }

  customer(body: Row): Row {
    const name = String(body['DisplayName'] ?? '');
    if (/[:\t\n]/.test(name) || name === '') turn('2040', 'Invalid String');
    if ([...this.lists.Customer.map((one) => String(one['DisplayName'])), ...(this.of.suppliers ?? [])].some((one) => one.toLowerCase() === name.toLowerCase())) turn('6240', 'Duplicate Name Exists Error');
    const email = (body['PrimaryEmailAddr'] as Row | undefined)?.['Address'];
    if (email !== undefined && !/^\S+@\S+\.\S+$/.test(String(email))) turn('2210', 'Invalid Email Address Format');
    const row = this.#new({ Active: true, Taxable: true, Balance: 0, CurrencyRef: { value: this.of.home }, ...body });
    this.lists.Customer.push(row);
    return row;
  }
  supplier(body: Row): Row {
    (this.of.suppliers ??= []).push(String(body['DisplayName']));
    return this.#new(body);
  }
  item(body: Row): Row {
    const name = String(body['Name'] ?? '');
    if (name === '' || name.length > 100 || name.includes(':')) turn('2050', 'Invalid String Length');
    if (this.lists.Item.some((one) => String(one['Name']).toLowerCase() === name.toLowerCase())) turn('6240', 'Duplicate Name Exists Error');
    const account = this.of.accounts.find((one) => one['Id'] === ref(body, 'IncomeAccountRef') && one['Active'] !== false);
    if (account === undefined) turn('2500', 'Invalid Reference Id');
    if (/Receivable|Payable|Credit Card/.test(String(account!['AccountType']))) turn('6430', 'Invalid account type used');
    const row = this.#new({ Active: true, Taxable: false, FullyQualifiedName: name, UnitPrice: 0, ...body });
    this.lists.Item.push(row);
    return row;
  }

  #open(day: string): void {
    if (this.of.closed !== undefined && day <= this.of.closed) turn('6210', 'Account Period Closed');
  }
  #customer(body: Row): Row {
    const row = this.row('Customer', ref(body, 'CustomerRef'));
    if (row === undefined || row['Active'] === false) turn('6250', 'InvalidSalesCustomer');
    return { value: row!['Id'], name: row!['DisplayName'] };
  }
  /** What the lines come to. The tax is QuickBooks' own, unless the document says another. */
  #sums(body: Row): Row {
    const us = this.of.country === 'US';
    const lines = (body['Line'] as Row[] | undefined) ?? [];
    if (lines.length === 0) turn('2020', 'Required param missing');
    if (us && body['GlobalTaxCalculation'] !== undefined) turn('2010', 'Request has invalid or unsupported property');
    const on = this.of.taxes;
    const [nets, taxable]: [Map<string, number>, { net: number }] = [new Map(), { net: 0 }];
    let net = 0;
    const Line = lines.map((one, at) => {
      const detail = one['SalesItemLineDetail'] as Row | undefined;
      const item = this.row('Item', ref(detail, 'ItemRef'));
      if (item === undefined || item['Active'] === false) turn('2500', 'Invalid Reference Id');
      const amount = cents(one['Amount']);
      net += amount;
      const code = ref(detail, 'TaxCodeRef');
      if (on && us) {
        if (code !== 'TAX' && code !== 'NON') turn('6100', 'Invalid Line TaxCode in the request');
        if (code === 'TAX') taxable.net += amount;
      } else if (on) {
        const found = this.of.codes.find((other) => other['Id'] === code && other['Active'] !== false);
        if (found === undefined) turn('6100', 'Invalid Line TaxCode in the request');
        for (const rate of this.#rates(found!)) nets.set(rate, (nets.get(rate) ?? 0) + amount);
      }
      return { Id: String(at + 1), LineNum: at + 1, ...one, SalesItemLineDetail: { ...detail, ItemRef: { value: item!['Id'], name: item!['Name'] } } };
    });
    const said = body['TxnTaxDetail'] as Row | undefined;
    let tax = 0;
    let TxnTaxDetail: Row = { TotalTax: 0 };
    if (on && us) {
      const group = this.of.codes.find((one) => one['Id'] === ref(said, 'TxnTaxCodeRef'));
      const percent = group === undefined ? 0 : this.#rates(group).reduce((sum, one) => sum + this.#percent(one), 0);
      tax = this.of.automatic === 'stubborn' || said?.['TotalTax'] === undefined ? Math.round((taxable.net * percent) / 100) : cents(said['TotalTax']);
      TxnTaxDetail = { ...(group === undefined ? {} : { TxnTaxCodeRef: { value: group['Id'] } }), TotalTax: tax / 100, TaxLine: [] };
    } else if (on) {
      const over = said?.['TaxLine'] as Row[] | undefined;
      const TaxLine = [...nets].map(([rate, sum]) => ({ Amount: Math.round((sum * this.#percent(rate)) / 100) / 100, DetailType: 'TaxLineDetail', TaxLineDetail: { TaxRateRef: { value: rate }, PercentBased: true, TaxPercent: this.#percent(rate), NetAmountTaxable: sum / 100 } }));
      if (over !== undefined) {
        const rates = over.map((one) => ref(one['TaxLineDetail'] as Row, 'TaxRateRef')!);
        if (rates.some((one) => this.of.rates.find((other) => other['Id'] === one)?.['DisplayType'] === 'ReadOnly')) turn('6000', 'Business Validation Error: Unexpected Internal Error. (-37100)');
        if (new Set(rates).size !== rates.length || [...nets.keys()].some((one) => !rates.includes(one)) || rates.some((one) => !nets.has(one))) turn('6470', 'TaxLiabilityAccount or TaxRateError');
        if (over.reduce((sum, one) => sum + cents(one['Amount']), 0) !== cents(said!['TotalTax'])) turn('6000', 'Business Validation Error');
        for (const one of TaxLine) one.Amount = Number(over.find((other) => ref(other['TaxLineDetail'] as Row, 'TaxRateRef') === one.TaxLineDetail.TaxRateRef.value)!['Amount']);
      }
      tax = TaxLine.reduce((sum, one) => sum + cents(one.Amount), 0);
      TxnTaxDetail = { TotalTax: tax / 100, TaxLine };
    }
    if (net + tax < 0) turn('2140', 'Invalid Amount');
    return { Line: [...Line, { Amount: net / 100, DetailType: 'SubTotalLineDetail', SubTotalLineDetail: {} }], TxnTaxDetail, TotalAmt: (net + tax) / 100 };
  }
  #rates(code: Row): string[] {
    return (((code['SalesTaxRateList'] as Row | undefined)?.['TaxRateDetail'] as Row[] | undefined) ?? []).map((one) => ref(one, 'TaxRateRef')!);
  }
  #percent(rate: string): number {
    return Number(this.of.rates.find((one) => one['Id'] === rate)?.['RateValue'] ?? 0);
  }
  #currency(body: Row): Row {
    const said = ref(body, 'CurrencyRef');
    if (said !== undefined && said !== this.of.home && this.of.currencies !== true) turn('2220', 'Invalid Currency Type');
    return this.of.currencies === true ? { CurrencyRef: { value: said ?? this.of.home }, ExchangeRate: body['ExchangeRate'] ?? 1 } : {};
  }

  form(name: 'Invoice' | 'SalesReceipt' | 'CreditMemo', body: Row): Row {
    const CustomerRef = this.#customer(body);
    const day = String(body['TxnDate']);
    this.#open(day);
    let number = body['DocNumber'] as string | undefined;
    if (number !== undefined && number.length > 21) turn('2050', 'Invalid String Length');
    if (!this.of.ownNumbers) number = String(1001 + this.lists[name].length);
    // Only where somebody switched the warning on.
    else if (this.of.warns && this.lists[name].some((one) => String(one['DocNumber']).toLowerCase() === String(number).toLowerCase())) turn('6140', 'Duplicate Document Number Error');
    const sums = this.#sums(body);
    const row = this.#new({ ...body, ...this.#currency(body), DocNumber: number, CustomerRef, ...sums, ...(name === 'SalesReceipt' ? { Balance: 0 } : { Balance: sums['TotalAmt'] }), ...(name === 'CreditMemo' ? { RemainingCredit: sums['TotalAmt'] } : {}), ...(name === 'Invoice' ? { LinkedTxn: [] } : {}), EmailStatus: 'NotSet', PrintStatus: 'NeedToPrint' });
    this.lists[name].push(row);
    return row;
  }
  payment(body: Row): Row {
    const CustomerRef = this.#customer(body);
    this.#open(String(body['TxnDate']));
    if (body['TotalAmt'] === undefined) turn('6000', 'You must set a transaction amount.');
    const into = this.of.accounts.find((one) => one['Id'] === ref(body, 'DepositToAccountRef'));
    if (body['DepositToAccountRef'] !== undefined && !/^(Bank|Other Current Asset)$/.test(String(into?.['AccountType']))) turn('2500', 'Invalid Reference Id');
    let left = cents(body['TotalAmt']);
    const moves = ((body['Line'] as Row[] | undefined) ?? []).map((line) => {
      const link = (line['LinkedTxn'] as Row[])[0]!;
      const list = link['TxnType'] as Form;
      const on = this.lists[list]?.find((one) => one['Id'] === link['TxnId']);
      if (on === undefined || ref(on, 'CustomerRef') !== CustomerRef['value']) turn('620', 'Txn ID Cannot Be Linked');
      const amount = cents(line['Amount']);
      if (cents(on!['Balance']) < amount || amount <= 0) turn('6000', 'Business Validation Error: the amount is more than what is open');
      left -= list === 'CreditMemo' ? -amount : amount;
      return { on: on!, amount };
    });
    if (left < 0) turn('6000', 'Business Validation Error: more was set off than was received');
    const row = this.#new({ ...body, ...this.#currency(body), CustomerRef, UnappliedAmt: left / 100, DepositToAccountRef: body['DepositToAccountRef'] ?? { value: '4' } });
    for (const { on, amount } of moves) {
      on['Balance'] = (cents(on['Balance']) - amount) / 100;
      if (on['RemainingCredit'] !== undefined) on['RemainingCredit'] = on['Balance'];
      if (on['LinkedTxn'] !== undefined) (on['LinkedTxn'] as Row[]).push({ TxnId: row['Id'], TxnType: 'Payment' });
      this.touch(on);
    }
    this.lists.Payment.push(row);
    return row;
  }

  /** Somebody voids one on the screen: every amount becomes nought, and the note says so. */
  void(name: Form, id: string): void {
    const row = this.row(name, id)!;
    for (const line of (row['Line'] as Row[] | undefined) ?? []) line['Amount'] = 0;
    Object.assign(row, { TotalAmt: 0, Balance: 0, PrivateNote: `Voided${row['PrivateNote'] === undefined ? '' : ` - ${String(row['PrivateNote'])}`}` }, row['TxnTaxDetail'] === undefined ? {} : { TxnTaxDetail: { TotalTax: 0 } });
    this.touch(row);
  }
  /** Somebody deletes one: nothing of it is left. */
  remove(name: Form, id: string): void {
    this.lists[name].splice(this.lists[name].indexOf(this.row(name, id)!), 1);
  }
  /** Somebody changes one there. A customer who owes something is not put away from outside, and one who is loses the name. */
  update(list: Form | 'Customer', row: Row, body: Row): Row {
    const { Id, SyncToken: _token, sparse, ...change } = body;
    if (list === 'Customer') {
      if (change['Active'] === false && this.lists.Invoice.some((one) => ref(one, 'CustomerRef') === Id && cents(one['Balance']) > 0)) turn('6220', 'Delete List Has Balance Error');
      const name = change['DisplayName'];
      if (name !== undefined && this.lists.Customer.some((one) => one !== row && one['DisplayName'] === name)) turn('6240', 'Duplicate Name Exists Error');
      if (sparse !== true) for (const one of ['PrimaryEmailAddr', 'BillAddr', 'PrimaryTaxIdentifier']) if (change[one] === undefined) delete row[one];
      if (change['Active'] === false) this.putAway(String(Id));
    }
    Object.assign(row, change);
    this.touch(row);
    return row;
  }
  /**
   * Somebody makes a customer inactive: QuickBooks puts "(deleted)" behind the name, so the name is free again.
   * With `renamed` false the name stays taken. `into`: merged into another, to whom the documents then belong.
   */
  putAway(id: string, renamed = true, into?: string): void {
    const row = this.row('Customer', id)!;
    Object.assign(row, { Active: false }, renamed ? { DisplayName: `${String(row['DisplayName'])} (deleted)` } : {});
    this.touch(row);
    if (into === undefined) return;
    const other = this.row('Customer', into)!;
    for (const list of ['Invoice', 'SalesReceipt', 'CreditMemo', 'Payment'] as const) for (const one of this.lists[list]) if (ref(one, 'CustomerRef') === id) one['CustomerRef'] = { value: into, name: other['DisplayName'] };
  }
  /** Somebody typed an invoice in there. The screen lets a number be used twice. */
  typed(input: { number: string; day: string; total: number; note?: string }): Row {
    const customer = this.lists.Customer.find((one) => one['DisplayName'] === 'Somebody Typed In') ?? this.customer({ DisplayName: 'Somebody Typed In' });
    const item = this.lists.Item.find((one) => one['Name'] === 'Hours') ?? this.item({ Name: 'Hours', Type: 'Service', IncomeAccountRef: { value: '79' } });
    const warns = this.of.warns;
    this.of.warns = false;
    try {
      return this.form('Invoice', { DocNumber: input.number, ...(input.note === undefined ? {} : { PrivateNote: input.note }), CustomerRef: { value: customer['Id'] }, TxnDate: input.day, Line: [{ DetailType: 'SalesItemLineDetail', Description: 'By hand', Amount: input.total / 100, SalesItemLineDetail: { ItemRef: { value: item['Id'] }, ...(this.of.taxes ? { TaxCodeRef: { value: this.of.country === 'US' ? 'NON' : '9' } } : {}) } }] });
    } finally {
      this.of.warns = warns;
    }
  }
}

/** The few questions this add-on asks, as Intuit's query page describes them; any other is refused loudly. */
export function answered(lists: Readonly<Record<string, readonly Row[]>>, query: string): { list: string; rows: Row[]; start: number } {
  const said = /^SELECT \* FROM (\w+)(?: WHERE (.*?))?(?: ORDERBY (\S+))? STARTPOSITION (\d+) MAXRESULTS (\d+)$/.exec(query);
  if (said === null) throw new Error(`The stand-in does not know this question: ${query}`);
  const [, list = '', where = '', order, start = '1', most = '100'] = said;
  const rows = lists[list];
  if (rows === undefined || Number(most) > 1000) throw new Error(`The stand-in has no list of this name: ${list}`);
  const field = (row: Row, path: string): string => {
    const value = path.split('.').reduce<unknown>((at, key) => (at as Row | undefined)?.[key], row);
    return typeof value === 'object' && value !== null ? String((value as Row)['value']) : String(value ?? '');
  };
  const TERM = /^\s*([A-Za-z.]+) (=|>=|IN|LIKE) (\((?:'(?:\\'|[^'\\])*'(?:, )?|true|false|, )+\)|'(?:\\'|[^'\\])*')\s*(?: AND |$)/;
  const terms: ((row: Row) => boolean)[] = [];
  for (let rest = where; rest !== '';) {
    const term = TERM.exec(rest);
    if (term === null) throw new Error(`The stand-in does not know this filter: ${rest}`);
    const [whole, path = '', sign, value = ''] = term;
    const values = [...value.matchAll(/'((?:\\'|[^'\\])*)'|\b(true|false)\b/g)].map((one) => (one[1] ?? one[2] ?? '').replaceAll('\\\'', '\'').toLowerCase());
    terms.push((row) => { const mine = field(row, path).toLowerCase(); return sign === 'LIKE' ? mine.includes(values[0]!.replaceAll('%', '')) : sign === '>=' ? Date.parse(mine.toUpperCase()) >= Date.parse(values[0]!.toUpperCase()) : values.includes(mine); });
    rest = rest.slice(whole.length);
  }
  const named = ['Customer', 'Item', 'Account', 'TaxCode'].includes(list) && !/\bActive\b/.test(where);
  const found = rows.filter((row) => (!named || row['Active'] !== false) && terms.every((one) => one(row)));
  if (order !== undefined) found.sort((a, b) => field(a, order).localeCompare(field(b, order)));
  return { list, rows: found.slice(Number(start) - 1, Number(start) - 1 + Number(most)), start: Number(start) };
}
