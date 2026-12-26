/**
 * WHAT THE SAMPLE INVENTED AND SOMEBODY HAS PUT AWAY is in no list any more.
 * Hours that were approved cannot be deleted, not even invented ones, so
 * their rows stay and say so themselves; every page reads through here.
 * Whoever asks for them by name still gets them.
 */
import type { DataFilter, DataRow } from './host.ts';

export const inUse = (rows: readonly DataRow[], filter: readonly DataFilter[] = []): readonly DataRow[] => (filter.some((one) => one.column === 'sample') ? rows : rows.filter((row) => row['sample'] !== 'away'));
