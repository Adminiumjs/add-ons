/**
 * PRINTED GIFT CARDS, TEN TO A SHEET.
 *
 * A batch of cards made to be sold over a counter — at a market stall, in a
 * shop — is printed on A4, ten cards the size of a business card (85 × 55 mm,
 * two across and five down), with light crop marks in the margin to cut
 * along. One card of a batch is printed again on the same sheet, at the place
 * asked for, so a part-used sheet of card stock still lines up.
 *
 * Each card says whose it is, that it is a gift card, what it is worth, its
 * code to scan and to read out, and how long it is good for: a card still to
 * be sold carries no date — it is good once it is activated, and its months
 * start then.
 *
 * The page is drawn from the subject alone: the same cards give the same
 * bytes, whoever asks and whenever.
 */
import type { DocumentQrValue, DocumentSubject } from '@adminium/add-on-contracts';

import { day, escape, groupedCode, money, text, type Drawn } from './render.ts';
import { RTL, localeOf, say } from './words.ts';

/** The sheet, in millimetres: A4 portrait, and the business card on it. */
const PAGE = { width: 210, height: 297 };
const CARD = { width: 85, height: 55 };
const ACROSS = 2;
const DOWN = 5;
export const PER_SHEET = ACROSS * DOWN;
/** The cards sit in the middle of the page. */
const LEFT = (PAGE.width - ACROSS * CARD.width) / 2;
const TOP = (PAGE.height - DOWN * CARD.height) / 2;
/** A crop mark: so long, and this far from the edge of the cards it marks. */
const MARK = { length: 5, gap: 1.5, weight: 0.2 };

/** One card as the sheet reads it: a row of the batch's list, or the fields of the one card. */
type Card = Readonly<Record<string, unknown>>;

const mm = (value: number): string => `${String(Math.round(value * 100) / 100)}mm`;

/** Where the card at a place (0 to 9) sits: its left and top edges. */
function placeOf(place: number): { left: number; top: number } {
  return { left: LEFT + (place % ACROSS) * CARD.width, top: TOP + Math.floor(place / ACROSS) * CARD.height };
}

/** The crop marks around the cards drawn on one page: one at each cut, outside the block of cards. */
function marksFor(places: readonly number[]): string[] {
  const spots = places.map(placeOf);
  const [left, top] = [Math.min(...spots.map((spot) => spot.left)), Math.min(...spots.map((spot) => spot.top))];
  const [right, bottom] = [Math.max(...spots.map((spot) => spot.left + CARD.width)), Math.max(...spots.map((spot) => spot.top + CARD.height))];
  const xs = [...new Set(spots.flatMap((spot) => [spot.left, spot.left + CARD.width]))].sort((a, b) => a - b);
  const ys = [...new Set(spots.flatMap((spot) => [spot.top, spot.top + CARD.height]))].sort((a, b) => a - b);
  const out: string[] = [];
  const reach = MARK.gap + MARK.length;
  for (const x of xs) {
    for (const from of [top - reach, bottom + MARK.gap]) out.push(`<i class="mark" style="left:${mm(x - MARK.weight / 2)};top:${mm(from)};width:${mm(MARK.weight)};height:${mm(MARK.length)}"></i>`);
  }
  for (const y of ys) {
    for (const from of [left - reach, right + MARK.gap]) out.push(`<i class="mark" style="left:${mm(from)};top:${mm(y - MARK.weight / 2)};width:${mm(MARK.length)};height:${mm(MARK.weight)}"></i>`);
  }
  return out;
}

/** The lines of one card, as words: what the page shows, top to bottom. */
function linesOf(card: Card, subject: DocumentSubject, locale: string): { amount: string; code: string; until: string } {
  const amount = money(text(card['amount']) !== '' ? card['amount'] : card['balance'], subject, locale, true);
  const code = groupedCode(text(card['code']), 'GC');
  // A card still to be sold is good once it is activated; its months start then, so no day is printed.
  const useBy = day(card['useBy'], subject, locale);
  const until = text(card['status']) === 'inactive' ? say('validOnceActive', locale) : useBy === '' ? '' : say('useBy', locale, { date: useBy });
  return { amount, code, until };
}

function cardHtml(card: Card, place: number, subject: DocumentSubject, locale: string): string {
  const { left, top } = placeOf(place);
  const { amount, code, until } = linesOf(card, subject, locale);
  const qr = card['qr'] as DocumentQrValue | null | undefined;
  return `<div class="card" style="left:${mm(left)};top:${mm(top)}">
<div class="text">
<div class="from">${escape(subject.business.name)}</div>
<div class="title">${escape(say('giftCard', locale))}</div>
${amount === '' ? '' : `<div class="figure"><bdi>${escape(amount)}</bdi></div>\n`}<div class="foot">
<div class="code" dir="ltr">${escape(code)}</div>
${until === '' ? '' : `<div class="small">${escape(until)}</div>\n`}</div>
</div>
${qr === null || qr === undefined ? '' : `<img class="qr" alt="" src="${escape(qr.png)}">\n`}</div>`;
}

/** The place one card is printed at: the one asked for, 1 to 10, or the first. */
export function placeAsked(value: unknown): number {
  const asked = Number(text(value));
  return Number.isInteger(asked) && asked >= 1 && asked <= PER_SHEET ? asked - 1 : 0;
}

/**
 * The sheet: every card of the list, ten to a page, in the order given; or,
 * for one card (`gift-card-sheet-one`), that card at the place asked for.
 */
export function drawSheet(kind: string, subject: DocumentSubject): Drawn {
  const locale = localeOf(subject.locale);
  const one = kind === 'gift-card-sheet-one';
  const cards: readonly Card[] = one ? [subject.fields] : (subject.collections['cards'] ?? []);
  const pages: { card: Card; place: number }[][] = [];
  if (one) pages.push([{ card: subject.fields, place: placeAsked(subject.fields['position']) }]);
  else for (let at = 0; at < cards.length; at += PER_SHEET) pages.push(cards.slice(at, at + PER_SHEET).map((card, place) => ({ card, place })));

  const words: string[] = [];
  for (const card of cards) {
    const { amount, code, until } = linesOf(card, subject, locale);
    words.push(subject.business.name, say('giftCard', locale), amount, code, until);
  }
  const title = say(one ? 'giftCardSheetOne' : 'giftCardSheet', locale);
  const html = `<!doctype html>
<html lang="${escape(locale)}" dir="${RTL.has(locale) ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<title>${escape(title)}</title>
<style>
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
html { background: #fff; color-scheme: light; }
body { font-family: system-ui, -apple-system, "Segoe UI", "Noto Sans", sans-serif; color: #111; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { position: relative; width: ${mm(PAGE.width)}; height: ${mm(PAGE.height)}; overflow: hidden; break-after: page; page-break-after: always; }
.page:last-child { break-after: auto; page-break-after: auto; }
.card { position: absolute; width: ${mm(CARD.width)}; height: ${mm(CARD.height)}; padding: 5mm; display: flex; align-items: center; gap: 3mm; overflow: hidden; }
.text { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; }
.from { font-size: 8pt; letter-spacing: 0.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.title { font-size: 12pt; font-weight: 700; margin-top: 1mm; }
.figure { font-size: 17pt; font-weight: 700; margin-top: 1.5mm; }
.foot { margin-top: auto; }
.code { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 8pt; font-weight: 600; letter-spacing: 0.04em; white-space: nowrap; unicode-bidi: isolate; }
html[dir="rtl"] .code { text-align: right; }
.small { font-size: 6.5pt; margin-top: 0.8mm; color: #333; }
.qr { flex: none; width: 24mm; height: 24mm; image-rendering: pixelated; }
.mark { position: absolute; display: block; background: #9a9a9a; }
</style>
</head>
<body>
${pages.map((page) => `<div class="page">\n${[...marksFor(page.map((one) => one.place)), ...page.map((one) => cardHtml(one.card, one.place, subject, locale))].join('\n')}\n</div>`).join('\n')}
</body>
</html>
`;
  return { html, words: words.filter((word) => word !== '') };
}
