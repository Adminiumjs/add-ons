/**
 * THE NUMBERS OF A LINE'S PIECES, scanned one after the other.
 *
 * A line of an item that asks for its numbers when it comes in is not posted
 * before there is one for each piece; the field says how many are missing. A
 * list pasted at once is taken apart. A number twice on one line is told, not
 * added again.
 */
import { useState, type ReactNode } from 'react';

import { Alert, IconButton, SearchInput, Stack, Tag, lucideByName, type AddOnTranslate } from '../shared/host.ts';
import { numbersIn } from '../shared/numbers.ts';

export interface NumberOn {
  /** The saved row's key; null until it is saved. */
  id: string | null;
  number: string;
  /** The batch it was saved with. */
  batch?: string;
}

export function NumbersField({ t, item, numbers, wanted, open, disabled, onChange }: { t: AddOnTranslate; item: string; numbers: readonly NumberOn[]; /** How many pieces the line brings; null where that is not known yet. */ wanted: number | null; open: boolean; disabled: boolean; onChange: (numbers: NumberOn[]) => void }): ReactNode {
  const [typed, setTyped] = useState('');
  const [twice, setTwice] = useState<string | null>(null);
  const Close = lucideByName('x');
  const add = (value: string): void => {
    const given = numbersIn(value);
    const known = new Set(numbers.map((one) => one.number));
    const fresh = given.filter((number) => !known.has(number));
    setTwice(given.find((number) => known.has(number)) ?? null);
    setTyped('');
    if (fresh.length > 0) onChange([...numbers, ...fresh.map((number) => ({ id: null, number }))]);
  };
  const off = wanted === null ? 0 : wanted - numbers.length;
  return (
    <div className="inb-box" role="group" aria-label={t('receive.numbers.for', 'Numbers of {item}', { item })} data-part="inventory-numbers-of-line">
      <Stack gap="sm">
        <Stack direction="row" justify="between" align="center" wrap gap="sm">
          <span className="font-semibold text-fg">{wanted === null ? t('receive.numbers', 'Numbers') : t('receive.numbers.count', '{n} of {all} numbers', { n: numbers.length, all: wanted })}</span>
          {off > 0 ? <Tag tone="warn">{t('receive.numbers.missing', '{count} missing', { count: off })}</Tag> : off < 0 ? <Tag tone="danger">{t('receive.numbers.over', '{count} too many', { count: -off })}</Tag> : wanted === null ? null : <Tag tone="pos">{t('receive.numbers.all', 'All there')}</Tag>}
        </Stack>
        {open ? <SearchInput value={typed} onChange={(event) => setTyped(event.target.value)} onSubmit={add} placeholder={t('receive.numbers.scan', 'Scan the number of each piece')} aria-label={t('receive.numbers.for', 'Numbers of {item}', { item })} kbd="Enter" dir="ltr" disabled={disabled} /> : null}
        {twice === null ? null : <Alert tone="warn" role="status" title={t('receive.numbers.twice', '{number} is on this line already', { number: twice })} />}
        {numbers.length === 0 ? null : (
          <Stack direction="row" gap="xs" wrap>
            {numbers.map((one) => (
              <span key={one.number} className="inb-tag" style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '2px 4px 2px 9px', background: 'var(--surface)' }}>
                <span dir="ltr">{one.number}</span>
                {open ? (
                  <IconButton label={t('receive.numbers.remove', 'Remove {number}', { number: one.number })} variant="ghost" disabled={disabled} onClick={() => (setTwice(null), onChange(numbers.filter((other) => other.number !== one.number)))}>
                    <Close />
                  </IconButton>
                ) : null}
              </span>
            ))}
          </Stack>
        )}
      </Stack>
    </div>
  );
}
