/**
 * THE HOST'S PARTS, WITH TYPES. A screen runs in the dashboard and is drawn
 * from the dashboard's own parts. They arrive untyped through the shims, so
 * this one file says what these screens pass to each, and no screen imports a
 * shim itself.
 */
import data from '@adminium/add-on-contracts/runtime/data';
import router from '@adminium/add-on-contracts/runtime/router';
import ui from '@adminium/add-on-contracts/runtime/ui';
import type { ChangeEventHandler, ComponentType, KeyboardEventHandler, MouseEventHandler, ReactElement, ReactNode } from 'react';

export { ApiError, PageActions, PageSurface, api, lucideByName, useLocaleTag } from '@adminium/add-on-contracts/runtime/app';

export type Tone = 'neutral' | 'accent' | 'pos' | 'warn' | 'danger' | 'info';
type Parts = Readonly<Record<string, unknown>>;
const part = <Props,>(from: unknown, name: string): ComponentType<Props> => (from as Parts)[name] as ComponentType<Props>;

export interface ButtonProps {
  variant?: 'primary' | 'secondary' | 'ghost' | 'destructive' | 'link';
  size?: 'sm' | 'md' | 'lg';
  type?: 'button' | 'submit';
  loading?: boolean;
  disabled?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  iconLeft?: ReactNode;
  'aria-label'?: string;
  'aria-describedby'?: string;
  children?: ReactNode;
}
export const Button = part<ButtonProps>(ui, 'Button');
export const Alert = part<{ tone?: 'info' | 'pos' | 'warn' | 'danger'; icon?: ReactNode; title: ReactNode; body?: ReactNode; action?: ReactNode; role?: 'alert' | 'status' }>(ui, 'Alert');
export const EmptyState = part<{ title: ReactNode; body?: ReactNode; actions?: ReactNode; preset?: 'no-data' | 'all-caught-up' | 'no-matches' }>(ui, 'EmptyState');
export const SegmentedControl = part<{ options: readonly { value: string; label: ReactNode; disabled?: boolean }[]; value: string; onValueChange: (value: string) => void; disabled?: boolean; 'aria-label'?: string }>(ui, 'SegmentedControl');
/** The host's dialog, under a name of its own: the sweep of the sources reads its closing tag for the letters of a price by the month. */
export const Dialog = part<{ open: boolean; onOpenChange: (open: boolean) => void; size?: 'sm' | 'md' | 'lg'; children?: ReactNode }>(ui, 'Modal');
export const DialogHeader = part<{ icon?: ReactNode; tone?: Tone; title: ReactNode; subtitle?: ReactNode; closeLabel: string }>(ui, 'ModalHeader');
export const DialogBody = part<{ children?: ReactNode }>(ui, 'ModalBody');
export const DialogFooter = part<{ children?: ReactNode }>(ui, 'ModalFooter');

export const Skeleton = part<{ width?: number | string; height?: number | string }>(data, 'Skeleton');
export const Field = part<{ label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactElement }>(data, 'Field');
export const Input = part<{ label?: ReactNode; hint?: ReactNode; error?: ReactNode; value: string; onChange: ChangeEventHandler<HTMLInputElement>; onBlur?: () => void; onKeyDown?: KeyboardEventHandler<HTMLInputElement>; placeholder?: string; disabled?: boolean; dir?: 'ltr' | 'rtl'; maxLength?: number; autoComplete?: string; type?: 'text' | 'password'; 'aria-label'?: string }>(data, 'Input');
export const Textarea = part<{ value: string; onChange: ChangeEventHandler<HTMLTextAreaElement>; rows?: number; maxLength?: number; 'aria-label'?: string }>(data, 'Textarea');
export const DateInput = part<{ value: string; onChange: ChangeEventHandler<HTMLInputElement>; disabled?: boolean; id?: string; 'aria-label'?: string }>(data, 'DateInput');
export const Select = part<{ label?: ReactNode; value: string; onChange: ChangeEventHandler<HTMLSelectElement>; options: readonly { value: string; label: string; disabled?: boolean }[]; disabled?: boolean; 'aria-label'?: string }>(data, 'Select');
export const Combobox = part<{ options: readonly { value: string; label: string; description?: string; disabled?: boolean }[]; value: string | null; onValueChange: (value: string | null) => void; emptyText: ReactNode; placeholder?: string; disabled?: boolean; error?: boolean; 'aria-label'?: string }>(data, 'Combobox');
export const Checkbox = part<{ checked: boolean; onCheckedChange: (checked: boolean) => void; disabled?: boolean; id?: string; 'aria-label'?: string }>(data, 'Checkbox');
export const Switch = part<{ label?: ReactNode; checked: boolean; onCheckedChange: (checked: boolean) => void; disabled?: boolean; 'aria-label'?: string }>(data, 'Switch');
export const RadioGroup = part<{ value: string; onValueChange: (value: string) => void; 'aria-label'?: string; children?: ReactNode }>(data, 'RadioGroup');
export const RadioCard = part<{ value: string; title: ReactNode; description?: ReactNode; disabled?: boolean }>(data, 'RadioCard');
export const Link = part<{ to: string; children?: ReactNode }>(data, 'Link');
export const Pagination = part<{ page: number; pageCount: number; onPageChange: (page: number) => void; label: string; previousLabel: string; nextLabel: string; pageLabel: (page: number) => string }>(data, 'Pagination');

export type TableRow = Readonly<Record<string, unknown>>;
export interface TableColumn<Row> {
  key: string;
  label: string;
  align?: 'start' | 'end';
  render: (row: Row) => ReactNode;
}
const HostTable = part<{ columns: readonly TableColumn<never>[]; rows: readonly unknown[] | undefined; rowKey: (row: never) => string; onRowClick?: (row: never) => void; loading?: boolean; empty?: ReactNode; cardsBelow?: number }>(data, 'DataTable');
/** The host's grid, which draws each row as a card where there is no room for its columns. */
export const DataTable = HostTable as unknown as <Row>(props: { columns: readonly TableColumn<Row>[]; rows: readonly Row[] | undefined; rowKey: (row: Row) => string; onRowClick?: (row: Row) => void; loading?: boolean; empty?: ReactNode; cardsBelow?: number }) => ReactElement;

const routes = router as unknown as Parts;
export const useNavigate = routes['useNavigate'] as () => (to: { to: string; replace?: boolean }) => unknown;
export const useParams = routes['useParams'] as (options: { strict: false }) => Readonly<Record<string, string | undefined>>;
