/**
 * WHAT THE PAGE SAYS WHEN ADMINIUM REFUSES ONE OF ITS OWN WRITES (a new page,
 * a copy, switching a page off or on), in the reader's own language.
 *
 * Adminium decides: the publish seal refuses a page whose copy does not
 * parse, that still carries Milo's mark, or whose address is not one a page
 * may have (`details.reason`). Whatever it refuses is said in these words,
 * and in the server's own when it names nothing this page knows. The canvas
 * says its own refusals.
 */
import type { AddOnTranslate, DataError } from '../shared/host.ts';

const reasonOf = (error: DataError): string | null => {
  const reason = error.details?.['reason'];
  return typeof reason === 'string' ? reason : null;
};

/** A refusal of a save or a publish, in words. */
export function refusalWords(t: AddOnTranslate, error: DataError): string {
  switch (reasonOf(error)) {
    case 'landing-marked':
      return t('editor.refusal.marked', 'This page can’t be published while a section still carries Milo’s mark. Look at each one first.');
    case 'landing-unparsable':
      return t('editor.refusal.unparsable', 'This page can’t be published: Adminium can’t draw it as it is. Check each section.');
    case 'landing-slug':
      // The address is unique in the table, so a clash is refused when it is saved; here the address itself is wrong.
      return t('editor.refusal.slug', 'This page can’t be published at that address. Use lower-case letters, digits and dashes.');
    default:
      break;
  }
  switch (error.code) {
    case 'UNIQUE_VIOLATION':
      return t('editor.refusal.slugTaken', 'Another page already has this address.');
    case 'RATE_LIMITED':
      return t('editor.refusal.rate', 'Too many tries. Wait a minute.');
    case 'STATE_MOVE_REFUSED':
      return t('editor.refusal.state', 'This page changed meanwhile. Open it again to see where it stands.');
    case 'FORBIDDEN':
    case 'TABLE_FORBIDDEN':
    case 'COLUMN_FORBIDDEN':
      return t('editor.refusal.forbidden', 'You do not have permission to do this.');
    default:
      return error.message !== '' ? error.message : t('editor.refusal.other', 'This could not be saved. Try again.');
  }
}
