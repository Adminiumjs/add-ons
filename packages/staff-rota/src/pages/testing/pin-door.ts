/**
 * THE SHARED TABLET'S DOOR, AS ADMINIUM ANSWERS IT, for tests of the pages
 * around it: the same addresses, the same strict questions, the same words
 * for each state, and 404 for whatever is not this person's.
 */
type Loose = Record<string, unknown>;
export interface DoorTablet {
  id: string;
  label: string;
  place: string;
  state: 'waiting' | 'on' | 'alike';
  pairedAt?: string | null;
  lastSeenAt?: string | null;
  alikeAt?: string | null;
  pairUntil?: number;
}
export interface DoorPerson {
  person: string;
  name: string;
  place: string;
  state: 'none' | 'code' | 'set' | 'locked' | 'stopped';
  codeUntil?: string | null;
  lockedUntil?: string | null;
  lastCode?: { round: number; at: string; by: string | null } | null;
  told?: boolean;
}
export interface DoorPress {
  id: string;
  tablet: string;
  fits?: boolean;
  /** The right PIN, which nobody is told. */
  right?: boolean;
}

const refused = (status: number, code: string): Error => Object.assign(new Error(code), { status, code });
const only = (given: Loose, may: readonly string[], must: readonly string[]): void => {
  if (Object.keys(given).some((name) => !may.includes(name)) || must.some((name) => typeof given[name] !== 'string' || given[name] === '')) throw refused(400, 'VALIDATION_FAILED');
};
const AT = ['addOn', 'door', 'connection'];

export class PinDoor {
  tablets: DoorTablet[] = [];
  people: DoorPerson[] = [];
  presses: DoorPress[] = [];
  asked: { method: string; path: string; payload: unknown }[] = [];
  readonly places: { key: string; name: string }[];
  readonly by: string;
  private made = 0;
  /** `places`: those this person looks after. `by`: their name. */
  constructor(places: { key: string; name: string }[], by: string) {
    this.places = places;
    this.by = by;
  }

  /** Six digits, each time others. */
  private digits(): string {
    this.made += 1;
    return String((this.made * 271_829) % 1_000_000).padStart(6, '0');
  }
  private mine(place: unknown): void {
    if (!this.places.some((one) => one.key === place)) throw refused(404, 'NOT_FOUND');
  }

  /** Undefined where the address is not this door's. */
  answer = (method: string, address: string, payload?: unknown): unknown => {
    const [path, query = ''] = address.split('?') as [string, string?];
    if (!path.startsWith('/api/v1/pin-')) return undefined;
    const verb = method.toUpperCase();
    const asked = verb === 'GET' ? (Object.fromEntries(new URLSearchParams(query)) as Loose) : ((payload ?? {}) as Loose);
    this.asked.push({ method: verb, path, payload: asked });
    if (this.places.length === 0) throw refused(404, 'NOT_FOUND');
    const now = Date.now();
    const [, , , what, key, more] = path.split('/');
    if (what === 'pin-devices' && verb === 'GET') {
      only(asked, AT, ['addOn', 'door']);
      return { data: { places: this.places, devices: this.tablets.filter((one) => this.places.some((place) => place.key === one.place) && (one.state !== 'waiting' || (one.pairUntil ?? now + 1) > now)).map((one) => ({ id: one.id, label: one.label, place: one.place, language: null, state: one.state, pairedAt: one.pairedAt ?? null, lastSeenAt: one.lastSeenAt ?? null, alikeAt: one.alikeAt ?? null })) } };
    }
    if (what === 'pin-devices' && verb === 'POST' && key === undefined) {
      only(asked, [...AT, 'label', 'place', 'language'], ['addOn', 'door', 'label', 'place']);
      this.mine(asked['place']);
      const until = now + 600_000;
      const id = `t${String(this.tablets.length + 1)}`;
      this.tablets.push({ id, label: String(asked['label']), place: String(asked['place']), state: 'waiting', pairUntil: until });
      return { data: { id, code: this.digits(), until: new Date(until).toISOString() } };
    }
    if (what === 'pin-devices') {
      const one = this.tablets.find((each) => each.id === key);
      if (one === undefined) throw refused(404, 'NOT_FOUND');
      this.mine(one.place);
      if (verb === 'DELETE') {
        this.tablets = this.tablets.filter((each) => each !== one);
        return { data: { ended: true } };
      }
      if (more === 'fine') {
        only(asked, [], []);
        const counted = this.presses.filter((press) => press.tablet === one.id && press.right === true).length;
        this.presses = this.presses.filter((press) => press.tablet !== one.id || press.right !== true);
        Object.assign(one, { state: 'on', alikeAt: null });
        return { data: { counted, left: this.presses.filter((press) => press.tablet === one.id).length } };
      }
    }
    if (what === 'pin-codes' && verb === 'GET') {
      only(asked, [...AT, 'place'], ['addOn', 'door']);
      if (asked['place'] !== undefined) this.mine(asked['place']);
      return { data: this.people.filter((one) => (asked['place'] === undefined ? this.places.some((place) => place.key === one.place) : one.place === asked['place'])).map((one) => ({ person: one.person, name: one.name, place: one.place, state: one.state, setAt: null, codeUntil: one.codeUntil ?? null, lockedUntil: one.lockedUntil ?? null, lastCode: one.lastCode ?? null })) };
    }
    if (what === 'pin-codes' && more === 'reset') {
      only(asked, AT, ['addOn', 'door']);
      const one = this.people.find((each) => each.person === key);
      if (one === undefined) throw refused(404, 'NOT_FOUND');
      this.mine(one.place);
      const until = new Date(now + 86_400_000).toISOString();
      Object.assign(one, { state: 'code', codeUntil: until, lockedUntil: null, lastCode: { round: (one.lastCode?.round ?? 0) + 1, at: new Date(now).toISOString(), by: this.by } });
      return { data: { code: this.digits(), until, told: one.told === true } };
    }
    if (what === 'pin-noted' && verb === 'GET') {
      only(asked, [...AT, 'place'], ['addOn', 'door']);
      const here = this.tablets.filter((one) => asked['place'] === undefined || one.place === asked['place']);
      return { data: this.presses.flatMap((one) => here.filter((tablet) => tablet.id === one.tablet).map((tablet) => ({ id: one.id, device: { id: tablet.id, label: tablet.label }, place: tablet.place, person: null, act: 'in', saidAt: new Date(now).toISOString(), receivedAt: new Date(now).toISOString(), why: 'unchecked', doubt: null, late: false, fits: one.fits ?? null }))), more: false };
    }
    throw refused(404, 'NOT_FOUND');
  };
}
