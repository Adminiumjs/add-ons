/**
 * WHAT THE EDITOR'S SHELL ASKS ADMINIUM, BEYOND THE ADD-ON'S OWN TABLES.
 *
 * Adminium's canvas asks its own routes (Milo's draft, the live forms, the
 * page's pictures). Around it the shell asks the route the engine keeps for a
 * landing pages add-on's staff (under the person's own grants on the
 * add-on's pages table), and the two of the dashboard's own:
 *
 *   GET  /api/v1/landing/:addOn/status?page=       reach, the privacy notice, the public address,
 *                                                  the pages hosts and this page's address on each
 *   GET  /api/v1/surfaces, PUT /surfaces/domains   which page a pages host opens on (its home)
 *
 * Every landing route names the copy of the add-on the page is open for
 * (`install.ts`): the database its tables are on.
 *
 * Every reply is read leniently: what is not there is not claimed, and a
 * reply that is not what it should be reads as nothing.
 */
import { landingPath } from '../../install.ts';
import { api } from '../shared/host.ts';
import { ADD_ON } from '../shared/paths.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const dataOf = (reply: unknown): unknown => (isRecord(reply) ? reply['data'] : undefined);

/** The add-on's own routes, each naming the copy the page is open for (`install.ts`). */
export const LANDING = `/api/v1/landing/${ADD_ON}`;
export const statusPath = (page: string): string => landingPath(`${LANDING}/status?page=${encodeURIComponent(page)}`);
export const SURFACES_PATH = '/api/v1/surfaces';
export const DOMAINS_PATH = '/api/v1/surfaces/domains';
/* ── the status ─────────────────────────────────────────────────────────── */

export interface PageAddress {
  host: string;
  url: string;
  home: boolean;
}

export interface LandingStatus {
  /** The add-on's install the status was read for: the canvas names it on Adminium's landing routes. */
  installId: string | null;
  /** `reachable`, or why strangers cannot open the pages (`network-off`, `not-set`, …). */
  reach: { state: string; proxyUnchecked: boolean };
  notice: boolean;
  publicOrigin: string | null;
  /** The hosts mapped to the add-on pages, each with its home. */
  hosts: readonly { host: string; home: string }[];
  /** This page: its address on each pages host, then on the public address; and the hosts it is home of. */
  page: { slug: string | null; state: string | null; addresses: readonly PageAddress[]; canonical: string | null; homeOf: readonly string[] } | null;
}

function addressOf(value: unknown): PageAddress | null {
  if (!isRecord(value) || text(value['host']) === null || text(value['url']) === null) return null;
  return { host: value['host'] as string, url: value['url'] as string, home: value['home'] === true };
}

/** The status reply, read leniently; null when it is not one. */
export function statusOf(reply: unknown): LandingStatus | null {
  const data = dataOf(reply);
  if (!isRecord(data) || !isRecord(data['reach']) || typeof data['reach']['state'] !== 'string' || typeof data['notice'] !== 'boolean') return null;
  const hosts = Array.isArray(data['hosts']) ? data['hosts'].filter((one): one is { host: string; home: string } => isRecord(one) && typeof one['host'] === 'string' && typeof one['home'] === 'string') : [];
  const page = isRecord(data['page']) ? data['page'] : null;
  return {
    installId: text(data['installId']),
    reach: { state: data['reach']['state'], proxyUnchecked: data['reach']['proxyUnchecked'] === true },
    notice: data['notice'],
    publicOrigin: text(data['publicOrigin']),
    hosts: hosts.map((one) => ({ host: one.host, home: one.home })),
    page:
      page === null
        ? null
        : {
            slug: text(page['slug']),
            state: text(page['state']),
            addresses: (Array.isArray(page['addresses']) ? page['addresses'] : []).map(addressOf).filter((one): one is PageAddress => one !== null),
            canonical: text(page['canonical']),
            homeOf: Array.isArray(page['homeOf']) ? page['homeOf'].filter((one): one is string => typeof one === 'string') : [],
          },
  };
}

export async function readStatus(page: string): Promise<LandingStatus | null> {
  return statusOf(await api.get<unknown>(statusPath(page)));
}

/* ── a pages host's home ────────────────────────────────────────────────── */

/** The whole map of mapped hosts, as the domains editor round-trips it; null for someone who may not change it. */
export async function readDomains(): Promise<Record<string, unknown> | null> {
  try {
    const reply = await api.get<unknown>(SURFACES_PATH);
    return isRecord(reply) && isRecord(reply['domains']) ? reply['domains'] : null;
  } catch {
    return null;
  }
}

/**
 * Make the page at `slug` the home of `host`: the whole map read, that one
 * host's home changed, and the whole map saved back, as the domains editor
 * saves it. Nothing else in the map changes.
 */
export async function makeHome(host: string, slug: string): Promise<void> {
  const domains = await readDomains();
  if (domains === null) throw new Error('The hosts could not be read.');
  // The status names a host as the engine normalises it; the map keeps it as it was typed.
  const named = Object.keys(domains).find((one) => one.toLowerCase().replace(/\.$/, '') === host.toLowerCase());
  const target = named === undefined ? undefined : domains[named];
  if (named === undefined || !isRecord(target) || target['kind'] !== 'pages') throw new Error(`${host} is not a pages host.`);
  await api.put<unknown>(DOMAINS_PATH, { domains: { ...domains, [named]: { ...target, home: `/x/pages/${slug}` } } });
}
