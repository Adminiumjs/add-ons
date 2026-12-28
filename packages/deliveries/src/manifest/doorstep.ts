/**
 * What happened at the door, as rows that are only ever added.
 *
 * Two phones, a dead spot and an office cannot overwrite each other: whoever
 * says something adds a row, a correction names the row it corrects, and both
 * stay. A row keeps two times, the one the phone said and the one the server
 * heard it at. Everything is let go by the server's: a phone whose clock is
 * years ahead would otherwise keep a picture of somebody's door for years.
 */
import { all, any, becomes, bool, choice, createdAt, empty, en, eq, fk, int, isLate, moment, personal, picture, pk, sentOnce, stamped, text, worked, yes, type Doc } from './build.ts';
import { LEFT_AT, NO_PROOF } from '../shared/doorstep.ts';
import { LATE_WHY } from '../shared/late.ts';
import { STOP_KEPT_DAYS, STOP_STATES } from './stops.ts';

export const PROOF_KEPT_DAYS = 90;
export const LATE_ACT_KEPT_DAYS = 90;

const by = (): Doc[] => [
  text('by_id', 'Entered by', 36, { nullable: true, rules: { staff: true, stamp: { set: 'user-id', on: 'create' } } }),
  text('by_name', 'Entered by', 120, stamped('user-name', 'create')),
];
const said = (): Doc[] => [
  moment('said_at', 'When, as the phone says'),
  moment('received_at', 'Heard', stamped('now', 'create')),
  worked('late', 'Heard late', isLate('said_at', 'received_at', 5, 1, 0)),
  worked('ahead', 'The phone’s clock was ahead', isLate('received_at', 'said_at', 5, 1, 0)),
];
/**
 * The first word on a stop in a round counts once; a second row says which one
 * it corrects, or it is the second phone and is refused. `first` is 1 on the
 * first and empty on a correction (one divided by nought), and an empty value
 * never clashes.
 */
const once = (table: string): Doc[] => [
  fk('replaces_id', 'Corrects', table, empty),
  worked('first', 'The first word on it', { div: [1, { if: [{ isNull: 'replaces_id' }, 1, 0] }] }),
];
const ONCE = ['stop_id', 'run_id', 'first'];
/** Counted from the stop's own end where the row came later (a correction made weeks after), so that it never outlives its stop. */
const keptFrom = (): Doc[] => [
  moment('stop_closed_at', 'The stop had ended', { nullable: true, rules: { copy: { via: 'stop_id', from: 'closes_at', mode: 'always' } } }),
  // Now, or the stop's end where that is earlier. Not worked out from `received_at`: a moment is found before the row's other stamps are written, and an empty one would keep the row for good.
  moment('kept_from', 'Kept from', stamped({ addMinutes: { minutes: 0, notAfter: { column: 'stop_closed_at' } } }, 'create')),
];
/** Written by a removal alone. What the row says of the delivery still counts; that something was taken out of it can be seen, and not what. */
const emptied = bool('emptied', 'A person’s details were removed', false);
/** One press on the phone, kept as what it is and never as a sentence: the office may read another language than the driver. */
const leftAt = choice('left_at', 'Place it was left at', LEFT_AT, empty);
const noProof = choice('no_proof', 'Why there is no signature or photo', NO_PROOF, empty);
const shortPaid = bool('short_paid', 'Not all of the money was paid', false);
/** The kinds of hand-over. */
export const HOW = { door: 'At the door', neighbour: 'To a neighbour', left: 'Left somewhere', counter: 'At the counter' };
const ofTheRound: Doc[] = [{ via: 'run_id' }];
const runCopied = fk('run_id', 'Round', 'runs', { nullable: true, rules: { copy: { via: 'stop_id', from: 'run_id', mode: 'always' } } });

export const handovers: Doc = {
  ref: 'handovers',
  label: en('Handover'),
  labelPlural: en('Handovers'),
  unique: [ONCE],
  indexes: [['run_id']],
  belongs: ofTheRound,
  expire: { after: 'kept_from', days: STOP_KEPT_DAYS - 1 },
  postings: [{ id: 'ended', into: { addOn: 'deliveries', ledger: 'rounds', action: 'end' }, post: { on: { create: true } }, map: { stop: 'stop_id', how: 'kind' } }],
  columns: [
    pk,
    fk('stop_id', 'Stop', 'stops'),
    runCopied,
    choice('kind', 'How', HOW),
    // The large first answer on the phone: the person the stop names took it, so no name is written twice.
    bool('by_customer', 'The customer took it', false),
    text('to_name', 'Who took it', 120, personal({ requiredWhen: { column: 'needs_name', in: [1] } })),
    yes('needs_name', 'Needs a name', all(eq('emptied', false), any(eq('kind', 'neighbour'), all(eq('kind', 'door'), eq('by_customer', false))))),
    leftAt,
    text('left_where', 'Left where', 200, personal({ requiredWhen: { column: 'needs_where', in: [1] } })),
    yes('needs_where', 'Needs a place', all(eq('emptied', false), eq('kind', 'left'), { isNull: 'left_at' })),
    text('note', 'Note', 500, personal()),
    noProof,
    shortPaid,
    emptied,
    bool('by_office', 'Entered by the office', false),
    ...once('handovers'),
    ...said(),
    ...by(),
    sentOnce,
    ...keptFrom(),
    createdAt,
  ],
};

export const tries: Doc = {
  ref: 'tries',
  label: en('Try'),
  labelPlural: en('Tries'),
  unique: [ONCE],
  indexes: [['run_id']],
  belongs: ofTheRound,
  expire: { after: 'kept_from', days: STOP_KEPT_DAYS - 1 },
  postings: [{ id: 'ended', into: { addOn: 'deliveries', ledger: 'rounds', action: 'end' }, post: { on: { create: true } }, map: { stop: 'stop_id', reason: 'reason_id' } }],
  columns: [
    pk,
    fk('stop_id', 'Stop', 'stops'),
    runCopied,
    fk('reason_id', 'Reason', 'fail_reasons'),
    text('note', 'Note', 500, personal()),
    noProof,
    emptied,
    bool('by_office', 'Entered by the office', false),
    // A new row moves its stop whoever adds it, so who may take "delivered" back is asked of the row: only the office does with a try, a driver says it beside the stop.
    choice('stop_was', 'The stop was', STOP_STATES, { nullable: true, rules: { copy: { via: 'stop_id', from: 'state', mode: 'always' } } }),
    worked('allowed', 'May say so', { if: [{ and: [{ or: [{ eq: ['stop_was', 'delivered'] }, { eq: ['stop_was', 'in_doubt'] }] }, { eq: ['by_office', false] }] }, 0, 1] }, { rules: { validation: { min: 1 } } }),
    ...once('tries'),
    ...said(),
    ...by(),
    sentOnce,
    ...keptFrom(),
    createdAt,
  ],
};

export const proofs: Doc = {
  ref: 'proofs',
  label: en('Proof'),
  labelPlural: en('Proofs'),
  indexes: [['handover_id'], ['try_id']],
  belongs: [{ via: 'handover_id' }, { via: 'try_id' }],
  expire: { after: 'received_at', days: PROOF_KEPT_DAYS },
  columns: [
    pk,
    fk('handover_id', 'Handover', 'handovers', { nullable: true, rules: { requiredWhen: { column: 'of_handover', in: [1] } } }),
    fk('try_id', 'Try', 'tries', empty),
    worked('of_handover', 'Belongs to a handover', { if: [{ isNull: 'try_id' }, 1, 0] }),
    choice('kind', 'What it is', { signature: 'Signature', photo: 'Photo' }),
    text('file', 'File', 64, { nullable: true, semantic: 'image', rules: { personal: true, ...picture(5) } }),
    moment('said_at', 'When, as the phone says'),
    moment('received_at', 'Heard', stamped('now', 'create')),
    sentOnce,
  ],
};

export const lateActs: Doc = {
  ref: 'late_acts',
  label: en('Late message from a phone'),
  labelPlural: en('Late messages from phones'),
  indexes: [['by_id'], ['state'], ['stop_ref']],
  belongs: [{ column: 'by_id' }],
  expire: { after: 'received_at', days: LATE_ACT_KEPT_DAYS },
  postings: [{ id: 'doubt', into: { addOn: 'deliveries', ledger: 'rounds', action: 'doubt' }, post: { on: { create: true } }, map: { stop: 'stop_ref' } }],
  states: { column: 'state', initial: 'open', moves: { open: [{ to: 'settled', roles: ['planner'] }], settled: [{ to: 'open', roles: ['planner'] }] } },
  columns: [
    pk,
    // Numbers, not links: this is written exactly when the stop is no longer the driver's, and a link names only what its writer reaches.
    int('stop_ref', 'Number of the stop', empty),
    // The same stop as a link, written by the ledger where there is one: what is said here goes with the person the stop was for.
    fk('stop_id', 'Stop', 'stops', empty),
    int('run_ref', 'Number of the round', empty),
    choice('kind', 'What the driver did', { handover: 'Handed over', try: 'Could not deliver', start: 'Started the round', finish: 'Finished the round' }),
    moment('said_at', 'When, as the phone says'),
    text('words', 'What the driver wrote', 500, personal()),
    // What was pressed, in parts, so that the office can count it as it was meant.
    choice('how', 'How', HOW, empty),
    bool('by_customer', 'The customer took it', false),
    text('to_name', 'Who took it', 120, personal()),
    leftAt,
    text('left_where', 'Left where', 200, personal()),
    noProof,
    shortPaid,
    int('reason_ref', 'Number of the reason', empty),
    choice('why', 'Why it stands here', LATE_WHY, empty),
    choice('state', 'State', { open: 'Open', settled: 'Settled' }, { default: 'open' }),
    moment('received_at', 'Heard', stamped('now', 'create')),
    ...by(),
    text('settled_name', 'Settled by', 120, stamped('user-name', becomes('state', 'settled'))),
    sentOnce,
  ],
};

/**
 * A person asked for their details to go. The row says who removed them and
 * when, never what; adding it empties the stop and all that was said of it.
 */
export const removals: Doc = {
  ref: 'removals',
  label: en('Removal of details'),
  labelPlural: en('Removals of details'),
  indexes: [['stop_id']],
  belongs: [{ via: 'stop_id' }],
  expire: { after: 'kept_from', days: STOP_KEPT_DAYS - 1 },
  postings: [{ id: 'forget', into: { addOn: 'deliveries', ledger: 'details', action: 'forget' }, post: { on: { create: true } }, map: { stop: 'stop_id' } }],
  columns: [pk, fk('stop_id', 'Stop', 'stops'), moment('received_at', 'When', stamped('now', 'create')), ...by(), sentOnce, ...keptFrom(), createdAt],
};

export const ADDRESS_KEPT_DAYS = 730;
/** Where an address is on the map and what a driver should know there. It keeps no name. */
export const addresses: Doc = {
  ref: 'addresses',
  label: en('Address'),
  labelPlural: en('Addresses'),
  expire: { after: 'last_used_at', days: ADDRESS_KEPT_DAYS },
  columns: [
    pk,
    { ref: 'address_key', type: 'text', maxLength: 160, unique: true, label: en('Address in short'), rules: { personal: true, normalize: 'code' } },
    { ref: 'place', type: 'json', label: en('Place on the map'), ...personal({ place: true }) },
    text('note', 'Note for the driver', 300, personal()),
    text('set_by', 'Set by', 120, stamped('user-name', { columns: ['place', 'note'] })),
    { ref: 'last_used_at', type: 'timestamptz', default: 'now', label: en('Last used') },
  ],
};
