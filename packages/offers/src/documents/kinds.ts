/**
 * WHAT OFFERS PRINTS: a gift card and a voucher, each on a card of A6 and on
 * a strip of receipt paper; and printed gift cards the size of a business
 * card, ten to a sheet of A4 — a whole batch, or one card of it again. A
 * strip is a kind of its own because a document's paper comes from its kind.
 */
import type { DocumentKind, DocumentOutline, OutlineSlot } from '@adminium/add-on-contracts';

import { WORDS, type Word } from './words.ts';

export const KINDS: readonly DocumentKind[] = [
  { id: 'gift-card', label: WORDS.giftCard, formats: ['html'], paper: ['a6'], coverage: 'all' },
  { id: 'gift-card-strip', label: WORDS.giftCardStrip, formats: ['html'], paper: ['receipt-80mm'], coverage: 'all' },
  { id: 'gift-card-sheet', label: WORDS.giftCardSheet, formats: ['html'], paper: ['a4'], coverage: 'all' },
  { id: 'gift-card-sheet-one', label: WORDS.giftCardSheetOne, formats: ['html'], paper: ['a4'], coverage: 'all' },
  { id: 'voucher', label: WORDS.voucher, formats: ['html'], paper: ['a6'], coverage: 'all' },
  { id: 'voucher-strip', label: WORDS.voucherStrip, formats: ['html'], paper: ['receipt-80mm'], coverage: 'all' },
];

const slot = (id: string, word: Word, type: OutlineSlot['type'], required: boolean, more: Partial<OutlineSlot> = {}): OutlineSlot => ({ id, label: WORDS[word], type, required, ...more });

/** Who issues it, printed small at its foot: what the business typed in Settings, sent by the page that prints. */
const FOOT: readonly OutlineSlot[] = [slot('issuer', 'issuer', 'text', false), slot('address', 'address', 'text', false), slot('taxName', 'taxName', 'text', false), slot('taxNumber', 'taxNumber', 'text', false)];

const CARD: DocumentOutline = {
  slots: [
    slot('code', 'code', 'text', true),
    slot('qr', 'qr', 'qr', false),
    slot('amount', 'amount', 'money', true),
    slot('useBy', 'useBySlot', 'date', false),
    slot('first', 'first', 'text', false, { help: WORDS.firstHelp }),
    slot('printedAt', 'printedAt', 'date', false, { default: 'now' }),
    ...FOOT,
  ],
};
const VOUCHER: DocumentOutline = {
  slots: [
    slot('code', 'code', 'text', true),
    slot('qr', 'qr', 'qr', false),
    slot('name', 'name', 'text', true),
    slot('worth', 'worth', 'text', true),
    slot('value', 'value', 'number', false),
    slot('usesLeft', 'usesLeftSlot', 'number', false),
    slot('usesTotal', 'usesTotal', 'number', false),
    slot('useBy', 'useBySlot', 'date', false),
    slot('printedAt', 'printedAt', 'date', false, { default: 'now' }),
    ...FOOT,
  ],
};

/** A card on the sheet: the cards of a batch are listed under `cards`, and one card again fills the slots of its own. */
const ON_SHEET: readonly OutlineSlot[] = [
  slot('code', 'code', 'text', true),
  slot('qr', 'qr', 'qr', false),
  slot('amount', 'amount', 'money', false, { help: WORDS.faceHelp }),
  slot('status', 'status', 'text', false),
  slot('useBy', 'useBySlot', 'date', false),
];
const SHEET: DocumentOutline = {
  // Not required: Adminium hands a list in `collections`, never in the fields a required slot is looked for in. An empty list is refused when drawn.
  slots: [slot('cards', 'cards', 'collection', false, { columns: ON_SHEET })],
};
const SHEET_ONE: DocumentOutline = {
  slots: [...ON_SHEET, slot('balance', 'balance', 'money', false), slot('position', 'position', 'number', false, { help: WORDS.positionHelp })],
};

export const isCard = (kind: string): boolean => kind === 'gift-card' || kind === 'gift-card-strip';
export const isSheet = (kind: string): boolean => kind === 'gift-card-sheet' || kind === 'gift-card-sheet-one';
export const isStrip = (kind: string): boolean => kind.endsWith('-strip');
export const kindOf = (id: string): DocumentKind | undefined => KINDS.find((kind) => kind.id === id);
export const outlineOf = (kind: string): DocumentOutline => (kind === 'gift-card-sheet' ? SHEET : kind === 'gift-card-sheet-one' ? SHEET_ONE : isCard(kind) ? CARD : VOUCHER);
