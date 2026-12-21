/**
 * THE HOST, WITH TYPES.
 *
 * The Media page runs inside Adminium's dashboard and is built from the
 * dashboard's own parts: the basic kit, the data kit and the dashboard's
 * helpers. Each arrives through a shim that reads the host when the module
 * loads, and the shims export their names untyped. This file says what this
 * add-on passes to each part it uses, so the screen imports from here and
 * never from a shim. Nothing but types and re-exports: a part is the host's
 * copy, never ours.
 */
import type { ChangeEventHandler, ComponentType, MouseEventHandler, ReactElement, ReactNode } from 'react';
import type { AddOnDataHooks, DataRow, UploadResult, UseUploadResult } from '@adminium/add-on-contracts/runtime';
import app from '@adminium/add-on-contracts/runtime/app';
import dataKit from '@adminium/add-on-contracts/runtime/data';
import uiKit from '@adminium/add-on-contracts/runtime/ui';

export type { DataError, DataFilter, DataRow, DataValue } from '@adminium/add-on-contracts/runtime';
export type Uploaded = UploadResult;

const ui = uiKit as unknown as Readonly<Record<string, unknown>>;
const data = dataKit as unknown as Readonly<Record<string, unknown>>;
const part = <Props,>(from: Readonly<Record<string, unknown>>, name: string): ComponentType<Props> => from[name] as ComponentType<Props>;

/* ── the dashboard's helpers ───────────────────────────────────────────── */

const helpers = app as unknown as {
  PageSurface: ComponentType<{ width?: 'full' | 'narrow' | 'content' | 'page' | 'wide' | 'dash'; children: ReactNode }>;
  PageActions: ComponentType<{ title?: string; documentTitle?: string; subtitle?: string; children?: ReactNode }>;
  lucideByName: (name: string) => ComponentType<{ className?: string }>;
  useLocaleTag: () => string;
  useAppToasts: () => { push: (toast: { variant?: 'success' | 'error' | 'info' | 'warning'; title: ReactNode; description?: ReactNode }) => string };
};
export const { PageSurface, PageActions, lucideByName, useLocaleTag, useAppToasts } = helpers;

/* ── the basic kit ─────────────────────────────────────────────────────── */

export const Alert = part<{ tone?: 'info' | 'pos' | 'warn' | 'danger'; title: ReactNode; body?: ReactNode; action?: ReactNode; role?: 'alert' | 'status' }>(ui, 'Alert');
export const Button = part<{
  variant?: 'primary' | 'secondary' | 'ghost' | 'destructive' | 'link';
  size?: 'sm' | 'md' | 'lg';
  type?: 'button' | 'submit';
  loading?: boolean;
  disabled?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  iconLeft?: ReactNode;
  'aria-label'?: string;
  children?: ReactNode;
}>(ui, 'Button');
export const EmptyState = part<{ title: ReactNode; body?: ReactNode; actions?: ReactNode; compact?: boolean; preset?: 'no-data' | 'all-caught-up' | 'no-matches' }>(ui, 'EmptyState');
export const SearchInput = part<{ value: string; onChange: ChangeEventHandler<HTMLInputElement>; onSubmit?: (value: string) => void; placeholder?: string; 'aria-label'?: string }>(ui, 'SearchInput');
export const SegmentedControl = part<{ options: readonly { value: string; label: ReactNode }[]; value: string; onValueChange: (value: string) => void; disabled?: boolean; 'aria-label'?: string }>(ui, 'SegmentedControl');
export const Tag = part<{ tone?: 'neutral' | 'accent' | 'pos' | 'warn' | 'danger' | 'info'; children?: ReactNode }>(ui, 'Tag');
/* The host's `Modal`, under a name of this add-on's own. */
export const Dialog = part<{ open: boolean; onOpenChange: (open: boolean) => void; size?: 'sm' | 'md' | 'lg' | 'xl'; children?: ReactNode }>(ui, 'Modal');
export const DialogHeader = part<{ title: ReactNode; subtitle?: ReactNode; closeLabel: string; tone?: 'neutral' | 'danger' }>(ui, 'ModalHeader');
export const DialogBody = part<{ children?: ReactNode }>(ui, 'ModalBody');
export const DialogFooter = part<{ children?: ReactNode }>(ui, 'ModalFooter');

/* ── the data kit ──────────────────────────────────────────────────────── */

export const Sheet = part<{ open: boolean; onOpenChange: (open: boolean) => void; maxWidth?: number; children?: ReactNode }>(data, 'Sheet');
export const SheetHeader = part<{ icon: ReactNode; title: ReactNode; subtitle?: ReactNode; closeLabel: string }>(data, 'SheetHeader');
export const SheetBody = part<{ children?: ReactNode }>(data, 'SheetBody');
export const SheetFooter = part<{ children?: ReactNode }>(data, 'SheetFooter');
export const Skeleton = part<{ width?: number | string; height?: number | string }>(data, 'Skeleton');
export const KeyValueList = part<{ items: readonly { label: ReactNode; value: ReactNode; mono?: boolean }[] }>(data, 'KeyValueList');
export const Field = part<{ label: ReactNode; hint?: ReactNode; error?: ReactNode; required?: boolean; children: ReactElement }>(data, 'Field');
export const Input = part<{
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  value: string;
  onChange: ChangeEventHandler<HTMLInputElement>;
  disabled?: boolean;
  required?: boolean;
  maxLength?: number;
  'aria-label'?: string;
}>(data, 'Input');
export const Textarea = part<{ value: string; onChange: ChangeEventHandler<HTMLTextAreaElement>; disabled?: boolean; maxLength?: number; rows?: number; id?: string; 'aria-label'?: string; 'aria-describedby'?: string }>(data, 'Textarea');
export const Select = part<{ label?: ReactNode; value: string; onChange: ChangeEventHandler<HTMLSelectElement>; options: readonly { value: string; label: string }[]; disabled?: boolean }>(data, 'Select');

const hooks = data as unknown as AddOnDataHooks;
export const useRecords = hooks.useRecords;
export const useRecord = hooks.useRecord;
export const useWrite = hooks.useWrite;
export const useAccess = hooks.useAccess;

/**
 * The host's upload into the file column, or `null` on an Adminium whose data
 * kit has none: the page then says so and offers no upload. A host either has
 * the hook or has none for as long as the page is open, so this is called the
 * same way on every draw.
 */
export function useUploader(table: string, column: string): UseUploadResult | null {
  const hostUpload = data['useUpload'] as ((table: string, column: string) => UseUploadResult) | undefined;
  return hostUpload === undefined ? null : hostUpload(table, column);
}

/** A refusal's code, whatever threw it. */
export function codeOf(caught: unknown): string {
  return typeof caught === 'object' && caught !== null && 'code' in caught && typeof (caught as { code: unknown }).code === 'string' ? (caught as { code: string }).code : 'CLIENT_ERROR';
}

export type Row = DataRow;
