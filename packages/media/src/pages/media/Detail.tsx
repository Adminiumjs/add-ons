/**
 * ONE ITEM, OPENED: the file itself, its title, alt text, caption and tags to
 * change, whether it was made with AI (shown, never changed here), and the
 * download, the link and the delete.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

import { Glyph, KindIcon, kindWord } from './parts.tsx';
import {
  Alert,
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
  Field,
  Input,
  KeyValueList,
  Sheet,
  SheetBody,
  SheetFooter,
  SheetHeader,
  Skeleton,
  Tag,
  Textarea,
  useAppToasts,
  useLocaleTag,
  useRecord,
  useWrite,
} from './host.ts';
import {
  ALT_MAX,
  asKind,
  CAPTION_MAX,
  canSave,
  draftOf,
  FILE_COLUMN,
  fileAddress,
  fileIdOf,
  isChanged,
  isYes,
  parseTags,
  stringOf,
  TABLE,
  TAGS_MAX,
  TITLE_MAX,
  tableWords,
  valuesOf,
  type Draft,
} from './model.ts';
import { fill, pageWords } from './words.ts';

const preview: CSSProperties = { display: 'grid', placeItems: 'center', minHeight: 160, maxHeight: 360, overflow: 'hidden', borderRadius: 8, background: 'var(--surface-2)', color: 'var(--fg-muted)' };
const media: CSSProperties = { maxWidth: '100%', maxHeight: 360, display: 'block' };
const link: CSSProperties = { color: 'var(--accent)', fontSize: 14, alignSelf: 'center' };
const stack: CSSProperties = { display: 'grid', gap: 14 };

function when(value: unknown, locale: string): string {
  const at = typeof value === 'string' || typeof value === 'number' ? new Date(value) : null;
  return at === null || Number.isNaN(at.getTime()) ? '' : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(at);
}

export function Detail({ rowKey, canEdit, onClose, onChanged, onTag }: { rowKey: string; canEdit: boolean; onClose: () => void; onChanged: () => void; onTag: (tag: string) => void }): ReactNode {
  const locale = useLocaleTag();
  const w = pageWords(locale);
  const toasts = useAppToasts();
  const record = useRecord(TABLE, rowKey);
  const write = useWrite(TABLE);
  const row = record.row;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<'saving' | 'deleting' | null>(null);

  // The form starts from the row as stored, once it is read.
  useEffect(() => {
    if (row !== null && draft === null) setDraft(draftOf(row));
  }, [row, draft]);

  const close = (open: boolean): void => {
    if (!open) onClose();
  };

  if (row === null || draft === null) {
    return (
      <Sheet open onOpenChange={close} maxWidth={560}>
        <SheetHeader icon={<KindIcon kind={null} />} title={w.title} closeLabel={w.close} />
        <SheetBody>{record.error !== null ? <Alert tone="danger" role="alert" title={w.loadFailed} /> : <Skeleton height={240} />}</SheetBody>
      </Sheet>
    );
  }

  const kind = asKind(row['kind']);
  const title = stringOf(row['title']);
  const id = fileIdOf(row[FILE_COLUMN]);
  const ai = isYes(row['made_with_ai']);
  const source = stringOf(row['source']);
  const forTable = stringOf(row['for_table']);
  const forRecord = stringOf(row['for_record']);
  const changed = isChanged(draft, row, kind);
  const titleMissing = touched && draft.title.trim() === '';
  const set = (next: Partial<Draft>): void => {
    setDraft({ ...draft, ...next });
    setTouched(true);
  };

  async function save(): Promise<void> {
    if (draft === null || !canSave(draft)) return;
    setBusy('saving');
    try {
      const saved = await write.update(rowKey, valuesOf(draft, kind));
      setDraft(draftOf(saved.row));
      setTouched(false);
      toasts.push({ variant: 'success', title: w.saved });
      record.refetch();
      onChanged();
    } catch {
      toasts.push({ variant: 'error', title: w.saveFailed });
    } finally {
      setBusy(null);
    }
  }

  async function remove(): Promise<void> {
    setBusy('deleting');
    try {
      await write.remove(rowKey);
      toasts.push({ variant: 'success', title: fill(w.deleted, { title }) });
      setConfirming(false);
      onChanged();
      onClose();
    } catch {
      toasts.push({ variant: 'error', title: w.deleteFailed });
      setBusy(null);
    }
  }

  async function copy(): Promise<void> {
    if (id === null) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${fileAddress(id, true)}`);
      toasts.push({ variant: 'success', title: w.copied });
    } catch {
      toasts.push({ variant: 'error', title: w.copyFailed });
    }
  }

  let shown: ReactNode = <KindIcon kind={kind} large />;
  if (id !== null && kind === 'picture') shown = <img src={fileAddress(id, false)} alt={stringOf(row['alt'])} style={media} />;
  else if (id !== null && kind === 'video') shown = <video src={fileAddress(id, true)} controls preload="metadata" style={media} aria-label={title} />;
  else if (id !== null && kind === 'document') {
    shown = (
      <a href={fileAddress(id, true)} target="_blank" rel="noopener" style={{ ...link, display: 'grid', justifyItems: 'center', gap: 8, padding: 24 }}>
        <KindIcon kind="document" large />
        <span>{w.openPdf}</span>
      </a>
    );
  }

  const tags = parseTags(stringOf(row['tags']));
  const facts = [
    { label: w.kind, value: kindWord(w, kind) },
    { label: w.added, value: when(row['created_at'], locale) },
    ...(source === '' ? [] : [{ label: w.source, value: source, mono: true }]),
    ...(forTable === '' && forRecord === '' ? [] : [{ label: w.madeFor, value: [tableWords(forTable), forRecord].filter((one) => one !== '').join(' · ') }]),
  ];

  return (
    <>
      <Sheet open onOpenChange={close} maxWidth={560}>
        <SheetHeader icon={<KindIcon kind={kind} />} title={title} subtitle={kindWord(w, kind)} closeLabel={w.close} />
        <SheetBody>
          <div style={stack}>
            <div style={preview}>{id === null ? <span>{w.noFile}</span> : shown}</div>
            {ai ? <Alert tone="info" title={w.madeWithAi} body={w.aiNote} /> : null}
            <Input label={w.fieldTitle} value={draft.title} required maxLength={TITLE_MAX} disabled={!canEdit} error={titleMissing ? w.titleRequired : undefined} onChange={(event) => set({ title: event.target.value })} />
            {kind === 'picture' ? <Input label={w.fieldAlt} hint={w.altHint} value={draft.alt} maxLength={ALT_MAX} disabled={!canEdit} onChange={(event) => set({ alt: event.target.value })} /> : null}
            <Field label={w.fieldCaption} hint={`${w.captionHint} ${fill(w.captionCount, { count: new Intl.NumberFormat(locale).format(draft.caption.length), max: new Intl.NumberFormat(locale).format(CAPTION_MAX) })}`}>
              <Textarea value={draft.caption} rows={6} maxLength={CAPTION_MAX} disabled={!canEdit} onChange={(event) => set({ caption: event.target.value })} />
            </Field>
            <Input label={w.fieldTags} hint={w.tagsHint} value={draft.tags} maxLength={TAGS_MAX} disabled={!canEdit} onChange={(event) => set({ tags: event.target.value })} />
            {tags.length > 0 ? (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {tags.map((tag) => (
                  <Button key={tag} variant="ghost" size="sm" onClick={() => onTag(tag)}>
                    <Tag>{tag}</Tag>
                  </Button>
                ))}
              </div>
            ) : null}
            <KeyValueList items={facts} />
          </div>
        </SheetBody>
        <SheetFooter>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', width: '100%' }}>
            {canEdit ? (
              <Button variant="primary" loading={busy === 'saving'} disabled={busy !== null || !changed || !canSave(draft)} onClick={() => void save()}>
                {w.save}
              </Button>
            ) : null}
            {id === null ? null : (
              <>
                <a href={fileAddress(id, false)} download style={link}>
                  {w.download}
                </a>
                <Button variant="secondary" iconLeft={<Glyph name="link" />} onClick={() => void copy()}>
                  {w.copyLink}
                </Button>
              </>
            )}
            {canEdit ? (
              <Button variant="destructive" disabled={busy !== null} onClick={() => setConfirming(true)}>
                {w.delete}
              </Button>
            ) : null}
          </div>
        </SheetFooter>
      </Sheet>
      <Dialog open={confirming} onOpenChange={setConfirming} size="sm">
        <DialogHeader title={fill(w.deleteTitle, { title })} closeLabel={w.close} tone="danger" />
        <DialogBody>
          <p style={{ margin: 0 }}>{w.deleteBody}</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => setConfirming(false)}>
            {w.cancel}
          </Button>
          <Button variant="destructive" loading={busy === 'deleting'} onClick={() => void remove()}>
            {w.delete}
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}

