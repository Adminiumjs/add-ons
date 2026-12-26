/** What happened to a stop, newest first. */
import type { AddOnTranslate } from '../../shared/host.ts';
import { dotted } from '../../shared/marks.ts';
import { pressedToo, roundName } from '../../shared/names.ts';
import type { ChipTone } from '../common/parts.tsx';
import type { OneStop } from '../common/load.ts';
import { inDoubt, lastSaid, saidBefore, takesBack, type LateAct, type Said, type Shop } from '../common/rows.ts';
import { driverName, handedOver, lateWords, reasonName, whyWords, type Say } from '../common/say.ts';
import { MINUTE } from '../common/time.ts';

export interface Happened {
  key: string;
  at: number;
  icon: string;
  tone: ChipTone;
  words: string;
  sub: string;
  /** Said before, and corrected since. */
  gone: boolean;
  strong: boolean;
  said?: Said;
  late?: LateAct;
}

export const saidWords = (t: AddOnTranslate, shop: Shop, said: Said, name: string, locale: string): string => (said.what === 'handover' ? handedOver(t, said, name) : reasonName(shop, { id: said.reasonId }, locale) || t('shared.office.stop.failed', 'Not delivered'));
/** The word that counts: the latest one nobody corrected. */
export const counted = (said: readonly Said[]): Said | null => lastSaid(said.filter((one) => !said.some((other) => other.what === one.what && other.replaces === one.id)));

/** Mails by their kind, as the add-on names them. */
function mailWords(t: AddOnTranslate, kind: string): string {
  switch (kind) {
    case 'planned':
      return t('stop.mail.planned', 'day and window');
    case 'left':
      return t('stop.mail.left', 'the van has left');
    case 'next':
      return t('stop.mail.next', 'on its way');
    case 'done':
      return t('stop.mail.done', 'delivered');
    case 'undone':
      return t('stop.mail.undone', 'not delivered after all');
    case 'missed':
      return t('stop.mail.missed', 'not delivered');
    case 'new_day':
      return t('stop.mail.newDay', 'a new day');
    case 'not_coming':
      return t('stop.mail.notComing', 'nobody comes that day');
    case 'link':
      return t('stop.mail.link', 'the link once more');
    default:
      return kind;
  }
}

/** Why a mail did not go. Adminium keeps a word of its own for it; those it has for a delivery are said here. */
function mailWhy(t: AddOnTranslate, why: string): string {
  switch (why) {
    case '':
      return '';
    case 'no-longer-needed':
      return t('stop.mailWhy.notNeeded', 'it was no longer true');
    case 'by-hand':
      return t('stop.mailWhy.byHand', 'somebody stopped it');
    case 'No email on file':
      return t('stop.mailWhy.noAddress', 'there is no mail address');
    default:
      if (/^(Sample data|A reserved address)/.test(why)) return t('stop.mailWhy.example', 'it is an example, and examples get no mail');
      return /^[a-z]+(-[a-z]+)*$/.test(why) ? t('stop.mailWhy.other', 'Adminium could not send it') : why;
  }
}

export function historyOf(t: AddOnTranslate, say: Say, shop: Shop, one: OneStop): Happened[] {
  const { stop, round } = one;
  const out: Happened[] = [];
  const add = (key: string, at: number | null, icon: string, words: string, sub = '', more: Partial<Happened> = {}): void => {
    if (at !== null) out.push({ key, at, icon, tone: 'neutral', words, sub, gone: false, strong: false, ...more });
  };
  const roundWords = round === null ? '' : dotted(roundName(t, round), driverName(shop, round.driverId ?? round.droveId));
  add('made', stop.createdAt, 'inbox', stop.sourceTable === null ? t('stop.made.typed', 'Typed in, or brought in with a list') : t('stop.made.order', 'Came in with its order'));
  add('placed', stop.placedAt, 'calendar', t('stop.placed', 'Put on its round'), dotted(round === null ? '' : roundName(t, round), stop.placedBy));
  add('released', stop.releasedAt, 'send', t('stop.released', 'Its day is fixed'), dotted(stop.runDay === null ? '' : say.day(stop.runDay), round === null ? '' : roundName(t, round)));
  add('left', stop.loadedAt === null ? null : (round?.leftAt ?? stop.loadedAt), 'truck', t('stop.left', 'The van left'), roundWords);
  add('way', stop.onWaySaidAt ?? stop.onWayAt, 'navigation', t('shared.office.stop.onWay', 'On its way'), driverName(shop, round?.driverId ?? round?.droveId ?? null) ?? '', { tone: 'info' });
  if (stop.changedAt !== null) add('changed', stop.changedAt, 'pencil', stop.recalled ? t('stop.recalled', 'Called back: the driver sees “Do not deliver”') : t('stop.changed', 'Something changed, and the driver sees it'), '', stop.recalled ? { tone: 'warn' } : {});
  const last = counted(one.said);
  for (const said of one.said) {
    const after = one.said.find((other) => other.what === said.what && other.replaces === said.id) ?? null;
    const gone = after !== null || (last !== null && last.what !== said.what && !saidBefore(last, said) && said.what === 'handover');
    // Its driver took it back, and nobody answered yet.
    const doubted = inDoubt(stop) && said === last && said.what === 'handover';
    const sub = [
      said.byOffice ? t('shared.office.byOffice', 'entered by the office') : '',
      said.byName,
      said.receivedAt - said.saidAt > 5 * MINUTE && !said.byOffice ? t('stop.later', 'sent later, received {time}', { time: say.time(said.receivedAt) }) : '',
      after === null ? '' : t('stop.corrected', 'corrected at {time} by {name}', { time: say.time(after.receivedAt), name: after.byName }),
      doubted ? t('stop.doubted', 'taken back by the driver, so it does not count') : '',
      ...pressedToo(t, said),
      said.note,
    ];
    add(`${said.what} ${said.id}`, said.saidAt, gone ? 'circle-x' : said.what === 'handover' ? 'circle-check' : 'circle-x', saidWords(t, shop, said, stop.name, say.locale), dotted(...sub), { gone, strong: !gone && !doubted && said === last, tone: gone ? 'neutral' : doubted ? 'warn' : said.what === 'handover' ? 'pos' : 'danger', said });
  }
  for (const late of one.lates) {
    add(`late ${late.id}`, late.saidAt, 'circle-alert', t('stop.also', '{name} also said: {words}', { name: late.byName, words: lateWords(t, shop, late, stop.name, say.locale) }), dotted(whyWords(t, late.why), ...pressedToo(t, late), late.words, takesBack(late) && late.open && inDoubt(stop) ? '' : late.open ? t('stop.notCounted', 'Not counted.') : t('stop.settled', 'Settled by {name}', { name: late.settledBy })), { tone: late.open ? 'warn' : 'neutral', late });
  }
  for (const removed of one.removals) add(`removed ${removed.id}`, removed.at, 'eraser', t('stop.removed', 'A person’s details were removed'), removed.byName);
  for (const mail of one.messages) {
    // To the shop itself, about what a phone said too late: that stands here in its own line.
    if (mail.kind === 'late') continue;
    // Without an address none could go out, and the stop says so once, beside "Mail".
    if (stop.email === '' && mail.to === '' && mail.status !== 'sent' && mail.status !== 'queued') continue;
    const what = { kind: mailWords(t, mail.kind) };
    const sent = mail.status === 'sent';
    const words = sent ? t('stop.mailSent', 'Mail sent: {kind}', what) : mail.status === 'queued' ? t('stop.mailWaits', 'Mail waits to be sent: {kind}', what) : t('stop.mailNot', 'Mail not sent: {kind}', what);
    add(`mail ${mail.id}`, mail.at, 'mail', words, dotted(mail.to, sent ? '' : mailWhy(t, mail.why)));
  }
  return out.sort((a, b) => b.at - a.at || Number(b.strong) - Number(a.strong));
}
