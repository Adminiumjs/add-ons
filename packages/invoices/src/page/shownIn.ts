// SPDX-License-Identifier: MIT
/**
 * "SHOWN IN", AS THIS PAGE TAKES IT FROM THE HOST: the host's own parts and
 * hooks. On a server with no workspaces they draw nothing and cut nothing
 * (`scope.active` false).
 */
import type { ComponentType } from 'react';
import hostApp from '@adminium/add-on-contracts/runtime/app';

/*
 * The shapes, restated: they are `AddOnShownIn…` in @adminium/add-on-contracts
 * from 0.3.49, and this page builds against an older one (whose `app` is an
 * open record), so they are written here. TYPE MIRROR of the contracts'
 * `runtime/app-types.ts`; change both together.
 */

/** Where a document is listed: every workspace (`all`, the default), or the chosen ones (possibly none). */
export interface ShownIn {
  mode: 'all' | 'chosen';
  /** The chosen workspaces; empty for `all`, and for "chosen, none". */
  workspaceIds: string[];
}

export interface ShownInWorkspace {
  id: string;
  name: string;
  initials: string;
  position: number;
}

export interface ShownInScope {
  workspaces: ShownInWorkspace[];
  /** Whether "Shown in" is drawn at all: only when there is a workspace to choose. */
  active: boolean;
  otherDatabases: boolean;
  view: 'one' | 'all';
  /** The tab's workspace (an id, or `~other`); null when the tab is in none. */
  currentWorkspaceId: string | null;
}

export interface ShownInList {
  scope: ShownInScope;
  /** For the list's request, as `?workspaceId=` (it only narrows). */
  workspaceId: string | undefined;
  keeps: (shownIn: ShownIn | undefined) => boolean;
  showColumn: boolean;
  /** The Workspace filter, drawn in All in one menu only; null otherwise. */
  filter: { value: string; onChange: (next: string) => void } | null;
}

export type ShownInPicker = Pick<ShownInList, 'scope' | 'workspaceId' | 'keeps'>;

interface ShownInKit {
  CurrentWorkspaceChip: ComponentType;
  HiddenHereNote: ComponentType<{ shownIn: ShownIn }>;
  ShownInChips: ComponentType<{ shownIn: ShownIn | undefined; className?: string | undefined }>;
  ShownInField: ComponentType<{ value: ShownIn | undefined; save: (next: ShownIn) => Promise<unknown>; disabled?: boolean | undefined; className?: string | undefined }>;
  ShownInHeader: ComponentType;
  WorkspaceFilter: ComponentType<{ value: string; onChange: (next: string) => void }>;
  useShownInList: () => ShownInList;
  useShownInPicker: () => ShownInPicker;
}

export const { CurrentWorkspaceChip, HiddenHereNote, ShownInChips, ShownInField, ShownInHeader, WorkspaceFilter, useShownInList, useShownInPicker } =
  hostApp as unknown as ShownInKit;
