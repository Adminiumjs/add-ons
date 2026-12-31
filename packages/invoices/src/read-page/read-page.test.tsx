// @vitest-environment happy-dom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { check, type FindingCode } from '../read/check.ts';
import { openInvoice } from '../read/open.ts';
import { FILE_MOST, type Refusal } from '../read/refused.ts';
import { CREDIT_UBL, RICH_CII, RICH_UBL } from '../testing/foreign-invoices.ts';
import { pdfWith } from '../testing/pdf-with-files.ts';
import { figuresFor, inFours } from './figures.ts';
import ReadPage from './index.tsx';
import { findingText, refusalText } from './names.ts';
import { paperFile } from './papers.ts';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const choose = (name: string, content: Uint8Array | string): void => {
  const input = document.querySelector('input[type=file]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File([content as BlobPart], name)] } });
};
const opened = async (name: string, content: Uint8Array | string): Promise<HTMLElement> => {
  render(<ReadPage />);
  choose(name, content);
  return screen.findByTestId('read-paper');
};

afterEach(() => {
  vi.restoreAllMocks();
  document.body.className = '';
});

describe('an invoice on the page', () => {
  it('shows who, what, how much and where the money goes, and what the check found', async () => {
    const paper = await opened('rechnung.xml', RICH_UBL);
    for (const text of ['Invoice', 'RE-2027-118', 'Werkstatt Ost GmbH', 'Bauamt Erfurt', 'Bauhof Erfurt', 'Wartung', 'Tore einstellen und schmieren', 'DE89 3704 0044 0532 0130 00', '30 Tage netto', 'Stundennachweis Januar', 'Treuerabatt (5 % of €1,000.00)'])
      expect(within(paper).getAllByText(text).length, text).toBeGreaterThan(0);
    expect(paper.querySelector('.rei-sums .big')?.textContent).toBe('To pay€1,113.42');
    const found = screen.getByTestId('read-check');
    expect(found.textContent).toContain('The sums add up');
    expect(found.textContent).toContain('Compare the account number with an invoice you know before you pay.');
    expect(found.textContent).toContain('not the official one');
  });

  it('shows the same of the other language, and out of a PDF', async () => {
    const paper = await opened('invoice.pdf', pdfWith({ files: [{ name: 'factur-x.xml', text: bytes(RICH_CII) }] }));
    expect(paper.textContent).toContain(openInvoice(bytes(RICH_CII)).found[0]!.invoice.number);
    expect(screen.getByText(/Shown is the data inside the PDF/)).toBeTruthy();
  });

  it('keeps the addresses of its format and process out of the invoice, with the file', async () => {
    const paper = await opened('rechnung.xml', RICH_UBL);
    expect(paper.textContent).not.toContain('urn:');
    const technical = document.querySelector('.rei-tech')!;
    expect(technical.hasAttribute('open')).toBe(false);
    expect(technical.textContent).toContain('urn:fdc:peppol.eu:2017:poacc:billing:01:1.0');
    expect(technical.textContent).toContain('xrechnung_3.0');
  });

  it('calls a credit note one', async () => {
    const paper = await opened('credit.xml', CREDIT_UBL);
    expect(within(paper).getByRole('heading', { level: 1 }).textContent).toBe('Credit note');
  });

  it('says in red what does not fit', async () => {
    await opened('rechnung.xml', RICH_UBL.replace('>1113.42<', '>1413.42<'));
    const found = screen.getByTestId('read-check');
    expect(found.textContent).toContain('1 point does not fit');
    expect(found.textContent).toContain('What is left to pay comes to €1,113.42, the invoice says €1,413.42.');
  });

  it('offers each of two invoices in one PDF, and says that another program may show the other', async () => {
    await opened('two.pdf', pdfWith({ files: [{ name: 'factur-x.xml', text: bytes(RICH_CII) }, { name: 'xrechnung.xml', text: bytes(RICH_UBL) }] }));
    expect(screen.getByText(/This PDF brings 2 invoices/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /xrechnung\.xml/ }));
    expect(screen.getByTestId('read-paper').textContent).toContain('RE-2027-118');
  });

  it('draws a long one in part, and all of it when asked', async () => {
    const line = RICH_UBL.match(/<cac:InvoiceLine>[\s\S]*?<\/cac:InvoiceLine>/)![0];
    const paper = await opened('long.xml', RICH_UBL.replace(line, line.repeat(400)));
    expect(paper.querySelectorAll('tbody tr')).toHaveLength(300);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 401 lines' }));
    expect(paper.querySelectorAll('tbody tr')).toHaveLength(401);
  });
});

describe("a stranger's text", () => {
  it('is text and nothing else: no markup, no link, no picture', async () => {
    const asked = vi.spyOn(globalThis, 'fetch');
    const paper = await opened('bad.xml', RICH_UBL.replace('Tore einstellen und schmieren', '&lt;img src=x onerror=alert(1)&gt; &lt;a href="https://bad.example"&gt;pay here&lt;/a&gt;').replace('Bauamt Erfurt', 'javascript:alert(1)'));
    expect(paper.querySelectorAll('a, img, script, iframe, object, embed, form')).toHaveLength(0);
    expect(paper.textContent).toContain('<img src=x onerror=alert(1)>');
    // The address of a paper kept elsewhere is written, not linked.
    expect(paper.textContent).toContain('https://werkstatt.example/fotos/2');
    expect(asked).not.toHaveBeenCalled();
  });

  it('cannot turn the words around it: letters nobody sees are taken out and named', async () => {
    const paper = await opened('turn.xml', RICH_UBL.replace('Bauamt Erfurt', 'Bauamt \u202eterfE'));
    expect(paper.textContent).not.toContain('\u202e');
    expect(screen.getByTestId('read-check').textContent).toContain('invisible characters');
    expect(paper.querySelectorAll('bdi').length).toBeGreaterThan(20);
  });
});

it('knows no code by a word every object has', async () => {
  const paper = await opened('odd.xml', RICH_UBL.replace('>380<', '>constructor<').replace('unitCode="HUR"', 'unitCode="constructor"').replace('mimeCode="text/csv"', 'mimeCode="constructor"'));
  expect(paper.textContent).toContain('Document of the kind constructor');
  expect(paper.textContent).toContain('12.5 constructor');
  fireEvent.click(screen.getByRole('button', { name: 'Save Stundennachweis Januar' }));
  expect(paper.textContent).toContain('Not a kind of file an invoice may bring');
  expect(screen.getByTestId('read-check').textContent).toContain('(code “\u2068constructor\u2069”)');
});

describe('a paper that came inside', () => {
  const paper = (type: string, name: string, content: string) => ({ id: 'A', name, about: '', address: '', type, data: btoa(content) });

  it('is handed over under a name that ends as its kind does', () => {
    expect(paperFile(paper('text/csv', 'stunden.csv', 'a;b'))?.name).toBe('stunden.csv');
    expect(paperFile(paper('application/pdf', '../../start.exe', '%PDF-1.7'))?.name).toBe('start.pdf');
    expect(paperFile(paper('application/pdf', 'C:\\x\\rechnung.pdf.scr', '%PDF-1.7'))?.name).toBe('rechnung_pdf.pdf');
    expect(paperFile(paper('image/png', '.htaccess', '\x89PNG'))?.name).toBe('file.png');
  });

  it('is not handed over when it is of another kind, or not of the kind it says', () => {
    expect(paperFile(paper('text/html', 'a.html', '<script>'))).toBeNull();
    expect(paperFile(paper('application/x-msdownload', 'a.exe', 'MZ'))).toBeNull();
    expect(paperFile(paper('application/pdf', 'a.pdf', 'MZ'))).toBeNull();
    expect(paperFile({ ...paper('application/pdf', 'a.pdf', ''), data: '%%%' })).toBeNull();
  });

  it('is saved by its button, as plain bytes', async () => {
    const made = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    await opened('rechnung.xml', RICH_UBL);
    fireEvent.click(screen.getByRole('button', { name: 'Save Stundennachweis Januar' }));
    expect(names).toEqual(['stunden.csv']);
    expect((made.mock.calls[0]![0] as Blob).type).toBe('application/octet-stream');
  });
});

describe('a file that is not read', () => {
  it.each([
    ['a text', 'hello', 'This is neither a PDF nor an XML file'],
    ['a list of something else', '<list/>', 'This XML file is no e-invoice'],
    ['a file that would load others', '<!DOCTYPE a [<!ENTITY b SYSTEM "file:///etc/passwd">]><a>&b;</a>', 'This file is not opened'],
    ['half a file', RICH_UBL.slice(0, 4000), 'This file is damaged'],
  ])('%s: the page says why, and is ready for the next', async (_name, content, title) => {
    render(<ReadPage />);
    choose('x.xml', content);
    expect((await screen.findByRole('alert')).textContent).toContain(title);
    expect(screen.queryByTestId('read-paper')).toBeNull();
    choose('good.xml', RICH_UBL);
    expect(await screen.findByTestId('read-paper')).toBeTruthy();
  });

  it('is not even loaded when it is too large', async () => {
    render(<ReadPage />);
    const big = new File(['x'], 'big.pdf');
    Object.defineProperty(big, 'size', { value: FILE_MOST + 1 });
    const loaded = vi.spyOn(big, 'arrayBuffer');
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [big] } });
    expect((await screen.findByRole('alert')).textContent).toContain('larger than 30 MB');
    expect(loaded).not.toHaveBeenCalled();
  });

  it('has a sentence for every reason', () => {
    const reasons: readonly Refusal[] = ['kind', 'big', 'heavy', 'broken', 'doctype', 'letters', 'locked', 'plain-pdf', 'not-invoice', 'zugferd-1'];
    for (const why of reasons) expect(refusalText(why).body.length, why).toBeGreaterThan(30);
  });
});

describe('a file let go on the page', () => {
  it('is read wherever it lands, and the browser does not open it itself', async () => {
    render(<ReadPage />);
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: { types: ['Files'], files: [new File([RICH_UBL], 'a.xml')] } });
    act(() => void document.body.dispatchEvent(drop));
    expect(drop.defaultPrevented).toBe(true);
    expect(await screen.findByTestId('read-paper')).toBeTruthy();
  });
});

describe('print', () => {
  it('prints the invoice alone, every line of it, and puts the page back', async () => {
    const printed = vi.fn();
    vi.stubGlobal('print', printed);
    await opened('rechnung.xml', RICH_UBL);
    const title = document.title;
    fireEvent.click(screen.getAllByRole('button', { name: 'Print' })[0]!);
    await waitFor(() => expect(printed).toHaveBeenCalled());
    expect(document.body.classList.contains('rei-printing')).toBe(true);
    expect(document.querySelector('body > .rei-print')?.textContent).toContain('RE-2027-118');
    expect(document.querySelector('.rei-foot')?.textContent).toContain('The file is the invoice');
    expect(document.title).toBe('Invoice RE-2027-118');
    act(() => void window.dispatchEvent(new Event('afterprint')));
    expect(document.querySelector('.rei-print')).toBeNull();
    expect(document.body.classList.contains('rei-printing')).toBe(false);
    expect(document.title).toBe(title);
    vi.unstubAllGlobals();
  });
});

describe('figures', () => {
  it('are the digits of the file, never rounded, as the reader writes them', () => {
    const german = figuresFor('de-DE', 'EUR');
    expect(german.money('1234567890123.45')).toBe('1.234.567.890.123,45\u00a0€');
    expect(german.price('0.123456')).toBe('0,123456\u00a0€');
    expect(german.day('2027-02-03')).toBe('3. Feb. 2027');
    expect(german.day('03.02.2027')).toBe('03.02.2027');
    expect(figuresFor('en-US', 'nonsense').money('5')).toBe('5.00');
    expect(german.unit('C62', { piece: 'Stk.', flat: 'pauschal' })).toBe('');
    expect(german.unit('H87', { piece: 'Stk.', flat: 'pauschal' })).toBe('Stk.');
    expect(german.unit('XBX', { piece: 'Stk.', flat: 'pauschal' })).toBe('XBX');
  });

  it('write an account in fours and leave another number alone', () => {
    expect(inFours('DE89370400440532013000')).toBe('DE89 3704 0044 0532 0130 00');
    expect(inFours('12345678')).toBe('12345678');
  });

  it('have a sentence for every finding', () => {
    const codes: readonly FindingCode[] = ['no-number', 'no-issued', 'no-currency', 'no-lines', 'no-total', 'no-seller', 'no-seller-address', 'no-seller-tax', 'no-buyer', 'no-buyer-address', 'no-service', 'no-line-text', 'no-reason', 'sum-line', 'sum-lines', 'sum-net', 'sum-bases', 'sum-tax', 'sum-taxes', 'sum-gross', 'sum-due', 'vat-form', 'iban-form', 'both-vat', 'currency-mix', 'type', 'short-profile', 'due-before', 'figure', 'day', 'twice', 'hidden', 'long', 'account'];
    const figures = figuresFor('en-US', 'EUR');
    const values = { is: '1.00', should: '2.00', rate: '19', value: 'V', lines: '3' };
    const said = codes.map((code) => findingText({ code, tone: 'look', values }, figures));
    expect(new Set(said).size).toBe(codes.length);
    for (const sentence of said) expect(sentence).not.toMatch(/\{\w+\}/);
    expect(check(openInvoice(bytes(RICH_UBL)).found[0]!.invoice)).toHaveLength(1);
  });
});
