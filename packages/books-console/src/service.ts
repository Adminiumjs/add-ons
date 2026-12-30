/**
 * WHICH BOOKS THE SCREENS ARE ABOUT. Every bookkeeping add-on hands the pages
 * one of these and nothing else; what differs between two services stands
 * here, so no screen asks which one it is.
 */
import type { ComponentType, ReactNode } from 'react';

import type { BooksLine, Company, FileNote } from './doors.ts';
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
  /** What the service asks while somebody signs in. */
  choose?: WordKey;
  /** What was not tried there yet. */
  untried?: { title: WordKey; text: WordKey };
  /** What may go wrong there, and what to do then: this page is not told of it. */
  troubles?: readonly (readonly [what: WordKey, then: WordKey])[];
  /**
   * The day somebody went through these steps at the service itself. Null:
   * nobody has yet, and the page says so.
   */
  walked: string | null;
}

/** What the add-on that writes the files knows of the accounts somebody types. */
export interface AccountsHelp {
  /** Why this account will not do for this line. Null: nothing speaks against it. */
  refuse: (line: Pick<BooksLine, 'line' | 'rateBp'>, account: string, taxCode: string | null) => string | null;
  /** The account the chart has for it. Null: there is none that is surely right. */
  usual: (line: Pick<BooksLine, 'line' | 'rateBp' | 'taxed'>) => { account: string; taxCode: string | null } | null;
  /** The button that fills those in, and what is said beside it. */
  usualWord: string;
  usualText: string;
  /** False: something is to be said before the first file is made, and `Last` asks for it. Null: this person is not told. */
  agreed: boolean | null;
  agreeFirst: { title: string; text: string };
  /** Drawn under the accounts, once a line has one; also for somebody who may not change it. */
  Last: ReactNode;
}
/** What only an add-on that writes files brings along. */
export interface FileBooks {
  /** What the tax adviser has to say first. `open`: the books are open already. */
  Setup: ComponentType<{ onDone: () => void; open: boolean; may: boolean }>;
  setupTitle: (tag: string) => string;
  /** What this program has to add where an owner is asked whether everything has one tax rate. */
  rateNote?: (tag: string) => string;
  /** Why this line never stands in a file, whatever its account: it is entered by hand. */
  byHand: (line: Pick<BooksLine, 'line'>, tag: string) => string | null;
  /** Why the program does not take a document, by the add-on's own code. */
  whyNot: (code: string, ref: string | null, tag: string) => string | null;
  taxName: (id: string, tag: string) => string | null;
  /** Drawn under a month's files. */
  MonthNote?: ComponentType<{ company: string; month: string; notes: readonly FileNote[] }>;
  useAccounts: (lines: readonly BooksLine[] | undefined, view: { company: Company; may: boolean }) => AccountsHelp;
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
  /** How an account that money lies on in between is made there. */
  holding?: WordKey;
  /** What to look at in the service before anything is sent: said above the guide, and by the switches until one is on. */
  before?: { title: WordKey; text: WordKey };
  /** Tax codes the add-on offers of its own, by their id: named in the reader's language. */
  ownCodes?: Readonly<Record<string, WordKey>>;
  file?: FileBooks;
}

export type BooksPage = 'start' | 'documents' | 'matching' | 'switches' | 'files';

/**
 * The books an add-on can be chosen for, whether it is installed or not. One
 * that is not released (`held`, as its `package.json` says) is in no catalogue,
 * so it is offered only where it is installed.
 */
export const CHOICES = [
  { key: 'accounting-xero', name: 'Xero', kind: 'service', who: 'xeroWho', what: 'xeroApp', time: 'about10', held: false },
  { key: 'accounting-datev', name: 'DATEV', kind: 'file', who: 'datevWho', what: 'datevNeeds', time: 'about5', held: false },
  { key: 'accounting-quickbooks', name: 'QuickBooks Online', kind: 'service', who: 'quickbooksWho', what: 'quickbooksApp', time: 'aboutHour', held: false },
] as const satisfies readonly { key: string; name: string; kind: BooksKind; who: WordKey; what: WordKey; time: WordKey; held: boolean }[];

/** Xero's own pages, as they were on 27 December 2026. */
export const XERO_GUIDE: BooksGuide = {
  steps: [
    {
      title: 'xeroStep1',
      say: ['xeroNew', 'xeroWhoUses', 'xeroBuilding'],
      open: { label: 'xeroOpen', url: 'https://developer.xero.com/app/manage' },
      copies: ['name'],
      note: 'xeroOwner',
    },
    { title: 'xeroStep2', say: ['xeroAddresses'], copies: ['home', 'back'] },
    { title: 'xeroStep3', say: ['xeroBoxes'], note: 'xeroNoTraining' },
  ],
  paste: 'xeroPaste',
  choose: 'xeroChoose',
  troubles: [
    ['xeroErrorPage', 'xeroErrorPageText'],
    ['xeroNotListed', 'xeroNotListedText'],
    ['xeroWrongOne', 'xeroWrongOneText'],
    ['xeroDenied', 'xeroDeniedText'],
  ],
  walked: '2026-12-28',
};

/** Intuit's own pages, as its help described them on 27 December 2026. */
export const QUICKBOOKS_GUIDE: BooksGuide = {
  steps: [
    {
      title: 'quickbooksStep1',
      say: ['quickbooksNew', 'quickbooksScope'],
      open: { label: 'quickbooksOpen', url: 'https://developer.intuit.com/app/developer/dashboard' },
      copies: ['name'],
      note: 'quickbooksOwner',
    },
    { title: 'quickbooksStep2', say: ['quickbooksDetails', 'quickbooksAnswer'], copies: ['home'], note: 'quickbooksWait' },
    { title: 'quickbooksStep3', say: ['quickbooksAddress'], copies: ['back'], note: 'quickbooksHttps' },
  ],
  paste: 'quickbooksPaste',
  choose: 'quickbooksChoose',
  untried: { title: 'quickbooksOwnTax', text: 'quickbooksOwnTaxText' },
  troubles: [
    ['quickbooksErrorPage', 'quickbooksErrorPageText'],
    ['quickbooksNotListed', 'quickbooksNotListedText'],
    ['quickbooksWrongOne', 'quickbooksWrongOneText'],
    // Nothing in these two names a service.
    ['xeroDenied', 'xeroDeniedText'],
  ],
  walked: null,
};
