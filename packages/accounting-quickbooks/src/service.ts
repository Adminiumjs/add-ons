/** The one thing every page of this add-on is handed. */
import { QUICKBOOKS_GUIDE, type BooksService } from '@adminium/add-on-books-console';

export const QUICKBOOKS: BooksService = { key: 'accounting-quickbooks', name: 'QuickBooks Online', kind: 'service', home: 'https://qbo.intuit.com/', guide: QUICKBOOKS_GUIDE, holding: 'quickbooksHolding', before: { title: 'quickbooksNumbers', text: 'quickbooksNumbersText' }, ownCodes: { NON: 'noSalesTax', 'No tax': 'noTax' } };
