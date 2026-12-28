/**
 * WHAT DATEV'S OWN ACCOUNTS DO WITH TAX, for the accounts a sale can go to.
 * Read from DATEV's standard charts SKR 03 and SKR 04 for 2026 (Art.-Nr. 11174
 * and 11175): an account marked "AM" there works out the tax by itself, so a
 * tax key beside it, or another rate, would book a wrong tax without a word.
 * An account that is not named here is one the tax adviser made; nothing is
 * known of it, and it is taken as it is typed.
 */
export type Chart = '03' | '04';
type Spans = readonly (readonly [from: number, to?: number])[];

interface Known {
  /** Works out the tax by itself, at this rate. */
  automatic: Readonly<Record<'1900' | '700' | '0', Spans>>;
  /** For sales that need more than an amount and a rate: whose tax number, which country, a report of their own. */
  needsMore: Spans;
  /** Another rate, a margin scheme, a discount, the owner's own use, a purchase: never what a sale of these books is. */
  other: Spans;
  /** Has nothing to do with tax: a taxed sale there needs a tax key. */
  plain: Spans;
  /** Added up from the customers' or suppliers' own accounts. Nothing is booked there. */
  collective: Spans;
}

const KNOWN: Readonly<Record<Chart, Known>> = {
  '03': {
    automatic: {
      1900: [[8400, 8419], [1718], [8519], [2752]],
      700: [[8300, 8309], [8334], [1711]],
      0: [[8290], [1714], [8100, 8105], [8110], [8120], [8140], [8150], [8160], [8165], [8192], [2751], [8514, 8515]],
    },
    needsMore: [[8125], [8130], [8135], [8310, 8329], [8331], [8335, 8339], [8449]],
    other: [[1511, 1518], [1712], [1717], [3000, 3799], [8189, 8191], [8193, 8199], [8340, 8349], [8590, 8649], [8700, 8949]],
    plain: [[8200], [1590], [1710], [1719], [1792], [1796], [1000], [1200], [1360]],
    collective: [[1400], [1600]],
  },
  '04': {
    automatic: {
      1900: [[4400, 4419], [3272], [4569], [4862]],
      700: [[4300, 4309], [4334], [3260]],
      0: [[4290], [3264], [4100, 4105], [4110], [4120], [4140], [4150], [4160], [4165], [4184], [4564, 4565], [4861]],
    },
    needsMore: [[4125], [4130], [4135], [4310, 4329], [4331], [4335, 4339], [4449]],
    other: [[1181, 1186], [3261], [3270], [4133, 4134], [4136], [4139], [4340, 4349], [4600, 4799], [4834, 4836], [4841, 4849], [4865, 4867], [5110, 5954]],
    plain: [[4200], [1370], [3250], [3630], [3786], [1600], [1800], [1460]],
    collective: [[1200], [3300]],
  },
};

const within = (spans: Spans, account: number): boolean => spans.some(([from, to = from]) => account >= from && account <= to);

/** A longer account of the chart is the four digits with zeros behind them. */
export const standard = (four: string, digits: number): string => four.padEnd(digits, '0');
const fourOf = (account: string): number | null => (/^\d{4}0*$/.test(account) ? Number(account.slice(0, 4)) : null);

export type AccountIs = { is: 'automatic'; rateBp: number } | { is: 'needs-more' | 'other' | 'plain' | 'collective' | 'unknown' };
export function whatIs(chart: Chart, account: string): AccountIs {
  const four = fourOf(account);
  if (four === null) return { is: 'unknown' };
  const known = KNOWN[chart];
  for (const [rate, spans] of Object.entries(known.automatic)) if (within(spans, four)) return { is: 'automatic', rateBp: Number(rate) };
  if (within(known.needsMore, four)) return { is: 'needs-more' };
  if (within(known.collective, four)) return { is: 'collective' };
  if (within(known.plain, four)) return { is: 'plain' };
  return { is: within(known.other, four) ? 'other' : 'unknown' };
}

/** How the tax of a line gets into the books. `key`: what stands in the column of the tax key; empty where the account does it. */
export interface TaxCode {
  id: string;
  rateBp: number;
  key: string;
  name: string;
}
/** The keys 101 and 102 are DATEV's for 19 % and 7 % tax on sales; there are none for 0 %, so only an account that says so will do. */
export const TAX_CODES: readonly TaxCode[] = [
  { id: 'auto-19', rateBp: 1900, key: '', name: 'Automatikkonto 19 %' },
  { id: 'auto-7', rateBp: 700, key: '', name: 'Automatikkonto 7 %' },
  { id: 'auto-0', rateBp: 0, key: '', name: 'Konto ohne Steuer' },
  { id: 'key-101', rateBp: 1900, key: '101', name: 'Steuerschlüssel 101, 19 %' },
  { id: 'key-102', rateBp: 700, key: '102', name: 'Steuerschlüssel 102, 7 %' },
];
export const codeOf = (id: string | null): TaxCode | undefined => TAX_CODES.find((one) => one.id === id);

export type AccountProblem = 'account-not-a-number' | 'account-length' | 'account-of-a-customer' | 'account-collective' | 'account-needs-more' | 'account-other' | 'account-adds-tax' | 'account-other-rate' | 'account-key-twice' | 'account-without-tax' | 'no-such-tax-code';

/** Why a line cannot go to this account with this tax code. Null: nothing speaks against it. */
export function accountProblem({ chart, digits }: { chart: Chart; digits: number }, account: string, taxCode: string | null): AccountProblem | null {
  if (!/^\d+$/.test(account) || /^0+$/.test(account)) return 'account-not-a-number';
  if (account.length === digits + 1 && !account.startsWith('0')) return 'account-of-a-customer';
  if (account.length !== digits) return 'account-length';
  const code = taxCode === null ? null : codeOf(taxCode);
  if (code === undefined) return 'no-such-tax-code';
  const found = whatIs(chart, account);
  if (found.is === 'collective') return 'account-collective';
  if (found.is === 'needs-more') return 'account-needs-more';
  if (found.is === 'other') return 'account-other';
  if (found.is === 'automatic') {
    if (code === null) return found.rateBp === 0 ? null : 'account-adds-tax';
    if (code.key !== '') return 'account-key-twice';
    return code.rateBp === found.rateBp ? null : 'account-other-rate';
  }
  // Known for sure to work out nothing: without a key the tax would be missing from the books.
  return found.is === 'plain' && code !== null && code.key === '' && code.rateBp > 0 ? 'account-without-tax' : null;
}

/** The accounts of the chart to begin with. The tax adviser says whether they are the right ones here. */
const START: Readonly<Record<Chart, Readonly<Record<StartName, string>>>> = {
  '03': { sales1900: '8400', sales700: '8300', advance1900: '1718', advance700: '1711', advance: '1710', vouchers: '1796', till: '1000', transit: '1360', day: '1792' },
  '04': { sales1900: '4400', sales700: '4300', advance1900: '3272', advance700: '3260', advance: '3250', vouchers: '3786', till: '1600', transit: '1460', day: '3630' },
};
export type StartName = 'sales1900' | 'sales700' | 'advance1900' | 'advance700' | 'advance' | 'vouchers' | 'till' | 'transit' | 'day';
export const startAccount = (chart: Chart, digits: number, name: StartName): string => standard(START[chart][name], digits);
/** DATEV's own names for them, and what each is good for. */
export const START_ACCOUNTS: readonly { start: StartName; name: string; use: 'sales' | 'debt' | 'money' }[] = [
  { start: 'sales1900', name: 'Erlöse 19 % USt', use: 'sales' },
  { start: 'sales700', name: 'Erlöse 7 % USt', use: 'sales' },
  { start: 'advance1900', name: 'Erhaltene, versteuerte Anzahlungen 19 % USt', use: 'debt' },
  { start: 'advance700', name: 'Erhaltene, versteuerte Anzahlungen 7 % USt', use: 'debt' },
  { start: 'advance', name: 'Erhaltene Anzahlungen auf Bestellungen', use: 'debt' },
  { start: 'vouchers', name: 'Ausgegebene Geschenkgutscheine', use: 'debt' },
  { start: 'till', name: 'Kasse', use: 'money' },
  { start: 'transit', name: 'Geldtransit', use: 'money' },
];
