/** WHAT THE LIST AND A MEMBER'S OWN PAGE BOTH SAY: a number, a name, what happened to points, and why a save was refused. */
import type { ReactNode } from 'react';

import { Alert, Button, Dialog, DialogBody, DialogFooter, DialogHeader, Stack, type AddOnTranslate, type DataError, type DataRow } from '../shared/host.ts';
import { appNamed } from '../shared/apps.ts';
import { refusal } from '../shared/refusal.ts';

export const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

/** The number a guest says: ten thousand and the row's own, so it never looks like the third guest of the shop. */
export const FIRST = 10_000;
/** The largest number a row can have: a mobile typed in full is larger, and some databases refuse the whole question over it. */
const LARGEST = 2_147_483_647;
/** The row a typed or opened number stands for, asked for by its own key; one that no row can have is nobody's, and is asked for as nought. */
export const rowOf = (typed: string, first = 0): number => (/^\d{1,15}$/.test(typed) && Number(typed) - first <= LARGEST ? Math.max(0, Number(typed) - first) : 0);
export const numberOf = (row: DataRow): string => String(FIRST + Number(row['id'] ?? 0));
/** A name that Adminium blots out for this reader is no name to show: the number says who it is. */
export const nameOf = (t: AddOnTranslate, row: DataRow): string => (/^[•*]+$/.test(text(row['name'])) ? '' : text(row['name'])) || t('members.numbered', 'Member {number}', { number: numberOf(row) });
export const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter((word) => /\p{L}/u.test(word))
    .slice(0, 2)
    .map((word) => [...word][0]?.toLocaleUpperCase() ?? '')
    .join('');

const TINTS = ['--accent', '--info', '--pos', '--fg-muted'] as const;
export function Face({ name, seed, size = 28 }: { name: string; seed: number; size?: number }): ReactNode {
  const tint = `var(${TINTS[Math.abs(seed) % TINTS.length] as string})`;
  return (
    <span aria-hidden style={{ width: size, height: size, borderRadius: '50%', display: 'inline-grid', placeItems: 'center', flexShrink: 0, fontSize: size * 0.4, fontWeight: 600, color: tint, background: `color-mix(in srgb, ${tint} 14%, transparent)` }}>
      {initials(name)}
    </span>
  );
}

/** The one spelling a mobile is kept in: its digits, a plus in front where there is one or two noughts. What people write between digits goes; a letter stays, and is told of. */
export const mobileOf = (typed: string): string => typed.replace(/[\s().\/-]/g, '').replace(/^00/, '+');
export const isMobile = (number: string): boolean => /^\+?\d{6,15}$/.test(number);

export function happened(t: AddOnTranslate, kind: unknown): string {
  switch (kind) {
    case 'earn':
      return t('members.kind.earn', 'Earned');
    case 'return':
      return t('members.kind.return', 'Taken back after a refund');
    case 'swap':
      return t('members.kind.swap', 'Swapped');
    case 'undo':
      return t('members.kind.undo', 'Reward undone');
    case 'adjust':
      return t('members.kind.adjust', 'By hand');
    case 'end':
      return t('members.kind.end', 'Ended');
    case 'bring':
      return t('members.kind.bring', 'Brought from the till');
    default:
      return t('members.kind.leave', 'Lost by leaving');
  }
}
/** The order or the reward, what was typed or which ticket it was, and the app: each said once. */
export const whereOf = (row: DataRow): string => [...new Set([text(row['source_label']), text(row['reason']), appNamed(row['app'])])].filter((part) => part !== '').map((part) => `\u2068${part}\u2069`).join(' · ');

/** A refusal of the points ledger in the words of this screen; everything else as everywhere. */
export function saidOf(t: AddOnTranslate, error: DataError): string {
  if (error.code === 'POSTING_REFUSED') {
    switch (error.details?.['reason']) {
      case 'inactive':
        return t('members.no.off', 'The program is not on. Switch points on first.');
      case 'needs-customer':
        return t('members.no.who', 'Give an email or a mobile number.');
      case 'not-valid':
        return t('members.no.mobile', 'Check the mobile number: digits only, with a plus in front of a country code.');
      case 'not-allowed':
        return t('members.no.two', 'This mobile is a member’s already, and not with this email. Take the guest in by the email alone; a manager can join the two.');
      case 'over-limit':
        return t('members.no.much', 'That is too much at once. A member has at most 2,000,000,000 points, and joining two moves at most 480 entries and rewards.');
      case 'used-up':
        return t('members.no.used', 'This reward is used, or an open order holds it.');
      case 'void':
        return t('members.no.left', 'This is not a member any more, or the reward was undone already.');
      case 'empty':
        return t('members.no.points', 'The member does not have that many points.');
      default:
        break;
    }
  }
  return refusal(t, error).message;
}

export function Ask({ t, title, yes, danger, disabled, saving, failed, onClose, onYes, children }: { t: AddOnTranslate; title: string; yes: string; danger?: boolean; disabled?: boolean; saving: boolean; failed: string | null; onClose: () => void; onYes: () => void; children: ReactNode }): ReactNode {
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())} size="md">
      <DialogHeader title={title} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {failed === null ? null : <Alert tone="danger" role="alert" title={failed} />}
          {children}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>{t('members.cancel', 'Cancel')}</Button>
        <Button variant={danger === true ? 'destructive' : 'primary'} disabled={disabled === true} loading={saving} onClick={onYes}>{yes}</Button>
      </DialogFooter>
    </Dialog>
  );
}
