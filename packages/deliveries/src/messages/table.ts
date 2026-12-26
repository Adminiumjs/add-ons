/**
 * The messages: the table that holds them until they go, what makes one, and
 * the words of each. Service mails about a delivery somebody waits for, to
 * the customer; two about a round, to its driver; three about what needs a
 * planner, to the shop. Nothing here advertises.
 *
 * NOBODY IS TOLD ONE THING TWICE. A stop keeps the day and the window its
 * customer was told, a round the van and the start its driver was told, both
 * written as the mail goes. Only what differs from that is news, however
 * often a round is put together and taken apart. The mail with the day waits
 * two minutes as well: a round let out by mistake and taken back in that time
 * is told to nobody.
 *
 * WHAT BECAME OF A STOP WAITS TWO MINUTES. A wrong press is noticed at once:
 * what is put right within them never goes out, and Adminium looks at the stop
 * again before it sends. Where "delivered" had gone already and is in doubt
 * now, a second mail says so; the stop itself keeps whether it had
 * (`told_delivered`), written as the mail goes, so that the two cannot miss
 * each other when the doubt and the mail meet.
 */
import { HAS_GONE } from '../shared/stages.ts';
import { STOP_STATES } from '../manifest/stops.ts';
import { MAIL_LANGUAGES, MAIL_WORDS, type MailLanguage } from './words.ts';
import { choice, createdAt, empty, en, fk, moment, personal, pk, text, type Doc } from '../manifest/build.ts';

export const MESSAGE_KEPT_DAYS = 90;
export const SETTLES_MINUTES = 2;
export const KINDS = { planned: 'Day and window', left: 'The van has left', next: 'On its way to you', done: 'Delivered', undone: 'Not delivered after all', missed: 'Not delivered', new_day: 'A new day', not_coming: 'Nobody comes that day', link: 'The link once more' };
/** To the driver of a round, and to the shop itself. */
export const STAFF_KINDS = { run_new: 'A round for a driver', run_changed: 'A round has changed', fault: 'A van must not drive', late: 'Something a phone sent did not count', run_open: 'A round is not finished' };
const ALL_KINDS = { ...KINDS, ...STAFF_KINDS };

export const messages: Doc = {
  ref: 'messages',
  label: en('Message'),
  labelPlural: en('Messages'),
  indexes: [['stop_id'], ['run_id']],
  expire: { after: 'created_at', days: MESSAGE_KEPT_DAYS },
  columns: [
    pk,
    choice('kind', 'What it says', ALL_KINDS),
    choice('status', 'State', { queued: 'Waiting', sent: 'Sent', failed: 'Failed', skipped: 'Not sent' }, { default: 'queued' }),
    fk('stop_id', 'Stop', 'stops', empty),
    fk('run_id', 'Round', 'runs', empty),
    fk('vehicle_id', 'Van', 'vehicles', empty),
    fk('fault_id', 'Fault', 'vehicle_faults', empty),
    fk('late_act_id', 'Late message from a phone', 'late_acts', empty),
    text('to_email', 'Sent to', 254, personal()),
    text('to_phone', 'To, by text', 40, personal()),
    text('language', 'Language', 12, empty),
    moment('due', 'Goes at', empty),
    moment('sent_at', 'Sent', empty),
    text('error', 'What went wrong', 500, empty),
    text('skip_reason', 'Why it was not sent', 40, empty),
    text('repeat_key', 'Sent once', 120, empty),
    createdAt,
  ],
};

const template = (kind: string): string => `deliveries-${kind.replaceAll('_', '-')}`;
const gate = (column: string): Doc => ({ gate: { setting: { table: 'settings', column } } });
const filled = (column: string): Doc => ({ column, isNull: false });
const noLonger = (condition: Doc): Doc => ({ ...condition, reason: 'no-longer-needed' });
const written = (column: string, ...more: Doc[]): Doc => ({ link: 'stop_id', onChange: { table: 'stops', columns: [column], changed: true, where: more.length === 0 ? filled(column) : [filled(column), ...more] } });
const turns = (column: string, to: string | boolean, where?: Doc): Doc => ({ link: 'stop_id', onChange: { table: 'stops', column, to, ...(where === undefined ? {} : { where }) } });
const becomes = (to: string, where?: Doc): Doc => turns('state', to, where);
const waits = (minutes: number, ...drop: Doc[]): Doc => ({ batchMinutes: minutes, dropWhen: drop.map(noLonger) });
const notIn = (...states: string[]): Doc => ({ column: 'state', in: Object.keys(STOP_STATES).filter((one) => !states.includes(one)) });
/** Held for a moment, dropped where the stop is no longer what the mail says, and one for all that was said of it meanwhile. */
const settles = (state: string, minutes: number, ...drop: Doc[]): Doc => waits(minutes, notIn(state), ...drop);
const told = (value: boolean): Doc => ({ table: 'stops', set: { told_delivered: value } });
const calledBack = { column: 'recalled', eq: true };
/** Heard so long after it happened that it is news to nobody. */
const old = { column: 'ended_old', eq: 1 };

const LET_OUT = { column: 'state', in: ['ready', 'out'] };
/** To whoever drives the round, at the address they sign in with. A round names that person itself, and Adminium comes to it over a link: any of its stops. */
const toDriver = (columns: string[], news: number): Doc => ({
  link: 'run_id',
  staff: { from: 'id', through: [{ table: 'stops', from: 'run_id', to: 'run_id' }], user: { table: 'runs', column: 'driver_id' } },
  onChange: { table: 'runs', columns, changed: true, where: [LET_OUT, { column: 'driver_news', eq: news }] },
  ...waits(SETTLES_MINUTES, { column: 'state', in: ['planning', 'done', 'closed', 'dropped'] }, { column: 'driver_news', in: [0, 1, 2].filter((one) => one !== news) }),
  onSent: { table: 'runs', set: { driver_mail: HAS_GONE } },
});
/** To the shop: no table of the add-on names its planners, so it goes where customers' replies go. */
const toShop: Doc = { recipient: { setting: { table: 'settings', column: 'reply_to' } } };

export const outbox: Doc = {
  table: 'messages',
  columns: { kind: 'kind', status: 'status', to: 'to_email', language: 'language', due: 'due', sentAt: 'sent_at', error: 'error', skipReason: 'skip_reason', repeatKey: 'repeat_key' },
  links: { stop: 'stop_id', run: 'run_id', van: 'vehicle_id', fault: 'fault_id', act: 'late_act_id' },
  recipient: { via: 'stop_id', table: 'stops', email: 'email', name: 'name', language: 'language' },
  settings: { table: 'settings', name: 'business_name', phone: 'phone', replyTo: 'reply_to' },
  kinds: Object.fromEntries(Object.keys(ALL_KINDS).map((kind) => [kind, template(kind)])),
  classes: Object.fromEntries(Object.keys(ALL_KINDS).map((kind) => [kind, 'service'])),
  statusLinks: Object.keys(KINDS).map((kind) => ({ kind, page: 'stop', link: 'stop', orWithout: true })),
  producers: [
    {
      kind: 'planned',
      ...gate('tell_planned'),
      ...written('released_at', { column: 'day_news', eq: 1 }),
      ...waits(SETTLES_MINUTES, notIn('planned'), { column: 'run_state', in: ['planning', 'dropped'] }, { column: 'day_news', eq: 0 }, calledBack),
      onSent: { table: 'stops', set: { day_mail: HAS_GONE, told_off: null } },
    },
    // Whoever was told a day waits on it. It goes by the switch of the mail that told them, and not where the stop only changes from one round to another.
    { kind: 'not_coming', ...gate('tell_planned'), link: 'stop_id', onChange: { table: 'stops', columns: ['state', 'recalled'], changed: true, where: { column: 'off_news', eq: 1 } }, ...waits(SETTLES_MINUTES, { column: 'off_news', eq: 0 }), onSent: { table: 'stops', set: { told_off: 'said' } } },
    // After the mail with the day, where both were made in one press: that one has said it then, and this one is dropped.
    { kind: 'left', ...gate('tell_left'), ...written('left_news_at'), ...waits(2 * SETTLES_MINUTES, notIn('planned', 'on_way'), { column: 'left_told', eq: 1 }, calledBack) },
    // An hour-old "on the way" from a phone that had no line helps nobody, and neither does one that comes with "delivered": a phone sends both at once when it finds its line again.
    { kind: 'next', ...gate('tell_next'), ...settles('on_way', 1), ...becomes('on_way', { column: 'on_way_fresh', eq: 1 }) },
    { kind: 'done', ...gate('tell_done'), ...settles('delivered', SETTLES_MINUTES, { column: 'told_delivered', eq: true }, old, { column: 'part_in', eq: 0 }), ...becomes('delivered', { column: 'told_delivered', eq: false }), onSent: told(true) },
    // Doubted after the mail had gone, or the mail gone in the moment it was doubted. No switch turns this off: it takes back what was said.
    { kind: 'undone', ...settles('in_doubt', SETTLES_MINUTES), ...becomes('in_doubt', { column: 'told_delivered', eq: true }), onSent: told(false) },
    { kind: 'undone', ...settles('in_doubt', SETTLES_MINUTES), ...turns('told_delivered', true, { column: 'state', eq: 'in_doubt' }), onSent: told(false) },
    { kind: 'missed', ...gate('tell_missed'), ...settles('failed', SETTLES_MINUTES, old), ...becomes('failed'), onSent: told(false) },
    // It waits an hour: where the round is let out in that time, the mail with the window says the day as well.
    { kind: 'new_day', ...gate('tell_planned'), // Where the mail that nobody comes is due, that one says the new day as well.
      ...written('again_on', { column: 'released_at', isNull: true }, { column: 'off_news', eq: 0 }), ...waits(60, notIn('waiting', 'planned'), { column: 'released_at', isNull: false }, { column: 'again_on', isNull: true }, calledBack) },
    // The office pressed for it, so no switch of the shop's holds it back.
    { kind: 'link', ...written('asked_at'), ...waits(1, notIn('planned', 'on_way', 'in_doubt', 'failed', 'waiting'), calledBack) },
    { kind: 'run_new', ...toDriver(['state', 'driver_id'], 1) },
    { kind: 'run_changed', ...toDriver(['state', 'vehicle_id', 'starts_at'], 2) },
    { kind: 'fault', link: 'fault_id', ...toShop, onCreate: { table: 'vehicle_faults', where: { column: 'stops_use', eq: true } }, ...waits(SETTLES_MINUTES, { column: 'bars', eq: 0 }) },
    { kind: 'fault', link: 'fault_id', ...toShop, onChange: { table: 'vehicle_faults', column: 'stops_use', to: true }, ...waits(SETTLES_MINUTES, { column: 'bars', eq: 0 }) },
    // What became of a stop, said by a phone and not counted. A start or an end that came too late needs nobody.
    { kind: 'late', link: 'late_act_id', ...toShop, onCreate: { table: 'late_acts', where: { column: 'kind', in: ['handover', 'try'] } }, ...waits(SETTLES_MINUTES, { column: 'state', eq: 'settled' }) },
    // Still out the next morning. Adminium closes it by itself a day and a half after it should have been back.
    {
      kind: 'run_open', link: 'run_id', ...toShop, onChange: { table: 'runs', column: 'state', to: 'out' },
      due: { date: 'left_at', days: 1, at: '06:00' }, dropWhen: [noLonger({ column: 'state', in: ['planning', 'ready', 'done', 'closed', 'dropped'] })],
    },
  ],
};

/** One sentence in one language. */
function said(tag: 'en-US' | MailLanguage, english: string): string {
  // A value alone, as the text of a fault, is what somebody wrote.
  if (tag === 'en-US' || /^\{\{[a-z_.]+\}\}$/.test(english)) return english;
  const words = MAIL_WORDS[english]?.[tag];
  if (words === undefined) throw new Error(`No ${tag} for the mail’s “${english}”: add it to src/messages/words.ts`);
  return words;
}
const inLanguage = (tag: 'en-US' | MailLanguage, block: Doc): Doc => ({
  ...block,
  data: Object.fromEntries(Object.entries(block['data'] as Record<string, string>).map(([key, value]) => [key, key === 'text' || key === 'label' ? said(tag, value) : value])),
});
const letter = (kind: string, name: string, subject: string, lines: Doc[], link: string | null = 'See your delivery'): Doc => {
  const blocks: Doc[] = [...lines, ...(link === null ? [] : [{ block: 'email.button', data: { label: link, url: '{{status_link}}', onlyWith: 'status_link' } }, CALL])];
  return {
    key: template(kind),
    name: en(name),
    vars: [...new Set(JSON.stringify([subject, blocks]).match(/\{\{[a-z_.]+\}\}/g)?.map((word) => word.slice(2, -2)) ?? [])],
    locales: Object.fromEntries(['en-US' as const, ...MAIL_LANGUAGES].map((tag) => [tag, { subject: said(tag, subject), blocks: blocks.map((block) => inLanguage(tag, block)), footer: '{{appName}}' }])),
  };
};
const heading = (words: string): Doc => ({ block: 'email.heading', data: { text: words } });
const line = (words: string, onlyWith?: string): Doc => ({ block: 'email.text', data: { text: words, ...(onlyWith === undefined ? {} : { onlyWith }) } });
const CALL = line('Questions? Call {{practice.phone}}.', 'practice.phone');
const window = line('Planned between {{stop.window_from.time}} and {{stop.window_to.time}}.', 'stop.window_to');
const SHOP = 'Open “Not finished” in Deliveries to answer it.';

/**
 * One subject each: whoever keeps their mails in threads reads two of one name as one. No name, address or amount
 * stands in any, and what a driver typed of the place stands on the page alone: Adminium puts nothing personal of a row in a mail.
 */
export const emailTemplates: Doc[] = [
  letter('planned', 'Delivery: day and window', 'Your delivery {{stop.reference}} comes on {{stop.run_day}}', [heading('We deliver on {{stop.run_day}}'), window, line('Its page always shows how it stands.', 'status_link')]),
  letter('left', 'Delivery: the van has left', 'Your delivery {{stop.reference}} is on the van', [heading('Your delivery is on the van'), window]),
  letter('next', 'Delivery: on its way', 'Your delivery {{stop.reference}} is on its way to you', [heading('The driver is on the way to you'), line('Expected in the next {{practice.next_minutes}} minutes.')]),
  letter('done', 'Delivery: delivered', 'Your delivery {{stop.reference}} has arrived', [heading('Your delivery has arrived'), line('{{stop.part_in.number}} of {{stop.part_all.number}} handed over.', 'stop.part_in'), line('{{stop.ended_how.label}}, {{stop.ended_at.time}}.', 'stop.ended_at')]),
  letter('undone', 'Delivery: not delivered after all', 'Your delivery {{stop.reference}} has not arrived yet', [heading('Your delivery has not arrived yet'), line('We told you too early that it was delivered. We are checking what happened.')]),
  letter('missed', 'Delivery: not delivered', 'We could not deliver {{stop.reference}}', [heading('We could not hand over your delivery'), line('{{stop.ended_how.label}}.', 'stop.ended_how'), line('Its page shows the new day as soon as there is one.', 'status_link')]),
  letter('new_day', 'Delivery: a new day', 'We bring {{stop.reference}} again on {{stop.again_on}}', [heading('We come again on {{stop.again_on}}'), line('The time follows once the round is planned.')]),
  letter('not_coming', 'Delivery: nobody comes that day', 'We are not coming with {{stop.reference}} on {{stop.told_day}}', [heading('We are not coming on {{stop.told_day}}'), line('We bring it on {{stop.again_said}} instead.', 'stop.again_said'), line('Its page always shows how it stands.', 'status_link')]),
  letter('link', 'Delivery: the link once more', 'Where your delivery {{stop.reference}} is', [heading('Your delivery {{stop.reference}}'), line('It comes on {{stop.run_day}}.', 'stop.run_day'), window, line('Its page always shows how it stands.', 'status_link')]),
  letter('run_new', 'Driver: a round for you', 'Your round on {{run.day}}', [heading('You have a round on {{run.day}}'), line('It starts at {{run.starts_at.time}}.'), line('Van: {{van.name}}', 'van.name'), line('You find it in Deliveries, under “My round”.')], null),
  letter('run_changed', 'Driver: the round has changed', 'Your round on {{run.day}} has changed', [heading('Your round on {{run.day}} has changed'), line('It starts at {{run.starts_at.time}} now.'), line('Van: {{van.name}}', 'van.name')], null),
  letter('fault', 'Office: a van must not drive', 'A van must not drive: {{van.name}}', [heading('{{van.name}} must not drive'), line('{{fault.text}}'), line('No round leaves with it until the fault is fixed.')], null),
  letter('late', 'Office: something a phone sent did not count', 'A driver’s message did not count', [heading('{{act.kind.label}}, {{act.said_at.time}}'), line('{{act.why.label}}.', 'act.why'), line(SHOP)], null),
  letter('run_open', 'Office: a round is not finished', 'The round of {{run.day}} is not finished', [heading('A round is still out'), line('Round {{run.number.number}}', 'run.number'), line('{{run.name}}', 'run.name'), line('{{run.stops_open.number}} of its stops are open. End it in Deliveries once you know what became of them.')], null),
];
