/** A list of orders or addresses: read here in the browser, shown line by line, and only then written. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import { useAccess, type AddOnTranslate } from '../../shared/host.ts';
import { addressed, bracketed, dotted, kept, listed, sentences, turned } from '../../shared/marks.ts';
import { counted, daysOf, leftOut, rowsOf, type Kind, type Mark, type Out, type Row } from '../../../import/check.ts';
import type { DayOrder } from '../../../import/clean.ts';
import { assigned, headed, kindOf, letterOf, OF_ADDRESSES, type Field, type Mapping } from '../../../import/columns.ts';
import { FileRefused, MOST_LINES, openList, type FileTrouble, type Opened } from '../../../import/file.ts';
import { LETTERS, type Letters } from '../../../import/letters.ts';
import { zoneHere } from '../../../import/time.ts';
import { bring, lookUp, type Written } from '../../../import/write.ts';
import { Look } from '../../vans/common/look.tsx';
import { Btn, Cards, Icon, IconBtn, isTouch, Note, Pick, Refused, To, useSize } from '../../vans/common/parts.tsx';
import { today, useSay, type Say } from '../../vans/common/say.ts';
import { refusedWords, useLoad } from '../../vans/common/use-load.ts';
import { usePorts } from '../../vans/common/use-ports.ts';
import { dayPath, setupPath, useGo } from '../../vans/common/where.ts';
import { importPorts, loadSetup, refusalOf } from '../common/acts.ts';
import { areaOf, NO_LAW, nextOpen, shutOn, type Law } from '../../../shared/days.ts';
import { countryHere } from '../setup/Business.tsx';

const FIELDS: readonly Field[] = ['name', 'firstName', 'lastName', 'company', 'phone', 'email', 'line1', 'houseNo', 'line2', 'postcode', 'town', 'postcodeTown', 'whole', 'country', 'reference', 'day', 'time', 'from', 'to', 'item', 'quantity', 'unit', 'parcels', 'amount', 'currency', 'note', 'point', 'lat', 'lng', 'language'];
export function fieldName(t: AddOnTranslate, field: Field): string {
  const names: Record<Field, () => string> = {
    name: () => t('setup.field.name', 'Name'),
    firstName: () => t('setup.field.firstName', 'First name'),
    lastName: () => t('setup.field.lastName', 'Last name'),
    company: () => t('setup.field.company', 'Company'),
    phone: () => t('setup.field.phone', 'Phone'),
    email: () => t('setup.field.email', 'Mail address'),
    line1: () => t('setup.field.line1', 'Street'),
    houseNo: () => t('setup.field.houseNo', 'House number'),
    line2: () => t('setup.field.line2', 'More of the address'),
    postcode: () => t('setup.field.postcode', 'Postcode'),
    town: () => t('setup.field.town', 'Town'),
    postcodeTown: () => t('setup.field.postcodeTown', 'Postcode and town'),
    whole: () => t('setup.field.whole', 'Whole address'),
    country: () => t('setup.field.country', 'Country'),
    reference: () => t('setup.field.reference', 'Order number'),
    day: () => t('setup.field.day', 'Wanted day'),
    time: () => t('setup.field.time', 'Time or time window'),
    from: () => t('setup.field.from', 'From (time)'),
    to: () => t('setup.field.to', 'To (time)'),
    item: () => t('setup.field.item', 'What is in it'),
    quantity: () => t('setup.field.quantity', 'How many'),
    unit: () => t('setup.field.unit', 'Unit'),
    parcels: () => t('setup.field.parcels', 'Number of parcels'),
    amount: () => t('setup.field.amount', 'Still to collect'),
    currency: () => t('setup.field.currency', 'Currency'),
    note: () => t('setup.field.note', 'Note for the driver'),
    point: () => t('setup.field.point', 'Pin, or link to a map'),
    lat: () => t('setup.field.lat', 'Latitude'),
    lng: () => t('setup.field.lng', 'Longitude'),
    language: () => t('setup.field.language', 'Language'),
  };
  return names[field]();
}
const lettersName = (t: AddOnTranslate, one: Letters): string => {
  switch (one) {
    case 'utf-8':
      return t('setup.letters.usual', 'Usual (UTF-8)');
    case 'windows-1252':
      return t('setup.letters.west', 'Western Europe, Windows');
    case 'windows-1250':
      return t('setup.letters.middle', 'Poland, Czechia, Hungary');
    case 'macintosh':
      return t('setup.letters.mac', 'Old Mac');
    case 'cp850':
      return t('setup.letters.dos', 'Old till or DOS');
    case 'windows-1254':
      return t('setup.letters.turkish', 'Turkish');
    case 'windows-1251':
      return t('setup.letters.cyrillic', 'Cyrillic');
    case 'windows-1253':
      return t('setup.letters.greek', 'Greek');
    case 'windows-1256':
      return t('setup.letters.arabic', 'Arabic');
    case 'gb18030':
      return t('setup.letters.chinese', 'Chinese, simplified');
    case 'big5':
      return t('setup.letters.chineseOld', 'Chinese, traditional');
    default:
      return t('setup.letters.wide', 'Unicode, two bytes ({name})', { name: one.toUpperCase() });
  }
};
export function troubleWords(t: AddOnTranslate, why: FileTrouble): string {
  switch (why) {
    case 'empty':
      return t('setup.file.empty', 'There is nothing in this file.');
    case 'large':
      return t('setup.file.large', 'This file is too large. Up to 8 MB can be read: cut it into two.');
    case 'oldSheet':
      return t('setup.file.old', 'This is a spreadsheet in the old form. Open it, and save it as .xlsx or .csv.');
    case 'locked':
      return t('setup.file.locked', 'This spreadsheet has a password. Save it once without one.');
    case 'notAList':
      return t('setup.file.not', 'This is no list. Save it as .csv or .xlsx out of the program it comes from.');
  }
}
export function markWords(t: AddOnTranslate, mark: Mark): string {
  const text = mark.text ?? '';
  switch (mark.code) {
    case 'letters':
      return t('setup.look.letters', 'Some letters cannot be read: “{text}”. Choose other letters above.', { text });
    case 'cut':
      return t('setup.look.cut', '“{text}” is too long, its end is left off.', { text });
    case 'mailOdd':
      return t('setup.look.mail', '“{text}” is no mail address. They get no mails.', { text });
    case 'phoneLost':
      return t('setup.look.phoneLost', 'The spreadsheet has spoilt the phone number “{text}”. It is left empty.', { text });
    case 'phoneOdd':
      return t('setup.look.phone', '“{text}” is hardly a phone number.', { text });
    case 'phoneZero':
      return t('setup.look.phoneZero', 'The phone number has lost its nought at the front: “{text}”.', { text });
    case 'postcodeZero':
      return t('setup.look.postcodeZero', 'The postcode had lost its nought. It is now {text}.', { text });
    case 'postcodeOdd':
      return t('setup.look.postcode', 'The postcode “{text}” does not look like one of this country.', { text });
    case 'countryOdd':
      return t('setup.look.country', '“{text}” is no country Adminium knows.', { text });
    case 'noNumber':
      return t('setup.look.noNumber', 'No house number.');
    case 'postBox':
      return t('setup.look.postBox', 'This is a post box. Nobody can drive there.');
    case 'dayOdd':
      return t('setup.look.day', '“{text}” is no day. It comes in without one.', { text });
    case 'dayPast':
      return t('setup.look.dayPast', 'The wanted day is over: {text}.', { text });
    case 'dayFar':
      return t('setup.look.dayFar', 'The wanted day is more than a year away: {text}.', { text });
    case 'timeOdd':
      return t('setup.look.time', '“{text}” is no time. It comes in without one.', { text });
    case 'timeNoDay':
      return t('setup.look.timeNoDay', 'A time without a day: {text}. It is kept in the note.', { text });
    case 'amountOdd':
      return t('setup.look.amount', '“{text}” is no amount. Nothing is collected.', { text });
    case 'amountUnsure':
      return t('setup.look.amountUnsure', 'Compare the amount: “{text}”.', { text });
    case 'quantityOdd':
      return t('setup.look.quantity', '“{text}” is no number. It counts as one.', { text });
    case 'pointOdd':
      return t('setup.look.point', '“{text}” is no place on a map.', { text });
    case 'noName':
      return t('setup.look.noName', 'No name.');
    case 'before':
      return t('setup.look.before', 'An order with this number was here before and is finished. This one is a new delivery.');
  }
}
export function outWords(t: AddOnTranslate, out: Out, say: Pick<Say, 'number'>): string {
  const line = say.number(out.line ?? 0);
  switch (out.code) {
    case 'noStreet':
      return t('setup.out.noStreet', 'No street.');
    case 'noTown':
      return t('setup.out.noTown', 'Neither postcode nor town.');
    case 'sum':
      return t('setup.out.sum', 'A line with a sum, no order.');
    case 'twice':
      return t('setup.out.twice', 'The same as line {line}.', { line });
    case 'here':
      return t('setup.out.here', 'Is here already.');
    case 'other':
      return t('setup.out.other', 'Order {text} is also in line {line}, with another address.', { text: out.text ?? '', line });
    case 'otherHere':
      return t('setup.out.otherHere', 'Order {text} is here already, with another address.', { text: out.text ?? '' });
    case 'refused':
      return t('setup.out.refused', 'Adminium did not take it: {text}', { text: out.text ?? '' });
  }
}

interface Given {
  file: Opened;
  bytes: Uint8Array;
}
type Tab = 'ready' | 'look' | 'out';
const SHOWN = 100;

export function ImportPage({ t }: { t: AddOnTranslate }): ReactNode {
  const ports = usePorts();
  const access = useAccess();
  const say = useSay();
  const go = useGo();
  const now = today();
  const [size, width] = useSize();
  const hasLaw = access.canRead('windows') && access.canRead('closed_days') && access.canRead('areas');
  const { data, error, retry } = useLoad(ports, 'import', (from) => loadSetup(from, { law: hasLaw }));
  const own = useMemo(() => importPorts(ports), [ports]);
  const [given, setGiven] = useState<Given | null>(null);
  const [sheet, setSheet] = useState(0);
  const [heading, setHeading] = useState<boolean | undefined>(undefined);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [order, setOrder] = useState<DayOrder | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [looked, setLooked] = useState<{ of: readonly Row[]; rows: Row[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const [tab, setTab] = useState<Tab | null>(null);
  const [soFar, setSoFar] = useState<(Written & { all: number }) | null>(null);
  const [result, setResult] = useState<(Written & { trouble: unknown; rows: Row[] }) | null>(null);
  const [columns, setColumns] = useState(false);
  const stop = useRef(false);
  const [said, sayIt] = useSaid();

  const country = data?.depots.find((one) => one.active && one.country !== '')?.country ?? countryHere();
  const windowMinutes = data?.settings.windowMinutes ?? 120;
  const law: Law = data?.law ?? NO_LAW;
  const lines = given?.file.sheets[sheet]?.lines;
  const read = useMemo(() => (lines === undefined ? null : headed(lines, heading)), [lines, heading]);
  const used = mapping ?? read?.mapping ?? null;
  const what: Kind = kind ?? (used === null ? 'orders' : kindOf(used));
  const days = useMemo(() => (read === null || used === null ? null : daysOf(read.body, used, country)), [read, used, country]);
  const asksOrder = what === 'orders' && days !== null && days.order === null;
  const checked = useMemo(() => (read === null || used === null ? null : rowsOf(read.body, { kind: what, mapping: used, today: now, windowMinutes, country, ...(order === null ? {} : { dayOrder: order }) })), [read, used, what, now, windowMinutes, country, order]);
  const ready = looked !== null && looked.of === checked;
  // What is here already is looked up a moment after the last change, so that choosing three columns asks once.
  useEffect(() => {
    if (checked === null || result !== null || data === null) return;
    let here = true;
    setFailed(null);
    const wait = setTimeout(() => {
      lookUp(own, what, checked).then(
        (rows) => here && setLooked({ of: checked, rows }),
        (caught: unknown) => here && setFailed(refusedWords(t, refusalOf(caught))),
      );
    }, 400);
    return () => {
      here = false;
      clearTimeout(wait);
    };
  }, [checked, own, what, result, data, again, t]);
  // Leaving in the middle of it is asked about by the browser; what is written stays, and the same list goes on.
  const running = soFar !== null && result === null;
  useEffect(() => {
    if (!running) return;
    const ask = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [running]);
  useEffect(() => () => void (stop.current = true), []);

  const reset = (): void => {
    setSheet(0);
    setHeading(undefined);
    setMapping(null);
    setKind(null);
    setOrder(null);
    setLooked(null);
    setTab(null);
    setSoFar(null);
    setResult(null);
    setColumns(false);
  };
  const open = async (name: string, bytes: Uint8Array, letters?: Letters): Promise<void> => {
    setTrouble(null);
    try {
      const file = await openList(name, bytes, letters);
      if (letters === undefined) reset();
      else setLooked(null);
      setGiven({ file, bytes });
      sayIt(t('setup.file.read', '{file} is read. Nothing is written yet.', { file: name }));
    } catch (caught) {
      setTrouble(troubleWords(t, caught instanceof FileRefused ? caught.why : 'notAList'));
    }
  };
  const take = async (file: File | undefined): Promise<void> => {
    if (file === undefined) return;
    // Asked before it is read: a film chosen by mistake would fill the memory first.
    if (file.size > 8 * 1024 * 1024) return setTrouble(troubleWords(t, 'large'));
    await open(file.name, new Uint8Array(await file.arrayBuffer()));
  };

  const title = t('setup.import', 'Bring a list');
  if (data === null) return <PageFrame t={t} title={title} backTo={setupPath()} testId="deliveries-import" loading={error === null} error={error} onRetry={retry} />;

  /** What the shop's own days and areas say to a line. Worth a look, never a reason to leave it out. */
  const lawWords = (row: Row): string[] => {
    const area = row.postcode === '' ? undefined : areaOf(law, row.postcode);
    const out: string[] = [];
    if (area === null) out.push(t('setup.look.area', '{postcode} lies in none of your areas.', { postcode: row.postcode }));
    const shut = row.day === null || row.day < now ? null : shutOn(law, row.day, area);
    if (shut !== null && row.day !== null) {
      const next = nextOpen(law, row.day, area);
      const words = shut.why === 'closed' ? t('setup.look.closed', '{day} is closed.', { day: say.day(row.day) }) : shut.why === 'area' ? t('setup.look.areaDay', 'You do not drive to {area} on {day}.', { area: shut.area.name, day: say.day(row.day) }) : t('setup.look.weekday', 'You do not deliver on {day}.', { day: say.day(row.day) });
      out.push(sentences(t, words, next === null ? '' : t('setup.look.next', 'The next day is {day}.', { day: say.day(next) })));
    }
    return out;
  };
  const rows = result?.rows ?? (looked !== null && looked.of === checked ? looked.rows : (checked ?? []));
  const lookOf = (row: Row): string[] => [...row.marks.map((mark) => markWords(t, mark)), ...(what === 'orders' ? lawWords(row) : [])];
  const groups = counted(rows);
  const lawful = groups.ready.filter((row) => what === 'addresses' || lawWords(row).length === 0);
  const sorted: Record<Tab, Row[]> = { ready: lawful, look: [...groups.look, ...groups.ready.filter((row) => !lawful.includes(row))].sort((a, b) => a.lines[0]! - b.lines[0]!), out: groups.out };
  const able = sorted.ready.length + sorted.look.length;
  const shownTab: Tab = tab ?? (sorted.out.some((row) => row.out?.code !== 'here') ? 'out' : sorted.look.length > 0 ? 'look' : sorted.ready.length > 0 ? 'ready' : 'out');
  const missing = used === null ? [] : [...(['line1', 'whole'].some((one) => used.includes(one as Field)) ? [] : [t('setup.need.street', 'the street')]), ...(['town', 'postcode', 'postcodeTown', 'whole'].some((one) => used.includes(one as Field)) ? [] : [t('setup.need.town', 'the town or the postcode')])];

  const start = async (): Promise<void> => {
    stop.current = false;
    setSoFar({ made: 0, filled: 0, here: 0, refused: [], left: able, byTown: 0, all: able });
    const done = await bring({ ports: own, kind: what, rows, zone: zoneHere(), currency: data.currency, onStep: (step) => setSoFar({ ...step, all: able }), stopped: () => stop.current });
    const refused = new Map(done.refused.map((one) => [one.row, one.error] as const));
    setResult({ ...done, rows: rows.map((row) => (refused.has(row) ? { ...row, out: { code: 'refused', text: refused.get(row)!.message } } : row)) });
    sayIt(t('setup.result.said', 'Finished: {n} brought in.', { n: say.number(done.made + done.filled) }));
  };
  const save = (): void => {
    if (read === null || given === null) return;
    const text = leftOut(read.heading, read.body, rows, (row) => (row.out === null ? '' : outWords(t, row.out, say)), t('setup.leftOut.why', 'Why it was left out'));
    const at = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = at;
    link.download = `${given.file.name.replace(/\.[^.]*$/, '')} - ${t('setup.leftOut.file', 'left out')}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(at), 10_000);
  };
  const other = (
    <label className={given === null ? 'dvv-btn p' : 'dvv-btn'} style={{ position: 'relative' }}>
      <Icon name="upload" />
      {given === null ? t('setup.file.choose', 'Choose a file') : t('setup.file.other', 'Another file')}
      <input
        type="file"
        accept=".csv,.tsv,.txt,.tab,.xlsx,.xlsm,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
        disabled={running}
        onChange={(event) => {
          void take(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </label>
  );
  const list = (which: Tab): ReactNode => {
    const all = sorted[which];
    return (
      <>
        {all.length === 0 ? (
          <p className="dvv-mut">{t('setup.list.none', 'None.')}</p>
        ) : (
          <ul className="dvv-found" tabIndex={0} aria-label={t('setup.list', 'Lines of the file')}>
            {all.slice(0, SHOWN).map((row) => (
              <li key={`${String(row.lines[0])} ${row.reference}`}>
                <span className="dvv-sub" title={listed(t, row.lines.map(String))}>
                  {t('setup.list.line', 'Line {n}', { n: say.number(row.lines[0]!) })}
                  {row.lines.length > 1 ? ` +${say.number(row.lines.length - 1)}` : ''}
                </span>
                <span className="dvv-any">
                  <b>
                    <bdi>{what === 'addresses' ? row.line1 || row.name : row.name || row.line1}</bdi>
                  </b>
                  {row.reference === '' || row.unnamed ? null : <span className="dvv-mut">{row.name === '' && row.line1 === '' ? '' : ' · '}<bdi>{row.reference}</bdi></span>}
                  <br />
                  <span className="dvv-mut">
                    <bdi>{addressed(what === 'addresses' ? '' : row.line1, [row.postcode, row.town].filter((one) => one !== '').join(' '))}</bdi>
                  </span>
                </span>
                <span className={`dvv-any${which === 'out' && row.out?.code !== 'here' ? ' dvv-in-danger' : ''}`}>
                  {which === 'out' && row.out !== null ? (
                    outWords(t, row.out, say)
                  ) : which === 'look' ? (
                    lookOf(row).map((one, at) => (
                      <span key={at} style={{ display: 'block' }}>
                        {one}
                      </span>
                    ))
                  ) : (
                    <span className="dvv-mut">{dotted(row.day === null ? '' : say.day(row.day), row.from === null || row.to === null ? '' : say.span(row.from, row.to), listed(t, row.things.map((one) => (Number(one.quantity) === 1 ? one.name : `${say.number(Number(one.quantity))} × ${kept(one.name)}`))), what === 'addresses' ? row.note : '')}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {all.length > SHOWN ? <p className="dvv-mut">{which === 'out' ? t('setup.list.moreOut', 'And {n} more. All of them are in the file of what was left out.', { n: say.number(all.length - SHOWN) }) : t('setup.list.more', 'And {n} more.', { n: say.number(all.length - SHOWN) })}</p> : null}
      </>
    );
  };

  return (
    <PageFrame t={t} title={title} backTo={setupPath()} testId="deliveries-import" status={said}>
      <Look />
      <div ref={size} className={`dvv dvv-${width}${isTouch() ? ' dvv-touch' : ''}`} style={{ maxWidth: 1060 }}>
        {trouble === null ? null : <Refused title={trouble} action={<IconBtn icon="x" look="g" label={t('shared.setup.close', 'Close')} onClick={() => setTrouble(null)} />} />}
        {given === null || read === null || used === null ? (
          <Choose t={t} button={other} onDrop={(file) => void take(file)} />
        ) : result !== null ? (
          <section className="dvv-card dvv-step" aria-label={t('setup.result', 'What came of it')}>
            <header className="dvv-row" style={{ alignItems: 'flex-start' }}>
              <span className={result.trouble === null && result.refused.length === 0 ? 'dvv-in-pos' : 'dvv-in-warn'} style={{ marginTop: 3 }}>
                <Icon name={result.trouble === null && result.refused.length === 0 ? 'circle-check' : 'circle-alert'} size={22} />
              </span>
              <div>
                <h2>{what === 'orders' ? t('setup.result.orders', '{n, plural, one {# delivery is here} other {# deliveries are here}}', { n: result.made }) : t('setup.result.addresses', '{n, plural, one {# address is in the book} other {# addresses are in the book}}', { n: result.made })}</h2>
                <p className="dvv-mut">
                  {sentences(
                    t,
                    result.filled > 0 ? t('setup.result.filled', '{n} were here and got what was missing.', { n: say.number(result.filled) }) : '',
                    result.here > 0 ? t('setup.result.here', '{n} were here already.', { n: say.number(result.here) }) : '',
                    result.byTown > 0 ? t('setup.result.byTown', '{n} stand in the middle of their town until somebody sets the pin.', { n: say.number(result.byTown) }) : '',
                    result.refused.length > 0 ? t('setup.result.refused', '{n} were not taken.', { n: say.number(result.refused.length) }) : '',
                  )}
                </p>
              </div>
            </header>
            {result.trouble !== null || result.left > 0 ? (
              <Refused title={result.trouble === null ? t('setup.result.stopped', 'You stopped it. {n} are left.', { n: say.number(result.left) }) : t('setup.result.broke', 'It broke off, {n} are left.', { n: say.number(result.left) })} action={<Btn icon="play" onClick={() => (setResult(null), setSoFar(null), setLooked(null), setAgain((was) => was + 1))}>{t('setup.result.on', 'Go on')}</Btn>}>
                {sentences(t, result.trouble === null ? '' : refusedWords(t, refusalOf(result.trouble)), t('setup.result.safe', 'What is written stays, and nothing comes twice.'))}
              </Refused>
            ) : null}
            {sorted.out.length === 0 ? null : (
              <div className="dvv-part">
                <h3>{t('setup.result.out', 'Left out ({n})', { n: say.number(sorted.out.length) })}</h3>
                {list('out')}
                <div>
                  <Btn icon="download" onClick={save}>
                    {t('setup.leftOut', 'Save these lines as a file')}
                  </Btn>
                </div>
              </div>
            )}
            <div className="dvv-foot">
              {what === 'orders' ? (
                <Btn look="p" icon="calendar-days" onClick={() => go(dayPath(nextDayOf(rows, now)))}>
                  {t('setup.result.go', 'Put them on a round')}
                </Btn>
              ) : (
                <Btn look="p" onClick={() => go(setupPath())}>
                  {t('setup.result.back', 'Back to the set-up')}
                </Btn>
              )}
              {other}
            </div>
          </section>
        ) : running ? (
          <section className="dvv-card dvv-step" aria-label={t('setup.running', 'Being brought in')}>
            <h2>{t('setup.running.of', '{n} of {all} brought in', { n: say.number(soFar.all - soFar.left), all: say.number(soFar.all) })}</h2>
            <div className="dvv-bar" role="progressbar" aria-valuemin={0} aria-valuemax={soFar.all} aria-valuenow={soFar.all - soFar.left} aria-label={t('setup.running', 'Being brought in')}>
              <span style={{ width: `${String(soFar.all === 0 ? 100 : Math.round(((soFar.all - soFar.left) / soFar.all) * 100))}%` }} />
            </div>
            <p className="dvv-mut">{t('setup.running.stay', 'Stay on this page. A long list may pause for a minute and then goes on by itself.')}</p>
            <div>
              <Btn onClick={() => (stop.current = true)}>{t('setup.running.stop', 'Stop')}</Btn>
            </div>
          </section>
        ) : (
          <>
            <section className="dvv-card dvv-step" aria-label={t('setup.file', 'The file')}>
              <div className="dvv-row dvv-wrap">
                <Icon name="file-spreadsheet" size={22} />
                <div className="dvv-grow dvv-any" style={{ minWidth: 180 }}>
                  <b>
                    <bdi>{given.file.name}</bdi>
                  </b>
                  <div className="dvv-mut">{t('setup.file.lines', '{n, plural, one {# line} other {# lines}}, {columns, plural, one {# column} other {# columns}}', { n: read.body.length, columns: read.width })}</div>
                </div>
                {other}
              </div>
              {given.file.over > 0 ? <Note tone="warn" icon="scissors" title={t('setup.file.over', 'Only the first {n} lines are read.', { n: say.number(MOST_LINES) })}>{t('setup.file.over.body', 'The other {n} need a file of their own.', { n: say.number(given.file.over) })}</Note> : null}
              <div className="dvv-part">
                <h3>{t('setup.kind', 'What is in this file?')}</h3>
                <Cards
                  label={t('setup.kind', 'What is in this file?')}
                  name="kind"
                  value={what}
                  options={[
                    { value: 'orders', title: t('setup.kind.orders', 'Deliveries to make'), more: t('setup.kind.orders.what', 'Each line, or each order number, is one stop') },
                    { value: 'addresses', title: t('setup.kind.addresses', 'Addresses you deliver to often'), more: t('setup.kind.addresses.what', 'For the address book: pin and note, no names') },
                  ]}
                  onPick={(value) => setKind(value as Kind)}
                />
                {what === 'addresses' ? <p>{t('setup.kind.addresses.why', 'Names, phones and mail addresses in the file are not kept. An address goes two years after it was last used.')}</p> : null}
              </div>
              <div className="dvv-row dvv-wrap" style={{ gap: 14, alignItems: 'flex-end' }}>
                {given.file.sheets.length < 2 ? null : (
                  <label className="dvv-field">
                    <span>{t('setup.sheet', 'Sheet')}</span>
                    <Pick label={t('setup.sheet', 'Sheet')} value={String(sheet)} options={given.file.sheets.map((one, at) => ({ value: String(at), label: one.name }))} onPick={(value) => (setSheet(Number(value)), setMapping(null), setHeading(undefined), setKind(null), setOrder(null))} />
                  </label>
                )}
                {given.file.letters === null ? null : (
                  <label className="dvv-field">
                    <span>{t('setup.letters', 'Letters look wrong?')}</span>
                    <Pick label={t('setup.letters', 'Letters look wrong?')} value={given.file.letters} options={LETTERS.map((one) => ({ value: one, label: lettersName(t, one) }))} onPick={(value) => void open(given.file.name, given.bytes, value as Letters)} />
                  </label>
                )}
                <label className="dvv-row" style={{ minHeight: 36, cursor: 'pointer' }}>
                  <input type="checkbox" className="dvv-box" checked={read.heading !== null} onChange={(event) => (setHeading(event.target.checked), setMapping(null))} />
                  {t('setup.heading', 'The first line names the columns')}
                </label>
              </div>
              {given.file.sure || given.file.letters === null ? null : <p className="dvv-in-warn">{t('setup.letters.unsure', 'The letters were guessed. Look at a name with ä, é or ł below.')}</p>}
              <div className="dvv-part">
                <div className="dvv-row dvv-wrap">
                  <h3 className="dvv-grow">{t('setup.columns', 'What each column means')}</h3>
                  {read.width > 6 ? (
                    <button type="button" className="dvv-link" onClick={() => setColumns(!columns)}>
                      {columns ? t('setup.columns.used', 'Only those that are used') : t('setup.columns.all', 'All {n} columns', { n: say.number(read.width) })}
                    </button>
                  ) : null}
                </div>
                <Table t={t} say={say} read={read} used={used} kind={what} all={columns || read.width <= 6} onField={(column, field) => setMapping(assigned(used, column, field))} />
                {missing.length === 0 ? null : <Refused title={t('setup.need', 'Say which column is {what}.', { what: say.list(missing) })}>{columns || read.width <= 6 ? null : t('setup.need.all', 'Open all columns above to choose it.')}</Refused>}
              </div>
              {asksOrder ? (
                <div className="dvv-part">
                  <h3>{t('setup.order', 'Which comes first in a date, the day or the month?')}</h3>
                  <Cards
                    label={t('setup.order', 'Which comes first in a date, the day or the month?')}
                    name="order"
                    value={order ?? ''}
                    options={(['dmy', 'mdy'] as const).map((one) => ({ value: one, title: one === 'dmy' ? t('setup.order.day', 'The day') : t('setup.order.month', 'The month'), more: sampleDay(t, read.body, used, one, now, country, windowMinutes, say) }))}
                    onPick={(value) => setOrder(value as DayOrder)}
                  />
                </div>
              ) : null}
              {what === 'orders' && used.includes('amount') ? <Note icon="banknote" title={t('setup.amountNote', '“Still to collect” is what the driver asks for at the door.')}>{t('setup.amountNote.body', 'If your column says what the order cost, and it is paid, choose “Leave out” for it.')}</Note> : null}
            </section>
            <section className="dvv-card dvv-step" aria-label={t('setup.preview', 'What would come of it')}>
              <header>
                <h2>{ready ? t('setup.preview', 'What would come of it') : t('setup.preview.wait', 'Looking whether some of it is here already')}</h2>
                <p className="dvv-mut">{t('setup.preview.why', 'Nothing is written yet.')}</p>
              </header>
              {failed === null ? null : <Refused title={failed} action={<Btn onClick={() => setAgain((was) => was + 1)}>{t('setup.again', 'Try again')}</Btn>} />}
              <div className="dvv-tabs" role="group" aria-label={t('setup.preview', 'What would come of it')}>
                {(['ready', 'look', 'out'] as const).map((one) => (
                  <button key={one} type="button" className={`dvv-btn${shownTab === one ? ' on' : ''}`} aria-pressed={shownTab === one} onClick={() => setTab(one)}>
                    <Icon name={one === 'ready' ? 'check' : one === 'look' ? 'eye' : 'circle-x'} size={15} />
                    {one === 'ready' ? t('setup.tab.ready', 'Ready ({n})', { n: say.number(sorted.ready.length) }) : one === 'look' ? t('setup.tab.look', 'Have a look ({n})', { n: say.number(sorted.look.length) }) : t('setup.tab.out', 'Left out ({n})', { n: say.number(sorted.out.length) })}
                  </button>
                ))}
              </div>
              {shownTab === 'look' && sorted.look.length > 0 ? <p className="dvv-mut">{t('setup.tab.look.why', 'They come in as they stand here. What could not be read has a sign in the office, so that nobody drives with it unseen.')}</p> : null}
              {list(shownTab)}
              <div className="dvv-foot">
                <Btn look="p" icon="check" disabled={!ready || able === 0 || missing.length > 0 || (asksOrder && order === null)} onClick={() => void start()}>
                  {what === 'orders' ? t('setup.bring.orders', '{n, plural, one {Bring in # delivery} other {Bring in # deliveries}}', { n: able }) : t('setup.bring.addresses', '{n, plural, one {Bring in # address} other {Bring in # addresses}}', { n: able })}
                </Btn>
                {sorted.out.length === 0 ? null : (
                  <Btn icon="download" onClick={save}>
                    {t('setup.leftOut', 'Save these lines as a file')}
                  </Btn>
                )}
                {asksOrder && order === null ? <span className="dvv-in-warn">{t('setup.order.first', 'First say above how the dates are written.')}</span> : null}
              </div>
            </section>
          </>
        )}
        <p className="dvv-mut dvv-row" style={{ alignItems: 'flex-start' }}>
          <Icon name="lock" size={15} />
          <span>{t('setup.private', 'The file is read here in your browser and is not kept. Towns are looked up on your own server. No address goes to anybody else.')}</span>
        </p>
        {given === null ? (
          <p className="dvv-mut">
            {t('setup.few', 'Only two or three?')} <To to={dayPath()} go={go}>{t('setup.few.type', 'Type them on the board of the day')}</To>
          </p>
        ) : null}
      </div>
    </PageFrame>
  );
}

/** The first day the list wants something on that is still to come. */
const nextDayOf = (rows: readonly Row[], now: string): string | undefined => rows.flatMap((row) => (row.out === null && row.day !== null && row.day >= now ? [row.day] : [])).sort()[0];
/** A date out of the list, read this way round. */
function sampleDay(t: AddOnTranslate, body: Parameters<typeof rowsOf>[0], mapping: Mapping, dayOrder: DayOrder, now: string, country: string, windowMinutes: number, say: Say): string {
  const at = mapping.indexOf('day');
  const line = body.find((one) => (one.cells[at] ?? '').trim() !== '');
  if (line === undefined) return '';
  const [row] = rowsOf([line], { kind: 'orders', mapping, today: now, windowMinutes, country, dayOrder });
  return row?.day == null ? line.cells[at]! : turned(t, line.cells[at]!, say.day(row.day));
}

function Choose({ t, button, onDrop }: { t: AddOnTranslate; button: ReactNode; onDrop: (file: File | undefined) => void }): ReactNode {
  const [over, setOver] = useState(false);
  return (
    <section
      className={`dvv-card dvv-drop${over ? ' over' : ''}`}
      aria-label={t('setup.file', 'The file')}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        onDrop(event.dataTransfer.files[0]);
      }}
    >
      <Icon name="file-spreadsheet" size={30} />
      <h2>{t('setup.drop', 'Drop a list here')}</h2>
      <p className="dvv-mut" style={{ maxWidth: 460 }}>
        {t('setup.drop.body', 'Orders with their addresses, or only addresses, from your shop, your till or a spreadsheet: .csv, .txt or .xlsx. The columns may have any names and any order.')}
      </p>
      {button}
      <p className="dvv-mut">{t('setup.drop.safe', 'You see every line before anything is written. The same list twice does no harm.')}</p>
    </section>
  );
}

function Table({ t, say, read, used, kind, all, onField }: { t: AddOnTranslate; say: Say; read: ReturnType<typeof headed>; used: Mapping; kind: Kind; all: boolean; onField: (column: number, field: Field | null) => void }): ReactNode {
  const taken = FIELDS.filter((one) => kind === 'orders' || OF_ADDRESSES.has(one));
  const columns = Array.from({ length: read.width }, (_, at) => at).filter((at) => all || used[at] !== null);
  const options = [{ value: '', label: t('setup.columns.none', 'Leave out') }, ...taken.map((one) => ({ value: one, label: fieldName(t, one) }))];
  const some = read.body.slice(0, 5);
  return (
    <div className="dvv-sheet" tabIndex={0} role="region" aria-label={t('setup.columns', 'What each column means')}>
      <table>
        <thead>
          <tr>
            <th className="no" scope="col">
              <span className="dvv-hide">{t('setup.columns.line', 'Line')}</span>
            </th>
            {columns.map((at) => {
              const name = read.heading?.cells[at]?.trim() || t('setup.columns.letter', 'Column {letter}', { letter: letterOf(at) });
              const field = used[at] ?? null;
              const known = field !== null && taken.includes(field) ? field : '';
              return (
                <th key={at} scope="col">
                  <div className="dvv-cut" style={{ marginBottom: 4 }}>
                    <bdi>{name}</bdi>
                    {read.guessed.has(at) && field !== null && field === read.mapping[at] ? <span className="dvv-in-warn"> {bracketed(t, t('setup.columns.guessed', 'guessed'))}</span> : null}
                  </div>
                  <Pick label={t('setup.columns.means', 'What “{column}” means', { column: name })} value={known} options={options} onPick={(value) => onField(at, value === '' ? null : (value as Field))} />
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {some.map((line) => (
            <tr key={line.no}>
              <td className="no">{say.number(line.no)}</td>
              {columns.map((at) => (
                <td key={at} className={used[at] === null ? 'off' : undefined}>
                  {line.cells[at] ?? ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
