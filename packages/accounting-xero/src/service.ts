/** The one thing every page of this add-on is handed. */
import { XERO_GUIDE, type BooksService } from '@adminium/add-on-books-console';

export const XERO: BooksService = { key: 'accounting-xero', name: 'Xero', kind: 'service', home: 'https://go.xero.com/', guide: XERO_GUIDE, holding: 'xeroHolding', before: { title: 'xeroLimit', text: 'xeroLimitText' } };
