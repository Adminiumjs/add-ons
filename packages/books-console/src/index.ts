/** The owner's screens of a bookkeeping add-on. Each add-on hands every one of them its own service, and nothing else. */
export { StartPage } from './pages/start.tsx';
export { DocumentsPage } from './pages/documents.tsx';
export { MatchingPage } from './pages/matching.tsx';
export { SwitchesPage } from './pages/switches.tsx';
export { FilesPage } from './pages/files.tsx';
export { DoorsContext, type Doors } from './doors.ts';
export { CHOICES, QUICKBOOKS_GUIDE, XERO_GUIDE, type AccountsHelp, type BooksGuide, type BooksKind, type BooksPage, type BooksService, type FileBooks, type GuideStep } from './service.ts';
export { WORDS } from './words/index.ts';
