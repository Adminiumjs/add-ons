/**
 * THE HOUR THAT IS THERE TWICE. On SQLite and MySQL Adminium keeps a moment
 * on the server's own clock. Where that clock goes back in autumn, the
 * doubled hour is kept once, and a stay across it is an hour short. Only
 * whoever looks after Adminium can read how the server stands, and only they
 * can change it: nobody else is told.
 */
import { offsetAt } from '../../../shared/time.ts';
import { api } from '../../shared/host.ts';

const get = (api as { get: (path: string) => Promise<unknown> }).get;

export const goesBack = (zone: string, year: number): boolean => {
  const [winter, summer] = [Date.UTC(year, 0, 15), Date.UTC(year, 6, 15)].map((at) => offsetAt(zone, at));
  return winter !== summer;
};

export async function losesAnHour(now = Date.now()): Promise<boolean> {
  try {
    const [kit, reply] = (await Promise.all([get('/api/v1/add-ons/staff-rota/kit'), get('/api/v1/connections')])) as [{ connectionId?: unknown }, { connections?: { id?: unknown; engine?: unknown; serverTimezone?: unknown }[] }];
    const own = reply.connections?.find((one) => one.id === kit.connectionId);
    return own !== undefined && (own.engine === 'sqlite' || own.engine === 'mysql') && typeof own.serverTimezone === 'string' && goesBack(own.serverTimezone, new Date(now).getUTCFullYear());
  } catch {
    return false;
  }
}
