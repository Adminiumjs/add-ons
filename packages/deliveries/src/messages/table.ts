/**
 * The messages: the table that holds them until they go, what makes one, and
 * the words of each. Service mails about a delivery somebody waits for;
 * nothing here advertises.
 */
import { choice, createdAt, empty, en, fk, moment, personal, pk, text, type Doc } from '../manifest/build.ts';

export const MESSAGE_KEPT_DAYS = 90;
export const KINDS = { planned: 'Day and window', left: 'The van has left', next: 'On its way to you', done: 'Delivered', missed: 'Not delivered', new_day: 'A new day' };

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
    text('to_email', 'To', 254, personal()),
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
const becomes = (to: string, where?: Doc): Doc => ({ link: 'stop_id', onChange: { table: 'stops', column: 'state', to, ...(where === undefined ? {} : { where }) } });

export const outbox: Doc = {
  table: 'messages',
  columns: { kind: 'kind', status: 'status', to: 'to_email', language: 'language', due: 'due', sentAt: 'sent_at', error: 'error', skipReason: 'skip_reason', repeatKey: 'repeat_key' },
  links: { stop: 'stop_id', run: 'run_id' },
  recipient: { via: 'stop_id', table: 'stops', email: 'email', name: 'name', language: { column: 'language' } },
  settings: { table: 'settings', name: 'business_name', phone: 'phone', replyTo: 'reply_to' },
  kinds: Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, template(kind)])),
  classes: Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, 'service'])),
  statusLinks: ['planned', 'left', 'next', 'missed', 'new_day'].map((kind) => ({ kind, page: 'stop', link: 'stop', orWithout: true })),
  producers: [
    { kind: 'planned', repeat: true, ...gate('tell_planned'), ...written('released_at', { column: 'released_at', isNull: false }) },
    { kind: 'left', repeat: true, ...gate('tell_left'), ...written('left_news_at', { column: 'left_news_at', isNull: false }) },
    // An hour-old "on the way" from a phone that had no line helps nobody.
    { kind: 'next', repeat: true, ...gate('tell_next'), ...becomes('on_way', { column: 'on_way_fresh', eq: 1 }) },
    { kind: 'done', repeat: true, ...gate('tell_done'), ...becomes('delivered') },
    { kind: 'missed', repeat: true, ...gate('tell_missed'), ...becomes('failed') },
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
  letter('missed', 'Delivery: not delivered', 'We could not deliver {{stop.reference}}', [heading('We could not deliver today'), line('We will tell you when we come again.')], true),
  letter('new_day', 'Delivery: a new day', 'Your delivery {{stop.reference}} comes on {{stop.again_on}}', [heading('We come again on {{stop.again_on}}')], true),
];
