/**
 * The messages: the table that holds them until they go, what makes one, and
 * the words of each. Service mails about a delivery somebody waits for;
 * nothing here advertises.
 *
 * WHAT BECAME OF A STOP WAITS TWO MINUTES. A wrong press is noticed at once:
 * what is put right within them never goes out, and Adminium looks at the stop
 * again before it sends. Where "delivered" had gone already and is in doubt
 * now, a second mail says so; the stop itself keeps whether it had
 * (`told_delivered`), written as the mail goes, so that the two cannot miss
 * each other when the doubt and the mail meet.
 */
import { STOP_STATES } from '../manifest/stops.ts';
import { choice, createdAt, empty, en, fk, moment, personal, pk, text, type Doc } from '../manifest/build.ts';

export const MESSAGE_KEPT_DAYS = 90;
export const SETTLES_MINUTES = 2;
export const KINDS = { planned: 'Day and window', left: 'The van has left', next: 'On its way to you', done: 'Delivered', undone: 'Not delivered after all', missed: 'Not delivered', new_day: 'A new day' };

export const messages: Doc = {
  ref: 'messages',
  label: en('Message'),
  labelPlural: en('Messages'),
  indexes: [['stop_id'], ['run_id']],
  expire: { after: 'created_at', days: MESSAGE_KEPT_DAYS },
  columns: [
    pk,
    choice('kind', 'What it says', KINDS),
    choice('status', 'State', { queued: 'Waiting', sent: 'Sent', failed: 'Failed', skipped: 'Not sent' }, { default: 'queued' }),
    fk('stop_id', 'Stop', 'stops', empty),
    fk('run_id', 'Round', 'runs', empty),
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

const template = (kind: string): string => `deliveries-${kind.replace('_', '-')}`;
const gate = (column: string): Doc => ({ gate: { setting: { table: 'settings', column } } });
const written = (column: string, where?: Doc): Doc => ({ link: 'stop_id', onChange: { table: 'stops', columns: [column], changed: true, ...(where === undefined ? {} : { where }) } });
const turns = (column: string, to: string | boolean, where?: Doc): Doc => ({ link: 'stop_id', onChange: { table: 'stops', column, to, ...(where === undefined ? {} : { where }) } });
const becomes = (to: string, where?: Doc): Doc => turns('state', to, where);
/** Held for a moment, dropped where the stop is no longer what the mail says, and one for all that was said of it meanwhile. */
const settles = (state: string, minutes: number, ...drop: Doc[]): Doc => ({ batchMinutes: minutes, dropWhen: [{ column: 'state', in: Object.keys(STOP_STATES).filter((one) => one !== state), reason: 'no-longer-needed' }, ...drop] });
const told = (value: boolean): Doc => ({ table: 'stops', set: { told_delivered: value } });

export const outbox: Doc = {
  table: 'messages',
  columns: { kind: 'kind', status: 'status', to: 'to_email', language: 'language', due: 'due', sentAt: 'sent_at', error: 'error', skipReason: 'skip_reason', repeatKey: 'repeat_key' },
  links: { stop: 'stop_id', run: 'run_id' },
  recipient: { via: 'stop_id', table: 'stops', email: 'email', name: 'name', language: { column: 'language' } },
  settings: { table: 'settings', name: 'business_name', phone: 'phone', replyTo: 'reply_to' },
  kinds: Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, template(kind)])),
  classes: Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, 'service'])),
  statusLinks: ['planned', 'left', 'next', 'undone', 'missed', 'new_day'].map((kind) => ({ kind, page: 'stop', link: 'stop', orWithout: true })),
  producers: [
    { kind: 'planned', repeat: true, ...gate('tell_planned'), ...written('released_at', { column: 'released_at', isNull: false }) },
    { kind: 'left', repeat: true, ...gate('tell_left'), ...written('left_news_at', { column: 'left_news_at', isNull: false }) },
    // An hour-old "on the way" from a phone that had no line helps nobody, and neither does one that comes with "delivered": a phone sends both at once when it finds its line again.
    { kind: 'next', ...gate('tell_next'), ...settles('on_way', 1), ...becomes('on_way', { column: 'on_way_fresh', eq: 1 }) },
    { kind: 'done', ...gate('tell_done'), ...settles('delivered', SETTLES_MINUTES, { column: 'told_delivered', eq: true, reason: 'no-longer-needed' }), ...becomes('delivered', { column: 'told_delivered', eq: false }), onSent: told(true) },
    // Doubted after the mail had gone, or the mail gone in the moment it was doubted. No switch turns this off: it takes back what was said.
    { kind: 'undone', ...settles('in_doubt', SETTLES_MINUTES), ...becomes('in_doubt', { column: 'told_delivered', eq: true }), onSent: told(false) },
    { kind: 'undone', ...settles('in_doubt', SETTLES_MINUTES), ...turns('told_delivered', true, { column: 'state', eq: 'in_doubt' }), onSent: told(false) },
    { kind: 'missed', ...gate('tell_missed'), ...settles('failed', SETTLES_MINUTES), ...becomes('failed'), onSent: told(false) },
    { kind: 'new_day', repeat: true, ...gate('tell_missed'), ...written('again_on', { column: 'again_on', isNull: false }) },
  ],
};

const letter = (kind: string, name: string, subject: string, lines: Doc[], link: boolean): Doc => ({
  key: template(kind),
  name: en(name),
  vars: [...new Set(JSON.stringify([subject, lines]).match(/\{\{[a-z_.]+\}\}/g)?.map((word) => word.slice(2, -2)) ?? []), ...(link ? ['status_link'] : [])],
  locales: {
    'en-US': {
      subject,
      blocks: [...lines, ...(link ? [{ block: 'email.button', data: { label: 'See your delivery', url: '{{status_link}}', onlyWith: 'status_link' } }] : [])],
      footer: '{{appName}}',
    },
  },
});
const heading = (words: string): Doc => ({ block: 'email.heading', data: { text: words } });
const line = (words: string, onlyWith?: string): Doc => ({ block: 'email.text', data: { text: words, ...(onlyWith === undefined ? {} : { onlyWith }) } });
const WINDOW = 'Between {{stop.window_from}} and {{stop.window_to}}.';

export const emailTemplates: Doc[] = [
  letter('planned', 'Delivery: day and window', 'Your delivery {{stop.reference}} comes on {{stop.run_day}}', [heading('We deliver on {{stop.run_day}}'), line(WINDOW, 'stop.window_from')], true),
  letter('left', 'Delivery: the van has left', 'Your delivery {{stop.reference}} is on the van', [heading('Your delivery is on the van'), line(WINDOW, 'stop.window_from')], true),
  letter('next', 'Delivery: on its way', 'Your delivery {{stop.reference}} is on its way to you', [heading('The driver is on the way to you')], true),
  letter('done', 'Delivery: delivered', 'Your delivery {{stop.reference}} has arrived', [heading('Your delivery has arrived')], false),
  letter('undone', 'Delivery: not delivered after all', 'Your delivery {{stop.reference}} has not arrived yet', [heading('Your delivery has not arrived yet'), line('We told you too early that it was delivered. We are checking, and will write to you again.')], true),
  letter('missed', 'Delivery: not delivered', 'We could not deliver {{stop.reference}}', [heading('We could not deliver today'), line('We will tell you when we come again.')], true),
  letter('new_day', 'Delivery: a new day', 'Your delivery {{stop.reference}} comes on {{stop.again_on}}', [heading('We come again on {{stop.again_on}}')], true),
];
