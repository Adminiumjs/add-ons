/**
 * WORDS NO ADMINIUM KNOWS YET. Each says what it is for, where it goes once it
 * is there, and what stands in its place until then. Nothing here reaches
 * `manifest.json`: a package that says a word its Adminium does not know is
 * refused whole.
 */
export interface Pending {
  id: string;
  /** The word, as it would be written. */
  word: string;
  /** Where it goes: the file and the place in it. */
  place: string;
  /** What is done without it. */
  until: string;
}

export const PENDING: readonly Pending[] = [
  { id: 'mail-clock', word: "GET /add-ons/deliveries/kit: { timeZone: 'Europe/Berlin', timeZoneGuessed: true }", place: 'src/pages/shared/mail-clock.ts, read where it is there; from 0.4.17 on, the lowest Adminium for this add-on, it is always there. The way without it (`clock_said`, the state `unasked`, the question in the set-up) goes once the contract tests run on 0.4.17', until: 'the set-up says where the zone is set, shows a sample hour and asks for a yes; no round is let out before it' },
  { id: 'input-moment', word: "ledgers[].actions.address.inputs: { window_from: 'timestamp?', window_to: 'timestamp?' }", place: 'src/ledger/manifest.ts, the action `address`; both columns are in REWRITTEN already', until: 'an app hands over the wanted day; the office sets the window' },
  { id: 'erasure', word: "ledgers[].actions.address.holdsPeople: { stops: ['name','email','phone','line1','line2','postcode','town','place','address_key','note','pin_note'], handovers: ['to_name','left_where','note'], tries: ['note'], messages: ['to_email','to_phone'], proofs: 'delete' }", place: 'src/ledger/manifest.ts, the action `address`', until: 'the office removes a person’s details here with a row of `removals`; an app that removes a person does not reach this far by itself' },
  { id: 'source-record', word: 'a link a page may make to the record of another table', place: 'src/pages/office/stop: "Open order"', until: 'the number of the order stands there as text' },
  { id: 'answers-of-a-changed-row', word: 'a row a posting changes answers for that posting as one it adds does', place: 'src/ledger/stop.ts, `stop`: wake the stop called back in place of making a second one', until: 'an order handed over again is a second stop (`turn`)' },
  { id: 'offline-page', word: "addOn.pages[].offline: { hours: 36, rows: 500, reads: ['runs', 'stops', 'stop_items', 'handovers', 'tries', 'late_acts', 'vehicles', 'vehicle_faults', 'fail_reasons', 'settings'] }", place: 'src/manifest/pages.ts, `deliveries-my-round`: what the page reads, kept on the phone as long as a round may last', until: 'the phone needs a line; what is sent again under the same `clientKey` is taken once' },
  { id: 'address-search', word: 'a search of addresses a page may ask the server for', place: 'src/pages/office/stop', until: 'the pin is set by hand on the map, or kept from the address book' },
  { id: 'texts', word: "outbox.channels, outbox.columns.textReason, a text template for an add-on's kinds", place: 'src/messages/table.ts', until: '`texts_on` stays off and is not shown; `to_phone` is empty' },
  { id: 'steps-by-number', word: 'statusPages[].steps.column on a worked-out number', place: 'src/status/page.ts: `stage` in place of `state`, with the step "On the van"', until: 'the page says "Has a day" until the driver sets out for the address' },
  { id: 'page-phone', word: "statusPages[].phone: { setting: { table: 'settings', column: 'phone' } }", place: 'src/status/page.ts, a number to tap in place of the line `call_us`; the columns `settings_id` and `call_us` of a stop go with it', until: 'each stop keeps the number, which follows the settings while it is open; one handed over keeps the number of that day' },
  { id: 'tab-opens', word: "addOn.recordTabs[].open: { page: 'deliveries-stop' }, and one file shown", place: 'src/manifest/pages.ts, `recordTabs`', until: 'the tab is a plain row' },
  { id: 'one-page-role', word: 'a role of an add-on that opens one page without the dashboard around it', place: 'src/manifest/roles.ts, `driver`', until: 'the driver sees the frame with one entry, "My round"' },
];
