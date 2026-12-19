/**
 * THE MEDIA PAGE: every picture, video and PDF of the business, newest first,
 * found by kind, tag or title; an upload that makes the row and puts the file
 * in it; and the detail sheet that edits one.
 */
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type ReactNode } from 'react';

import { Detail } from './Detail.tsx';
import { Glyph, KindIcon, kindWord } from './parts.tsx';
import {
  Alert,
  Button,
  EmptyState,
  PageActions,
  PageSurface,
  SearchInput,
  SegmentedControl,
  Select,
  Skeleton,
  Tag,
  useAccess,
  useAppToasts,
  useLocaleTag,
  useRecords,
  useUploader,
  useWrite,
  type Row,
} from './host.ts';
import {
  ACCEPT,
  asKind,
  FILE_COLUMN,
  fileAddress,
  fileIdOf,
  filtersFor,
  hasTag,
  isChosen,
  isYes,
  kindOf,
  MAX_BYTES,
  NO_CHOICE,
  PAGE_SIZE,
  stringOf,
  TABLE,
  TAG_SOURCE_ROWS,
  tagsIn,
  titleFromName,
  type Choice,
} from './model.ts';
import { fill, pageWords, type PageWords } from './words.ts';

/** The segment that shows every kind: a value of its own, since the control draws an empty value as nothing chosen. */
const ALL = 'all';
const NEWEST_FIRST = [{ column: 'created_at', direction: 'desc' as const }];

const grid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(168px, 1fr))', gap: 12, listStyle: 'none', margin: 0, padding: 0 };
const card: CSSProperties = {
  display: 'grid',
  gridTemplateRows: 'auto auto auto',
  gap: 6,
  width: '100%',
  padding: 8,
  textAlign: 'start',
  font: 'inherit',
  color: 'inherit',
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  cursor: 'pointer',
};
const thumbBox: CSSProperties = { display: 'grid', placeItems: 'center', aspectRatio: '4 / 3', overflow: 'hidden', borderRadius: 6, background: 'var(--surface-2)', color: 'var(--fg-muted)' };
const thumbPicture: CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', display: 'block' };
const cardTitle: CSSProperties = { fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
const cardMeta: CSSProperties = { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 12, color: 'var(--fg-muted)' };
const toolbar: CSSProperties = { display: 'flex', gap: 12, alignItems: 'end', flexWrap: 'wrap' };
const muted: CSSProperties = { color: 'var(--fg-muted)', fontSize: 13, margin: 0 };

function Thumb({ row }: { row: Row }): ReactNode {
  const kind = asKind(row['kind']);
  const id = fileIdOf(row[FILE_COLUMN]);
  // The card's own title names it: the picture inside the button is decoration.
  if (kind === 'picture' && id !== null) return <img src={fileAddress(id, false)} alt="" loading="lazy" style={thumbPicture} />;
  return <KindIcon kind={kind} large />;
}

function Card({ row, w, onOpen }: { row: Row; w: PageWords; onOpen: () => void }): ReactNode {
  const kind = asKind(row['kind']);
  return (
    <li>
      <button type="button" style={card} onClick={onOpen} aria-haspopup="dialog" data-media={stringOf(row['id'])}>
        <span style={thumbBox}>
          <Thumb row={row} />
        </span>
        <span style={cardTitle}>{stringOf(row['title'])}</span>
        <span style={cardMeta}>
          <span>{kindWord(w, kind)}</span>
          {fileIdOf(row[FILE_COLUMN]) === null ? <span>· {w.noFile}</span> : null}
          {isYes(row['made_with_ai']) ? <Tag tone="info">{w.madeWithAi}</Tag> : null}
        </span>
      </button>
    </li>
  );
}

export function Media(): ReactNode {
  const locale = useLocaleTag();
  const w = pageWords(locale);
  const toasts = useAppToasts();
  const access = useAccess();
  const write = useWrite(TABLE);
  const uploader = useUploader(TABLE, FILE_COLUMN);
  const chooser = useRef<HTMLInputElement>(null);

  const [choice, setChoice] = useState<Choice>(NO_CHOICE);
  const [typed, setTyped] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);

  // The title searched for follows what is typed once the typing pauses; Enter searches at once.
  useEffect(() => {
    if (typed.trim() === choice.search) return;
    const wait = setTimeout(() => choose({ search: typed.trim() }), 300);
    return () => clearTimeout(wait);
  }, [typed]); // eslint-disable-line react-hooks/exhaustive-deps

  const filter = useMemo(() => filtersFor(choice), [choice]);
  const list = useRecords(TABLE, { filter, sort: NEWEST_FIRST, page, pageSize: PAGE_SIZE });
  const tagSource = useRecords(TABLE, { columns: ['id', 'tags'], filter: [{ column: 'tags', op: 'notEmpty' }], sort: NEWEST_FIRST, pageSize: TAG_SOURCE_ROWS });
  const tags = useMemo(() => {
    const found = tagsIn(tagSource.rows, locale);
    return choice.tag === '' || found.some((one) => one.toLowerCase() === choice.tag.toLowerCase()) ? found : [choice.tag, ...found];
  }, [tagSource.rows, choice.tag, locale]);
  const rows = list.rows.filter((row) => hasTag(row, choice.tag));

  const canUpload = access.ready && access.canCreate(TABLE) && uploader !== null;
  const canEdit = access.ready && access.canUpdate(TABLE);

  function choose(next: Partial<Choice>): void {
    setChoice((was) => ({ ...was, ...next }));
    setPage(1);
  }

  function clear(): void {
    setTyped('');
    setChoice(NO_CHOICE);
    setPage(1);
  }

  async function sendOne(file: File): Promise<void> {
    const name = file.name;
    const kind = kindOf(file.type, name);
    if (kind === null) {
      toasts.push({ variant: 'error', title: fill(w.wrongKind, { name }) });
      return;
    }
    if (file.size > MAX_BYTES) {
      toasts.push({ variant: 'error', title: fill(w.tooLarge, { name }) });
      return;
    }
    if (uploader === null) return;
    setSending(name);
    let key: string | null = null;
    try {
      const made = await write.create({ title: titleFromName(name, w.title), kind });
      key = stringOf(made.row['id']);
      const sent = await uploader.upload(key, file, { name });
      // The kind follows the type Adminium read from the bytes, where that says otherwise than the browser did.
      const read = kindOf(sent.mime);
      if (read !== null && read !== kind) await write.update(key, { kind: read }).catch(() => undefined);
      toasts.push({ variant: 'success', title: fill(w.uploaded, { name }) });
    } catch {
      // No row is left behind without its file.
      if (key !== null) await write.remove(key).catch(() => undefined);
      toasts.push({ variant: 'error', title: fill(w.uploadFailed, { name }) });
    } finally {
      setSending(null);
    }
  }

  async function chosen(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    for (const file of files) await sendOne(file);
    list.refetch();
    tagSource.refetch();
  }

  const upload = canUpload ? (
    <Button variant="primary" iconLeft={<Glyph name="upload" />} loading={sending !== null} disabled={sending !== null} onClick={() => chooser.current?.click()}>
      {w.upload}
    </Button>
  ) : null;

  const kinds = [
    { value: ALL, label: w.all },
    { value: 'picture', label: w.pictures },
    { value: 'video', label: w.videos },
    { value: 'document', label: w.documents },
  ];

  let body: ReactNode;
  if (list.error !== null) {
    body = <Alert tone="danger" role="alert" title={w.loadFailed} action={<Button variant="secondary" size="sm" onClick={() => list.refetch()}>{w.retry}</Button>} />;
  } else if (list.loading) {
    body = <Skeleton height={180} />;
  } else if (rows.length === 0 && page === 1) {
    body = isChosen(choice) ? (
      <EmptyState preset="no-matches" title={w.noMatchTitle} body={w.noMatchBody} actions={<Button variant="secondary" onClick={clear}>{w.clearFilters}</Button>} />
    ) : (
      <EmptyState preset="no-data" title={w.emptyTitle} body={w.emptyBody} actions={upload} />
    );
  } else {
    body = (
      <ul style={grid} aria-label={w.title}>
        {rows.map((row) => (
          <Card key={stringOf(row['id'])} row={row} w={w} onOpen={() => setOpen(stringOf(row['id']))} />
        ))}
      </ul>
    );
  }

  return (
    <PageSurface width="wide">
      <PageActions title={w.title} documentTitle={w.title}>
        {upload}
      </PageActions>
      <div style={{ display: 'grid', gap: 16 }}>
        <p style={muted}>{w.intro}</p>
        {uploader === null ? <Alert tone="info" title={w.noUpload} /> : null}
        {access.ready && !canEdit ? <Alert tone="info" title={w.readOnly} /> : null}
        <input ref={chooser} type="file" multiple accept={ACCEPT} hidden aria-label={w.chooseFiles} onChange={(event) => void chosen(event)} />
        {sending === null ? null : (
          <p role="status" style={muted}>
            {fill(w.uploading, { name: sending })}
          </p>
        )}
        <div style={toolbar}>
          <div style={{ flex: '1 1 240px', minWidth: 200 }}>
            <SearchInput value={typed} placeholder={w.search} aria-label={w.search} onChange={(event) => setTyped(event.target.value)} onSubmit={(value) => choose({ search: value.trim() })} />
          </div>
          <SegmentedControl aria-label={w.kindFilter} options={kinds} value={choice.kind === '' ? ALL : choice.kind} onValueChange={(value) => choose({ kind: value === ALL ? '' : (asKind(value) ?? '') })} />
          {tags.length > 0 ? (
            <div style={{ minWidth: 160 }}>
              <Select label={w.tagFilter} value={choice.tag} options={[{ value: '', label: w.anyTag }, ...tags.map((tag) => ({ value: tag, label: tag }))]} onChange={(event) => choose({ tag: event.target.value })} />
            </div>
          ) : null}
        </div>
        {body}
        {page > 1 || list.hasMore ? (
          <nav aria-label={w.paging} style={{ display: 'flex', gap: 8, justifyContent: 'end' }}>
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              {w.previous}
            </Button>
            <Button variant="secondary" size="sm" disabled={!list.hasMore} onClick={() => setPage(page + 1)}>
              {w.next}
            </Button>
          </nav>
        ) : null}
      </div>
      {open === null ? null : (
        <Detail
          rowKey={open}
          canEdit={canEdit}
          onClose={() => setOpen(null)}
          onChanged={() => {
            list.refetch();
            tagSource.refetch();
          }}
          onTag={(tag) => {
            setOpen(null);
            choose({ tag });
          }}
        />
      )}
    </PageSurface>
  );
}
