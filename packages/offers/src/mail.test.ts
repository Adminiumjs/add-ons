/**
 * THE MAILS, AS THEY ARE DECLARED.
 *
 * Thirteen kinds of message from ten templates. What goes out when, to whom
 * and with which code is proved where there is a database and a clock (the
 * engine's suite); here the declaration is held to what a wrong mail would
 * come from: which change a kind hears, whose address it is sent to, which
 * variables a template may print — and that a credit's mail carries no code
 * and no link at all.
 */
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };

interface Producer {
  kind: string;
  link: string;
  repeat?: boolean;
  repeatBy?: string;
  onChange?: { table: string; column?: string; to?: string; columns?: string[]; changed?: boolean; where?: Record<string, unknown> };
  onCreate?: { table: string; where?: Record<string, unknown> };
  due?: { date: string; days: number; at: string };
  dropWhen?: Record<string, unknown>[];
  gate?: Record<string, unknown>;
  recipient: { column: string; name?: string; language?: string };
}
interface Block {
  block: string;
  data: Record<string, unknown>;
}
interface Template {
  key: string;
  name: Record<string, string>;
  vars: string[];
  locales: Record<string, { subject: string; blocks: Block[]; footer: string }>;
}
const m = manifest as unknown as { outbox: { table: string; columns: Record<string, string>; links: Record<string, string>; pages: { app: Record<string, string> }; kinds: Record<string, string>; producers: Producer[] }; emailTemplates: Template[] };
const tables = manifest.requiredSchema.tables as unknown as { ref: string; columns: { ref: string; enum?: string[]; nullable?: boolean }[] }[];
const columnsOf = (ref: string): string[] => tables.find((table) => table.ref === ref)!.columns.map((column) => column.ref);
const LOCALES = ['ar-EG', 'cs-CZ', 'da-DK', 'de-DE', 'en-US', 'fr-FR', 'zh-CN', 'zh-TW'];
const template = (key: string): Template => m.emailTemplates.find((one) => one.key === key)!;
const variablesIn = (value: unknown): string[] => [...JSON.stringify(value).matchAll(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g)].map((match) => match[1] as string);
const english = (key: string): Block[] => template(key).locales['en-US']!.blocks;
const shape = (blocks: Block[]): string[] => blocks.map((block) => `${block.block}${block.data['onlyWith'] === undefined ? '' : ` with ${String(block.data['onlyWith'])}`}${block.data['onlyWithout'] === undefined ? '' : ` without ${String(block.data['onlyWithout'])}`}`);

/** The table each word of a template and each link of the log is about. */
const ROWS: Record<string, string> = { card: 'gift_cards', voucher: 'vouchers', member: 'points_members', lot: 'points_lots', practice: 'settings' };
const LINKED: Record<string, string> = { card_id: 'gift_cards', voucher_id: 'vouchers', member_id: 'points_members', lot_id: 'points_lots' };
/** The only figures a subject line says: none is a code, and none is what somebody bought. */
const IN_A_SUBJECT: Record<string, string[]> = { 'offers-pack-ends': ['voucher.expires_on'], 'offers-points-ending': ['lot.points_left', 'lot.ends_on'], 'offers-points-used': ['voucher.points_spent'] };

describe('the outbox', () => {
  it('logs to `messages`, which keeps who, when and why — and no body, so no code', () => {
    expect(m.outbox.table).toBe('messages');
    for (const column of Object.values(m.outbox.columns)) expect(columnsOf('messages')).toContain(column);
    for (const never of ['body', 'subject', 'html', 'text', 'code']) expect(columnsOf('messages')).not.toContain(never);
    expect(m.outbox.links).toEqual({ card: 'card_id', voucher: 'voucher_id', member: 'member_id', lot: 'lot_id', lot_member: 'lot_member_id', reward_member: 'reward_member_id' });
  });

  it('has thirteen kinds from ten templates, and every kind the log can hold is one of them', () => {
    expect(m.outbox.kinds).toEqual({ gift_card: 'offers-gift-card', gift_card_dated: 'offers-gift-card', gift_card_again: 'offers-gift-card', gift_card_expiring: 'offers-gift-card-expiring', gift_card_cancelled: 'offers-gift-card-cancelled', credit: 'offers-credit', voucher: 'offers-voucher', voucher_again: 'offers-voucher', pack_low: 'offers-pack-low', pack_ends: 'offers-pack-ends', points_welcome: 'offers-points-welcome', points_ending: 'offers-points-ending', points_used: 'offers-points-used' });
    const kinds = tables.find((table) => table.ref === 'messages')!.columns.find((column) => column.ref === 'kind')!.enum!;
    expect([...kinds].sort()).toEqual(Object.keys(m.outbox.kinds).sort());
    expect([...new Set(m.outbox.producers.map((producer) => producer.kind))].sort()).toEqual(Object.keys(m.outbox.kinds).sort());
    expect([...new Set(Object.values(m.outbox.kinds))].sort()).toEqual(m.emailTemplates.map((one) => one.key).sort());
  });

  it("a card's first mail is decided by one column: each producer hears one value of `notify` and nothing else", () => {
    const heard = (kind: string): Producer => m.outbox.producers.find((producer) => producer.kind === kind)!;
    expect(heard('gift_card').onChange).toEqual({ table: 'gift_cards', column: 'notify', to: 'card' });
    expect(heard('gift_card_dated').onChange).toEqual({ table: 'gift_cards', column: 'notify', to: 'card_dated' });
    expect(heard('credit').onChange).toEqual({ table: 'gift_cards', column: 'notify', to: 'credit' });
    // And the last word a card's holder hears: the shop cancelled it. Set only for a card whose holder was sent it.
    expect(heard('gift_card_cancelled').onChange).toEqual({ table: 'gift_cards', column: 'notify', to: 'cancelled' });
    expect(heard('gift_card_cancelled').due).toBeUndefined();
    // Only the dated one waits; one with no date would wait for ever.
    expect(heard('gift_card').due).toBeUndefined();
    expect(heard('credit').due).toBeUndefined();
    expect(heard('gift_card_dated').due).toEqual({ date: 'send_on', days: 0, at: '09:00' });
    const values = tables.find((table) => table.ref === 'gift_cards')!.columns.find((column) => column.ref === 'notify')!.enum!;
    expect([...values].sort()).toEqual(['back', 'cancelled', 'card', 'card_dated', 'credit']);
  });

  it('"Send again" is its own kind, heard on any change of one column, and sends each time', () => {
    for (const [kind, table] of [['gift_card_again', 'gift_cards'], ['voucher_again', 'vouchers']] as const) {
      const producer = m.outbox.producers.find((one) => one.kind === kind)!;
      expect(producer.repeat, kind).toBe(true);
      expect(producer.onChange, kind).toMatchObject({ table, columns: ['resent_at'], changed: true });
    }
    // A card's own mail goes once. A card can be cancelled twice: a refund that left nothing on it did not go through, and the next one did.
    expect(m.outbox.producers.filter((producer) => producer.repeat === true).map((producer) => producer.kind).sort()).toEqual(['gift_card_again', 'gift_card_again', 'gift_card_cancelled', 'voucher_again']);
    // A holder who was told their card is cancelled is sent it again when it is not.
    expect(m.outbox.producers.filter((one) => one.kind === 'gift_card_again')[1]!.onChange).toEqual({ table: 'gift_cards', column: 'notify', to: 'back' });
    // A card that a refund ended before its day, and is one again: its dated mail and its reminder were dropped with it, and are queued anew, once a round.
    for (const [kind, where] of [
      ['gift_card_dated', { column: 'notify', eq: 'card_dated' }],
      ['gift_card_expiring', { column: 'remind_on', isNull: false }],
    ] as const) {
      const [first, anew, ...more] = m.outbox.producers.filter((one) => one.kind === kind);
      expect(more, kind).toEqual([]);
      expect(anew!.onChange, kind).toEqual({ table: 'gift_cards', columns: ['mail_round'], changed: true, where: [{ column: 'status', eq: 'active' }, where] });
      // One message a round, and one of an earlier round that still waits is overtaken.
      expect([first!, anew!].map((one) => one.repeatBy), kind).toEqual(['mail_round', 'mail_round']);
      expect([anew!.due, anew!.dropWhen], kind).toEqual([first!.due, first!.dropWhen]);
    }
    // A cancelled card is not sent again.
    expect(m.outbox.producers.find((one) => one.kind === 'gift_card_again')!.onChange!.where).toEqual({ column: 'status', eq: 'active' });
    // Nor a voucher that is cancelled, used or past its day.
    expect(m.outbox.producers.find((one) => one.kind === 'voucher_again')!.onChange!.where).toEqual({ column: 'status', eq: 'issued' });
  });

  it('the reminder is dated by the card and dropped for a card that is cancelled, expired or empty', () => {
    const reminder = m.outbox.producers.find((one) => one.kind === 'gift_card_expiring')!;
    // Heard when the day to remind on is first set or moves — at the sale, or at a top-up after the owner gave cards a last day.
    expect(reminder.onChange).toEqual({ table: 'gift_cards', columns: ['remind_on'], changed: true, where: { column: 'status', eq: 'active' } });
    expect(reminder.due).toEqual({ date: 'remind_on', days: 0, at: '09:00' });
    // Nor for a recipient who asked to be forgotten: they were told they would not hear from us again.
    expect(reminder.dropWhen).toEqual([{ column: 'status', in: ['void', 'expired'], reason: 'void' }, { column: 'balance', lte: 0, reason: 'no-longer-needed' }, { column: 'recipient_forgotten', in: [true], reason: 'no-longer-needed' }]);
    // A card dated for a later day whose sale was undone holds nothing: it is not sent.
    expect(m.outbox.producers.find((one) => one.kind === 'gift_card_dated')!.dropWhen).toEqual([{ column: 'status', in: ['void', 'expired'], reason: 'void' }, { column: 'balance', lte: 0, reason: 'no-longer-needed' }]);
  });

  it('the two mails about a pack go only where the place switched them on, once each, and are dropped with the pack', () => {
    const [low, sold, moved] = m.outbox.producers.filter((one) => one.kind.startsWith('pack_'));
    expect([low!.kind, sold!.kind, moved!.kind]).toEqual(['pack_low', 'pack_ends', 'pack_ends']);
    expect(low!.onChange).toEqual({ table: 'vouchers', column: 'notify', to: 'low' });
    expect(low!.gate).toEqual({ setting: { table: 'settings', column: 'pack_low_mail' } });
    // The day is written with the pack at its sale, or later: at a use, or with a last day that moves.
    expect(sold!.onCreate).toEqual({ table: 'vouchers', where: { column: 'remind_on', isNull: false } });
    expect(moved!.onChange).toEqual({ table: 'vouchers', columns: ['remind_on'], changed: true, where: { column: 'status', eq: 'issued' } });
    for (const one of [sold!, moved!]) {
      expect(one.gate).toEqual({ setting: { table: 'settings', column: 'pack_ends_mail' } });
      expect(one.due).toEqual({ date: 'remind_on', days: 0, at: '09:00' });
    }
    for (const one of [low!, sold!, moved!]) {
      expect(one.repeat).toBeUndefined();
      expect(one.dropWhen).toEqual([{ column: 'status', in: ['voided', 'expired'], reason: 'void' }, { column: 'status', in: ['used'], reason: 'no-longer-needed' }, { column: 'holder_forgotten', in: [true], reason: 'no-longer-needed' }]);
    }
  });

  it('every mail is addressed from the row it is about: a card to its recipient, credit to its owner, a voucher to its holder', () => {
    const to = Object.fromEntries(m.outbox.producers.map((producer) => [producer.kind, `${producer.link} → ${producer.recipient.column}`]));
    expect(to).toEqual({ gift_card: 'card_id → recipient_email', gift_card_dated: 'card_id → recipient_email', gift_card_again: 'card_id → recipient_email', gift_card_expiring: 'card_id → recipient_email', gift_card_cancelled: 'card_id → recipient_email', credit: 'card_id → owner_email', voucher: 'voucher_id → holder_email', voucher_again: 'voucher_id → holder_email', pack_low: 'voucher_id → holder_email', pack_ends: 'voucher_id → holder_email', points_welcome: 'member_id → email', points_ending: 'lot_id → email', points_used: 'voucher_id → holder_email' });
    for (const producer of m.outbox.producers) {
      const table = LINKED[producer.link]!;
      for (const column of [producer.recipient.column, producer.recipient.name, producer.recipient.language]) if (column !== undefined) expect(columnsOf(table), `${producer.kind}: ${column}`).toContain(column);
    }
    // A voucher with nobody's address is nobody's mail, and a quiet pack (a membership's period's) is told by the app's own mail.
    expect(m.outbox.producers.find((one) => one.kind === 'voucher')!.onCreate).toEqual({ table: 'vouchers', where: [{ column: 'holder_email', isNull: false }, { column: 'quiet', eq: false }] });
  });
});

describe('the three mails about points', () => {
  const of = (kind: string): Producer[] => m.outbox.producers.filter((one) => one.kind === kind);

  it('a member is welcomed once, on joining: two members made one are no new member', () => {
    const [joined, given] = of('points_welcome');
    const reached = [{ column: 'email', isNull: false }, { column: 'state', eq: 'active' }];
    expect(joined!.onCreate).toEqual({ table: 'points_members', where: reached });
    // An address comes to a member's row only from somebody joined into them, who was welcomed at it: the row names itself then.
    expect(given!.onChange).toEqual({ table: 'points_members', columns: ['email'], changed: true, where: [...reached, { column: 'merged_into', isNull: true }] });
    for (const one of [joined!, given!]) expect(one.repeat).toBeUndefined();
  });

  it('the notice goes on the day the lot says, and not for points that are spent, taken back or lost by then', () => {
    const [ending, changed] = of('points_ending');
    // Said of a row changed too: a ledger's new row is told of only where changes of its table are heard.
    expect(changed!.onChange).toEqual({ table: 'points_lots', columns: ['remind_on'], changed: true, where: { column: 'remind_on', isNull: false } });
    expect([changed!.due, changed!.dropWhen]).toEqual([ending!.due, ending!.dropWhen]);
    expect(ending!.onCreate).toEqual({ table: 'points_lots', where: { column: 'remind_on', isNull: false } });
    expect(ending!.due).toEqual({ date: 'remind_on', days: 0, at: '09:00' });
    expect(ending!.dropWhen).toEqual([{ column: 'state', in: ['ended'], reason: 'no-longer-needed' }, { column: 'points_left', lte: 0, reason: 'no-longer-needed' }]);
  });

  it('a voucher from points is told of once, and never by the mail that carries a code', () => {
    const [used] = of('points_used');
    expect(used!.onCreate).toEqual({ table: 'vouchers', where: [{ column: 'holder_email', isNull: false }, { column: 'points_member_id', isNull: false }, { column: 'quiet', eq: true }] });
    // The voucher's own mail leaves the quiet ones out: no voucher has both.
    expect(of('voucher')[0]!.onCreate!.where).toContainEqual({ column: 'quiet', eq: false });
    expect(variablesIn(Object.values(template('offers-points-used').locales).map((words) => words.blocks)).filter((variable) => variable.includes('code'))).toEqual([]);
  });

  it('the welcome holds what was said yes to, word for word', () => {
    for (const [locale, words] of Object.entries(template('offers-points-welcome').locales)) expect(variablesIn(words.blocks), locale).toContain('practice.points_terms');
  });
});

/** Who the mail is from, below it: empty lines are left out by Adminium. */
const FOOT = ['practice.address_lines', 'practice.tax_name', 'practice.tax_number'];

describe('the templates', () => {
  it("each ends with the business's name, address and tax number, as typed in Settings, with no word of our own; in an Arabic mail the number is kept in its order", () => {
    for (const one of m.emailTemplates) {
      expect(one.vars.slice(-3), one.key).toEqual(FOOT);
      for (const [locale, words] of Object.entries(one.locales)) expect((words as { footer?: string }).footer, `${one.key} ${locale}`).toBe(`{{appName}}\n{{practice.address_lines}}\n{{practice.tax_name}} ${locale === 'ar-EG' ? '\u2066{{practice.tax_number}}\u2069' : '{{practice.tax_number}}'}`);
    }
  });

  it('each has the same blocks in eight languages, with the same conditions and the same variables', () => {
    for (const one of m.emailTemplates) {
      expect(Object.keys(one.locales).sort(), one.key).toEqual(LOCALES);
      expect(Object.keys(one.name).sort(), one.key).toEqual(LOCALES);
      for (const [locale, words] of Object.entries(one.locales)) {
        expect(shape(words.blocks), `${one.key} ${locale}`).toEqual(shape(english(one.key)));
        expect(words.blocks.map((block) => variablesIn(block.data)), `${one.key} ${locale}`).toEqual(english(one.key).map((block) => variablesIn(block.data)));
        expect(variablesIn(words.subject), `${one.key} ${locale}`).toEqual(variablesIn(one.locales['en-US']!.subject));
        expect(words.subject.trim(), `${one.key} ${locale}`).not.toBe('');
        // Nothing an owner would have to rewrite by hand: no raw HTML block.
        for (const block of words.blocks) expect(block.block, `${one.key} ${locale}`).not.toBe('email.html');
      }
    }
  });

  it('every sentence is translated: no language repeats the English word for word, but for a line that is only a variable', () => {
    for (const one of m.emailTemplates) {
      for (const locale of LOCALES.filter((tag) => tag !== 'en-US')) {
        one.locales[locale]!.blocks.forEach((block, at) => {
          const [theirs, ours] = [JSON.stringify(block.data), JSON.stringify(english(one.key)[at]!.data)];
          const words = ours.replace(/\{\{[^}]+\}\}/g, '').replace(/"(label|value|text|author|url|qr|size|items|stats|onlyWith|onlyWithout)"|[^A-Za-z]/g, '');
          if (words.length > 12) expect(theirs, `${one.key} ${locale} block ${String(at)}`).not.toBe(ours);
        });
      }
    }
  });

  it('prints only variables it declares, and each names a real column of the row it is about', () => {
    const FORMS = new Set(['money', 'number', 'date', 'grouped', 'qr']);
    for (const one of m.emailTemplates) {
      const used = new Set(Object.values(one.locales).flatMap((words) => [...variablesIn(words.blocks), ...variablesIn(words.subject), ...variablesIn(words.footer)]));
      for (const variable of used) {
        if (variable === 'appName') continue;
        const bare = variable.split('.').filter((part, at) => !(at === 2 && FORMS.has(part))).join('.');
        expect(one.vars.map((declared) => declared.split('.').slice(0, 2).join('.')), `${one.key}: ${variable}`).toContain(bare);
        const [row, column] = variable.split('.');
        if (row === 'app_url') expect(Object.keys(m.outbox.pages.app), variable).toContain(column);
        else expect(columnsOf(ROWS[row!]!), variable).toContain(column);
      }
      // And a condition names a variable the same way.
      for (const block of english(one.key)) {
        for (const mark of ['onlyWith', 'onlyWithout']) {
          if (block.data[mark] === undefined) continue;
          const [row, column] = String(block.data[mark]).split('.');
          if (row === 'app_url') expect(Object.keys(m.outbox.pages.app), `${one.key}: ${String(block.data[mark])}`).toContain(column);
          else expect(columnsOf(ROWS[row!]!), `${one.key}: ${String(block.data[mark])}`).toContain(column);
        }
      }
    }
  });

  it('no template prints a code but through card.code or voucher.code, grouped and as a QR', () => {
    const all = m.emailTemplates.flatMap((one) => Object.values(one.locales).flatMap((words) => [...variablesIn(words.blocks), ...variablesIn(words.subject)]));
    expect([...new Set(all.filter((variable) => /code/.test(variable)))].sort()).toEqual(['card.code.grouped', 'card.code.qr', 'voucher.code.grouped', 'voucher.code.qr']);
    // Never in a subject line, which a lock screen shows.
    // The day a pack ends is no secret, and staff may move it: the subject says the day, so it is true whenever it goes.
    for (const one of m.emailTemplates) for (const words of Object.values(one.locales)) expect(variablesIn(words.subject).filter((variable) => variable !== 'appName'), one.key).toEqual(IN_A_SUBJECT[one.key] ?? []);
    // The card's own link is only ever the end of the balance button's address.
    const tokens = m.emailTemplates.flatMap((one) => Object.values(one.locales).flatMap((words) => words.blocks.filter((block) => JSON.stringify(block.data).includes('link_token'))));
    // And the button is there only where an app serves a balance page: a link to nowhere with a card's token on it is never sent.
    for (const block of tokens) expect(block).toMatchObject({ block: 'email.button', data: { url: '{{app_url.balance}}#{{card.link_token}}', onlyWith: 'app_url.balance' } });
  });

  it('a pack\'s two mails count its uses as a number: a column called a total is written as money otherwise', () => {
    expect(shape(english('offers-pack-low'))).toEqual(['email.heading', 'email.stats', 'email.text with voucher.expires_on']);
    // Nothing is worked out for a pack nobody has used: it has all it was sold with.
    expect(shape(english('offers-pack-ends'))).toEqual(['email.heading', 'email.stats with voucher.uses_left', 'email.stats without voucher.uses_left', 'email.text']);
    const values = ['offers-pack-low', 'offers-pack-ends'].flatMap((key) => Object.values(template(key).locales).flatMap((words) => words.blocks.flatMap((block) => ((block.data['stats'] ?? []) as { value: string }[]).map((one) => one.value))));
    expect([...new Set(values)].sort()).toEqual(['{{voucher.uses_left.number}}', '{{voucher.uses_total.number}}']);
  });

  it('a credit is told what it holds and how to use it, with no code, no QR and no link', () => {
    const credit = template('offers-credit');
    expect(shape(english('offers-credit'))).toEqual(['email.heading', 'email.stats', 'email.text']);
    const used = Object.values(credit.locales).flatMap((words) => variablesIn(words.blocks));
    expect([...new Set(used)]).toEqual(['card.balance.money']);
    expect(credit.vars).toEqual(['card.balance.money', ...FOOT]);
  });

  it('a gift card says who sent it only when somebody did, and how to see the balance either way', () => {
    expect(shape(english('offers-gift-card'))).toEqual([
      'email.heading with card.sender_name',
      'email.heading without card.sender_name',
      'email.stats',
      'email.quote',
      'email.box',
      'email.image',
      // A card a till sold is shown at its counter; a card a shopper's order made is typed at checkout, and no counter is named.
      'email.text without card.source_row',
      'email.text with card.source_row',
      'email.button with app_url.balance',
      'email.text without app_url.balance',
      'email.text with card.expires_on',
      'email.list',
    ]);
    const box = english('offers-gift-card').find((block) => block.block === 'email.box')!;
    expect(box.data).toEqual({ label: 'Your code', value: '{{card.code.grouped}}' });
    expect(english('offers-gift-card').find((block) => block.block === 'email.image')!.data).toEqual({ qr: '{{card.code.qr}}', size: 160 });
    // The figure is always what is on the card when the mail goes: the amount at first, what is left on a re-send.
    expect(english('offers-gift-card').find((block) => block.block === 'email.stats')!.data).toEqual({ stats: [{ value: '{{card.balance.money}}', label: 'Gift card balance' }] });
  });

  it('a cancelled card is named by its last four, with no code, no QR, no link and no balance', () => {
    expect(shape(english('offers-gift-card-cancelled'))).toEqual(['email.heading', 'email.text with card.sender_name', 'email.text without card.sender_name', 'email.box', 'email.text', 'email.text']);
    const cancelled = template('offers-gift-card-cancelled');
    expect(cancelled.vars).toEqual(['card.sender_name', 'card.label', ...FOOT]);
    const used = new Set(Object.values(cancelled.locales).flatMap((words) => variablesIn(words.blocks)));
    expect([...used].sort()).toEqual(['appName', 'card.label', 'card.sender_name']);
    expect(english('offers-gift-card-cancelled').find((block) => block.block === 'email.box')!.data).toEqual({ label: 'Card ending in', value: '{{card.label}}' });
  });

  it('a voucher for one person says so, and a voucher with a first or a last day says which', () => {
    // This mail goes only for a voucher made for somebody, so it always says so.
    expect(shape(english('offers-voucher'))).toEqual(['email.heading', 'email.box', 'email.image', 'email.text', 'email.text', 'email.text with voucher.usable_from', 'email.text with voucher.expires_on']);
    // A mail prints no column marked personal: who gave a card is told to its recipient, so that name is not marked so.
    const cards = (manifest.requiredSchema.tables as unknown as { ref: string; columns: { ref: string; rules?: { personal?: boolean } }[] }[]).find((table) => table.ref === 'gift_cards')!;
    const personal = new Set(cards.columns.filter((column) => column.rules?.personal === true).map((column) => column.ref));
    for (const one of m.emailTemplates.filter((candidate) => candidate.key !== 'offers-voucher')) for (const variable of one.vars) if (variable.startsWith('card.')) expect([...personal], `${one.key} prints ${variable}`).not.toContain(variable.split('.')[1]);
  });
});
