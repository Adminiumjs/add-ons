/** One question: its sentence, the answers that fit it, and what stands under it while somebody answers. */
import { useState, type ReactNode } from 'react';

import { todayAt, type Planned, type SetUp, type Stay, type Version } from '../data.ts';
import type { AddOnTranslate } from '../../shared/host.ts';
import { comma, joined } from '../../shared/marks.ts';
import { Banner, Icon } from '../../week/parts.tsx';
import { clockAt, hm } from '../../week/when.ts';
import { reasonEnough, type Answer } from '../acts.ts';
import { BreakForm, CorrectForm, NoForm } from '../Forms.tsx';
import { Btn, Change, FaceOf, Num, Nums, QuestionRow, rich, slot, Timeline } from '../parts.tsx';
import type { Question } from '../questions.ts';
import { actWord, fieldWord, first, ruleText, ruleWhen, saysIn, whoApproves, whoIs } from '../say.ts';
import { after, breaksOf, knownKey, tapsOf, versionsOf } from '../work.ts';
import type { Correction, Tap } from '../data.ts';
import { numbersOf } from '../data.ts';
import { breakWanted } from '../../../shared/numbers.ts';
import { HOUR } from '../../../shared/time.ts';
import { absentKey, LATE_AFTER, rightKey, type Doubt } from '../doubt.ts';

/** What an answer does; the page saves it. */
export type Act =
  | { do: 'correct'; answer: Answer }
  | { do: 'yes' }
  | { do: 'no'; why: string }
  /** Several days answered alike: each is a correction of its own. */
  | { do: 'each'; answers: readonly Answer[] }
  | { do: 'know'; keys: readonly string[] }
  | { do: 'apart' }
  /** `act`: what was pressed, where the tablet did not come to ask. */
  | { do: 'settle'; count: boolean; act?: string }
  | { do: 'work-out' };

export interface QuestionProps {
  t: AddOnTranslate;
  locale: string;
  setUp: SetUp;
  question: Question;
  taps: readonly Tap[];
  shifts: readonly Planned[];
  versions: readonly Version[];
  corrections: readonly Correction[];
  now: number;
  busy: boolean;
  /** Said in the row: the save that did not happen, and why. */
  refused?: string | undefined;
  /** In a list under one name. */
  inner?: boolean;
  onAct: (act: Act) => void;
}

export function QuestionView({ t, locale, setUp, question, taps, shifts, versions, corrections, now, busy, refused, inner, onAct }: QuestionProps): ReactNode {
  const [open, setOpen] = useState<string | null>(null);
  const say = saysIn(t, locale);
  const { member, place, own } = question;
  const time = (at: number | null): ReactNode => (at === null ? '–' : <Num>{clockAt(place.zone, at)}</Num>);
  const plain = (at: number | null): string => (at === null ? '–' : clockAt(place.zone, at));
  const toggle = (what: string): void => setOpen((is) => (is === what ? null : what));
  const today = todayAt(place, now);
  const day = question.kind === 'rule' ? ruleWhen(t, say, question.warning, question.weekOf) : question.day === today ? t('hours.today', 'today') : say.day(question.day);
  const stay: Stay | null = 'stay' in question ? question.stay : null;
  const shift = 'shift' in question ? question.shift : null;

  const line = (stay: Stay, noted?: { at: number; word: string }): ReactNode => (
    <Timeline t={t} zone={place.zone} inAt={stay.inAt} outAt={stay.outAt} breaks={breaksOf(stay, taps) ?? []} shift={shift} {...(noted === undefined ? {} : { noted })} {...(shift === null && stay.outAt === null ? { until: noted?.at ?? stay.askAt ?? now } : {})} />
  );
  /** What is odd about these hours, before what is asked. */
  const oddly = (doubt: Doubt | null): readonly string[] =>
    doubt === null
      ? []
      : [
          ...(doubt.late === null ? [] : [doubt.late < 48 ? t('hours.doubt.hours', 'Sent {count, plural, one {# hour} other {# hours}} later.', { count: doubt.late }) : t('hours.doubt.days', 'Sent {count, plural, one {# day} other {# days}} later.', { count: Math.round(doubt.late / 24) })]),
          ...(doubt.noShift ? [t('hours.doubt.noShift', 'No shift was planned then.')] : []),
          ...(doubt.before ? [t('hours.doubt.before', 'That is before {who} came to the rota.', { who: member.name })] : []),
          ...(doubt.paid ? [t('hours.doubt.paid', 'The pay file for that day was made before.')] : []),
        ];
  const correct = (answer: Answer): void => onAct({ do: 'correct', answer });
  const form = { t, locale, setUp, member, stay, day: question.day, shifts, now, busy, onSave: correct };
  const notWork =
    stay === null ? null : (
      <div>
        <button type="button" className="srw-link" style={{ fontWeight: 600 }} onClick={() => toggle('not-work')}>
          {t('hours.notWork', 'This was no work …')}
        </button>
      </div>
    );

  const days = (all: readonly (readonly [string, number | null, number | null])[]): ReactNode =>
    all.map(([on, from, to], index) => (
      <span key={`${on} ${String(from)}`}>
        {index === 0 ? null : comma(t)}
        {say.day(on)} {time(from)}–{time(to)}
      </span>
    ));

  let text: ReactNode = null;
  let acts: ReactNode = null;
  let body: ReactNode = null;
  switch (question.kind) {
    case 'forgot': {
      const { stay, missing, suggest } = question;
      const field = missing === 'in' ? 'in' : 'out';
      text =
        missing === 'both'
          ? question.tap === null
            ? t('hours.forgot.both', 'Neither In nor Out.')
            : rich(t('hours.forgot.only', '{what} {time}, no In.', { what: actWord(t, question.tap.kind), time: slot('time') }), { time: time(question.tap.at) })
          : missing === 'in'
            ? shift === null
              ? rich(t('hours.forgot.inOnly', 'Out {out}, no In.', { out: slot('out') }), { out: time(stay.outAt) })
              : rich(t('hours.forgot.in', 'Out {out}, no In. Shift began {began}.', { out: slot('out'), began: slot('began') }), { out: time(stay.outAt), began: time(shift.startsAt) })
            : shift === null
              ? rich(t('hours.forgot.outOnly', 'In {in}, no Out. No shift was planned.', { in: slot('in') }), { in: time(stay.inAt) })
              : rich(t('hours.forgot.out', 'In {in}, no Out. Shift ended {end}.', { in: slot('in'), end: slot('end') }), { in: time(stay.inAt), end: time(shift.endsAt) });
      if (question.doubt?.late != null) text = <>{oddly({ ...question.doubt, noShift: false }).join(' ')} {text}</>;
      acts = (
        <>
          {suggest === null ? null : (
            <Btn tall on={open === 'planned'} onClick={() => toggle('planned')}>
              {t('hours.forgot.planned', '{time}, as planned', { time: plain(suggest) })}
            </Btn>
          )}
          <Btn tall on={open === 'other'} onClick={() => toggle('other')}>
            {suggest === null ? t('hours.forgot.when', 'Say when …') : t('hours.forgot.other', 'Another time …')}
          </Btn>
        </>
      );
      if (open === 'planned' && suggest !== null)
        body = (
          <>
            {line(stay)}
            <CorrectForm key="planned" {...form} show={[]} start={{ [field]: suggest, why: missing === 'in' ? t('hours.forgot.whyIn', 'Forgot to clock in') : t('hours.forgot.whyOut', 'Forgot to clock out') }} />
          </>
        );
      else if (open === 'other')
        body = (
          <>
            {line(stay)}
            <CorrectForm key="other" {...form} show={missing === 'both' ? ['in', 'out'] : [field]} />
            {notWork}
          </>
        );
      break;
    }
    case 'break': {
      const { stay } = question;
      const numbers = numbersOf(setUp)(member.personId, stay.day);
      const set = breakWanted(stay.minutes, numbers, numbers.askAfter);
      text =
        stay.pause === 0
          ? rich(t('hours.noBreak.text', '{hours} without a recorded break.', { hours: slot('hours') }), { hours: <Num>{hm(stay.minutes)}</Num> })
          : rich(t('hours.noBreak.short', '{hours} with {is} of break, {set} is set.', { hours: slot('hours'), is: slot('is'), set: slot('set') }), { hours: <Num>{hm(stay.minutes)}</Num>, is: <Num>{hm(stay.pause)}</Num>, set: <Num>{hm(set)}</Num> });
      if (question.doubt !== null) text = <>{oddly(question.doubt).join(' ')} {text}</>;
      acts = (
        <>
          <Btn
            tall
            disabled={busy}
            onClick={() =>
              // "No break" sets it to nothing: where a short one was clocked, the hours are confirmed as they are.
              correct(stay.pause === 0 ? { memberId: member.id, stay, what: 'no-break', day: stay.day, reason: t('hours.noBreak.why', 'There was no break') } : { memberId: member.id, stay, what: 'times', day: stay.day, inAt: stay.inAt!, outAt: stay.outAt!, pause: stay.pause, reason: t('hours.noBreak.whyShort', 'There was no other break') })
            }
          >
            {stay.pause === 0 ? t('hours.noBreak.none', 'No break') : t('hours.noBreak.noMore', 'No more than that')}
          </Btn>
          <Btn tall on={open === 'was'} onClick={() => toggle('was')}>
            {stay.pause === 0 ? t('hours.noBreak.was', 'There was one …') : t('hours.noBreak.wasMore', 'There was more …')}
          </Btn>
        </>
      );
      if (open === 'was')
        body = (
          <>
            {line(stay)}
            <BreakForm t={t} setUp={setUp} member={member} stay={stay} busy={busy} onSave={correct} />
          </>
        );
      break;
    }
    case 'asked': {
      const { correction, stay } = question;
      const then = after(setUp, stay, correction);
      const reason = correction.reason.replace(/[.\s]+$/, '');
      const minute = (at: number | null): number => Math.floor((at ?? 0) / 60_000);
      const changes =
        stay === null || correction.what !== 'times'
          ? []
          : [
              ...(minute(correction.inAt) === minute(stay.inAt) ? [] : [['in', plain(stay.inAt), plain(correction.inAt)] as const]),
              ...(minute(correction.outAt) === minute(stay.outAt) ? [] : [['out', plain(stay.outAt), plain(correction.outAt)] as const]),
              ...(correction.pause === stay.pause ? [] : [['break', hm(stay.pause), hm(correction.pause)] as const]),
            ];
      const said = changes.map(([field, from, to], index) => (
        <span key={field}>
          {index === 0 ? null : comma(t)}
          {fieldWord(t, field)} {from === '–' ? <b><Num>{to}</Num></b> : <Change t={t} from={from} to={to} />}
        </span>
      ));
      const parts = { change: said, reason };
      if (correction.what === 'not-work') text = t('hours.asked.notWork', 'Says this was no work. {reason}.', { reason });
      else if (correction.what === 'no-break') text = t('hours.asked.noBreak', 'Says there was no break. {reason}.', { reason });
      else if (stay === null) text = rich(t('hours.asked.missing', 'Was at work {from} to {to}, and nobody clocked it. {reason}.', { from: slot('from'), to: slot('to'), reason }), { from: time(correction.inAt), to: time(correction.outAt) });
      else if (changes.length === 0) text = t('hours.asked.same', 'Says the times are right. {reason}.', { reason });
      else if (stay.state === 'asks') text = rich(t('hours.asked.says', '{who} says {change}, {reason}.', { who: first(member.name), change: slot('change'), reason }), parts);
      else text = own ? rich(t('hours.asked.own', '{change}. {reason}.', { change: slot('change'), reason }), parts) : rich(t('hours.asked.text', 'Asks for {change}. {reason}.', { change: slot('change'), reason }), parts);
      acts = (
        <>
          <Btn tall icon="check" disabled={busy} onClick={() => onAct({ do: 'yes' })}>
            {t('hours.yes', 'Yes')}
          </Btn>
          <Btn tall on={open === 'no'} onClick={() => toggle('no')}>
            {t('hours.no', 'No, …')}
          </Btn>
        </>
      );
      if (open !== null)
        body = (
          <>
            {stay === null ? null : <div>{line(stay)}</div>}
            {then === null ? null : (
              <p>
                {t('hours.form.day', 'The day:')} <Change t={t} from={hm(stay?.state === 'done' ? stay.minutes : 0)} to={hm(then.minutes)} />
              </p>
            )}
            {open === 'no' ? <NoForm t={t} member={member} busy={busy} onSave={(why) => onAct({ do: 'no', why })} /> : null}
          </>
        );
      break;
    }
    case 'both': {
      const { stay, taps: late } = question;
      const last = versionsOf(stay.id, versions).filter((one) => one.correctionId !== null).at(-1);
      const said = corrections.find((one) => one.id === last?.correctionId);
      const who = said === undefined ? null : whoIs(t, setUp, said.askedBy === null || said.askedBy === member.userId ? said.decidedBy : said.askedBy);
      const same = { memberId: member.id, stay, what: 'times' as const, day: stay.day };
      text = t('hours.both.text', 'Two answers for the same time.');
      body = (
        <div className="srh-two">
          <div className="srh-pick">
            <span className="srh-mut">{who === null ? t('hours.both.said', 'Said before') : who === t('hours.who.you', 'You') ? t('hours.both.youSaid', 'You said') : t('hours.both.whoSaid', '{who} said', { who })}</span>
            <span className="big">
              <b>{stay.state === 'void' ? t('hours.both.none', 'No work') : <>{time(stay.inAt)} – {time(stay.outAt)}</>}</b> · <Num>{hm(stay.minutes)}</Num>
            </span>
            {said === undefined ? null : <span><bdi>{said.reason}</bdi></span>}
            <span className="srh-wait" style={{ minHeight: 36 }}>
              <Icon name="check" /> {t('hours.both.counts', 'Counts now')}
            </span>
            {stay.state === 'void' || stay.inAt === null || stay.outAt === null ? null : (
              <Btn disabled={busy} onClick={() => correct({ ...same, inAt: stay.inAt!, outAt: stay.outAt!, pause: stay.pause, reason: t('hours.both.keepWhy', 'It stays as it was said before') })}>
                {t('hours.both.keep', 'Keep it')}
              </Btn>
            )}
          </div>
          {late === null ? (
            <div className="srh-pick">
              <span className="srh-mut">{t('hours.both.tapped', 'Tapped, sent later')}</span>
              {tapsOf(stay, taps).filter((tap) => tap.late || (tap.receivedAt ?? 0) > (last?.madeAt ?? 0)).map((tap) => (
                <span key={tap.id} className="big">
                  <b>{actWord(t, tap.kind)} {time(tap.at)}</b>
                </span>
              ))}
              <Btn onClick={() => toggle('other')} on={open === 'other'}>
                {t('hours.forgot.other', 'Another time …')}
              </Btn>
            </div>
          ) : (
            <div className="srh-pick">
              <span className="srh-mut">{t('hours.both.tapped', 'Tapped, sent later')}</span>
              <span className="big">
                <b>
                  {time(late.inAt)} – {time(late.outAt)}
                </b>{' '}
                · <Num>{hm(late.minutes)}</Num>
              </span>
              <Btn disabled={busy} onClick={() => correct({ ...same, inAt: late.inAt!, outAt: late.outAt!, pause: late.pause, reason: t('hours.both.takeWhy', 'It counts as it was tapped') })}>
                {t('hours.both.take', 'Take what was tapped')}
              </Btn>
            </div>
          )}
          {open === 'other' ? (
            <div style={{ gridColumn: '1/-1' }}>
              <CorrectForm {...form} show={['in', 'out', 'break']} />
            </div>
          ) : null}
        </div>
      );
      break;
    }
    case 'time': {
      const { stay, tap } = question;
      const word = tap === null ? null : rich(t('hours.time.said', 'It said {said}, and it arrived {arrived}.', { said: slot('said'), arrived: slot('arrived') }), { said: time(tap.saidAt), arrived: time(tap.receivedAt) });
      text = (
        <>
          {t('hours.time.text', 'The clock of the device was not right.')} {word}
        </>
      );
      acts = (
        <>
          <Btn tall disabled={busy} onClick={() => correct({ memberId: member.id, stay, what: 'times', day: stay.day, inAt: stay.inAt!, outAt: stay.outAt!, pause: stay.pause, reason: t('hours.time.why', 'The time is right: {time}', { time: plain(tap?.at ?? stay.inAt) }) })}>
            {tap === null ? t('hours.time.right', 'It is right') : t('hours.time.rightAt', '{time} is right', { time: plain(tap.at) })}
          </Btn>
          <Btn tall on={open === 'other'} onClick={() => toggle('other')}>
            {t('hours.forgot.other', 'Another time …')}
          </Btn>
        </>
      );
      if (open === 'other')
        body = (
          <>
            {line(stay)}
            <CorrectForm {...form} show={['in', 'out']} />
          </>
        );
      break;
    }
    case 'unclocked': {
      const { shifts: missed } = question;
      const [one] = missed;
      const several = missed.length > 1;
      const planned = (shift: Planned): Answer => ({ memberId: member.id, stay: null, what: 'times', day: shift.day, inAt: shift.startsAt, outAt: shift.endsAt, pause: shift.pause, reason: t('hours.unclocked.why', 'Worked as planned, nobody clocked it') });
      text = several ? (
        <>
          {t('hours.unclocked.several', '{count, plural, one {# shift was planned, nobody clocked it.} other {# shifts were planned, nobody clocked them.}}', { count: missed.length })}{' '}
          <span className="srh-mut">{days(missed.map((shift) => [shift.day, shift.startsAt, shift.endsAt]))}</span>
        </>
      ) : (
        rich(t('hours.unclocked.text', '{from} to {to} was planned, nobody clocked it.', { from: slot('from'), to: slot('to') }), { from: time(one!.startsAt), to: time(one!.endsAt) })
      );
      acts = (
        <>
          <Btn tall disabled={busy} onClick={() => onAct({ do: 'each', answers: missed.map(planned) })}>
            {t('hours.unclocked.asPlanned', 'Worked as planned')}
          </Btn>
          {several ? (
            <Btn tall onClick={() => onAct({ do: 'apart' })}>
              {t('hours.many.single', 'One by one …')}
            </Btn>
          ) : (
            <Btn tall on={open === 'other'} onClick={() => toggle('other')}>
              {t('hours.unclocked.other', 'Other times …')}
            </Btn>
          )}
          <Btn tall disabled={busy} onClick={() => onAct({ do: 'know', keys: missed.map((shift) => absentKey(shift.id)) })}>
            {t('hours.unclocked.absent', 'Was not here')}
          </Btn>
        </>
      );
      if (open === 'other' && !several) body = <CorrectForm {...form} show={['in', 'out', 'break']} start={{ in: one!.startsAt, out: one!.endsAt, pause: one!.pause }} />;
      break;
    }
    case 'doubt': {
      const { stays } = question;
      const several = stays.length > 1;
      text = (
        <>
          {several ? [question.doubt.late === null ? '' : t('hours.doubt.sentLater', 'Sent more than {count} hours later.', { count: LATE_AFTER / HOUR }), question.doubt.noShift ? t('hours.doubt.noShifts', 'No shift was planned on these days.') : ''].filter((one) => one !== '').join(' ') : oddly(question.doubt).join(' ')}{' '}
          {several ? (
            <>
              {t('hours.doubt.askSeveral', 'Did {who} work then?', { who: member.name })} <span className="srh-mut">{days(stays.map((one) => [one.day, one.inAt, one.outAt]))}</span>
            </>
          ) : (
            rich(t('hours.doubt.ask', 'Did {who} work {from} to {to}?', { who: member.name, from: slot('from'), to: slot('to') }), { from: time(question.stay.inAt), to: time(question.stay.outAt) })
          )}
        </>
      );
      acts = (
        <>
          <Btn tall icon="check" disabled={busy} onClick={() => onAct({ do: 'know', keys: stays.map(rightKey) })}>
            {t('hours.yes', 'Yes')}
          </Btn>
          {several ? (
            <Btn tall onClick={() => onAct({ do: 'apart' })}>
              {t('hours.many.single', 'One by one …')}
            </Btn>
          ) : (
            <>
              <Btn tall on={open === 'other'} onClick={() => toggle('other')}>
                {t('hours.unclocked.other', 'Other times …')}
              </Btn>
              <Btn tall on={open === 'not-work'} onClick={() => toggle('not-work')}>
                {t('hours.no', 'No, …')}
              </Btn>
            </>
          )}
        </>
      );
      if (open === 'other')
        body = (
          <>
            {line(question.stay)}
            <CorrectForm {...form} show={['in', 'out', 'break']} />
          </>
        );
      break;
    }
    case 'rule':
      text = <Nums>{ruleText(t, question.warning)}</Nums>;
      acts = (
        <Btn tall disabled={busy} onClick={() => onAct({ do: 'know', keys: [knownKey(question.warning)] })}>
          {t('hours.know', 'I know')}
        </Btn>
      );
      break;
    case 'noted': {
      const { noted, tries, stay } = question;
      const act = noted.act === 'in' || noted.act === 'out' || noted.act === 'break' || noted.act === 'back' ? actWord(t, noted.act) : t('hours.noted.tap', 'A tap');
      const said =
        tries.length > 0
          ? t('hours.many.text', '{count, plural, one {# tap, the PIN did not fit.} other {# taps, the PIN did not fit.}}', { count: tries.length + 1 })
          : noted.why === 'wrong'
          ? t('hours.noted.wrong', '{act}, the PIN did not fit.', { act })
          : noted.why === 'locked'
            ? t('hours.noted.locked', '{act}, after too many wrong PINs.', { act })
            : noted.why === 'inactive'
              ? t('hours.noted.ended', '{act}, the PIN was right. {who} was not on the rota any more.', { act, who: first(member.name) })
              : t('hours.noted.other', '{act}, kept by the tablet.', { act });
      // After the end nothing begins: only the way through and out of a stay that still runs can count.
      const counts = noted.why !== 'inactive' || (noted.act !== 'in' && stay?.state === 'running');
      text = (
        <>
          {said} <span className="srh-mut">{counts ? t('hours.noted.not', 'Not counted until you say.') : t('hours.noted.never', 'It does not count.')}</span>
        </>
      );
      acts = !counts ? (
        <Btn tall disabled={busy} onClick={() => onAct({ do: 'settle', count: false })}>
          {t('hours.nameless.seen', 'I have seen it')}
        </Btn>
      ) : (
        <>
          <Btn tall disabled={busy} {...(noted.act === null ? { on: open === 'what', onClick: () => toggle('what') } : { onClick: () => onAct({ do: 'settle', count: true }) })}>
            {t('hours.noted.was', 'It was {who}', { who: first(member.name) })}
          </Btn>
          <Btn tall disabled={busy} onClick={() => onAct({ do: 'settle', count: false })}>
            {t('hours.noted.wasNot', 'It was not')}
          </Btn>
        </>
      );
      if (open === 'day' && stay !== null) body = line(stay, { at: noted.saidAt, word: act });
      if (open === 'what')
        body = (
          <>
            <p>{t('hours.noted.what', 'What did {who} want to do?', { who: first(member.name) })}</p>
            <div className="srh-acts">
              {(['in', 'break', 'back', 'out'] as const).map((one) => (
                <Btn key={one} tall disabled={busy} onClick={() => onAct({ do: 'settle', count: true, act: one })}>
                  {actWord(t, one)}
                </Btn>
              ))}
            </div>
          </>
        );
      break;
    }
    case 'raw': {
      const [begin, end] = [question.taps.find((tap) => tap.kind === 'in'), question.taps.filter((tap) => tap.kind === 'out').at(-1)];
      text = t('hours.raw.text', 'Taps not worked out yet. Nothing is lost.');
      acts = (
        <>
          <Btn tall icon="refresh-cw" disabled={busy} onClick={() => onAct({ do: 'work-out' })}>
            {t('hours.raw.now', 'Work out now')}
          </Btn>
          <Btn tall on={open === 'write'} onClick={() => toggle('write')}>
            {t('hours.raw.write', 'Write the hours …')}
          </Btn>
        </>
      );
      if (open === 'write') body = <CorrectForm {...form} show={['in', 'out', 'break']} start={{ in: begin?.at ?? null, out: end?.at ?? null }} />;
      break;
    }
  }
  if (open === 'not-work' && stay !== null) body = <NotWork t={t} busy={busy} who={first(member.name)} onSave={(reason) => correct({ memberId: member.id, stay, what: 'not-work', day: stay.day, reason })} />;

  // Whatever is asked, the taps of the day are one press on the name away.
  const canLook = stay !== null || (question.kind === 'asked' && !own);
  if (own) {
    body = open !== null && stay !== null ? <OwnDay {...{ t, setUp, question }}>{line(stay)}</OwnDay> : null;
    acts = (
      <span className="srh-wait">
        <Icon name="hourglass" /> <span>{whoApproves(t, setUp, member)}</span>
      </span>
    );
  } else {
    if (open === 'day' && stay !== null && question.kind !== 'both') body = question.kind === 'asked' ? body : line(stay, question.kind === 'noted' ? { at: question.noted.saidAt, word: question.noted.act === null ? t('hours.noted.tap', 'A tap') : actWord(t, question.noted.act) } : undefined);
    acts = acts === null ? null : <div className="srh-acts">{acts}</div>;
  }
  const name = inner === true ? day : own ? t('hours.own.head', 'Your own') : member.name;
  return (
    <QuestionRow
      kind={question.kind}
      id={question.key}
      quiet={own}
      {...(inner === true ? { inner } : {})}
      face={<FaceOf setUp={setUp} member={member} />}
      head={
        <>
          {canLook && question.kind !== 'both' ? (
            <button type="button" className="srw-link" style={{ padding: 0, textDecoration: 'none' }} aria-expanded={open !== null} aria-label={t('hours.look', '{name}: the taps of the day', { name: joined(t, member.name, day) })} onClick={() => setOpen((is) => (is === null ? 'day' : null))}>
              <bdi>{name}</bdi>
            </button>
          ) : (
            <b><bdi>{name}</bdi></b>
          )}
          {inner === true ? ' · ' : <> · {day}</>}
          {question.kind === 'noted' ? <>{comma(t)}{time(question.noted.saidAt)}</> : null}
        </>
      }
      text={text}
      acts={acts}
    >
      {refused === undefined && body === null ? null : (
        <>
          {refused === undefined ? null : (
            <Banner tone="danger" icon="triangle-alert" title={t('hours.notSaved', 'Not saved.')} alert>
              {refused}
            </Banner>
          )}
          {body}
        </>
      )}
    </QuestionRow>
  );
}

function OwnDay({ t, setUp, question, children }: { t: AddOnTranslate; setUp: SetUp; question: Question; children: ReactNode }): ReactNode {
  const then = question.kind === 'asked' ? after(setUp, question.stay, question.correction) : null;
  return (
    <>
      <div>{children}</div>
      {then === null || question.kind !== 'asked' ? null : (
        <p>
          {t('hours.form.day', 'The day:')} <Change t={t} from={hm(question.stay?.state === 'done' ? question.stay.minutes : 0)} to={hm(then.minutes)} />
        </p>
      )}
    </>
  );
}

export function NotWork({ t, who, busy, onSave }: { t: AddOnTranslate; who: string; busy: boolean; onSave: (reason: string) => void }): ReactNode {
  const [why, setWhy] = useState('');
  const ready = reasonEnough(why) && !busy;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onSave(why);
      }}
    >
      <div className="srh-form">
        <label className="srw-field why">
          {t('hours.form.what', 'What happened?')}
          <input className="srw-in" dir="auto" autoFocus maxLength={300} value={why} placeholder={t('hours.form.words', 'At least three words')} onChange={(event) => setWhy(event.target.value)} />
        </label>
        <button type="submit" className="srw-btn main" disabled={!ready}>
          {t('hours.notWork.save', 'It was no work')}
        </button>
      </div>
      <p className="srh-mut" style={{ marginTop: 10 }}>
        {t('hours.notWork.hint', 'It counts nothing from then on, and stays in the list with this reason. {who} is told.', { who })}
      </p>
    </form>
  );
}
