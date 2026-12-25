/**
 * WHAT A REFUSAL SAYS, AND WHERE. Adminium decides; a screen only words what
 * it was told: one sentence, and the field it lands on when the refusal names
 * one.
 */
import type { AddOnTranslate, DataError } from './host.ts';

export interface Said {
  /** The sentence to show. */
  message: string;
  /** The field it belongs on, where the refusal names one. */
  field?: string;
  /** Two saves met: the same call may be sent once more by the person. */
  again?: boolean;
}

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

export function refusal(t: AddOnTranslate, error: DataError): Said {
  const details = error.details ?? {};
  const column = text(details['column']) ?? text(details['path']);
  switch (error.code) {
    case 'WRITE_CONFLICT':
    case 'CAPACITY_BUSY':
      return { message: t('refusal.conflict', 'Someone else changed this at the same time. Nothing was saved. Try again.'), again: true };
    case 'RATE_LIMITED':
      return { message: t('refusal.rate', 'Too many tries. Wait a minute.') };
    case 'POSTING_REFUSED':
      return { message: t('refusal.noAnswer', 'The hours could not be worked out. Nothing was saved.') };
    case 'CHANGE_REFUSED':
      return { message: t('refusal.own', 'Somebody else has to do this: it is about you.') };
    case 'STATE_MOVE_REFUSED':
    case 'COLUMN_FORBIDDEN':
      return { message: t('refusal.askLead', 'Ask your lead.') };
    case 'FORBIDDEN':
    case 'TABLE_FORBIDDEN':
      return { message: t('refusal.forbidden', 'You do not have permission to do this.') };
    case 'UNIQUE_VIOLATION':
      return { message: t('refusal.twice', 'This is there already. Nothing was saved.') };
    case 'NOT_FOUND':
    case 'FK_VIOLATION':
      return { message: t('refusal.notFound', 'This is not there any more.') };
    case 'FEATURE_OFF':
      return { message: t('refusal.off', 'The rota is switched off right now.') };
    default:
      // A column's own refusal carries the server's sentence, already in the reader's language.
      if (column !== undefined && error.message !== '') return { message: error.message, field: column };
      // Any other sentence is about tables and constraints, or none at all: nobody here can do anything with it.
      return { message: t('refusal.other', 'This could not be saved. Try again.') };
  }
}
