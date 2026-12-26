/** A business that has just installed the rota: nothing but the row of settings, and the defaults Adminium puts on a new row. */
import { PinDoor } from '../pages/testing/pin-door.ts';
import { resetWorld, seed, world } from '../pages/testing/host.tsx';
import { PRESETS } from '../rules/presets.ts';

export const SHOP_NOW = Date.parse('2027-05-02T09:00:00Z');
const DEFAULTS: Record<string, Record<string, string | number | boolean | null>> = {
  places: { active: true, contact_id: null, time_zone: 'Europe/Berlin', week_starts: 'mon' },
  jobs: { active: true, position: 0 },
  people: { active: true, user_id: null, left_on: null, created_at: '2027-05-02T09:00:00.000Z' },
  members: { active: true, lead: false, staff_no: null },
};
const ACCOUNTS = [
  { id: 'u-selin', name: 'Selin Aydin', sample: false },
  { id: 'u-mia', name: 'Mia Keller', sample: false },
  { id: 'u-demo', name: 'Made up', sample: true },
];

/** Signed in as the owner; `door`: this Adminium has a shared tablet. */
export function openShop(door = true): PinDoor {
  resetWorld();
  const tablet = new PinDoor([], 'Selin Aydin');
  seed('settings', [{ id: 1, ...PRESETS.de, preset: null, break_ask_after: 5, numbers_checked_on: null, numbers_checked_by: null, numbers_checked: null, forgot_after_hours: 2, forgot_most_hours: 12, late_out_hours: 16, tablet: false, digits: 4, tablet_names: true, who_is_in: true, keep_years: 2, set_up: 'place' }]);
  world.decide = (table, row) => {
    const full = { ...DEFAULTS[table], ...row };
    if (table === 'settings' && row['numbers_checked_on'] !== null) return { ...full, numbers_checked_by: 'u-selin' };
    if (table === 'members') {
      const person = world.tables['people']?.find((one) => String(one['id']) === String(row['person_id']));
      return { ...full, short_name: person?.['short_name'] ?? null, user_id: person?.['user_id'] ?? null, left_on: person?.['left_on'] ?? null };
    }
    return full;
  };
  world.api = (method, path, payload) => {
    if (path.endsWith('/bootstrap')) return { data: { user: { id: 'u-selin', name: 'Selin Aydin' } } };
    if (path.startsWith('/api/v1/people?ids=')) return { people: ACCOUNTS.filter((one) => path.split('=')[1]!.split(',').includes(one.id)) };
    if (path.startsWith('/api/v1/people')) return { people: ACCOUNTS };
    if (path.startsWith('/api/v1/pin-')) {
      // Whoever may change the places looks after all of them.
      tablet.places.splice(0, tablet.places.length, ...(world.tables['places'] ?? []).map((one) => ({ key: String(one['id']), name: String(one['name']) })));
      if (!door) throw Object.assign(new Error(''), { code: 'NOT_FOUND', status: 404 });
      return tablet.answer(method, path, payload);
    }
    if (path === '/api/v1/connections' || path.endsWith('/kit')) throw Object.assign(new Error(''), { code: 'FORBIDDEN', status: 403 });
    return { data: {} };
  };
  return tablet;
}
export const rowsOf = (table: string): Record<string, unknown>[] => (world.tables[table] ?? []) as Record<string, unknown>[];
