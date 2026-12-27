/**
 * WHICH BOOKS THE SCREENS ARE ABOUT. Every bookkeeping add-on hands the pages
 * one of these and nothing else; what differs between two services stands
 * here, so no screen asks which one it is.
 */
import type { ComponentType } from 'react';

import type { WordKey } from './words/index.ts';

/** `service`: it is called, and sends by itself. `file`: it writes a file each month, for a person to pass on. */
export type BooksKind = 'service' | 'file';

/** One step of making the app at the service. The labels of its pages stay in English in every language: they are what the person sees there. */
export interface GuideStep {
  title: WordKey;
  /** Sentences, drawn in this order. */
  say: readonly WordKey[];
  /** The address this step is done at. */
  open?: { label: WordKey; url: string };
  /** What is pasted there. `back`: the address the sign-in comes back to. `home`: this server's own. */
  copies?: readonly ('name' | 'home' | 'back')[];
  /** Said under the step, quieter. */
  note?: WordKey;
}

export interface BooksGuide {
  steps: readonly GuideStep[];
  /** Where the two texts are found, said above their fields. */
  paste: WordKey;
  /**
   * The day somebody went through these steps at the service itself. Null:
   * nobody has yet, and the page says so.
   */
  walked: string | null;
}

export interface BooksService {
  /** The add-on's key. Its pages are `<key>-start`, `<key>-documents`, `<key>-matching`, `<key>-switches` and, for a file, `<key>-files`. */
  key: string;
  /** What people call it: a name, the same in every language. */
  name: string;
  kind: BooksKind;
  /** Where its own site opens. */
  home?: string;
  guide?: BooksGuide;
  /** What only this service says about a month's files, drawn under them. */
  MonthNote?: ComponentType<{ company: string; month: string }>;
}

export type BooksPage = 'start' | 'documents' | 'matching' | 'switches' | 'files';

/** The books an add-on can be chosen for, whether it is installed or not. */
export const CHOICES = [
  { key: 'accounting-xero', name: 'Xero', kind: 'service', who: 'xeroWho', what: 'xeroApp', time: 'about10' },
  { key: 'accounting-datev', name: 'DATEV', kind: 'file', who: 'datevWho', what: 'datevNeeds', time: 'about5' },
  { key: 'accounting-quickbooks', name: 'QuickBooks Online', kind: 'service', who: 'quickbooksWho', what: 'quickbooksApp', time: 'about20' },
] as const satisfies readonly { key: string; name: string; kind: BooksKind; who: WordKey; what: WordKey; time: WordKey }[];

/** Xero's own pages, as its help describes them. */
export const XERO_GUIDE: BooksGuide = {
  steps: [
    {
      title: 'xeroStep1',
      say: ['xeroNew'],
      open: { label: 'xeroOpen', url: 'https://developer.xero.com/app/manage' },
      copies: ['name', 'home', 'back'],
      note: 'xeroOwner',
    },
  ],
  paste: 'xeroPaste',
  walked: null,
};

/** Intuit's own pages, as its help describes them. */
export const QUICKBOOKS_GUIDE: BooksGuide = {
  steps: [
    {
      title: 'quickbooksStep1',
      say: ['quickbooksNew'],
      open: { label: 'quickbooksOpen', url: 'https://developer.intuit.com/app/developer/dashboard' },
      copies: ['name'],
      note: 'quickbooksOwner',
    },
    { title: 'quickbooksStep2', say: ['quickbooksAnswer', 'quickbooksAddress'], copies: ['home', 'back'] },
  ],
  paste: 'quickbooksPaste',
  walked: null,
};
