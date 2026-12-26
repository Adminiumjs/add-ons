/**
 * WHAT A PAGE OF THIS ADD-ON FINDS IN ADMINIUM, for the demo: the parts it is
 * built from, the router and the data, over the bakery in memory. The pages
 * are the shipped ones, unchanged. Published before any of them is loaded,
 * since each reads the host as it loads.
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { HOST_API_VERSION, installAddOnRuntime } from '@adminium/add-on-contracts/runtime';

import { ICONS } from './icons.ts';
import { Refused, type Asked, type Row, type Tree } from './kernel.ts';
import { VISITORS, type Part, type Stage } from './stage.ts';

type Props = Record<string, any>;
type Values = Row;

/** Where the visitor is, who they are, and how it looks. One object, and every part hears of a change. */
export interface State {
  part: Part;
  path: string;
  search: Readonly<Record<string, string | undefined>>;
  locale: string;
  toasts: readonly { id: string; variant?: string; title: React.ReactNode }[];
}
const listeners = new Set<() => void>();
export let state: State = { part: 'planner', path: VISITORS.planner.pages[0]!, search: {}, locale: 'en-US', toasts: [] };
export function setState(next: Partial<State>): void {
  state = { ...state, ...next };
  for (const one of listeners) one();
}
export const useDemo = (): State => React.useSyncExternalStore((one) => (listeners.add(one), () => listeners.delete(one)), () => state);
const past: { path: string; search: State['search'] }[] = [];
export function go(to: string, search: State['search'] = {}, replace = false): void {
  const [path = '', query = ''] = to.split('?');
  if (!replace) past.push({ path: state.path, search: state.search });
  setState({ path, search: { ...Object.fromEntries(new URLSearchParams(query)), ...search } });
  if (!replace) window.scrollTo(0, 0);
}
export function goBack(): void {
  const last = past.pop();
  setState(last ?? { path: VISITORS[state.part].pages[0]!, search: {} });
}

let stage!: Stage;
const me = () => VISITORS[state.part];
const useTurn = (): number => React.useSyncExternalStore(stage.listen, () => stage.turn);
const asError = (caught: unknown): { code: string; message: string; details?: Record<string, unknown> } => (caught instanceof Refused ? { code: caught.code, message: caught.message, ...(caught.details === undefined ? {} : { details: caught.details }) } : { code: 'CLIENT_ERROR', message: String(caught) });
const later = async <T,>(act: () => T): Promise<T> => {
  // As long as a quick answer takes, so that a page shows what it shows while it saves. A list is there at once.
  await new Promise((resolve) => setTimeout(resolve, 60));
  return act();
};

/* ── the parts ─────────────────────────────────────────────────────────── */

const cx = (...parts: unknown[]): string => parts.filter((part) => typeof part === 'string' && part !== '').join(' ');
const Icon = ({ name, size = 18 }: { name: string; size?: number }): React.ReactNode => {
  const Drawn = ICONS[name] ?? ICONS['circle']!;
  return <Drawn size={size} aria-hidden />;
};
const Button = ({ children, loading, variant = 'secondary', size, iconLeft, disabled, className, ...rest }: Props) => (
  <button type="button" className={cx('dk-btn', `is-${String(variant)}`, size === 'sm' && 'is-sm', className)} disabled={disabled === true || loading === true} {...rest}>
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

const Close = React.createContext<() => void>(() => undefined);
/** A window over the page: the browser's own dialog keeps the focus in it, and Esc closes it. */
const window_ = (kind: 'sheet' | 'modal') =>
  function Window({ open, onOpenChange, className, children, size, maxWidth }: Props) {
    const own = React.useRef<HTMLDialogElement>(null);
    React.useEffect(() => {
      const box = own.current;
      if (open !== true || box === null || box.open) return;
      box.showModal();
      return () => box.close();
    }, [open]);
    if (open !== true) return null;
    const shut = (): void => onOpenChange(false);
    return ReactDOM.createPortal(
      <dialog
        ref={own}
        className={cx('dk-window', `dk-${kind}`, size === 'sm' && 'is-sm', className)}
        {...(maxWidth === undefined ? {} : { style: { maxWidth } })}
        onCancel={(event) => (event.preventDefault(), shut())}
        onMouseDown={(event) => (event.target === event.currentTarget ? shut() : undefined)}
      >
        <Close.Provider value={shut}>{children}</Close.Provider>
      </dialog>,
      document.body,
    );
  };
function WindowHeader({ title, subtitle, icon, closeLabel }: Props) {
  const shut = React.useContext(Close);
  return (
    <header className="dk-head">
      {icon}
      <div>
        <h2>{title}</h2>
        {subtitle === undefined ? null : <p>{subtitle}</p>}
      </div>
      <button type="button" className="dk-btn is-ghost" aria-label={closeLabel} onClick={shut}>
        <Icon name="x" />
      </button>
    </header>
  );
}
const box = (name: string) => ({ children, className }: Props) => <div className={cx(name, className)}>{children}</div>;
const Combobox = ({ options, value, onValueChange, placeholder, emptyText: _empty, error: _error, ...rest }: Props) => (
  <select className="dk-field" value={value ?? ''} onChange={(event) => onValueChange(event.target.value === '' ? null : event.target.value)} {...rest}>
    <option value="">{placeholder ?? ''}</option>
    {(options as { value: string; label: string }[]).map((option) => (
      <option key={option.value} value={option.value}>
        {option.label}
      </option>
    ))}
  </select>
);
const Link = ({ to, children }: Props) => (
  <a href={`#${String(to)}`} onClick={(event) => (event.preventDefault(), go(String(to)))}>
    {children}
  </a>
);
/** A part no page of this add-on uses. If one ever does, the demo says so at once. */
const missing = (name: string) => () => {
  throw new Error(`the demo has no ${name}`);
};
const parts = (names: readonly string[]): Record<string, unknown> => Object.fromEntries(names.map((name) => [name, missing(name)]));

/* ── the data ──────────────────────────────────────────────────────────── */

const ask = (table: string, options: Asked & { enabled?: boolean }) => stage.kernel.list(me(), table, options);
function useRecords(table: string, options: Asked & { enabled?: boolean } = {}) {
  const turn = useTurn();
  const { part } = useDemo();
  const { enabled = true, ...asked } = options;
  const key = JSON.stringify(asked);
  return React.useMemo(() => {
    const none = { rows: [] as Row[], hasMore: false, loading: false, error: null as null | ReturnType<typeof asError>, refetch: () => undefined };
    if (!enabled) return none;
    try {
      return { ...none, ...ask(table, JSON.parse(key) as Asked) };
    } catch (caught) {
      return { ...none, error: asError(caught) };
    }
  }, [table, key, enabled, turn, part]);
}
const useKept = (_name: string, { table, ...asked }: Asked & { table: string; enabled?: boolean }) => ({ ...useRecords(table, { ...asked, pageSize: 500 }), live: true, asOf: new Date(), cut: false });
const one = (table: string, key: unknown): Row | null => stage.kernel.read(me(), table).find((row) => String(row['id']) === String(key)) ?? null;
function useRecord(table: string, key: string | number | null) {
  useTurn();
  return { row: key === null ? null : one(table, key), loading: false, error: null, refetch: () => undefined };
}
const reads = { list: async (table: string, options?: Asked) => ask(table, options ?? {}), get: async (table: string, key: string | number) => one(table, key) };
const { kernel } = { kernel: () => stage.kernel };
const useWrite = (table: string) => ({
  create: (values: Values) => later(() => ({ row: { ...stage.act(() => kernel().create(me(), table, values)) } })),
  update: (key: string | number, values: Values) => later(() => ({ row: { ...stage.act(() => kernel().update(me(), table, key, values)) } })),
  remove: (key: string | number) => later(() => stage.act(() => kernel().remove(me(), table, key))),
  updateEach: (keys: readonly (string | number)[], values: Values, options?: { from?: string }) =>
    later(() =>
      keys.map((key) => {
        try {
          const row = stage.act(() => {
            if (options?.from !== undefined && kernel().row(table, key)?.['state'] !== options.from) throw new Refused('STATE_MOVE_REFUSED');
            return kernel().update(me(), table, key, values);
          });
          return { key: String(key), ok: true, row: { ...row } };
        } catch (caught) {
          return { key: String(key), ok: false, error: asError(caught) };
        }
      }),
    ),
  createEach: (rows: readonly Values[]) => later(() => rows.map((values, index) => ({ key: String(index), ok: true, row: { ...stage.act(() => kernel().create(me(), table, values)) } }))),
  saving: false,
  error: null,
});
const useTreeWrite = (table: string) => ({
  create: (tree: Tree) => later(() => ({ row: { ...stage.act(() => kernel().createTree(me(), table, tree)) } })),
  dryRun: (tree: Tree) => later(() => ({ postings: [{ state: 'ok', notes: kernel().busy(tree.values['place_id'] ?? null, (tree.children?.['busy_lines'] ?? []).map((line) => line.values)).map((line) => ({ line, note: 'to-check' })) }] })),
  saving: false,
  error: null,
});
const useUpload = (table: string, column: string) => ({
  upload: (key: string | number, file: Blob) =>
    later(() => {
      const ref = `file-${String(stage.files.size + 1)}`;
      stage.files.set(ref, file);
      const row = stage.act(() => {
        const held = kernel().row(table, key);
        if (held === undefined) throw new Refused('NOT_FOUND');
        return Object.assign(held, { [column]: ref });
      });
      return { ref, row: { ...row } };
    }),
  uploading: false,
  error: null,
});
function useAccess() {
  const { part } = useDemo();
  return React.useMemo(() => {
    const who = VISITORS[part];
    const reach = (table: string, columns: readonly string[] = []): boolean => {
      if (!stage.kernel.can(who, table, 'read')) return false;
      const readable = stage.kernel.readable(who, table);
      return readable === null || columns.every((column) => readable.includes(column));
    };
    return { ready: true, canRead: reach, canCreate: (table: string) => stage.kernel.can(who, table, 'create'), canUpdate: (table: string) => stage.kernel.can(who, table, 'update'), canMove: (table: string) => stage.kernel.can(who, table, 'update'), has: () => false };
  }, [part]);
}
const saved = (table: string, act: () => Row) =>
  later(() => {
    try {
      const row = stage.act(act);
      return { state: 'saved' as const, row: { ...kernel().shown(me(), table, row) } };
    } catch (caught) {
      return { state: 'refused' as const, error: { status: 409, ...asError(caught) } };
    }
  });
const sessions = new Map<Part, object>();
/** The phone's line to Adminium, which never breaks here. The key goes into the column the table keeps it in. */
function useQueueSession(): object {
  const { part } = useDemo();
  let session = sessions.get(part);
  if (session === undefined) {
    session = {
      connectionId: 'demo',
      storeName: `adminium-queue:add-on.staff-rota:demo:${VISITORS[part].id}`,
      now: () => new Date(),
      create: (table: string, values: Values, key: string) => saved(table, () => kernel().create(me(), table, { ...values, client_key: key })),
      update: (table: string, id: string | number, values: Values) => saved(table, () => kernel().update(me(), table, id, values)),
      act: (table: string, id: string | number, _action: string, _from: string, more?: { values?: Values }) => saved(table, () => kernel().update(me(), table, id, more?.values ?? {})),
      get: async (table: string, id: string | number) => one(table, id),
      list: async (table: string, query?: { where?: { column: string; op: string; value: unknown } }) => ({ rows: ask(table, { filter: query?.where === undefined ? [] : [query.where], pageSize: 199 }).rows }),
      call: async () => ({}),
    };
    sessions.set(part, session);
  }
  return session;
}

/** Adminium's own addresses, as far as a page asks them. */
const answers = (method: string, path: string, payload?: unknown): unknown => {
  if (path.startsWith('/api/v1/pin-')) return stage.door.answer(me(), method, path, payload);
  const [at] = path.split('?');
  if (at === '/api/v1/bootstrap') return { data: { user: { id: me().id, name: me().name } } };
  if (at === '/api/v1/branding') return { data: { appName: String(kernel().tables['settings']?.[0]?.['business_name'] ?? '') } };
  if (at === '/api/v1/people') return { people: stage.accounts() };
  if (at === '/api/v1/files/resolve') return { data: Object.fromEntries((payload as { refs: string[] }).refs.map((ref) => [ref, stage.files.has(ref) ? { id: ref } : null])) };
  throw new Refused('NOT_FOUND');
};
const api = Object.fromEntries(['get', 'post', 'put', 'patch', 'delete'].map((method) => [method, (path: string, payload?: unknown) => later(() => answers(method, path, payload))]));
/** A file made here is handed over by the browser itself: there is no address behind it. */
function handOver(event: MouseEvent): void {
  const link = event.target instanceof Element ? event.target.closest('a') : null;
  const found = /^\/api\/v1\/files\/([^/]+)\/content$/.exec(link?.getAttribute('href') ?? '');
  const file = found === null ? undefined : stage.files.get(decodeURIComponent(found[1]!));
  if (link === null || file === undefined) return;
  const address = URL.createObjectURL(file);
  link.setAttribute('href', address);
  setTimeout(() => URL.revokeObjectURL(address), 30_000);
}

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

const PageActions = ({ title, subtitle, titleAdornment, backTo, children }: Props) => (
  <div className="dk-title">
    {backTo === undefined ? null : (
      <button type="button" className="dk-btn is-ghost" aria-label="←" onClick={() => go(String(backTo))}>
        <Icon name="arrow-left" />
      </button>
    )}
    <div className="dk-grow">
      <h1>
        {title} {titleAdornment}
      </h1>
      {subtitle === undefined ? null : <p>{subtitle}</p>}
    </div>
    {children}
  </div>
);
const push = ({ variant, title }: { variant?: string; title: React.ReactNode }): string => {
  const id = `${String(Date.now())}-${String(state.toasts.length)}`;
  setState({ toasts: [...state.toasts, { id, title, ...(variant === undefined ? {} : { variant }) }] });
  setTimeout(() => dismiss(id), 6000);
  return id;
};
const dismiss = (id: string): void => setState({ toasts: state.toasts.filter((toast) => toast.id !== id) });
const toasts = { push, dismiss };
const navigate = ({ to, search, replace }: { to: string; search?: State['search']; replace?: boolean }): void => go(to, search, replace);

export function openHost(on: Stage): void {
  stage = on;
  document.addEventListener('click', handOver, true);
  installAddOnRuntime({
    react: React as unknown as Readonly<Record<string, unknown>>,
    jsx: { jsx, jsxs, Fragment },
    reactDom: ReactDOM as unknown as Readonly<Record<string, unknown>>,
    host: {
      version: HOST_API_VERSION,
      ui: { ...parts(['AutosaveIndicator', 'Badge', 'IconButton', 'Popover', 'PopoverContent', 'PopoverTrigger', 'SearchInput', 'SegmentedControl', 'Spinner', 'Tabs', 'TabsContent', 'TabsList', 'TabsTrigger', 'Tag']), Alert, Button, EmptyState, Modal: window_('modal'), ModalHeader: WindowHeader, ModalBody: box('dk-body'), ModalFooter: box('dk-foot'), cn: cx },
      router: { useBlocker: () => ({ status: 'idle' }), useNavigate: () => navigate, useParams: () => ({ _splat: useDemo().path.replace(/^\/add-ons\/staff-rota\//, '') }), useSearch: () => useDemo().search },
      query: {},
      i18n: {},
      app: { ApiError: Refused, PageActions, PageSurface: ({ children, testId }: Props) => <div data-testid={testId}>{children}</div>, api, formatSince: () => null, lucideByName: (name: string) => ({ size }: { size?: number }) => <Icon name={name} {...(size === undefined ? {} : { size })} />, registerMessages, t: (_key: string, fallback: string, args: Record<string, unknown> = {}) => format(fallback, args, 'en-US'), useLocaleTag: () => useDemo().locale, useAppToasts: () => toasts, useShortcut: () => undefined },
      data: {
        ...parts(['Card', 'Grid', 'StickyBar', 'Divider', 'DataTable', 'Stat', 'KeyValueList', 'StatusPill', 'ProgressBar', 'Pagination', 'MonoText', 'Field', 'Input', 'NumberInput', 'Textarea', 'DateInput', 'Select', 'Switch', 'Checkbox', 'RadioGroup', 'RadioCard', 'ToggleChip', 'InputGroup', 'Menu', 'MenuItem', 'ConfirmModal', 'useStateMove', 'useLookUp', 'useWords', 'useDocument', 'useExport']),
        version: 1,
        Stack: ({ children, gap = 'md' }: Props) => <div className={`dk-stack is-${String(gap)}`}>{children}</div>,
        Skeleton: ({ height = 20 }: Props) => <div className="dk-skeleton" style={{ height }} />,
        Sheet: window_('sheet'),
        SheetHeader: WindowHeader,
        SheetBody: box('dk-body'),
        SheetFooter: box('dk-foot'),
        Combobox,
        Link,
        useRecords,
        useRecord,
        useKept,
        // Every tap of the demo has its stay already.
        useWorkOutAgain: () => ({ ask: async () => ({ state: 'nothing' }), asking: false, error: null }),
        useRead: () => reads,
        useWrite,
        useTreeWrite,
        useUpload,
        useAccess,
        useQueueSession,
        useLiveTable: () => useTurn(),
      },
    } as never,
  });
}
