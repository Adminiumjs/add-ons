/**
 * THE SHARED TABLET, AS A LEAD LOOKS AFTER IT: one on the counter of each
 * place, and everybody's PIN but one. The tablet's own page is Adminium's and
 * not part of the demo, so one that is connected here waits for good.
 */
import { isoOf } from '../src/shared/time.ts';
import { Refused, type Kernel, type Row, type Who } from './kernel.ts';

const HOUR = 3_600_000;
interface Device {
  id: string;
  label: string;
  place: string;
  state: 'waiting' | 'on';
}

export class Door {
  private readonly devices: Device[];
  private readonly codes = new Map<string, { at: number; by: string }>();
  private made = 0;
  private readonly kernel: Kernel;
  private readonly now: () => number;
  constructor(kernel: Kernel, now: () => number, label: string) {
    this.kernel = kernel;
    this.now = now;
    this.devices = this.rows('places').map((place) => ({ id: `t${String(place['id'])}`, label, place: String(place['id']), state: 'on' }));
  }
  private rows(ref: string): Row[] {
    return this.kernel.tables[ref] ?? [];
  }
  private places(who: Who): Row[] {
    const led = new Set(this.rows('members').filter((one) => one['user_id'] === who.id && one['lead'] === true).map((one) => one['place_id']));
    return this.rows('places').filter((place) => who.roles.includes('planner') || led.has(place['id']));
  }
  /** Six digits, each time others. */
  private digits(): string {
    this.made += 1;
    return String((this.made * 271_829) % 1_000_000).padStart(6, '0');
  }

  /** What the addresses under `/api/v1/pin-` say to somebody. */
  answer(who: Who & { name: string }, method: string, address: string, payload: unknown): unknown {
    const [path = '', query = ''] = address.split('?');
    const asked = { ...Object.fromEntries(new URLSearchParams(query)), ...((payload ?? {}) as Record<string, string>) };
    const [, , , what, key] = path.split('/');
    const now = this.now();
    const places = this.places(who);
    const mine = (place: unknown): boolean => places.some((one) => String(one['id']) === String(place)) && (asked['place'] === undefined || String(place) === asked['place']);
    if (places.length === 0) throw new Refused('NOT_FOUND');
    if (what === 'pin-devices' && method === 'get') {
      return { data: { places: places.map((one) => ({ key: String(one['id']), name: String(one['name']) })), devices: this.devices.filter((one) => mine(one.place)).map((one) => ({ ...one, language: null, pairedAt: one.state === 'on' ? isoOf(now - 200 * HOUR) : null, lastSeenAt: one.state === 'on' ? isoOf(now) : null, alikeAt: null })) } };
    }
    if (what === 'pin-devices' && method === 'post' && key === undefined && mine(asked['place'])) {
      const device: Device = { id: `t${String(this.devices.length + 100)}`, label: asked['label'] ?? '', place: asked['place']!, state: 'waiting' };
      this.devices.push(device);
      return { data: { id: device.id, code: this.digits(), until: isoOf(now + HOUR / 6) } };
    }
    if (what === 'pin-devices' && method === 'delete') {
      const index = this.devices.findIndex((one) => one.id === key && mine(one.place));
      if (index === -1) throw new Refused('NOT_FOUND');
      this.devices.splice(index, 1);
      return { data: { ended: true } };
    }
    const people = this.rows('members').filter((one) => one['active'] === true && mine(one['place_id']));
    if (what === 'pin-codes' && method === 'get') {
      const newest = this.rows('members').at(-1);
      return {
        data: people.map((one) => {
          const code = this.codes.get(String(one['person_id']));
          return { person: String(one['id']), name: String(one['short_name']), place: String(one['place_id']), state: code !== undefined ? 'code' : one['person_id'] === newest?.['person_id'] ? 'none' : 'set', setAt: null, codeUntil: code === undefined ? null : isoOf(code.at + 24 * HOUR), lockedUntil: null, lastCode: code === undefined ? null : { round: 1, at: isoOf(code.at), by: code.by } };
        }),
      };
    }
    if (what === 'pin-codes' && method === 'post') {
      const one = people.find((each) => String(each['id']) === key);
      if (one === undefined) throw new Refused('NOT_FOUND');
      this.codes.set(String(one['person_id']), { at: now, by: who.name });
      return { data: { code: this.digits(), until: isoOf(now + 24 * HOUR), told: false } };
    }
    if (what === 'pin-noted' && method === 'get') return { data: [], more: false };
    throw new Refused('NOT_FOUND');
  }
}
