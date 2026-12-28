/**
 * WHAT A PAGE OF THIS ADD-ON FINDS IN ADMINIUM, for the demo: the few parts
 * it is built from, the router and the data, over the shop in memory. The
 * pages are the shipped ones, unchanged. Published before any of them is
 * loaded, since each reads the host as it loads.
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { HOST_API_VERSION, installAddOnRuntime } from '@adminium/add-on-contracts/runtime';

import { TOWNS } from '../sample/facts.ts';
import { PICTURES } from '../sample/pictures.ts';
import { hasSignal } from './clock.ts';
import { ICONS } from './icons.ts';
import { Refused, type Asked, type Row } from './kernel.ts';
import { VISITORS, type Part, type Stage } from './stage.ts';
import { WORDS } from './words.ts';

type Props = Record<string, any>;

/** Where the visitor is, who they are, and how it looks. One object, and every part hears of a change. */
export interface State {
  part: Part;
  path: string;
  search: Readonly<Record<string, string | undefined>>;
  /** Whose page the customer looks at; null for whoever is next. */
  customer: string | null;
  locale: string;
  toasts: readonly { id: string; variant?: string; title: React.ReactNode }[];
}
const listeners = new Set<() => void>();
export let state: State = { part: 'planner', path: VISITORS.planner.pages[0]!, search: {}, customer: null, locale: 'en-US', toasts: [] };
export function setState(next: Partial<State>): void {
  state = { ...state, ...next };
  for (const one of listeners) one();
}
export const useDemo = (): State => React.useSyncExternalStore((one) => (listeners.add(one), () => listeners.delete(one)), () => state);

/** The browser's own button goes a page back here too. Its address stays as it is: there is nothing behind another one. */
const keep = (replace: boolean): void => window.history[replace ? 'replaceState' : 'pushState']({ part: state.part, path: state.path, search: state.search }, '');
export function go(to: string, { search = {}, replace = false, part = state.part }: { search?: State['search']; replace?: boolean; part?: Part } = {}): void {
  const [path = '', query = ''] = to.split('?');
  setState({ part, path, search: { ...Object.fromEntries(new URLSearchParams(query)), ...search } });
  keep(replace);
  if (!replace) window.scrollTo(0, 0);
}
export const goBack = (): void => go(VISITORS[state.part].pages[0]!);

let stage!: Stage;
const me = () => VISITORS[state.part];
const kernel = () => stage.kernel;
const useTurn = (): number => React.useSyncExternalStore(stage.listen, () => stage.turn);
const asError = (caught: unknown): { code: string; message: string; details?: Record<string, unknown> } => (caught instanceof Refused ? { code: caught.code, message: caught.message, ...(caught.details === undefined ? {} : { details: caught.details }) } : { code: 'CLIENT_ERROR', message: String(caught) });
const later = async <T,>(act: () => T): Promise<T> => {
  // As long as a quick answer takes, so that a page shows what it shows while it saves. A list is there at once.
  await new Promise((resolve) => setTimeout(resolve, 60));
  return act();
};

/* ── the parts ─────────────────────────────────────────────────────────── */

export const Icon = ({ name, size = 18, className = '' }: { name: string; size?: number; className?: string }): React.ReactNode => {
  const Drawn = ICONS[name] ?? ICONS['circle']!;
  return <Drawn size={size} className={className} aria-hidden />;
};
/** The same part each time it is asked for, so that a sign is not drawn anew with every press. */
const shapes = new Map<string, React.ComponentType<{ size?: number; className?: string }>>();
const byName = (name: string): React.ComponentType<{ size?: number; className?: string }> => {
  const has = shapes.get(name) ?? ((props) => <Icon name={name} {...props} />);
  shapes.set(name, has);
  return has;
};
const Button = ({ children, loading, variant = 'secondary', size, iconLeft, disabled, ...rest }: Props) => (
  <button type="button" className={`dk-btn is-${String(variant)}${size === 'sm' ? ' is-sm' : ''}`} disabled={disabled === true || loading === true} {...rest}>
    {iconLeft}
    {children}
  </button>
);
const Alert = ({ title, body, action, role, tone = 'info' }: Props) => (
  <div role={role ?? 'status'} className={`dk-alert is-${String(tone)}`}>
    <div>
      <b>{title}</b>
      {body === undefined ? null : <p>{body}</p>}
    </div>
    {action}
  </div>
);
const EmptyState = ({ title, body, actions }: Props) => (
  <div className="dk-empty">
    <b>{title}</b>
    {body === undefined ? null : <p>{body}</p>}
    {actions}
  </div>
);
const PageActions = ({ title, subtitle, backTo, children }: Props) => (
  <div className="dk-title">
    {backTo === undefined ? null : (
      <button type="button" className="dk-btn is-ghost" aria-label="←" onClick={() => go(String(backTo))}>
        <Icon name="arrow-left" />
      </button>
    )}
    <div className="dk-grow">
      <h1>{title}</h1>
      {subtitle === undefined ? null : <p>{subtitle}</p>}
    </div>
    {children}
  </div>
);

/* ── the data ──────────────────────────────────────────────────────────── */

type Options = Asked & { enabled?: boolean };
const LOST = { code: 'CLIENT_ERROR', message: '' };
/** Without a signal the driver's lists stay what they were, and say that they could not be read again. */
const cutOff = (part: Part): boolean => part === 'driver' && !hasSignal();
function useRecords(table: string, options: Options = {}) {
  const turn = useTurn();
  const { part } = useDemo();
  const { enabled = true, ...asked } = options;
  const key = JSON.stringify(asked);
  return React.useMemo(() => {
    const none = { rows: [] as Row[], hasMore: false, loading: false, error: null as null | ReturnType<typeof asError>, refetch: () => undefined };
    if (!enabled) return none;
    const read = () => kernel().list(VISITORS[part], table, JSON.parse(key) as Asked);
    try {
      return cutOff(part) ? { ...none, ...stage.onPhone(read), error: LOST } : { ...none, ...read() };
    } catch (caught) {
      return { ...none, error: asError(caught) };
    }
  }, [table, key, enabled, turn, part]);
}
const oneOf = (who: Part, table: string, key: unknown): Row | null => kernel().read(VISITORS[who], table).find((row) => String(row['id']) === String(key)) ?? null;
function useRecord(table: string, key: string | number | null) {
  useTurn();
  const { part } = useDemo();
  return { row: key === null ? null : oneOf(part, table, key), loading: false, error: null, refetch: () => undefined };
}
const reads = {
  list: async (table: string, options?: Asked) => kernel().list(me(), table, options ?? {}),
  get: async (table: string, key: string | number) => oneOf(state.part, table, key),
};
const shown = (table: string, row: Row): Row => kernel().shown(me(), table, row);
const useWrite = (table: string) => ({
  create: (values: Row) => later(() => ({ row: shown(table, stage.act(() => kernel().create(me(), table, values))) })),
  update: (key: string | number, values: Row) => later(() => ({ row: shown(table, stage.act(() => kernel().update(me(), table, key, values))) })),
  remove: (key: string | number) => later(() => stage.act(() => kernel().remove(me(), table, key))),
  updateEach: (keys: readonly (string | number)[], values: Row, options?: { from?: string }) =>
    later(() =>
      keys.map((key) => {
        try {
          return { key: String(key), ok: true, row: shown(table, stage.act(() => kernel().update(me(), table, key, values, options?.from))) };
        } catch (caught) {
          return { key: String(key), ok: false, error: asError(caught) };
        }
      }),
    ),
  createEach: (rows: readonly Row[]) =>
    later(() =>
      rows.map((values, index) => {
        try {
          return { key: String(index), ok: true, row: shown(table, stage.act(() => kernel().create(me(), table, values))) };
        } catch (caught) {
          return { key: String(index), ok: false, error: asError(caught) };
        }
      }),
    ),
  saving: false,
  error: null,
});
function useAccess() {
  const { part } = useDemo();
  return React.useMemo(() => {
    const who = VISITORS[part];
    const can = (action: string) => (table: string) => kernel().can(who, table, action);
    return { ready: true, currency: 'EUR', canRead: (table: string, columns: readonly string[] = []) => can('read')(table) && kernel().mayRead(who, table, columns), canCreate: can('create'), canUpdate: can('update'), canMove: can('update'), has: () => false };
  }, [part]);
}
const useUpload = (table: string, column: string) => ({
  upload: (key: string | number, file: Blob) =>
    later(() => {
      const ref = keepFile(file);
      return { ref, row: shown(table, stage.act(() => kernel().update(me(), table, key, { [column]: ref }))) };
    }),
  uploading: false,
  error: null,
});

/* ── pictures ──────────────────────────────────────────────────────────── */

const drawn = import.meta.glob<string>('../seeds/pictures/*.png', { eager: true, query: '?url', import: 'default' });
const addresses = new Map<string, string>();
const keepFile = (file: Blob): string => {
  const ref = `file-${String(stage.files.size + 1)}`;
  stage.files.set(ref, file);
  return ref;
};
/** The address a page gives a picture is Adminium's. Here the picture is one of the sample's, or one the visitor just took. */
function addressOf(asked: string): string {
  const found = /^\/api\/v1\/files\/([^/]+)\/content/.exec(asked);
  if (found === null) return asked;
  const ref = decodeURIComponent(found[1]!);
  const ours = PICTURES[ref as keyof typeof PICTURES] as { file: string } | undefined;
  if (ours !== undefined) return drawn[`../${ours.file}`] ?? '';
  const file = stage.files.get(ref);
  if (file === undefined) return '';
  if (!addresses.has(ref)) addresses.set(ref, URL.createObjectURL(file));
  return addresses.get(ref)!;
}
export function forgetFiles(): void {
  for (const one of addresses.values()) URL.revokeObjectURL(one);
  addresses.clear();
}
/** Said to the element itself, so that nobody is asked for the address first. */
function ownPictures(): void {
  for (const [kind, name] of [[HTMLImageElement, 'src'], [HTMLAnchorElement, 'href']] as const) {
    kind.prototype.setAttribute = function setAttribute(this: Element, asked: string, value: string) {
      Element.prototype.setAttribute.call(this, asked, asked === name ? addressOf(String(value)) : value);
    };
  }
}

/** The map and the phone are the driver's own. Here a press on them says so, and nobody is called and no map is asked. */
function stayHere(event: MouseEvent): void {
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (link === null || /^(#|blob:|data:)/.test(link.getAttribute('href')!)) return;
  event.preventDefault();
  // One of Adminium's own addresses: the page goes there itself.
  if (!/^(tel|geo|maps|https?):/.test(link.getAttribute('href')!)) return;
  push({ title: (WORDS[state.locale] ?? WORDS['en-US']!).outside });
}

/* ── the phone's line to Adminium ──────────────────────────────────────── */

/** Nothing came back: the waiting list knows it by this name. */
class LostReply extends Error {
  override readonly name = 'LostReply';
}
const sessions = new Map<Part, object>();
function useQueueSession(): object {
  const { part } = useDemo();
  let session = sessions.get(part);
  if (session !== undefined) return session;
  // Whoever opened it stays the one who speaks on it, whatever the visitor looks at meanwhile.
  const who = VISITORS[part];
  const send = async <T,>(act: () => T): Promise<T> => {
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (cutOff(part)) throw new LostReply('no signal');
    return act();
  };
  const saved = (table: string, act: () => Row) =>
    send(() => {
      try {
        return { state: 'saved' as const, row: kernel().shown(who, table, stage.act(act)) };
      } catch (caught) {
        return { state: 'refused' as const, error: { status: 409, ...asError(caught) } };
      }
    });
  session = {
    connectionId: 'demo',
    storeName: `adminium-queue:add-on.deliveries:demo:${who.id}`,
    now: () => new Date(),
    create: (table: string, values: Row, key: string) => saved(table, () => kernel().create(who, table, { ...values, client_key: key })),
    update: (table: string, id: string | number, values: Row) => saved(table, () => kernel().update(who, table, id, values)),
    act: (table: string, id: string | number, action: string, from: string, more?: { values?: Row }) => saved(table, () => kernel().update(who, table, id, { ...more?.values, state: action }, from)),
    get: (table: string, id: string | number) => send(() => oneOf(part, table, id)),
    list: (table: string, query?: { where?: { column: string; op: string; value: unknown }; limit?: number }) => send(() => ({ rows: kernel().list(who, table, { filter: query?.where === undefined ? [] : [query.where], pageSize: query?.limit ?? 199 }).rows })),
    call: (method: string, path: string, body?: unknown) => send(() => (method === 'POST' && path.startsWith('/files') && body instanceof Blob ? { data: { id: keepFile(body) } } : {})),
  };
  sessions.set(part, session);
  return session;
}

/** Adminium's own addresses, as far as a page asks them. */
const answers = (path: string, payload?: unknown): unknown => {
  const [at] = path.split('?');
  switch (at) {
    case '/api/v1/add-ons/deliveries/kit':
      return { data: { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, timeZoneGuessed: false, connectionId: 'demo', currency: 'EUR', hosts: [], tables: { stops: { id: 'stops' } } } };
    case '/api/v1/bootstrap':
      return { data: { user: { id: me().id, name: me().name }, systemActions: [], maps: { enabled: true } } };
    case '/api/v1/system/info':
      return { data: { smtpConfigured: true } };
    case '/api/v1/status-links':
      return { data: { link: `${window.location.href.split('#')[0]!}#customer-${String((payload as { row: unknown }).row)}` } };
    case '/api/v1/geo/places/match':
      return { data: (payload as { items: { town: string }[] }).items.map(({ town }) => Object.values(TOWNS).find((one) => one.town.toLowerCase() === town.trim().toLowerCase()) ?? null) };
    case '/api/v1/roles':
      throw new Refused('FORBIDDEN');
    default:
      throw new Refused('NOT_FOUND');
  }
};
const api = Object.fromEntries(['get', 'post', 'put', 'patch', 'delete'].map((method) => [method, (path: string, payload?: unknown) => later(() => answers(path, payload))]));

/* ── words ─────────────────────────────────────────────────────────────── */

const said = new Map<string, string>();
/** `{name}` and `{name, plural, one {…} other {…}}`: what the pages' sentences are made of. */
export function format(message: string, args: Readonly<Record<string, unknown>>, locale: string): string {
  let out = '';
  for (let i = 0; i < message.length; i += 1) {
    if (message[i] !== '{') {
      out += message[i]!;
      continue;
    }
    let [depth, j] = [0, i];
    for (; j < message.length; j += 1) {
      if (message[j] === '{') depth += 1;
      if (message[j] === '}' && (depth -= 1) === 0) break;
    }
    const body = message.slice(i + 1, j);
    const comma = body.indexOf(',');
    if (comma === -1) out += String(args[body.trim()] ?? `{${body}}`);
    else {
      const count = Number(args[body.slice(0, comma).trim()]);
      const branches = new Map([...body.matchAll(/(=\d+|\w+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)].map((match) => [match[1]!, match[2]!]));
      out += format((branches.get(`=${String(count)}`) ?? branches.get(new Intl.PluralRules(locale).select(count)) ?? branches.get('other') ?? '').replaceAll('#', new Intl.NumberFormat(locale).format(count)), args, locale);
    }
    i = j;
  }
  return out;
}
const registerMessages = (key: string, bundles: Record<string, Record<string, string>>) => {
  for (const [tag, flat] of Object.entries(bundles)) for (const [name, words] of Object.entries(flat)) said.set(`${tag}|${key}|${name}`, words);
  return (name: string, fallback: string, args: Record<string, unknown> = {}) => {
    const words = said.get(`${state.locale}|${key}|${name}`);
    return format(words ?? fallback, args, words === undefined ? 'en-US' : state.locale);
  };
};

const push = ({ variant, title }: { variant?: string; title: React.ReactNode }): string => {
  const id = `${String(Date.now())}-${String(state.toasts.length)}`;
  setState({ toasts: [...state.toasts, { id, title, ...(variant === undefined ? {} : { variant }) }] });
  setTimeout(() => dismiss(id), 6000);
  return id;
};
const dismiss = (id: string): void => setState({ toasts: state.toasts.filter((toast) => toast.id !== id) });
const toasts = { push, dismiss };
const navigate = ({ to, search, replace }: { to: string; search?: State['search']; replace?: boolean }): void => go(to, { ...(search === undefined ? {} : { search }), ...(replace === undefined ? {} : { replace }) });

/** A part no page of this add-on uses. If one ever does, the demo says so at once. */
const missing = (name: string) => () => {
  throw new Error(`the demo has no ${name}`);
};
const parts = (names: readonly string[]): Record<string, unknown> => Object.fromEntries(names.map((name) => [name, missing(name)]));

export function openHost(on: Stage): void {
  stage = on;
  ownPictures();
  document.addEventListener('click', stayHere, true);
  keep(true);
  window.addEventListener('popstate', (event) => {
    const there = event.state as Pick<State, 'part' | 'path' | 'search'> | null;
    if (there?.path !== undefined) setState(there);
  });
  installAddOnRuntime({
    react: React as unknown as Readonly<Record<string, unknown>>,
    jsx: { jsx, jsxs, Fragment },
    reactDom: ReactDOM as unknown as Readonly<Record<string, unknown>>,
    host: {
      version: HOST_API_VERSION,
      ui: { ...parts(['AutosaveIndicator', 'Badge', 'IconButton', 'Modal', 'ModalBody', 'ModalFooter', 'ModalHeader', 'Popover', 'PopoverContent', 'PopoverTrigger', 'SearchInput', 'SegmentedControl', 'Spinner', 'Tabs', 'TabsContent', 'TabsList', 'TabsTrigger', 'Tag']), Alert, Button, EmptyState, cn: (...all: unknown[]) => all.filter((one) => typeof one === 'string').join(' ') },
      router: { useBlocker: () => ({ status: 'idle' }), useNavigate: () => navigate, useParams: () => ({ _splat: useDemo().path.replace(/^\/add-ons\/deliveries\//, '') }), useSearch: () => useDemo().search },
      query: {},
      i18n: {},
      app: { ApiError: Refused, PageActions, PageSurface: ({ children, testId }: Props) => <div data-testid={testId}>{children}</div>, api, formatSince: () => null, lucideByName: byName, registerMessages, t: (_key: string, fallback: string, args: Record<string, unknown> = {}) => format(fallback, args, 'en-US'), useLocaleTag: () => useDemo().locale, useAppToasts: () => toasts, useShortcut: () => undefined },
      data: {
        ...parts(['Card', 'Grid', 'Sheet', 'SheetHeader', 'SheetBody', 'SheetFooter', 'StickyBar', 'Divider', 'DataTable', 'Stat', 'KeyValueList', 'StatusPill', 'ProgressBar', 'Pagination', 'MonoText', 'Link', 'Field', 'Input', 'NumberInput', 'Textarea', 'DateInput', 'Select', 'Combobox', 'Switch', 'Checkbox', 'RadioGroup', 'RadioCard', 'ToggleChip', 'InputGroup', 'Menu', 'MenuItem', 'ConfirmModal', 'useTreeWrite', 'useStateMove', 'useLookUp', 'useWords', 'useDocument', 'useExport']),
        version: 1,
        Stack: ({ children, gap = 'md' }: Props) => <div className={`dk-stack is-${String(gap)}`}>{children}</div>,
        Skeleton: ({ height = 20 }: Props) => <div className="dk-skeleton" style={{ height }} />,
        useRecords,
        useRecord,
        useRead: () => reads,
        useWrite,
        useUpload,
        useAccess,
        useQueueSession,
        useLiveTable: () => useTurn(),
      },
    } as never,
  });
}
