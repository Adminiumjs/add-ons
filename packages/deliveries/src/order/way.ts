/**
 * HOW FAR, AND WHEN: worked out here, from the pins alone. No map company is
 * asked and no address leaves the shop's server, so every figure is a guess
 * from straight lines, and every screen says "about".
 */
export interface Place {
  lat: number;
  lng: number;
  /** `town`: only the middle of its town is known. */
  by?: 'town' | 'exact';
}

/** Minutes at one door. */
export const DOOR_MINUTES = 4;
/** One more order for the same door. */
export const SAME_DOOR_MINUTES = 1;
/** Roads bend: so much longer than the straight line. */
const BEND = 1.3;
/** Between two addresses of which only the town is known. */
const SOMEWHERE_IN_TOWN = 2;
/** The first kilometres of a leg are streets, the rest is open road. */
const STREETS = { km: 3, speed: 25 };
const OPEN_ROAD_SPEED = 55;
const EARTH = 6371;
const MINUTE = 60_000;

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

export function straight(a: Place, b: Place): number {
  const [dLat, dLng] = [rad(b.lat - a.lat), rad(b.lng - a.lng)];
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Kilometres to drive, about. */
export function road(a: Place, b: Place): number {
  const km = straight(a, b) * BEND;
  return a.by === 'town' || b.by === 'town' ? Math.max(km, SOMEWHERE_IN_TOWN) : km;
}

/** Minutes to drive so many kilometres, about. */
export const driving = (km: number): number => (Math.min(km, STREETS.km) / STREETS.speed + Math.max(0, km - STREETS.km) / OPEN_ROAD_SPEED) * 60;

export interface Door {
  id: string;
  place: Place | null;
  /** The same for two orders that go to one door; empty when nothing says so. */
  door: string;
  /** The window, as moments; null for none. */
  from: number | null;
  to: number | null;
}

export interface Start {
  place: Place | null;
  /** When the van leaves, as a moment. */
  at: number;
  /** Where the round ends, when that is not where it starts: a van that is on the road already. */
  home?: Place | null;
}

export interface There {
  id: string;
  /** About when the driver is there; null where nobody can say: the stop has no pin. */
  at: number | null;
  /** Minutes the driver waits for the window to begin. */
  waits: number;
  /** Minutes after the window's end; 0 inside it. */
  late: number;
}

export interface Way {
  stops: readonly There[];
  /** With the way back to the depot. */
  km: number;
  minutes: number;
  late: number;
  lateMinutes: number;
  waits: number;
  /** When the van is back, about; null when no stop has a pin. */
  back: number | null;
}

/** The round as it stands, walked from the depot door by door and back. */
export function walk(start: Start, doors: readonly Door[]): Way {
  let [here, now, km, minutes, late, lateMinutes, waited] = [start.place, start.at, 0, 0, 0, 0, 0];
  let last: Door | null = null;
  let placed = 0;
  const stops = doors.map((one): There => {
    const same = last !== null && one.door !== '' && last.door === one.door;
    const place = one.place ?? (same ? here : null);
    if (place === null) return { id: one.id, at: null, waits: 0, late: 0 };
    const leg = same || here === null ? 0 : road(here, place);
    const drive = driving(leg);
    km += leg;
    minutes += drive;
    now += drive * MINUTE;
    const waits = one.from !== null && now < one.from ? (one.from - now) / MINUTE : 0;
    now += waits * MINUTE;
    waited += waits;
    const over = one.to !== null && now > one.to ? (now - one.to) / MINUTE : 0;
    if (over > 0) late += 1;
    lateMinutes += over;
    const there = { id: one.id, at: now, waits, late: over };
    now += (same ? SAME_DOOR_MINUTES : DOOR_MINUTES) * MINUTE;
    [here, last] = [place, one];
    placed += 1;
    return there;
  });
  const home = start.home === undefined ? start.place : start.home;
  if (home !== null && here !== null && placed > 0) {
    const leg = road(here, home);
    km += leg;
    minutes += driving(leg);
    now += driving(leg) * MINUTE;
  }
  return { stops, km, minutes, late, lateMinutes, waits: waited, back: placed === 0 ? null : now };
}
