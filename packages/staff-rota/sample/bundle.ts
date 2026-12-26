/**
 * THE FACTS AS ROWS, in Adminium's own format for a sample.
 *
 * DAYS. The week counts from its Thursday, because the Thursday nearest to
 * any day lies in the same week, Monday to Sunday: so "this week" is the week
 * it is added in, on a Monday as on a Sunday.
 *
 * NOW. What happens this week is there as far as the clock has come: a tap
 * that is still to come is left out, and a stay is running, on a break or
 * over. Each of the three is a row of its own, and one of them is written.
 *
 * HOURS. What a stay comes to is worked out by the code that works it out for
 * real taps (`src/ledger/replay.ts`), never typed here. A sample's rows are
 * written as history: nothing is worked out from them, and nobody is told.
 */
import { lengthOf } from '../src/ledger/replay.ts';
import { AWAY, CANNOT, CHANGED, CORRECTIONS, FIRM, isOut, JOBS, LEFT, minutesOf, PEOPLE, PLACES, REQUESTS, SHIFTS, TEMPLATES, UNCLOCKED, WEEKS, workedOf, type Person, type Place, type Shift } from './facts.ts';

export type Row = Record<string, unknown>;
export interface Bundle {
  format: string;
  app: string;
  weekAnchor: string;
  tables: readonly { ref: string; rows: readonly Row[]; onlyIfEmpty?: true }[];
}

const ref = (label: string): Row => ({ '@ref': label });
const two = (value: number): string => String(value).padStart(2, '0');
/** A day of the week it is added in, or of one before or after. The anchor is the Thursday. */
const day = (week: number, dow: number): Row => ({ '@day': week * 7 + dow - 3, '@week': true });
/** A time on that day; minutes past midnight go on into the next one. */
const time = (week: number, dow: number, minutes: number): Row => {
  const over = Math.floor(minutes / 1440);
  const rest = minutes - over * 1440;
  return { '@day': week * 7 + dow - 3 + over, '@time': `${two(Math.floor(rest / 60))}:${two(rest % 60)}`, '@week': true };
};
const at = (shift: Shift, minutes: number): Row => time(shift.week, shift.dow, minutes);
/** Only between two moments, and left out before the first and from the second on. */
const between = (from: Row, to: Row): Row => ({ '@byStay': { from, to, before: { '@skip': true }, during: {}, after: { '@skip': true } } });
/** From this moment on. */
const since = (from: Row): Row => ({ '@byStay': { from, to: from, before: { '@skip': true }, after: {} } });
/** This week's, and the last night of last week, which ends on the Monday. */
const maybeAhead = (shift: Shift): boolean => shift.week === 0 || (shift.week === -1 && shift.dow === 6 && ends(shift) > 1440);
const onlyThisWeek = (shift: Shift, when: Row): Row => (maybeAhead(shift) ? when : {});

const memberOf = (who: string, place: Place): string => `at-${who}-${place}`;
const personOf = (who: string): Person => PEOPLE.find((one) => one.id === who)!;
const placesOf = (one: Person): readonly Place[] => Object.keys(one.at) as Place[];
const weekKey = (week: number, place: Place): string => `week-${place}${String(week)}`;
const shiftKey = (key: string): string => `shift-${key}`;
const sheetKey = (who: string, place: Place, week: number): string => `sheet-${who}-${place}${String(week)}`;
const ends = (shift: Shift): number => minutesOf(shift.to) + (shift.to <= shift.from ? 1440 : 0);
const worked = SHIFTS.filter((shift) => shift.who !== null && shift.week < 1 && !UNCLOCKED.includes(shift.key));
const inOrder = [...worked].sort((a, b) => a.week - b.week || a.dow - b.dow || workedOf(a).in - workedOf(b).in);
/** The taps of the weeks before last are not needed any more by anything: its hours are approved. */
const tapped = inOrder.filter((shift) => shift.week > -2 || shift.key === 'jon-2u');

const comes = (shift: Shift, from: number, to: number, pause: readonly [number, number] | null): { minutes: number; breakMinutes: number; noBreakSeen: boolean } => {
  const young = personOf(shift.who!).eighteenIn !== undefined;
  return lengthOf(from * 60_000, to * 60_000, pause === null ? [] : [pause[1] - pause[0]], false, {}, young);
};

// Nobody has checked the numbers: a sample cannot say that somebody did, and the page asks for it.
/** Said of everybody and everything invented: what cannot be removed again is put away by it (`src/pages/setup/sample.ts`). */
const invented = { sample: 'here' };
const settings: Row[] = [{ '@label': 'settings', '@onlyIfEmpty': true, '@fillEmpty': true, ...invented, business_name: FIRM, preset: 'de', set_up: 'done', tablet: true }];
const jobs = Object.entries(JOBS).map(([key, name], position): Row => ({ '@label': `job-${key}`, name: { '@t': name }, position, ...invented }));
const people: Row[] = [...PEOPLE.map((one): Row => ({ '@label': `person-${one.id}`, short_name: one.short, ...invented })), { '@label': `person-${LEFT.id}`, short_name: LEFT.short, ...invented, active: false, left_on: { '@month': -26, '@dom': 14 } }];
// The clock of the place is left empty: it is the clock of the business, whichever that is.
const places = Object.entries(PLACES).map(([key, one]): Row => ({ '@label': `place-${key}`, name: one.name, time_zone: '', contact_id: ref(`person-${one.asks}`), ...invented, clocks_since: day(-2, 0), clocked_on: { '@ago': 'PT26H' } }));
const templates = TEMPLATES.map((one): Row => ({ place_id: ref('place-markt'), job_id: ref(`job-${one.job}`), name: { '@t': one.name }, starts: one.from, ends: one.to, break_minutes: one.pause }));

/** More than two years ago, by the day of the month. */
const old = (dom: number): Row => ({ '@month': -26, '@dom': dom });
const oldAt = (dom: number, clock: string): Row => ({ ...old(dom), '@time': clock });

let staffNo = 100;
/** They have long been on the rota: hours of last week are none from before their time. */
const longHere = { created_at: oldAt(1, '08:00') };
const members: Row[] = [
  ...PEOPLE.flatMap((one) => {
    staffNo += 1;
    return placesOf(one).map((place): Row => {
      const row = { '@label': memberOf(one.id, place), place_id: ref(`place-${place}`), person_id: ref(`person-${one.id}`), staff_no: staffNo, lead: one.lead === place, ...invented, ...longHere };
      if (one.daily === undefined) return row;
      // On a weekend the working day meant is the Monday after, which has not come: then they are out.
      const { from, to } = one.daily;
      const today = (clock: string): Row => ({ '@day': 0, '@time': clock, '@workdays': true });
      return { ...row, '@byStay': { from: today(from), to: today(to), before: {}, during: { clock_state: 'in', since: today(from), ask_at: today(`${two(Number(to.slice(0, 2)) + 2)}:${to.slice(3)}`) }, after: {} } };
    });
  }),
  { '@label': memberOf(LEFT.id, 'markt'), place_id: ref('place-markt'), person_id: ref(`person-${LEFT.id}`), staff_no: 99, active: false, ...invented, ...longHere },
];
const everybody = PEOPLE.flatMap((one) => placesOf(one).map((place) => ({ one, place })));
const privately: Row[] = [...PEOPLE, LEFT].map((one) => ({ person_id: ref(`person-${one.id}`), full_name: one.full }));
// An address nobody has: nothing is ever sent to it.
const contacts = PEOPLE.map((one): Row => ({ person_id: ref(`person-${one.id}`), ...(one.mail ? { email: `${one.id}.${one.full.split(' ')[1]!.toLowerCase()}@example.com` } : {}) }));
const details = everybody.map(({ one, place }): Row => ({ member_id: ref(memberOf(one.id, place)), hours_week: one.at[place], ...(one.eighteenIn === undefined ? {} : { under_18_until: { '@day': one.eighteenIn } }) }));
const pay = everybody.map(({ one, place }): Row => ({ member_id: ref(memberOf(one.id, place)), personnel_no: String(101 + PEOPLE.indexOf(one)) }));
const trained = everybody.flatMap(({ one, place }) => one.jobs.map((job): Row => ({ member_id: ref(memberOf(one.id, place)), job_id: ref(`job-${job}`) })));
const cannot = CANNOT.map((one): Row => ({ member_id: ref(memberOf(one.who, 'markt')), kind: 'cannot', weekday: one.weekday, from_time: one.from, to_time: one.to }));
const away: Row[] = [{ member_id: ref(memberOf(AWAY.who, 'markt')), first_day: day(AWAY.from[0], AWAY.from[1]), last_day: day(AWAY.to[0], AWAY.to[1]) }];

const weeks = WEEKS.flatMap((week) => (Object.keys(PLACES) as Place[]).map((place): Row => ({ '@label': weekKey(week, place), place_id: ref(`place-${place}`), week_of: day(week, 0), ...(isOut({ week, place }) ? { state: 'published', published_at: week === 1 ? { '@ago': 'PT26H' } : time(week - 1, 2, 15 * 60 + 20) } : { state: 'draft' }) })));
const shifts = SHIFTS.map((one): Row => ({
  '@label': shiftKey(one.key),
  week_id: ref(weekKey(one.week, one.place)),
  ...(one.who === null ? {} : { member_id: ref(memberOf(one.who, one.place)) }),
  job_id: ref(`job-${one.job}`),
  day: day(one.week, one.dow),
  starts_at: at(one, minutesOf(one.from)),
  ends_at: at(one, ends(one)),
  break_minutes: one.pause,
  state: !isOut(one) ? 'draft' : one.who === null ? 'open' : 'assigned',
}));
const changed = SHIFTS.find((one) => one.key === CHANGED.shift)!;
const notes: Row[] = [
  { shift_id: ref(shiftKey(changed.key)), member_id: ref(memberOf(changed.who!, changed.place)), for_whom: 'person', what: 'changed', change: 'changed', was_day: day(changed.week, changed.dow), was_starts: at(changed, minutesOf(CHANGED.was[0])), was_ends: at(changed, minutesOf(CHANGED.was[1])), was_break: 0, created_at: { '@ago': 'PT20H' } },
  { shift_id: ref(shiftKey(changed.key)), member_id: ref(memberOf(changed.who!, changed.place)), for_whom: 'person', what: 'note', text: { '@t': CHANGED.note }, created_at: { '@ago': 'PT20H' } },
];
const requests = REQUESTS.map((one): Row => {
  const shift = SHIFTS.find((each) => each.key === one.shift)!;
  const row = { kind: one.kind, shift_id: ref(shiftKey(one.shift)), from_member: ref(memberOf(one.from, one.at)), ...(one.other === null ? {} : { other_shift_id: ref(shiftKey(one.other)) }), created_at: { '@ago': 'PT17H' } };
  const agreed = one.state === 'agreed' ? { agreed_at: { '@ago': 'PT15H' } } : {};
  if (shift.week === 1) return { ...row, ...agreed, state: one.state };
  const begins = at(shift, minutesOf(shift.from));
  return { ...row, ...agreed, '@byStay': { from: begins, to: begins, before: { state: one.state }, after: { state: 'over' } } };
});

const taps = tapped.flatMap((shift) => {
  const { in: came, out, pause, late = 0, sent } = workedOf(shift);
  const pressed: (readonly [string, number])[] = [['in', came], ...(pause === null ? [] : ([['break', pause[0]], ['back', pause[1]]] as const)), ...(out === null ? [] : ([['out', out]] as const))];
  return pressed.map(([kind, minutes]): Row => {
    const over = Math.floor(minutes / 1440);
    const heard = sent === undefined ? (kind === 'out' ? late : 0) : sent - minutes;
    return {
      ...(kind === 'in' ? { '@label': `tap-${shift.key}` } : {}),
      member_id: ref(memberOf(shift.who!, shift.place)),
      kind,
      said_at: at(shift, minutes),
      said_on: day(shift.week, shift.dow + over),
      said_prev: day(shift.week, shift.dow + over - 1),
      said_next: day(shift.week, shift.dow + over + 1),
      received_at: at(shift, minutes + heard),
      ...(heard === 0 ? {} : { late: true }),
      via: personOf(shift.who!).mail && shift.who !== 'jon' ? 'phone' : 'tablet',
      ...onlyThisWeek(shift, since(at(shift, minutes))),
    };
  });
});

/** Each person's week at each place, from the first time they came in it. */
const firstOf = new Map<string, Shift>();
for (const shift of inOrder) if (!firstOf.has(sheetKey(shift.who!, shift.place, shift.week))) firstOf.set(sheetKey(shift.who!, shift.place, shift.week), shift);
const approved = (shift: Shift): boolean => shift.week === -2 || (shift.week === -1 && shift.place === 'west' && !['kai', 'mia', 'hasan'].includes(shift.who!));
const sheets: Row[] = [
  { '@label': 'sheet-old', member_id: ref(memberOf(LEFT.id, 'markt')), person_id: ref(`person-${LEFT.id}`), from_day: old(8), to_day: old(14), kept_from: old(14), state: 'approved', approved_at: oldAt(16, '09:10'), created_at: oldAt(9, '08:00') },
  ...[...firstOf].map(([label, shift]): Row => ({
    '@label': label,
    member_id: ref(memberOf(shift.who!, shift.place)),
    person_id: ref(`person-${shift.who!}`),
    from_day: day(shift.week, 0),
    to_day: day(shift.week, 6),
    kept_from: day(shift.week, 6),
    ...(approved(shift) ? { state: 'approved', approved_at: shift.week === -2 ? time(-1, 1, 9 * 60 + 5) : { '@ago': 'PT2H' } } : { state: 'open' }),
    ...onlyThisWeek(shift, since(at(shift, workedOf(shift).in))),
  })),
];

const stints: Row[] = [];
const versions: Row[] = [];
for (const [index, dom] of [8, 9, 10].entries()) {
  const label = `stay-old-${String(index)}`;
  const same = { member_id: ref(memberOf(LEFT.id, 'markt')), person_id: ref(`person-${LEFT.id}`), day: old(dom), in_at: oldAt(dom, '08:00'), out_at: oldAt(dom, '13:00'), minutes: 300, kept_from: old(14), created_at: oldAt(dom, '08:00') };
  stints.push({ '@label': label, ...same, sheet_id: ref('sheet-old'), began_on: old(dom), state: 'done', version: 1 });
  versions.push({ ...same, stint_id: ref(label), version: 1, state: 'done', source: 'taps', created_at: oldAt(dom, '13:00') });
}
for (const shift of inOrder) {
  const { in: came, out, pause, sent } = workedOf(shift);
  const row: Row = {
    member_id: ref(memberOf(shift.who!, shift.place)),
    person_id: ref(`person-${shift.who!}`),
    sheet_id: ref(sheetKey(shift.who!, shift.place, shift.week)),
    shift_id: ref(shiftKey(shift.key)),
    ...(tapped.includes(shift) ? { tap_id: ref(`tap-${shift.key}`) } : {}),
    began_on: day(shift.week, shift.dow),
    day: day(shift.week, shift.dow),
    in_at: at(shift, came),
    kept_from: day(shift.week, 6),
    created_at: at(shift, sent ?? came),
  };
  const asks = at(shift, ends(shift) + 120);
  if (out === null) {
    stints.push({ ...row, '@label': `stay-${shift.key}`, state: 'asks', question: 'no-out', ask_at: asks });
    continue;
  }
  const done = comes(shift, came, out, pause);
  const correction = CORRECTIONS.find((one) => one.shift === shift.key && one.state === 'applied');
  const said = correction === undefined ? null : comes(shift, correction.in === null ? came : minutesOf(correction.in), correction.out === null ? out : minutesOf(correction.out), pause);
  const label = `stay-${shift.key}`;
  if (maybeAhead(shift)) {
    const running = { ...row, state: 'running', ask_at: asks };
    if (pause === null) stints.push({ ...running, ...between(at(shift, came), at(shift, out)) });
    else {
      stints.push({ ...running, ...between(at(shift, came), at(shift, pause[0])) });
      stints.push({ ...running, break_since: at(shift, pause[0]), ...between(at(shift, pause[0]), at(shift, pause[1])) });
      stints.push({ ...running, break_minutes: pause[1] - pause[0], ...between(at(shift, pause[1]), at(shift, out)) });
    }
  }
  const over = onlyThisWeek(shift, since(at(shift, out)));
  const now = said ?? done;
  const left = correction?.out == null ? out : minutesOf(correction.out);
  stints.push({ ...row, '@label': label, out_at: at(shift, left), break_minutes: now.breakMinutes, minutes: now.minutes, no_break_seen: now.noBreakSeen, state: 'done', ask_at: asks, version: said === null ? 1 : 2, corrected: said !== null, ...over });
  const version = { member_id: row['member_id'], stint_id: ref(label), person_id: row['person_id'], kept_from: row['kept_from'], state: 'done', day: row['day'], in_at: row['in_at'] };
  versions.push({ ...version, version: 1, out_at: at(shift, out), break_minutes: done.breakMinutes, minutes: done.minutes, source: 'taps', created_at: at(shift, sent ?? out), ...over });
  if (said !== null && correction !== undefined) versions.push({ ...version, version: 2, out_at: at(shift, left), break_minutes: said.breakMinutes, minutes: said.minutes, source: 'correction', correction_id: ref(`fix-${correction.key}`), created_at: time(shift.week, shift.dow + 1, 9 * 60 + 5) });
}
const corrections = CORRECTIONS.map((one): Row => {
  const shift = SHIFTS.find((each) => each.key === one.shift)!;
  const was = workedOf(shift);
  const asked = time(shift.week, shift.dow + 1, one.state === 'applied' ? 9 * 60 : 18 * 60 + 40);
  return {
    '@label': `fix-${one.key}`,
    member_id: ref(memberOf(shift.who!, shift.place)),
    person_id: ref(`person-${shift.who!}`),
    stint_id: ref(`stay-${shift.key}`),
    what: 'times',
    day: day(shift.week, shift.dow),
    in_at: at(shift, one.in === null ? was.in : minutesOf(one.in)),
    out_at: at(shift, one.out === null ? was.out! : minutesOf(one.out)),
    break_minutes: one.pause,
    reason: { '@t': one.reason },
    state: one.state,
    kept_from: day(shift.week, shift.dow),
    created_at: asked,
    ...(one.state === 'applied' ? { decided_at: time(shift.week, shift.dow + 1, 9 * 60 + 5) } : {}),
  };
});

/** Parents first: a row only names one that stands above it. */
export function buildSample(): Bundle {
  const tables: Bundle['tables'] = [
    { ref: 'settings', rows: settings },
    { ref: 'jobs', rows: jobs },
    { ref: 'people', rows: people },
    { ref: 'places', rows: places },
    { ref: 'shift_templates', rows: templates },
    { ref: 'members', rows: members },
    { ref: 'person_private', rows: privately },
    { ref: 'person_contact', rows: contacts },
    { ref: 'member_private', rows: details },
    { ref: 'member_pay', rows: pay },
    { ref: 'member_jobs', rows: trained },
    { ref: 'availability', rows: cannot },
    { ref: 'away', rows: away },
    { ref: 'weeks', rows: weeks },
    { ref: 'shifts', rows: shifts },
    { ref: 'shift_notes', rows: notes },
    { ref: 'requests', rows: requests },
    { ref: 'taps', rows: taps },
    { ref: 'sheets', rows: sheets },
    { ref: 'stints', rows: stints },
    { ref: 'corrections', rows: corrections },
    { ref: 'stint_versions', rows: versions },
  ];
  return { format: 'adminium.sample/1', app: 'staff-rota', weekAnchor: 'thu', tables };
}
