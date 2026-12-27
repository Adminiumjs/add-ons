/**
 * A HOST, FOR THE SCREENS' OWN TESTS. React is real; every part is the
 * plainest element that does its job. So these suites prove what a screen
 * asks for and what it shows. How the parts look, and what a real server
 * answers, are proved in a browser and in `src/contract/`.
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { HOST_API_VERSION, installAddOnRuntime } from '@adminium/add-on-contracts/runtime';

export class Refused extends Error {
  readonly status: number;
  readonly code = 'REFUSED';
  readonly details: Record<string, unknown> | undefined;
  constructor(status: number, message = '', reason?: string) {
    super(message);
    this.status = status;
    this.details = reason === undefined ? undefined : { reason };
  }
}
/** What a test sets up and reads back. */
export const world = { splat: '', key: 'accounting-xero', locale: 'en-US', went: [] as string[], api: null as null | ((method: string, path: string, payload: unknown) => unknown) };
export function resetWorld(): void {
  Object.assign(world, { splat: '', key: 'accounting-xero', locale: 'en-US', went: [], api: null });
}

type Props = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Option = { value: string; label: string; disabled?: boolean };
const box = (part: string) => ({ children }: Props) => <div data-part={part}>{children}</div>;
function Labelled({ label, hint, error, id, children }: Props) {
  return (
    <span>
      {label === undefined ? null : <label htmlFor={id}>{label}</label>}
      {children}
      {error === undefined ? null : <span role="alert">{error}</span>}
      {hint === undefined ? null : <span>{hint}</span>}
    </span>
  );
}
const Field = ({ children, ...rest }: Props) => {
  const id = React.useId();
  return <Labelled {...rest} id={id}>{React.cloneElement(children, { id })}</Labelled>;
};
const Input = ({ label, hint, error, ...rest }: Props) => {
  const id = React.useId();
  return <Labelled label={label} hint={hint} error={error} id={id}><input id={id} {...rest} /></Labelled>;
};
const Select = ({ label, options, ...rest }: Props) => {
  const id = React.useId();
  return <Labelled label={label} id={id}><select id={id} {...rest}>{(options as Option[]).map((one) => <option key={one.value} value={one.value} disabled={one.disabled}>{one.label}</option>)}</select></Labelled>;
};
const Combobox = ({ options, value, onValueChange, emptyText: _empty, error: _error, placeholder, ...rest }: Props) => (
  <select value={value ?? ''} onChange={(event) => onValueChange(event.target.value === '' ? null : event.target.value)} {...rest}>
    <option value="">{placeholder}</option>
    {(options as Option[]).map((one) => <option key={one.value} value={one.value}>{one.label}</option>)}
  </select>
);
const Button = ({ children, loading, variant, size: _size, iconLeft, ...rest }: Props) => <button type="button" data-variant={variant} data-loading={loading === true ? '' : undefined} {...rest}>{iconLeft}{children}</button>;
const Alert = ({ title, body, action, role, tone }: Props) => <div role={role ?? 'status'} data-tone={tone ?? 'info'}><b>{title}</b>{body === undefined ? null : <span>{body}</span>}{action}</div>;
const Choices = React.createContext<{ value: string; onValueChange: (value: string) => void }>({ value: '', onValueChange: () => undefined });
const RadioGroup = ({ value, onValueChange, children, ...aria }: Props) => <div role="radiogroup" {...aria}><Choices.Provider value={{ value, onValueChange }}>{children}</Choices.Provider></div>;
const RadioCard = ({ value, title, description, disabled }: Props) => {
  const group = React.useContext(Choices);
  return <button type="button" role="radio" aria-label={title} aria-checked={group.value === value} disabled={disabled} onClick={() => group.onValueChange(value)}>{title}{description}</button>;
};
const SegmentedControl = ({ options, value, onValueChange, disabled, ...aria }: Props) => (
  <div role="radiogroup" {...aria}>
    {(options as Option[]).map((one) => <button key={one.value} type="button" role="radio" aria-checked={one.value === value} disabled={disabled} onClick={() => onValueChange(one.value)}>{one.label}</button>)}
  </div>
);
const Switch = ({ checked, onCheckedChange, ...rest }: Props) => <input type="checkbox" role="switch" checked={checked} onChange={(event) => onCheckedChange(event.target.checked)} {...rest} />;
const Checkbox = ({ checked, onCheckedChange, ...rest }: Props) => <input type="checkbox" checked={checked} onChange={(event) => onCheckedChange(event.target.checked)} {...rest} />;
const Modal = ({ open, children }: Props) => (open === true ? <div role="dialog">{children}</div> : null);
const DataTable = ({ columns, rows, rowKey, onRowClick, empty }: Props) =>
  rows === undefined || rows.length === 0 ? <div>{rows === undefined ? 'loading' : empty}</div> : (
    <table>
      <thead><tr>{columns.map((one: Props) => <th key={one['key']}>{one['label']}</th>)}</tr></thead>
      <tbody>{rows.map((row: unknown) => <tr key={rowKey(row)} onClick={() => onRowClick?.(row)}>{columns.map((one: Props) => <td key={one['key']}>{one['render'](row)}</td>)}</tr>)}</tbody>
    </table>
  );
const Pagination = ({ page, pageCount, onPageChange, previousLabel, nextLabel, label }: Props) => (
  <nav aria-label={label}>
    <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>{previousLabel}</button>
    <button type="button" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}>{nextLabel}</button>
  </nav>
);
const EmptyState = ({ title, body, actions }: Props) => <div><b>{title}</b><p>{body}</p>{actions}</div>;

installAddOnRuntime({
  react: React as unknown as Readonly<Record<string, unknown>>,
  jsx: { jsx, jsxs, Fragment },
  reactDom: ReactDOM as unknown as Readonly<Record<string, unknown>>,
  host: {
    version: HOST_API_VERSION,
    ui: { Alert, Button, EmptyState, SegmentedControl, Modal, ModalHeader: ({ title }: Props) => <h2>{title}</h2>, ModalBody: box('body'), ModalFooter: box('footer') },
    router: { useNavigate: () => ({ to }: { to: string }) => void world.went.push(to), useParams: () => ({ _splat: world.splat, key: world.key }) },
    query: {},
    i18n: {},
    app: {
      ApiError: Refused,
      PageActions: ({ title, subtitle, backTo, children }: Props) => <div>{backTo === undefined ? null : <a href={backTo}>back</a>}<h1>{title}</h1><p>{subtitle}</p>{children}</div>,
      PageSurface: ({ children }: Props) => <main>{children}</main>,
      api: Object.fromEntries(['get', 'post', 'put', 'patch', 'delete'].map((method) => [method, async (path: string, payload?: unknown) => world.api?.(method, path, payload)])),
      lucideByName: (name: string) => () => <span aria-hidden="true" data-icon={name} />,
      useLocaleTag: () => world.locale,
    },
    data: { version: 1, Skeleton: () => <span data-part="skeleton" />, Field, Input, Textarea: (props: Props) => <textarea {...props} />, DateInput: (props: Props) => <input type="date" {...props} />, Select, Combobox, Checkbox, Switch, RadioGroup, RadioCard, Link: ({ to, children }: Props) => <a href={to}>{children}</a>, Pagination, DataTable },
  } as never,
});
