// @vitest-environment happy-dom
/** Every screen over the sample's books: what it says, what it offers, and what it asks for. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CHOICES, DocumentsPage, FilesPage, MatchingPage, QUICKBOOKS_GUIDE, StartPage, SwitchesPage, WORDS, XERO_GUIDE, type BooksPage, type BooksService } from '../index.ts';
import { DoorsContext, type BooksLine, type BooksLists, type Doors, type Entry } from '../doors.ts';
import { Sides } from '../parts/sides.tsx';
import { sampleBooks, type Sample, type SampleOptions } from '../sample/books.ts';
import { Refused, resetWorld, world } from '../testing/host.tsx';

const XERO: BooksService = { key: 'accounting-xero', name: 'Xero', kind: 'service', guide: XERO_GUIDE, home: 'https://go.xero.com', before: { title: 'xeroLimit', text: 'xeroLimitText' } };
const QUICKBOOKS: BooksService = { key: 'accounting-quickbooks', name: 'QuickBooks Online', kind: 'service', guide: QUICKBOOKS_GUIDE, ownCodes: { NON: 'noSalesTax', 'No tax': 'noTax' } };
const DATEV: BooksService = { key: 'accounting-datev', name: 'DATEV', kind: 'file' };
const PAGES = { start: StartPage, documents: DocumentsPage, matching: MatchingPage, switches: SwitchesPage, files: FilesPage } as const;
const NOW = new Date(2027, 5, 16, 9, 30).getTime();

const text = (): string => (document.body.textContent ?? '').replace(/\s+/g, ' ');
const button = (name: string | RegExp): HTMLButtonElement => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (name: string | RegExp): void => void fireEvent.click(button(name));
const dialog = () => within(screen.getByRole('dialog'));

function open(page: BooksPage, rest: string[] = [], options: SampleOptions = {}, over: Partial<Doors> = {}): Sample {
  const service = options.kind === 'file' ? DATEV : XERO;
  const sample = sampleBooks({ refuse: (status, message, reason) => new Refused(status, message, reason), ...options });
  world.key = service.key;
  world.splat = [`${service.key}-${page}`, ...rest].join('/');
  const Screen = PAGES[page];
  render(<DoorsContext.Provider value={{ ...sample, ...over }}><Screen service={service} /></DoorsContext.Provider>);
  return sample;
}
const wished = (sample: Sample): string[] => sample.asked.map((one) => one.what);
/** The sample's books with one thing changed. */
const withCompany = (options: SampleOptions, more: Record<string, unknown>): Partial<Doors> => {
  const sample = sampleBooks(options);
  return { state: async () => { const state = await sample.state(); return { ...state, company: { ...state.company!, ...more } }; } };
};
const QUIET = { waiting: 0, 'needs-you': 0, 'on-its-way': 0, sent: 13, changed: 0, 'left-out': 0 };
const RULES_ON = [{ rule: 'invoices', words: { key: 'invoices', app: null }, gear: 'self', sinceDay: null, waits: [] }];

beforeEach(() => {
  resetWorld();
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('start', () => {
  it('begins with choosing the books where there are none', async () => {
    open('start', [], { at: 'new' });
    await screen.findByRole('heading', { name: 'Connect your books' });
    press('Choose your books');
    expect(world.went).toEqual(['/add-ons/accounting-xero/accounting-xero-start/choose']);
  });
  it('says what needs the person, with the server’s own sentence and sum', async () => {
    open('start');
    await screen.findByRole('heading', { name: '2 entries need you' });
    await screen.findByText(/Order 1042: the app counts €48.00 as paid/);
    expect(text()).toContain('€986.50');
    expect(text()).not.toContain('Everything is sent');
  });
  it('says that everything is sent only once the comparison found nothing', async () => {
    const equal = { equal: true, say: 'Equal.', apps: [], undated: { count: 0, seen: 0, more: false } };
    const matched = async () => ({ lines: [] });
    open('start', [], {}, { ...withCompany({}, { counts: QUIET, rules: RULES_ON }), proof: async () => equal, lines: matched });
    await screen.findByRole('heading', { name: 'Everything is sent' });
    cleanup();
    open('start', [], {}, { ...withCompany({}, { counts: QUIET, rules: RULES_ON }), proof: async () => { throw new Refused(503, 'down'); }, lines: matched });
    await screen.findByRole('heading', { name: 'Nothing waits for you' });
    expect(text()).not.toContain('Everything is sent');
    cleanup();
    open('start', [], {}, { ...withCompany({}, { counts: QUIET, rules: RULES_ON }), proof: async () => ({ ...equal, undated: { count: 1, seen: 0, more: false } }), lines: matched });
    await screen.findByRole('heading', { name: 'There is something for you to see' });
  });
  it.each([
    ['sign-in', 'Sign in to Xero again', 'Sign in to Xero'],
    ['setup', 'Xero refused this server’s app', 'Open the guide'],
    ['company', 'The account that is signed in cannot reach Cafe Morgenrot', 'Sign in to Xero'],
    ['copied', 'Which of two servers may send?', 'This server sends from now on'],
    ['restored', 'A backup was put back', 'Go on'],
    ['stopped', 'Your books hold other figures than the ones we sent', 'I have looked, go on'],
    ['switched-off', 'The add-on is switched off', null],
    ['a-new-one', 'Nothing goes to your books right now', null],
  ])('stopped by %s: why, and the way out', async (hold, title, way) => {
    open('start', [], {}, withCompany({}, { hold }));
    await screen.findByRole('heading', { name: title });
    if (way !== null) button(way);
    expect(text()).toContain('5 entries wait.');
  });
  it('goes on with the stop it showed', async () => {
    const sample = open('start', [], {}, withCompany({}, { hold: 'restored' }));
    await screen.findByRole('heading', { name: 'A backup was put back' });
    press('Go on');
    await waitFor(() => expect(sample.asked).toEqual([{ what: 'go-on', with: 'restored' }]));
  });
  it('tells a bookkeeper that signing in is the owner’s', async () => {
    open('start', [], { me: { connect: false } }, withCompany({}, { hold: 'sign-in' }));
    await screen.findByRole('heading', { name: 'Sign in to Xero again' });
    expect(text()).toContain('The owner has to do this.');
    expect(screen.queryByRole('button', { name: 'Sign in to Xero' })).toBeNull();
  });
  it('leads to the add-on that has the books', async () => {
    const sample = sampleBooks();
    open('start', [], {}, { state: async () => { const state = await sample.state(); return { ...state, company: { ...state.company!, addOn: 'accounting-quickbooks' }, accounts: [{ ...state.accounts[0]!, key: 'accounting-quickbooks', name: 'QuickBooks' }] }; } });
    await screen.findByRole('heading', { name: 'Your books are open with QuickBooks' });
    press('Open QuickBooks');
    expect(world.went).toEqual(['/add-ons/accounting-quickbooks/accounting-quickbooks-start']);
  });
});

it('a copy of the add-on keeps its own address', async () => {
  open('start', [], { at: 'new' });
  await screen.findByRole('heading', { name: 'Connect your books' });
  cleanup();
  const { key } = XERO;
  world.key = `${key}~second`;
  render(<DoorsContext.Provider value={sampleBooks({ at: 'new' })}><StartPage service={XERO} /></DoorsContext.Provider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Choose your books' }));
  expect(world.went).toEqual(['/add-ons/accounting-xero~second/accounting-xero-start/choose']);
});

describe('who may not', () => {
  it.each([
    [401, 'You are signed out'],
    [404, 'You cannot see the books'],
    [403, 'You cannot see the books'],
    [500, 'This could not be loaded'],
  ])('%s', async (status, title) => {
    for (const page of ['start', 'documents', 'matching', 'switches', 'files'] as const) {
      open(page, [], {}, { state: async () => { throw new Refused(status, 'x'); } });
      await screen.findByText(title);
      cleanup();
    }
  });
  it('reads and changes nothing', async () => {
    const me = { manage: false, connect: false };
    open('switches', [], { me });
    await screen.findByText('You can look at everything here, but not change it.');
    for (const one of screen.getAllByRole('radio')) expect((one as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    open('documents', ['entry', 'stuck'], { me });
    await screen.findByText('What is wrong');
    expect(screen.queryByRole('button', { name: 'Leave it out' })).toBeNull();
    cleanup();
    open('matching', [], { me });
    await screen.findByText('You can look at everything here, but not change it.');
    expect(screen.queryAllByRole('combobox')).toEqual([]);
  });
  it('a screen of books that are not open leads to the start', async () => {
    open('documents', [], { at: 'new' });
    await screen.findByText('No books are open here yet');
  });
});

describe('connecting', () => {
  it('offers what there is, and gets the one that is not there from the add-ons', async () => {
    open('start', ['choose'], { at: 'new' });
    await screen.findByRole('region', { name: 'Xero' });
    fireEvent.click(within(screen.getByRole('region', { name: 'DATEV' })).getByRole('button', { name: 'Get the add-on' }));
    press('Choose Xero');
    expect(world.went).toEqual(['/studio/add-ons', '/add-ons/accounting-xero/accounting-xero-start/guide']);
  });
  it('one that is not released is offered only where it is installed, as its own package says', async () => {
    for (const one of CHOICES) {
      const { heldBack } = JSON.parse(readFileSync(join(import.meta.dirname, '../../..', one.key, 'package.json'), 'utf8')) as { heldBack?: string };
      expect(one.held, one.key).toBe(heldBack !== undefined);
    }
    const sample = sampleBooks({ at: 'new', kind: 'file' });
    open('start', ['choose'], { at: 'new', kind: 'file' }, { state: async () => ({ ...(await sample.state()), addOns: [], server: { address: null, name: 'laptop' } }) });
    await screen.findByRole('region', { name: /DATEV/ });
    await screen.findByRole('region', { name: 'Xero' });
    await screen.findByRole('region', { name: 'QuickBooks Online' });
    // Both need an address, and this server has none.
    expect(text()).toContain('This server has no address on the internet');
    expect(text()).toContain('One at a time');
  });
  it('without an address on the internet only a file can be chosen', async () => {
    const sample = sampleBooks({ at: 'new', kind: 'file' });
    open('start', ['choose'], { at: 'new', kind: 'file' }, { state: async () => ({ ...(await sample.state()), addOns: ['accounting-xero'], server: { address: null, name: 'laptop' } }) });
    await screen.findByText('This server has no address on the internet');
    const xero = within(screen.getByRole('region', { name: 'Xero' }));
    expect(xero.getByRole<HTMLButtonElement>('button').disabled).toBe(true);
    expect(button('Choose the file').disabled).toBe(false);
  });
  it('the guide takes the pair, and then signs in', async () => {
    const sample = open('start', ['guide'], { at: 'new' });
    await waitFor(() => expect(text()).toContain('https://office.example.com/x/connect/back'));
    expect(text()).not.toContain('These steps have not been tried');
    fireEvent.change(screen.getByLabelText('Client ID'), { target: { value: ' an-id ' } });
    fireEvent.change(screen.getByLabelText('Client secret'), { target: { value: 'short' } });
    press('Check');
    await screen.findByText('Xero does not know this pair');
    fireEvent.change(screen.getByLabelText('Client secret'), { target: { value: 'long enough' } });
    press('Check');
    await waitFor(() => expect(button('Sign in to Xero')).toBeTruthy());
    press('Sign in to Xero');
    await waitFor(() => expect(wished(sample)).toEqual(['save-app', 'save-app', 'sign-in']));
  });
  it('the guide of a service where nobody has walked it says so', async () => {
    world.key = QUICKBOOKS.key;
    world.splat = `${QUICKBOOKS.key}-start/guide`;
    const Start = PAGES.start;
    render(<DoorsContext.Provider value={sampleBooks({ at: 'new' })}><Start service={QUICKBOOKS} /></DoorsContext.Provider>);
    await screen.findByText('These steps have not been tried at QuickBooks Online yet');
  });
  it('the guide says it could not ask, and what may go wrong at Xero itself', async () => {
    open('start', ['guide'], { at: 'new' }, { saveApp: () => Promise.resolve({ known: null }) });
    fireEvent.change(await screen.findByLabelText('Client ID'), { target: { value: 'an-id' } });
    fireEvent.change(screen.getByLabelText('Client secret'), { target: { value: 'long enough' } });
    press('Check');
    await screen.findByText('Xero could not be asked');
    expect(screen.queryByText('Xero does not know this pair')).toBeNull();
    // Nothing was saved, so what was typed stays.
    expect(screen.getByLabelText<HTMLInputElement>('Client secret').value).toBe('long enough');
    for (const what of ['Xero shows an error instead of its sign-in', 'Your organisation is not in Xero’s list', 'You chose the wrong organisation', 'You did not allow access']) expect(screen.getByText(what).tagName).toBe('DT');
  });
  it('the limit of the smallest subscription is said by the guide, and by the switches until one is on', async () => {
    const limit = /approves only 20 invoices a month/;
    open('start', ['guide'], { at: 'new' });
    await screen.findByText(limit);
    cleanup();
    const { rules } = (await sampleBooks({}).state()).company!;
    open('switches', [], {}, withCompany({}, { rules: rules.map((one) => ({ ...one, gear: 'off' })) }));
    await screen.findByText(limit);
    cleanup();
    open('switches');
    await screen.findAllByRole('radiogroup');
    expect(screen.queryByText(limit)).toBeNull();
  });
  it('a company that is missing is chosen by signing in again', async () => {
    open('start', ['company'], { at: 'signed-in' });
    await screen.findByText(/Is your company missing here/);
    press('Sign in again');
    expect(world.went).toEqual(['/add-ons/accounting-xero/accounting-xero-start/guide']);
  });
  it('opens the company only once its name is typed', async () => {
    const sample = open('start', ['company'], { at: 'signed-in' });
    fireEvent.click(await screen.findByRole('radio', { name: 'Cafe Morgenrot' }));
    const name = screen.getByLabelText('Type its name, so nothing lands in the wrong books');
    fireEvent.change(name, { target: { value: 'Cafe Abendrot' } });
    await screen.findByText('In Xero it is called “Cafe Morgenrot”. Type it just like that.');
    expect(button('Yes, this is my company').disabled).toBe(true);
    fireEvent.change(name, { target: { value: 'Cafe Morgenrot' } });
    press('Yes, this is my company');
    await screen.findByText(/One sum your books need once/);
    expect(sample.asked).toEqual([{ what: 'open', with: { accountId: 'account', company: 'morgenrot', name: 'Cafe Morgenrot', startDay: '2027-06-01' } }]);
    expect(text()).toContain('€340.00');
  });
  it('a file’s books open once each field of the customers is agreed to', async () => {
    const sample = open('start', ['company'], { at: 'signed-in', kind: 'file' });
    fireEvent.change(await screen.findByLabelText('Type its number, so nothing lands in the wrong books'), { target: { value: '10042' } });
    fireEvent.click(screen.getByLabelText('Name'));
    expect(button('Yes, this is my company').disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Country'));
    press('Yes, this is my company');
    await waitFor(() => expect(sample.asked).toEqual([{ what: 'open', with: { addOn: 'demo-file', company: '10042', startDay: '2027-06-01', customer: ['name', 'country'] } }]));
  });
  it('closes only after saying so twice while something has no answer', async () => {
    const sample = open('start', ['company']);
    fireEvent.click(await screen.findByRole('button', { name: 'Close the books' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Close the books' }));
    await screen.findByText(/One entry has no answer yet/);
    expect(dialog().getByRole<HTMLButtonElement>('button', { name: 'Close the books' }).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Close all the same. I look in my books myself.'));
    fireEvent.click(dialog().getByRole('button', { name: 'Close the books' }));
    await waitFor(() => expect(sample.asked.map((one) => one.with)).toEqual([false, true]));
  });
});

describe('matching', () => {
  it('counts what is open, and keeps a choice at once', async () => {
    const sample = open('matching');
    await screen.findByText('7 of 8 matched');
    const cards = await screen.findByRole('combobox', { name: 'Account for Gift cards' });
    fireEvent.change(cards, { target: { value: '1719' } });
    await screen.findByText('Every line has its account, 8 of 8');
    expect(sample.asked).toEqual([{ what: 'match', with: [{ line: 'cards', account: '1719', taxCode: null }] }]);
  });
  it('takes the one tax code of a rate by itself', async () => {
    const sample = open('matching');
    fireEvent.change(await screen.findByRole('combobox', { name: 'Account for Sales at 19% · Point of Sale' }), { target: { value: '8300' } });
    await waitFor(() => expect(sample.asked).toEqual([{ what: 'match', with: [{ line: 'till:sales.1900', account: '8300', taxCode: 't19' }] }]));
  });
  it('a file’s accounts are typed', async () => {
    const sample = open('matching', [], { kind: 'file' });
    const field = await screen.findByRole('textbox', { name: 'Account for Cash' });
    fireEvent.change(field, { target: { value: '1001' } });
    fireEvent.blur(field);
    await waitFor(() => expect(sample.asked).toEqual([{ what: 'match', with: [{ line: 'cash', account: '1001', taxCode: null }] }]));
  });
  it('keeps every account of somebody who types faster than it is answered', async () => {
    const sample = open('matching', [], { kind: 'file' });
    await screen.findByRole('textbox', { name: 'Account for Cash' });
    for (const [name, value] of [['Cash', '1001'], ['Card', '1002'], ['Gift cards', '1003']] as const) {
      const field = screen.getByRole('textbox', { name: `Account for ${name}` });
      fireEvent.change(field, { target: { value } });
      fireEvent.blur(field);
    }
    await waitFor(() => expect(sample.asked.map((one) => (one.with as { line: string; account: string }[])[0])).toMatchObject([{ line: 'cash', account: '1001' }, { line: 'card', account: '1002' }, { line: 'cards', account: '1003' }]));
  });
  it('shows a day with both its sides, and sends nothing', async () => {
    const sample = open('matching', ['example']);
    await screen.findByText('How it would stand in your books');
    expect(within(screen.getByRole('region', { name: 'What you sold' })).getByText('€1,443.80')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'How it was paid' })).getByText('€911.60')).toBeTruthy();
    expect(sample.asked).toEqual([]);
  });
});

describe('tax that is not on a sale', () => {
  const CITY = { id: '7', name: 'New York City', rateBp: null, active: true };
  const NONE = { id: 'NON', name: 'No sales tax', rateBp: 0, active: true };
  const sale = (rateBp: number, taxCode: string | null): BooksLine => ({ line: `till:sales.${String(rateBp)}`, group: 'sales', taxed: true, rateBp, words: { key: 'sales', app: 'Point of Sale' }, account: taxCode === null ? null : '8400', taxCode });
  /** The page of an add-on that has codes of its own, with these lines and codes. */
  const show = (page: BooksPage, rest: string[], lines: BooksLine[], taxCodes: BooksLists['taxCodes'], over: Partial<Doors> = {}): Sample => {
    const sample = sampleBooks();
    world.key = QUICKBOOKS.key;
    world.splat = [`${QUICKBOOKS.key}-${page}`, ...rest].join('/');
    const Screen = PAGES[page];
    render(<DoorsContext.Provider value={{ ...sample, lines: async () => ({ lines }), lists: async (id) => ({ ...(await sample.lists(id)), taxCodes }), ...over }}><Screen service={QUICKBOOKS} /></DoorsContext.Provider>);
    return sample;
  };
  const tax = (rate: string) => screen.findByRole<HTMLSelectElement>('combobox', { name: `Tax code for Sales at ${rate} · Point of Sale` });
  const choose = async (rate: string) => void fireEvent.change(await screen.findByRole('combobox', { name: `Account for Sales at ${rate} · Point of Sale` }), { target: { value: '8400' } });

  it('is not offered for a sale without tax, and the one for that is taken by itself', async () => {
    const sample = show('matching', [], [sale(0, null)], [NONE, CITY]);
    await choose('0%');
    await waitFor(() => expect(sample.asked).toEqual([{ what: 'match', with: [{ line: 'till:sales.0', account: '8400', taxCode: 'NON' }] }]));
    expect([...(await tax('0%')).options].map((one) => one.text)).toEqual(['Choose a tax code', 'No sales tax']);
  });
  it('is never taken unasked where its rate is not known', async () => {
    const sample = show('matching', [], [sale(888, null)], [NONE, CITY]);
    await choose('8.88%');
    fireEvent.change(await tax('8.88%'), { target: { value: '7' } });
    await waitFor(() => expect(sample.asked).toEqual([{ what: 'match', with: [{ line: 'till:sales.888', account: '8400', taxCode: '7' }] }]));
  });
  it('where there is no other code, the page says so and keeps nothing', async () => {
    const sample = show('matching', [], [sale(0, null)], [CITY]);
    await choose('0%');
    await screen.findByText(/^Your books have no tax code for 0%/);
    expect(sample.asked).toEqual([]);
  });
  it('and was chosen before is asked for anew', async () => {
    show('matching', [], [sale(888, '7'), sale(0, '7')], [NONE, CITY]);
    await screen.findByText('1 of 2 matched');
    expect([(await tax('8.88%')).value, (await tax('0%')).value]).toEqual(['7', '']);
    expect(screen.getAllByText('Open')).toHaveLength(1);
  });
  it('the add-on’s own codes have their names in the reader’s language', async () => {
    world.locale = 'de-DE';
    show('matching', [], [sale(0, 'NON')], [NONE, CITY]);
    await waitFor(() => expect(text()).toContain('Keine Umsatzsteuer'));
    expect(text()).not.toContain('No sales tax');
  });

  const stuck = async (more: Partial<Entry>, sold: readonly (readonly [taxCode: string, tax: number])[] = [], state: Entry['state'] = 'needs-you', account = '8400'): Promise<Partial<Doors>> => {
    const view = await sampleBooks().entry('refused');
    return { entry: async () => ({ ...view, entry: { ...view.entry, state, say: 'The server’s own sentence.', ...more }, now: state === 'unsure' ? null : view.now, sides: { ...view.sides!, lines: sold.map(([taxCode, one], at) => ({ line: `invoices:sales.${String(at)}`, account, taxCode, net: 10_000, tax: one })) } }) };
  };
  it('the guide says what was not tried there', async () => {
    const sample = sampleBooks({ at: 'new' });
    show('start', ['guide'], [], [NONE], { ...sample });
    await waitFor(() => expect(text()).toContain('If QuickBooks comes to another tax than your document, sending stops after that document and you are told.'));
  });
  it('an entry that waits for it says why, and leads to the choice', async () => {
    show('documents', ['entry', 'refused'], [], [NONE, CITY], await stuck({ code: 'not-matched', part: 'tax', ref: '7' }, [['7', 888], ['7', 0]]));
    await screen.findByText('INV-0141 has sales without tax, and under Matching they were given “New York City”, which is a tax. Choose another tax code for them there, and INV-0141 can go.');
    expect(text()).not.toContain('It is right now');
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    press('Choose accounts');
    expect(world.went).toEqual(['/add-ons/accounting-quickbooks/accounting-quickbooks-matching']);
  });
  it.each([['once they have another', '7', [['7', 888], ['NON', 0]]], ['where the code is no such one', '5', [['5', 0]]], ['once nothing goes to a code that is gone', 'No tax', [['NON', 0]]]] as const)('it says so no longer %s', async (_name, ref, sold) => {
    show('documents', ['entry', 'refused'], [], [NONE, CITY, { id: '5', name: 'Tucson', rateBp: 910, active: true }], await stuck({ code: 'not-matched', part: 'tax', ref }, sold));
    await screen.findByText('The server’s own sentence.');
    expect(text()).toContain('It is right now. You can send it.');
  });
  it.each([['tax', 'No tax', [NONE, CITY]], ['tax', 'NON', [{ ...NONE, active: false }]], ['account', '8401', [NONE]]] as const)('an entry whose %s %s is not there any more leads to the choice, too', async (part, ref, codes) => {
    show('documents', ['entry', 'refused'], [], codes, await stuck({ code: 'not-matched', part, ref }, [[part === 'tax' ? ref : 'NON', 0]], 'needs-you', part === 'account' ? ref : '8400'));
    await screen.findByRole('button', { name: 'Choose accounts' });
    expect([text().includes('The server’s own sentence.'), text().includes('It is right now'), screen.queryByRole('button', { name: 'Send' })]).toEqual([true, false, null]);
  });
  it('an entry whose customer was not taken says so', async () => {
    show('documents', ['entry', 'refused'], [], [NONE], await stuck({ code: 'not-matched', part: 'party' }));
    await screen.findByText(/^QuickBooks Online did not take the customer of INV-0141\./);
    expect(text()).not.toContain('It is right now');
  });
  it.each([['credit', true], ['refund', true], ['invoice', false]])('while nobody knows, a %s says that it may only not be set off', async (kind, says) => {
    show('documents', ['entry', 'refused'], [], [NONE], await stuck({ kind }, [], 'unsure'));
    await screen.findByText('Nobody knows yet whether it arrived');
    expect(text().includes('INV-0141 may be there already and only not be set off yet.')).toBe(says);
  });
});

describe('switches', () => {
  const invoices = { rule: 'invoices', words: { key: 'invoices', app: null }, gear: 'off', sinceDay: null, waits: [], open: [] };
  const corrections = { ...invoices, rule: 'corrections', words: { key: 'corrections', app: null } };
  it('says that daily takings follow, where only invoices can go', async () => {
    open('switches', [], {}, withCompany({}, { rules: [invoices, corrections], questions: [] }));
    expect(await screen.findByText('Daily takings are not here yet')).toBeTruthy();
    expect(screen.getByText(/The other apps follow with their updates/)).toBeTruthy();
    expect(screen.getByRole('switch')).toBeTruthy();
  });
  it('says nothing of it once an app gives its days', async () => {
    open('switches');
    expect(await screen.findByText('Invoices')).toBeTruthy();
    expect(screen.queryByText('Daily takings are not here yet')).toBeNull();
  });
  it('has no empty box where no app has anything, here and on the first page', async () => {
    const none = withCompany({}, { rules: [], questions: [], counts: { ...QUIET, sent: 0 } });
    open('switches', [], {}, none);
    expect(await screen.findByText('None of your apps has anything for the books')).toBeTruthy();
    expect(screen.queryByText('Daily takings are not here yet')).toBeNull();
    expect([...document.querySelectorAll('.bc-card')].filter((one) => one.textContent === '')).toEqual([]);
    cleanup();
    open('start', [], {}, none);
    expect(await screen.findByText('None of your apps has anything for the books')).toBeTruthy();
    expect([...document.querySelectorAll('.bc-card')].filter((one) => one.textContent === '')).toEqual([]);
    expect(screen.queryByText('To the switches')).toBeNull();
  });
  it('asks for the tax rates before a shop is switched on', async () => {
    const sample = open('switches');
    const shop = within(await screen.findByRole('radiogroup', { name: 'Takings of Online Shop' }));
    fireEvent.click(shop.getByRole('radio', { name: 'I look first' }));
    expect(sample.asked).toEqual([]);
    fireEvent.click(dialog().getByRole('radio', { name: 'Yes, one rate for everything' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sample.asked).toEqual([{ what: 'answer', with: { question: 'one-rate:shop', answer: 'yes' } }, { what: 'turn', with: { rule: 'days:shop', gear: 'first' } }]));
    await screen.findByText(/One tax rate for everything: said by Lena Vogt on June 16/);
  });
  it('several rates: it cannot be sent, and says why', async () => {
    const sample = open('switches');
    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Takings of Online Shop' })).getByRole('radio', { name: 'By itself' }));
    fireEvent.click(dialog().getByRole('radio', { name: 'No, there are several' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    await screen.findByText('Cannot be sent');
    expect(wished(sample)).toEqual(['answer']);
  });
});

describe('documents', () => {
  it('begins with what needs the person, and shows more page by page', async () => {
    open('documents');
    await waitFor(() => expect(text()).toContain('Invoice INV-0141'));
    fireEvent.click(screen.getByRole('radio', { name: 'Sent 14' }));
    expect(world.went).toEqual(['/add-ons/accounting-xero/accounting-xero-documents/in/sent']);
    cleanup();
    open('documents', ['in', 'sent']);
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(11));
    press('Show more');
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(15));
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });
  it('one problem: what is wrong, what it does, and three ways on', async () => {
    const sample = open('documents', ['entry', 'stuck']);
    await screen.findByText('What it does to your books');
    expect(text()).toContain('The whole day, €986.50, is not in your books.');
    press('Open 1042');
    expect(world.went).toEqual(['/p/orders/r/1042']);
    press('Take it out of the day');
    fireEvent.click(dialog().getByRole('button', { name: 'Take it out of the day' }));
    await screen.findByRole('button', { name: 'Send' });
    expect(text()).toContain('€938.50');
    press('Send');
    await waitFor(() => expect(wished(sample)).toEqual(['without', 'send']));
    await screen.findByText('You don’t have to do anything. Xero answers in a moment.');
  });
  it('leaves out with a reason, and puts back', async () => {
    const sample = open('documents', ['entry', 'look']);
    fireEvent.click(await screen.findByRole('button', { name: 'Leave it out' }));
    fireEvent.click(dialog().getByRole('radio', { name: 'Another reason' }));
    expect(dialog().getByRole<HTMLButtonElement>('button', { name: 'Leave it out' }).disabled).toBe(true);
    fireEvent.change(dialog().getByLabelText('Reason'), { target: { value: 'A private party' } });
    fireEvent.click(dialog().getByRole('button', { name: 'Leave it out' }));
    await screen.findByText('Left out by Lena Vogt');
    press('Put it back');
    await waitFor(() => expect(sample.asked).toEqual([{ what: 'leave-out', with: { id: 'look', reason: 'A private party' } }, { what: 'put-back', with: 'look' }]));
  });
  it('says of a day left out before what it was, what it is, and what each answer does', async () => {
    const sample = open('documents', ['entry', 'difference'], { newer: true });
    const note = within(await screen.findByRole('region', { name: 'This day was left out before' }));
    expect(text()).toContain('Only the difference stands here.Reason: I enter it in my books by hand.');
    const rows = note.getAllByRole('row').map((row) => [...row.children].map((one) => one.textContent));
    expect(rows).toEqual([['What changed', 'Before', 'Now'], ['Total', '€333.00', '€333.00'], ['Tax', '€19.00', '€33.00'], ['Paid in advance or still owed', '€214.00', '€0.00'], ['Sales at 7%', '€0.00', '€200.00 + €14.00 Tax']]);
    expect(note.getAllByRole('listitem').map((one) => one.textContent!.slice(0, 34))).toEqual(['“Send” brings only the difference ', '“Leave it out” brings nothing into']);
    fireEvent.click(screen.getByRole('button', { name: 'Leave it out' }));
    expect(dialog().getByText('The difference will then not go to your books. You can put it back at any time.')).toBeTruthy();
    fireEvent.click(dialog().getByRole('button', { name: 'Leave it out' }));
    await screen.findByText('Left out by Lena Vogt');
    expect(screen.queryByRole('region', { name: 'This day was left out before' })).toBeNull();
    expect(wished(sample)).toEqual(['leave-out']);
  });
  it('names no button to a person who has none, and opens the day that was left out', async () => {
    open('documents', ['entry', 'difference'], { newer: true, me: { manage: false } });
    const note = within(await screen.findByRole('region', { name: 'This day was left out before' }));
    expect(note.queryAllByRole('listitem')).toEqual([]);
    fireEvent.click(note.getByRole('button', { name: 'Open the entry' }));
    expect(world.went.at(-1)).toContain('entry/day-out');
  });
  it('says nothing of it where the server does not, or says that it is not', async () => {
    const sample = sampleBooks({ newer: true });
    for (const changed of [undefined, null]) {
      open('documents', ['entry', 'difference'], {}, { entry: async (id) => { const { changed: _, ...rest } = await sample.entry(id); return changed === undefined ? rest : { ...rest, changed }; } });
      await screen.findByRole('button', { name: 'Send' });
      expect(text()).not.toContain('left out before');
      fireEvent.click(screen.getByRole('button', { name: 'Leave it out' }));
      expect(dialog().getByText(/will then not be in your books/)).toBeTruthy();
      cleanup();
    }
  });
  it('books on today what came too late, once the day was shown', async () => {
    const sample = open('documents', ['entry', 'refused']);
    fireEvent.click(await screen.findByRole('button', { name: 'Book it today' }));
    await dialog().findByText('June 16');
    fireEvent.click(dialog().getByRole('button', { name: 'Book it today' }));
    await waitFor(() => expect(sample.asked).toEqual([{ what: 'send', with: { id: 'refused', asDay: '2027-06-16' } }]));
  });
  it('a refusal is shown in the server’s words, and what stands there is read again', async () => {
    let read = 0;
    const sample = sampleBooks();
    open('documents', ['entry', 'look'], {}, { entry: (id) => { read += 1; return sample.entry(id); }, send: async () => { throw new Refused(409, 'This has changed meanwhile.', 'changed'); } });
    fireEvent.click(await screen.findByRole('button', { name: 'Send' }));
    await screen.findByText('This has changed meanwhile.');
    await waitFor(() => expect(read).toBeGreaterThan(1));
  });
  it('a question that is closed leads back to the button that asked it', async () => {
    open('documents', ['entry', 'stuck']);
    const opener = await screen.findByRole('button', { name: 'Leave it out' });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.click(dialog().getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });
  it('two presses send once', async () => {
    const sample = open('documents', ['entry', 'look']);
    const send = await screen.findByRole('button', { name: 'Send' });
    fireEvent.click(send);
    fireEvent.click(send);
    await screen.findByText('You don’t have to do anything. Xero answers in a moment.');
    expect(wished(sample)).toEqual(['send']);
  });
  it('sees to a line with a note, and takes it back', async () => {
    const sample = open('documents', ['compare']);
    fireEvent.click(await screen.findByRole('button', { name: 'Seen to it: 1031' }));
    fireEvent.change(dialog().getByLabelText('Note'), { target: { value: 'Put right on Monday' } });
    fireEvent.click(dialog().getByRole('button', { name: 'Seen to it' }));
    await screen.findByText(/Put right on Monday/);
    press('Take it back: 1031');
    await screen.findByRole('button', { name: 'Seen to it: 1031' });
    expect(sample.asked).toEqual([{ what: 'seen', with: { span: { from: '2027-06-01', to: '2027-06-30' }, rows: 1, note: 'Put right on Monday' } }, { what: 'not-seen', with: ['seen-1031'] }]);
  });
  it('gift cards stand against the books, with the figures behind the sentence', async () => {
    open('documents', ['compare'], { newer: true });
    const offers = within(await screen.findByRole('region', { name: 'Offers' }));
    expect(offers.getByText(/€35.00 differs, in Offers/)).toBeTruthy();
    expect(offers.getByText('12 gift card entries looked at')).toBeTruthy();
    const table = within(offers.getByRole('table', { name: 'Gift cards against your books' }));
    expect(table.getAllByRole('columnheader').map((one) => one.textContent)).toEqual(['App', 'On the cards', 'In your books', 'Not sent', 'Differs']);
    // What no row explains leads to no page, and can be seen to.
    expect(offers.queryByRole('button', { name: 'Offers' })).toBeNull();
    expect(offers.getByRole('button', { name: 'Seen to it: Offers' })).toBeTruthy();
    expect(offers.getByRole('button', { name: 'Seen to it: 7' })).toBeTruthy();
  });
  it('payments never entered are listed, and are nobody’s to see to', async () => {
    open('documents', ['compare'], { newer: true });
    const till = within(await screen.findByRole('region', { name: 'Point of Sale' }));
    expect(till.getByText('Payments never entered (1)')).toBeTruthy();
    expect(till.queryByRole('button', { name: 'Seen to it: 1061' })).toBeNull();
    cleanup();
    open('documents', ['compare']);
    await screen.findByRole('region', { name: 'Point of Sale' });
    expect(text()).not.toContain('never entered');
    cleanup();
    open('documents', ['entry', 'sent-3'], { newer: true });
    await screen.findByText('One sale of this day has payments that were never entered');
    expect(text()).toContain('€59.50');
  });
  it('a refund whose parts do not come to what it handed out is told in the server’s words, and leads to it', async () => {
    open('documents', ['entry', 'sent-3'], { newer: true });
    await screen.findByText('One refund doesn’t come to what it says came back');
    expect(text()).toContain('1058: the refund handed out €3.00 more than it says came back.');
    press('Open 1058');
    expect(world.went.at(-1)).toContain('1058');
    cleanup();
    // An older server does not say it.
    open('documents', ['entry', 'sent-3']);
    await screen.findByText('In your books');
    expect(text()).not.toContain('came back');
  });
  it('a test payment can be a real sale', async () => {
    const sample = open('documents', ['compare']);
    fireEvent.click(await screen.findByRole('button', { name: 'This was a real sale: 1020' }));
    await waitFor(() => expect(wished(sample)).toEqual(['real-sale']));
  });
  it('one whose customer was removed goes to the collective contact, where the server says it can', async () => {
    const books = sampleBooks();
    const one = (await books.entries('books', 'needs-you')).entries[0]!;
    const view = await books.entry(one.id);
    for (const [kind, name] of [['invoice', 'Send it to the collective contact'], ['credit', 'Send it without their name']] as const) {
      const now = { ok: false, why: 'stuck', seen: null, about: null, code: 'does-not-add-up', part: 'check', ref: 'customer-removed', rows: [], say: 'The customer was removed.' };
      const there = { ...view, entry: { ...view.entry, kind, there: false, unknown: false, code: 'does-not-add-up' }, now } as unknown as typeof view;
      const sample = open('documents', ['entry', one.id], {}, { entry: () => Promise.resolve({ ...there, collective: true as const }) });
      fireEvent.click(await screen.findByRole('button', { name }));
      await waitFor(() => expect(wished(sample)).toEqual(['collective-contact']));
      cleanup();
      open('documents', ['entry', one.id], {}, { entry: () => Promise.resolve(there) });
      await screen.findByText('The customer was removed.');
      expect(screen.queryByRole('button', { name })).toBeNull();
      cleanup();
    }
  });
  it('lines without a day stand beside the months', async () => {
    const sample = open('documents', ['compare', 'undated']);
    fireEvent.click(await screen.findByRole('button', { name: 'Seen to it: 1050' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Seen to it' }));
    await waitFor(() => expect(sample.asked).toEqual([{ what: 'seen', with: { span: null, rows: 1, note: null } }]));
  });
});

describe('a document that went, or waits', () => {
  it('shows both sides of a day that was sent, and what became of it', async () => {
    open('documents', ['entry', 'sent-3']);
    const paid = within(await screen.findByRole('region', { name: 'How it was paid' }));
    expect(paid.getByText('1360')).toBeTruthy();
    expect(text()).toContain(', takings of June 3');
    expect(text()).toContain('We look at it in Xero again');
    expect(button('Open it in Xero')).toBeTruthy();
    fireEvent.click(screen.getByText('3 records of the day are in it'));
    expect(text()).toContain('1041Sales at 19%€40.34 + €7.66 TaxPaid: Card€48.00');
  });
  it('puts no sum under how it was paid where the sides do not meet', async () => {
    open('documents', ['entry', 'stuck']);
    const sold = await screen.findByRole('region', { name: 'What you sold' });
    expect(sold.textContent).toContain('Total');
    expect(screen.getByRole('region', { name: 'How it was paid' }).textContent).not.toContain('Total');
  });
  it('a change made in the books is seen, and named no longer', async () => {
    const sample = open('documents', ['entry', 'changed']);
    await screen.findByText('Someone changed it in Xero');
    press('I have seen it');
    await waitFor(() => expect(sample.asked).toEqual([{ what: 'change-seen', with: { id: 'changed', change: 'changed:1' } }]));
    await waitFor(() => expect(screen.queryByText('Someone changed it in Xero')).toBeNull());
    expect(text()).toContain('The change was seen · Lena Vogt');
  });
  it('is not offered to somebody who may only read', async () => {
    open('documents', ['entry', 'changed'], { me: { manage: false } });
    await screen.findByText('Someone changed it in Xero');
    expect(screen.queryByRole('button', { name: 'I have seen it' })).toBeNull();
  });
  it('a payment waits for its invoice, and leads there', async () => {
    open('documents', ['in', 'on-its-way']);
    await waitFor(() => expect(text()).toContain('Payment P-0088, Seehotel Brandt'));
    expect(text()).toContain('Waits for its invoice');
    cleanup();
    open('documents', ['entry', 'pays']);
    await screen.findByText(/^Waits for: /);
    press('Open the entry');
    expect(world.went).toEqual(['/add-ons/accounting-xero/accounting-xero-documents/entry/moving']);
  });
});

describe('what was open before', () => {
  it('stands there before any switch is on, line by line, and follows the day in the field', async () => {
    open('start', ['company'], {}, withCompany({}, { counts: { ...QUIET, sent: 0 }, rules: [] }));
    await screen.findByRole('heading', { name: 'One sum your books need once' });
    expect(text()).toContain('Orders still open · Point of Sale3 orders, paid ahead or still owed€340.00');
    expect(text()).not.toContain('Left on gift cards');
    cleanup();
    open('start', ['company'], { newer: true });
    await screen.findByText(/Left on gift cards/);
    expect(text()).toContain('Left on gift cards · Offers4 cards with something left on them€120.00');
    fireEvent.change(screen.getByLabelText('Start day'), { target: { value: '2027-06-10' } });
    await screen.findByRole('heading', { name: 'Your books need no sum from here' });
  });
});

describe('the files of a month', () => {
  beforeEach(() => vi.setSystemTime(new Date(2027, 6, 2, 9)));
  it('wait their turn while something else is going on, and nobody is told', async () => {
    let asked = 0;
    const sample: Sample = open('files', ['2027-06'], { kind: 'file' }, {
      makeFiles: async (...args) => {
        asked += 1;
        if (asked === 2) throw new Refused(409, 'Something is going into the books right now.', 'busy');
        return sample.makeFiles(...args);
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Make the files' }));
    await screen.findByRole('dialog');
    fireEvent.click(dialog().getByRole('button', { name: 'Make them without these' }));
    await screen.findByRole('heading', { name: 'Your files are ready' }, { timeout: 4000 });
    expect(asked).toBe(3);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('are asked about with a button that can be pressed as soon as it is there', async () => {
    open('files', ['2027-06'], { kind: 'file' });
    const make = await screen.findByRole('button', { name: 'Make the files' });
    const seen: boolean[] = [];
    const watch = new MutationObserver(() => {
      const yes = [...document.querySelectorAll('button')].find((one) => one.textContent === 'Make them without these');
      if (yes !== undefined) seen.push(yes.disabled);
    });
    watch.observe(document.body, { childList: true, subtree: true, attributes: true });
    fireEvent.click(make);
    await screen.findByRole('dialog');
    await waitFor(() => expect(seen).toContain(false));
    watch.disconnect();
    expect(seen).not.toContain(true);
  });
  it('are made with a word about what is missing, and stay once handed over', async () => {
    const sample = open('files', ['2027-06'], { kind: 'file' });
    fireEvent.click(await screen.findByRole('button', { name: 'Make the files' }));
    await screen.findByText('June 2027 still has 3 open problems. Make the files anyway?');
    fireEvent.click(dialog().getByRole('button', { name: 'Make them without these' }));
    await screen.findByRole('heading', { name: 'Your files are ready' });
    press('My adviser has them');
    fireEvent.click(dialog().getByRole('button', { name: 'Yes, they have them' }));
    await screen.findByRole('heading', { name: 'Your adviser has them' });
    expect(wished(sample)).toEqual(['files', 'files', 'handed', 'handed']);
    expect(screen.queryByRole('button', { name: 'Make them again' })).toBeNull();
    expect(text()).toContain('Not in these files');
  });
  it('what is ready is not “on its way”: it is for the next files', async () => {
    open('documents', ['in', 'on-its-way'], { kind: 'file', at: 'handed' });
    await waitFor(() => expect(text()).toContain('INV-0144'));
    expect(text()).toContain('For the next files');
    expect(text()).not.toContain('On its way');
    open('files', ['2027-06'], { kind: 'file', at: 'handed' });
    await screen.findByText(/new since your adviser has the files/);
    expect(text()).toContain('InvoicesEXTF_Rechnungen_2027-06.csvDocuments 2Lines 17Sum €416.50');
  });
  it('a month that runs has none yet', async () => {
    open('files', [], { kind: 'file' });
    await screen.findByText('Ready to make from August 1');
    button('Make the files: June 2027');
  });
  it('there are none for a service', async () => {
    open('files');
    await screen.findByText('There are no files here');
  });
});

describe('in every language', () => {
  const VISITS: readonly (readonly [BooksPage, string[], SampleOptions])[] = [['start', [], {}], ['start', ['choose'], { at: 'new' }], ['start', ['guide'], { at: 'new' }], ['start', ['company'], {}], ['documents', [], {}], ['documents', ['entry', 'stuck'], {}], ['documents', ['entry', 'look'], {}], ['documents', ['entry', 'difference'], { newer: true }], ['documents', ['compare'], {}], ['matching', [], {}], ['switches', [], {}], ['switches', [], { newer: true }], ['documents', ['compare'], { newer: true }], ['start', ['company'], { newer: true }], ['matching', [], { newer: true }], ['files', ['2027-06'], { kind: 'file' }]];
  it.each(Object.keys(WORDS))('%s leaves no slot open and no word out', async (tag) => {
    world.locale = tag;
    for (const [page, rest, options] of VISITS) {
      open(page, rest, options);
      await waitFor(() => expect(document.querySelector('[aria-busy]')).toBeNull());
      await waitFor(() => expect(document.querySelector('.bc')).not.toBeNull());
      expect(text(), `${page} ${rest.join('/')}`).not.toMatch(/\{\w+[},]|undefined|NaN|\[object/);
      cleanup();
    }
  });
});

describe('the sample', () => {
  it('adds up, as the server’s documents do', async () => {
    const sample = sampleBooks();
    const { entries } = await sample.entries('books', 'waiting');
    const more = await sample.entries('books', 'needs-you');
    const documents = await Promise.all([...entries, ...more.entries].map(async (one: Entry) => ({ one, now: (await sample.entry(one.id)).now })));
    for (const { one, now } of documents) {
      if (now?.ok !== true || now.document === null) continue;
      const { lines, money, total, tax, net } = now.document;
      expect(lines.reduce((sum, line) => sum + line.net + line.tax, 0), one.number).toBe(total);
      expect(lines.reduce((sum, line) => sum + line.tax, 0)).toBe(tax);
      expect(net + tax).toBe(total);
      if (money.length > 0) expect(money.reduce((sum, line) => sum + line.amount, 0)).toBe(total);
    }
  });
});

describe('a browser whose scrolling answers with a promise', () => {
  const before = Element.prototype.scrollIntoView;
  afterEach(() => void (Element.prototype.scrollIntoView = before));
  it('can leave the lists again', async () => {
    Element.prototype.scrollIntoView = (() => Promise.resolve()) as unknown as typeof before;
    open('documents', ['in', 'needs-you']);
    await screen.findAllByText('INV-0141');
    expect(() => cleanup()).not.toThrow();
  });
});

describe('where nothing but accounts is missing', () => {
  it('choosing them is the first thing to press', async () => {
    const sample = sampleBooks();
    open('start', [], {}, { entries: async (company, list) => { const { entries } = await sample.entries(company, list); return { entries: entries.map((one) => ({ ...one, code: 'no-match' })), after: null }; } });
    const list = within(await screen.findByRole('region', { name: 'What needs you' }));
    await waitFor(() => expect(list.getAllByRole('button')[0]!.textContent).toBe('Choose accounts'));
  });
});

describe('what is looked at again', () => {
  it('stands in the place of an old number, and the page goes on once it is through', async () => {
    const sample = sampleBooks();
    let left = 2;
    const state = async () => { const now = await sample.state(); return { ...now, company: { ...now.company!, lookingAgain: left } }; };
    const every = vi.spyOn(globalThis, 'setInterval');
    try {
      open('start', [], {}, { state });
      await screen.findByText('We are looking at 2 waiting entries again');
      expect(text()).not.toContain('entries need you');
      left = 0;
      const [ask] = every.mock.calls.find(([, wait]) => wait === 5_000)!;
      (ask as () => void)();
      await screen.findByText(/entries need you|entry needs you/);
      await screen.findByText(/INV-0141/);
      expect(text()).not.toContain('waiting entries again');
    } finally {
      every.mockRestore();
    }
  });
  it('holds the files back so long', async () => {
    vi.setSystemTime(new Date(2027, 6, 2, 9));
    open('files', ['2027-06'], { kind: 'file' }, withCompany({ kind: 'file' }, { lookingAgain: 1 }));
    await screen.findByText('We are looking at one waiting entry again');
    expect(button('Make the files').disabled).toBe(true);
    expect(text()).not.toContain('Still open in this month');
  });
});

describe('a month in which everything needs somebody', () => {
  beforeEach(() => vi.setSystemTime(new Date(2027, 6, 2, 9)));
  it('has nothing to make, and says so, also when making it found that out', async () => {
    const sample = sampleBooks({ kind: 'file' });
    const bill = (await sample.entries('books', 'needs-you')).entries[0]!;
    let refused = false;
    open('files', ['2027-06'], { kind: 'file' }, {
      entries: async (_company, list) => ({ entries: list === (refused ? 'needs-you' : 'on-its-way') ? [{ ...bill, state: refused ? 'needs-you' : 'approved', code: refused ? 'not-in-file' : null }] : [], after: null }),
      makeFiles: async () => { refused = true; throw new Refused(409, 'Some entries still wait for you.', 'open-problems'); },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Make the files' }));
    await screen.findByText(/^Everything that is open in this month needs you first/);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Make the files' })).toBeNull();
    expect(text()).toContain('Still open in this month');
    expect(text()).not.toContain('Some entries still wait for you.');
  });
});

describe('a document that went into a file, or never can', () => {
  it('nobody looked at it in the service, so its history does not say so', async () => {
    const view = await sampleBooks().entry('sent-13');
    const events = ['written-down', 'sent', 'looked-at'].map((what, index) => ({ what, at: Date.UTC(2027, 5, 14, 6, index), by: null }));
    open('documents', ['entry', 'sent-13'], { kind: 'file' }, { entry: async () => ({ ...view, entry: { ...view.entry, how: 'file' }, events }) });
    await screen.findByText('Written into a file');
    expect(text()).not.toContain('Looked at in');
  });
  it('a line no file can carry says so in the place of its account', async () => {
    const view = await sampleBooks().entry('sent-13');
    const lines = view.sides!.lines.map((one) => ({ ...one, account: null }));
    const company = (await sampleBooks().state()).company!;
    const service: BooksService = { ...DATEV, file: { byHand: ({ line }: { line: string }) => (line === lines[0]!.line ? 'Enter it by hand.' : null), taxName: () => null } as unknown as NonNullable<BooksService['file']> };
    render(<DoorsContext.Provider value={sampleBooks()}><Sides view={{ entry: { ...view.entry, state: 'needs-you' }, sides: { ...view.sides!, lines } }} company={company} service={service} /></DoorsContext.Provider>);
    expect(await screen.findAllByText('By hand')).toHaveLength(1);
    expect(screen.queryAllByText('No account yet')).toHaveLength(lines.length - 1);
  });
});

describe('what takes its time, or cannot be shown', () => {
  const ENTRY_GONE = async (sample: Sample): Promise<Partial<Doors>> => {
    const view = await sample.entry('sent-13');
    return { entry: async () => ({ ...view, sides: null }) };
  };
  const COMPARED = { from: '2027-05-01', to: '2027-05-31', at: new Date(2027, 5, 16, 6, 10).getTime(), equal: true, say: 'Equal: May.', counts: { differ: 0, waiting: 0, apart: 0, tried: 0, open: 0, seen: 0, undated: 0 } };
  it('the first page takes the month’s comparison of today as it was kept, and says when that was', async () => {
    const proof = vi.fn();
    open('start', [], {}, { ...withCompany({}, { counts: QUIET, startDay: '2027-04-01', rules: RULES_ON, compared: COMPARED }), proof, lines: async () => ({ lines: [] }) });
    await screen.findByText('Everything is sent');
    expect(text()).toMatch(/May( 2027)?, compared on June 16 at .*6:10.*: Equal: May\./);
    expect(proof).not.toHaveBeenCalled();
  });
  it('one of yesterday is asked for once more', async () => {
    const sample = sampleBooks();
    const proof = vi.fn(sample.proof);
    open('start', [], {}, { ...withCompany({}, { counts: QUIET, startDay: '2027-04-01', compared: { ...COMPARED, at: COMPARED.at - 864e5 } }), proof });
    await waitFor(() => expect(proof).toHaveBeenCalledWith('books', { from: '2027-05-01', to: '2027-05-31' }, 1));
    await screen.findByText(/compared on June 16/);
  });
  it('shows what a month came to last while it is compared anew, and why that takes long', async () => {
    open('documents', ['compare', '2027-05'], {}, { ...withCompany({}, { startDay: '2027-04-01', compared: COMPARED }), proof: () => new Promise(() => undefined) });
    await screen.findByText('Equal: May.');
    expect(text()).toContain('It is being compared again now.');
    expect(text()).toContain('In a large shop this can take half a minute.');
  });
  it('says why what was open before is not there yet', async () => {
    open('start', ['company'], {}, { openings: () => new Promise(() => undefined) });
    await screen.findByText('What was open before is being added up');
    expect(text()).toContain('can take up to half a minute');
  });
  it('says that what went cannot be shown line by line any more', async () => {
    open('documents', ['entry', 'sent-13'], {}, await ENTRY_GONE(sampleBooks()));
    await screen.findByText('Not line by line any more');
    expect(screen.queryByRole('region', { name: 'What you sold' })).toBeNull();
  });
  it('asks nothing of a sign-in there is not', async () => {
    const sample = sampleBooks();
    const connection = vi.fn();
    open('start', ['guide'], {}, { connection, state: async () => ({ ...(await sample.state()), addOns: [] }) });
    await screen.findByText('There is no sign-in here');
    expect(connection).not.toHaveBeenCalled();
  });
  it('a setting that is missing there is named, and leads to the guide', async () => {
    open('start', [], {}, withCompany({}, { hold: 'setting' }));
    await screen.findByText('A setting in Xero has to be changed');
    expect(text()).toContain('What waits goes by itself after that.');
    expect(text()).toContain(WORDS['en-US']!.xeroLimitText);
    press('Open the guide');
    expect(world.went.at(-1)).toMatch(/guide$/);
  });
  it('asks one question after the other, and any answer to the second will do', async () => {
    const sample = open('switches', [], { newer: true });
    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Takings of Bookings' })).getByRole('radio', { name: 'By itself' }));
    fireEvent.click(dialog().getByRole('radio', { name: 'Yes, one rate for everything' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    await screen.findByText('Do you enter every payment in Bookings?');
    expect((dialog().getByRole<HTMLButtonElement>('button', { name: 'Save' })).disabled).toBe(true);
    fireEvent.click(dialog().getByRole('radio', { name: 'No, not every payment' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    await screen.findByText(/Not every payment is entered: said by Lena Vogt on June 16/);
    expect(sample.asked).toEqual([
      { what: 'answer', with: { question: 'one-rate:visits', answer: 'yes' } },
      { what: 'answer', with: { question: 'unentered:visits', answer: 'no' } },
      { what: 'turn', with: { rule: 'days:visits', gear: 'self' } },
    ]);
    expect(screen.queryByText('Cannot be sent')).toBeNull();
    // Later the other answer: nothing is switched by it.
    press(/^This has changed: Not every payment/);
    expect(dialog().getByText(/a new answer counts only for what is sold from today on/)).toBeTruthy();
    fireEvent.click(dialog().getByRole('radio', { name: 'Yes, every payment' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    await screen.findByText(/^Every payment is entered: said by/);
    expect(sample.asked.at(-1)).toEqual({ what: 'answer', with: { question: 'unentered:visits', answer: 'yes' } });
  });
  it('stops at the first question where its answer forbids the switch', async () => {
    const sample = open('switches', [], { newer: true });
    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Takings of Bookings' })).getByRole('radio', { name: 'By itself' }));
    fireEvent.click(dialog().getByRole('radio', { name: 'No, there are several' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Save' }));
    await screen.findByText('Cannot be sent');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(wished(sample)).toEqual(['answer']);
  });
  it('asks nothing for the gift cards of Offers, and nothing an older server does not ask', async () => {
    open('switches', [], { newer: true });
    const offers = within(await screen.findByRole('radiogroup', { name: 'Takings of Offers' }));
    expect(offers.getByRole<HTMLInputElement>('radio', { name: 'By itself' })).toBeTruthy();
    expect(text()).not.toContain('Gift cards sold in Offers do not go yet');
    cleanup();
    open('switches');
    await screen.findByRole('radiogroup', { name: 'Takings of Online Shop' });
    expect(text()).not.toContain('every payment');
  });
  it('a question it does not know is told, and never answered', async () => {
    const rule = { rule: 'days:shop', words: { key: 'days', app: 'Online Shop' }, gear: 'off', sinceDay: null, waits: [], open: ['something-new:shop'] };
    const sample = open('switches', [], {}, withCompany({}, { rules: [rule], questions: [{ question: 'something-new:shop', words: { key: 'something-new', app: 'Online Shop' }, options: ['yes', 'no'], about: null, answer: null, needed: null, saidBy: null, saidAt: null }] }));
    await screen.findByText('This switch waits for a question that this page does not know yet');
    fireEvent.click(screen.getByRole('radio', { name: 'By itself' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sample.asked).toEqual([]);
  });
  it('says that gift cards sold in Offers do not go, unless it is sure there are none', async () => {
    const said = 'Gift cards sold in Offers do not go yet';
    open('switches', [], {}, { hasOffers: async () => true });
    await screen.findByText(said);
    cleanup();
    open('switches', [], {}, { hasOffers: async () => { throw new Refused(500, 'down'); } });
    await screen.findByText(said);
    cleanup();
    // Somebody who does not manage add-ons is not told of all of them.
    open('switches', [], { me: { connect: false } });
    await screen.findByText(said);
    cleanup();
    const sure = open('switches');
    await screen.findByRole('radiogroup', { name: /Point of Sale/ });
    await act(async () => { await sure.hasOffers(); });
    expect(text()).not.toContain(said);
    cleanup();
    open('switches', [], {}, { ...withCompany({}, { cardsNotSent: [{ place: 'offers', from: '2026-11-01', to: '2026-11-30', say: 'Cards sold in Offers are not sent: 1 in November' }, { place: 'offers', from: '2026-12-01', to: '2026-12-31', say: 'Cards sold in Offers are not sent: 3 this month, EUR 150.00' }] }), hasOffers: async () => true });
    await screen.findByText('Cards sold in Offers are not sent: 3 this month, EUR 150.00');
    await screen.findByText('Cards sold in Offers are not sent: 1 in November');
    expect(text()).not.toContain(said);
  });
  it('a hold without words here is said in the server’s', async () => {
    open('start', [], {}, withCompany({}, { hold: 'something-new', holdSay: 'The books are being moved.' }));
    await screen.findByText(/The books are being moved\./);
  });
});
