/**
 * A SHELF, NAMED BY ITS CODE.
 *
 * A place kept by shelves has a code on each, and so has a pallet or a box
 * standing in it. A scanner types that code and presses Enter; a person types
 * a part of it and picks from the list. The server is asked, always for one
 * place: two store rooms may both have an A-01.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { Button, SearchInput, Stack, asDataError, useNavigate, useRead, useRecords, type AddOnTranslate, type DataFilter, type DataRow, type Reads } from './host.ts';
import { text, yes } from './amounts.ts';

export const SPOT_COLUMNS = ['id', 'place_id', 'code', 'kind', 'area', 'walk', 'first', 'lies_in_id', 'state'] as const;
export const SHELVES = '/add-ons/inventory/inventory-shelves';
export const PUT_AWAY = '/add-ons/inventory/inventory-put-away';
export const NUMBERS = '/add-ons/inventory/inventory-numbers';

/** What a line keeps of a shelf: its key, and the code a person knows it by. */
export interface SpotRef {
  id: string;
  code: string;
}

export const inPlace = (placeId: string): DataFilter[] => [
  { column: 'place_id', op: 'eq', value: placeId },
  { column: 'state', op: 'eq', value: 'in_use' },
];
const PICK = 'spot:';
export const isPallet = (spot: DataRow): boolean => text(spot['kind']) !== 'fixed';

/** The shelf, pallet or box of a place with this code, as typed or in capitals; null when there is none in use. */
export async function findSpot(read: Reads, placeId: string, typed: string): Promise<DataRow | null> {
  const code = typed.trim();
  if (code === '' || placeId === '') return null;
  const { rows } = await read.list('spots', { filter: [...inPlace(placeId), { column: 'code', op: 'in', value: [...new Set([code, code.toUpperCase()])] }], pageSize: 5, columns: SPOT_COLUMNS });
  return rows.find((row) => text(row['code']) === code) ?? rows[0] ?? null;
}

/** The codes of shelves by their keys, for lines that were saved before. */
export async function spotCodes(read: Reads, ids: readonly string[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((id) => id !== ''))];
  const out = new Map<string, string>();
  for (let start = 0; start < wanted.length; start += 100) {
    const { rows } = await read.list('spots', { filter: [{ column: 'id', op: 'in', value: wanted.slice(start, start + 100) }], pageSize: 100, columns: ['id', 'code'] });
    for (const row of rows) out.set(text(row['id']), text(row['code']));
  }
  return out;
}

export function SpotField({ t, placeId, value, onChange, label, hint, disabled, autoFocus, onOpen }: { t: AddOnTranslate; placeId: string; value: SpotRef | null; onChange: (spot: SpotRef | null) => void; label: string; hint?: string; disabled?: boolean; autoFocus?: boolean; onOpen?: (open: boolean) => void }): ReactNode {
  const read = useRead();
  const [typed, setTyped] = useState(value?.code ?? '');
  const [unknown, setUnknown] = useState<string | null>(null);
  const turn = useRef(0);
  const code = value?.code ?? '';
  useEffect(() => {
    if (code !== '') setTyped(code);
  }, [code]);
  const term = typed.trim();
  const asks = value === null && term !== '' && placeId !== '' && disabled !== true;
  // Something is typed that names no shelf yet: whoever saves now would save the line without it.
  const open = value === null && term !== '' && disabled !== true;
  const tell = useRef(onOpen);
  tell.current = onOpen;
  useEffect(() => {
    if (!open) return undefined;
    tell.current?.(true);
    return () => tell.current?.(false);
  }, [open]);
  const listed = useRecords('spots', { filter: [...inPlace(placeId), { column: 'code', op: 'contains', value: term }], sort: [{ column: 'code', direction: 'asc' }], pageSize: 8, columns: SPOT_COLUMNS, enabled: asks });
  const options = asks && !listed.loading ? listed.rows.map((row) => ({ value: `${PICK}${text(row['id'])}`, label: spotLabel(t, row) })) : [];

  const take = (row: DataRow): void => {
    setUnknown(null);
    setTyped(text(row['code']));
    onChange({ id: text(row['id']), code: text(row['code']) });
  };
  const settle = (given: string): void => {
    if (given.startsWith(PICK)) {
      const row = listed.rows.find((one) => `${PICK}${text(one['id'])}` === given);
      if (row !== undefined) take(row);
      return;
    }
    if (given.trim() === '' || value !== null) return;
    const mine = (turn.current += 1);
    findSpot(read, placeId, given)
      .then((row) => {
        if (mine !== turn.current) return;
        if (row === null) setUnknown(t('floor.spot.unknown', 'No shelf here has the code {code}', { code: given.trim() }));
        else take(row);
      })
      .catch((caught: unknown) => (mine === turn.current ? setUnknown(asDataError(caught).message) : undefined));
  };
  return (
    // A code typed and left without Enter is looked up as well: a line is never saved without the shelf somebody named.
    <div onBlur={() => settle(typed)} data-part="inventory-spot">
      <Stack gap="xs">
        <span className="text-body-sm font-semibold text-fg">{label}</span>
        <SearchInput
          value={typed}
          onChange={(event) => {
            turn.current += 1;
            setTyped(event.target.value);
            setUnknown(null);
            if (value !== null) onChange(null);
          }}
          onSubmit={settle}
          options={options}
          placeholder={t('floor.spot.placeholder', 'Scan or type a shelf')}
          aria-label={label}
          dir="ltr"
          {...(disabled === undefined ? {} : { disabled })}
          {...(autoFocus === undefined ? {} : { autoFocus })}
        />
        {unknown !== null ? (
          <span role="alert" className="text-body-sm inb-danger" style={{ color: 'var(--danger)' }}>
            {unknown}
          </span>
        ) : hint === undefined ? null : (
          <span className="text-body-sm text-fg-muted">{hint}</span>
        )}
      </Stack>
    </div>
  );
}

/**
 * The shelf fields of a page where something is typed that is no shelf yet:
 * looked up still, or not known here. Nothing is saved while there is one, or
 * the goods would be booked as not put away though somebody said where.
 */
export function useOpenSpots(): { mark: (field: string) => (open: boolean) => void; any: () => boolean } {
  const fields = useRef(new Set<string>());
  return {
    mark: (field) => (open) => void (open ? fields.current.add(field) : fields.current.delete(field)),
    any: () => fields.current.size > 0,
  };
}
export const openSpotWords = (t: AddOnTranslate): string => t('floor.spot.open', 'A shelf you typed is not found yet. Choose it from the list, or empty the field.');

/** A shelf as a list names it: its code, what it is, and the hall it stands in. */
export function spotLabel(t: AddOnTranslate, spot: DataRow): string {
  const area = text(spot['area']);
  const code = isPallet(spot) ? t('floor.spot.pallet', 'Pallet {code}', { code: text(spot['code']) }) : text(spot['code']);
  return area === '' ? code : `${code} · ${area}`;
}

export interface Floor {
  /** Some place is kept by shelves. */
  shelves: boolean;
  /** Some item asks for a number. */
  numbers: boolean;
}

/** Whether this shop keeps shelves, or numbered pieces, at all: read once, and nothing is shown until it is known. */
export function useFloor(on = true): Floor {
  const read = useRead();
  const [floor, setFloor] = useState<Floor>({ shelves: false, numbers: false });
  useEffect(() => {
    if (!on) return undefined;
    let live = true;
    const any = (table: string, filter: DataFilter): Promise<boolean> =>
      read
        .list(table, { filter: [filter], pageSize: 1, columns: ['id'] })
        .then(({ rows }) => rows.length > 0)
        .catch(() => false);
    void Promise.all([any('places', { column: 'shelves', op: 'eq', value: true }), any('items', { column: 'asks_number', op: 'in', value: ['out', 'in_out'] })]).then(([shelves, numbers]) => (live ? setFloor({ shelves, numbers }) : undefined));
    return () => {
      live = false;
    };
  }, [read, on]);
  return floor;
}

/** The ways to the store room's own pages, for a shop that has one. Nothing at all for every other shop. */
export function FloorButtons({ t, on = true }: { t: AddOnTranslate; on?: boolean }): ReactNode {
  const floor = useFloor(on);
  const navigate = useNavigate();
  return (
    <>
      {floor.shelves ? (
        <Button variant="secondary" onClick={() => void navigate({ to: SHELVES })}>
          {t('floor.shelves', 'Shelves')}
        </Button>
      ) : null}
      {floor.numbers ? (
        <Button variant="secondary" onClick={() => void navigate({ to: NUMBERS })}>
          {t('floor.numbers', 'Find a number')}
        </Button>
      ) : null}
    </>
  );
}

/** Whether a place is one of those kept by shelves. */
export const hasShelves = (places: readonly DataRow[], placeId: string): boolean => yes(places.find((place) => text(place['id']) === placeId)?.['shelves']);
