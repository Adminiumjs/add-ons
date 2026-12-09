/**
 * THE EDITOR: ONE LANDING PAGE, ON ADMINIUM'S CANVAS.
 *
 * Adminium lends its page canvas to this add-on (`LandingCanvas`): the page's
 * frames, its Layers and Style, Milo as its agent, autosave, Undo and Redo,
 * the page's own settings (title, address, description) and Publish. It is
 * mounted here, inside this add-on's own page, so the page's gate, its roles
 * and the install stay the add-on's, and every write it makes is the add-on's
 * own (`write`: the kit's save, or the kit's state move when a page goes live)
 * which Adminium seals as it seals any write of the pages table.
 *
 * Around it, the shell keeps what the canvas does not do:
 *
 * - a new page, made at once as an empty draft at an address nobody holds,
 *   in the person's own language;
 * - what keeps a page from working, above the canvas (`BlockedCards`);
 * - the "Page" panel: "Show this page" for a page that was published, the
 *   pages hosts with "Make this the home of …", and "Make a copy" in any of
 *   the eight languages.
 *
 * A reader who may not change pages sees the canvas read-only and none of the
 * shell's write controls. On a host with no canvas the page says Adminium
 * must be updated first, and writes nothing.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';

import {
  asDataError,
  Button,
  EmptyState,
  LandingCanvas,
  Link,
  PageActions,
  PageSurface,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  Skeleton,
  Spinner,
  useAccess,
  useLocaleTag,
  useNavigate,
  useRead,
  useRecord,
  useStateMove,
  useWrite,
  type AddOnLandingCanvasProps,
  type AddOnLandingPageRow,
  type AddOnLandingPageValues,
  type AddOnTranslate,
  type DataRow,
  type DataValue,
} from '../shared/host.ts';
import { Icon } from '../shared/parts.tsx';
import { ADD_ON, listAt, pageAt, PAGES_TABLE } from '../shared/paths.ts';
import { blankPage, inLanguage } from '../shared/site.ts';
import { useToast } from '../shared/toast.ts';
import { makeHome, readDomains, type LandingStatus } from './engine.ts';
import { addressOf, BlockedCards, ShowSwitch, useLandingStatus } from './Publish.tsx';
import { canvasRowOf, languageName, PAGE_LANGUAGES, startingLanguage } from './row.ts';
import { freeSlug, slugOf } from './slug.ts';
import { refusalWords } from './words.ts';

/** Whether a page already holds an address, for a new page or a copy to find one nobody holds. */
function useSlugTaken(): (slug: string) => Promise<boolean> {
  const read = useRead();
  return useCallback(async (slug: string) => (await read.list(PAGES_TABLE, { filter: [{ column: 'slug', op: 'eq', value: slug }], columns: ['id'], pageSize: 1 })).rows.length > 0, [read]);
}

export function Editor({ t, pageKey, milo = false }: { t: AddOnTranslate; pageKey: string | null; milo?: boolean }): ReactNode {
  return pageKey === null ? <NewPage t={t} milo={milo} /> : <PageScreen t={t} pageKey={pageKey} />;
}

/**
 * A new page: made at once as an empty draft at an address nobody holds, then
 * opened on the canvas. Asked with Milo, the page opens still asking for it
 * (`?milo=1`); Milo is the canvas's own agent, one press away there.
 */
function NewPage({ t, milo }: { t: AddOnTranslate; milo: boolean }): ReactNode {
  const access = useAccess();
  const write = useWrite(PAGES_TABLE);
  const navigate = useNavigate();
  const locale = useLocaleTag();
  const taken = useSlugTaken();
  const [failed, setFailed] = useState<string | null>(null);
  const started = useRef(false);
  const mayCreate = access.ready && access.canCreate(PAGES_TABLE);

  useEffect(() => {
    if (!mayCreate || started.current) return;
    started.current = true;
    void (async () => {
      try {
        const name = t('editor.new.name', 'New page');
        const slug = await freeSlug(slugOf(name), taken);
        if (slug === null) throw new Error(t('editor.new.noAddress', 'No address was left for the page. Try another name.'));
        const language = startingLanguage(locale);
        const made = await write.create({ name, slug, language, draft: blankPage(name, language) as unknown as DataValue });
        await navigate({ to: pageAt(String(made.row['id'] ?? '')), replace: true, ...(milo ? { search: { milo: '1' } } : {}) });
      } catch (caught) {
        setFailed(refusalWords(t, asDataError(caught)));
      }
    })();
  }, [mayCreate, t, taken, write, locale, navigate, milo]);

  const title = t('editor.new.title', 'New page');
  return (
    <PageSurface padding="standard" width="wide">
      <PageActions title={title} documentTitle={title} backTo={listAt()} />
      {access.ready && !mayCreate ? (
        <EmptyState title={t('editor.new.forbidden', 'You may not make pages here.')} actions={<Link to={listAt()}>{t('editor.back', 'Back to the landing pages')}</Link>} />
      ) : failed !== null ? (
        <EmptyState title={t('editor.new.failed', 'The page could not be made.')} body={failed} actions={<Link to={listAt()}>{t('editor.back', 'Back to the landing pages')}</Link>} />
      ) : (
        <Spinner label={t('editor.new.making', 'Making the page…')} />
      )}
    </PageSurface>
  );
}

function PageScreen({ t, pageKey }: { t: AddOnTranslate; pageKey: string }): ReactNode {
  const { row, loading } = useRecord(PAGES_TABLE, pageKey);
  if (row === null) {
    const title = t('editor.title', 'Page');
    return (
      <PageSurface padding="standard" width="wide">
        <PageActions title={title} documentTitle={title} backTo={listAt()} />
        {loading ? <Skeleton height={420} /> : <EmptyState title={t('editor.missing', 'This page is not here any more.')} actions={<Link to={listAt()}>{t('editor.back', 'Back to the landing pages')}</Link>} />}
      </PageSurface>
    );
  }
  return <Shell key={pageKey} t={t} row={row} Canvas={LandingCanvas} />;
}

/**
 * The canvas's writes, as this add-on makes them: a page that goes live (or
 * is switched off, or on again) moves through the pages table's states with
 * the other columns in the same write; anything else is a save of the row.
 * Each resolves with the row as written, laid over the row as it was held (a
 * reply leaves out what this person may not read). A refusal is thrown as the
 * dashboard threw it, so the canvas reads the seal's reason from it.
 */
export function useCanvasWrites(key: string, held: DataRow): Pick<AddOnLandingCanvasProps, 'write' | 'reload'> {
  const write = useWrite(PAGES_TABLE);
  const move = useStateMove(PAGES_TABLE);
  const read = useRead();
  // The row as last known: taken from the page's read each time it reads again, and from each write's reply.
  const last = useRef(held);
  const seen = useRef(held);
  if (seen.current !== held) {
    seen.current = held;
    last.current = { ...last.current, ...held };
  }
  return useMemo(
    () => ({
      write: async (values: AddOnLandingPageValues): Promise<AddOnLandingPageRow> => {
        const { state, ...rest } = values;
        const columns = rest as Readonly<Record<string, DataValue>>;
        const moves = typeof state === 'string' && state !== last.current['state'];
        const written = moves ? await move(key, state, columns) : await write.update(key, columns);
        last.current = { ...last.current, ...written.row };
        return canvasRowOf(last.current);
      },
      reload: async (): Promise<AddOnLandingPageRow> => {
        const fresh = await read.get(PAGES_TABLE, key);
        if (fresh === null) throw new Error('This page is not here any more.');
        last.current = fresh;
        return canvasRowOf(fresh);
      },
    }),
    [key, write, move, read],
  );
}

/** One page: what keeps it from working, the canvas, and the "Page" panel in the top bar. */
export function Shell({ t, row, Canvas }: { t: AddOnTranslate; row: DataRow; Canvas: ComponentType<AddOnLandingCanvasProps> | undefined }): ReactNode {
  const access = useAccess();
  const navigate = useNavigate();
  // One value per read of the row: the canvas takes a new page value as the row read again.
  const page = useMemo(() => canvasRowOf(row), [row]);
  const { status, refetch } = useLandingStatus(page.key);
  const writes = useCanvasWrites(page.key, row);
  const mayEdit = access.ready && access.canUpdate(PAGES_TABLE);

  // A page that goes live or off is somewhere else for visitors: its addresses are read again.
  const seen = useRef(page.state);
  useEffect(() => {
    if (seen.current === page.state) return;
    seen.current = page.state;
    void refetch();
  }, [page.state, refetch]);

  const name = page.name.trim() === '' ? t('editor.title', 'Page') : page.name;
  if (Canvas === undefined) {
    return (
      <PageSurface padding="standard" width="wide">
        <PageActions title={name} documentTitle={name} backTo={listAt()} />
        <EmptyState title={t('editor.needsNewer', 'Editing a page needs a newer Adminium. Ask whoever runs it to update.')} actions={<Link to={listAt()}>{t('editor.back', 'Back to the landing pages')}</Link>} />
      </PageSurface>
    );
  }
  return (
    <PageSurface padding="none" width="full" fill>
      <PageActions documentTitle={name}>
        <PagePanel t={t} row={page} status={status} onChanged={() => void refetch()} />
      </PageActions>
      <div className="flex flex-col">
        {status === null || (status.notice && status.reach.state === 'reachable' && !status.reach.proxyUnchecked) ? null : (
          <div className="flex flex-col gap-2 px-4 pt-2">
            <BlockedCards t={t} status={status} />
          </div>
        )}
        <Canvas
          className="flex-1"
          addOn={ADD_ON}
          {...(status?.installId === undefined || status.installId === null ? {} : { install: status.installId })}
          page={page}
          canEdit={mayEdit}
          canDraft={mayEdit}
          write={writes.write}
          reload={writes.reload}
          onBack={() => void navigate({ to: listAt() })}
          addressOf={(slug) => addressOf(status, slug)}
        />
      </div>
    </PageSurface>
  );
}

/**
 * The "Page" panel: what the canvas leaves to the add-on. Each part shows
 * only to someone who may do it; a reader sees where the page is shown and
 * nothing that changes it.
 */
function PagePanel({ t, row, status, onChanged }: { t: AddOnTranslate; row: AddOnLandingPageRow; status: LandingStatus | null; onChanged: () => void }): ReactNode {
  const access = useAccess();
  const write = useWrite(PAGES_TABLE);
  const move = useStateMove(PAGES_TABLE);
  const navigate = useNavigate();
  const toast = useToast();
  const taken = useSlugTaken();
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState(row.language);
  const [busy, setBusy] = useState(false);
  const [mayChangeHosts, setMayChangeHosts] = useState<boolean | null>(null);
  const mayCreate = access.ready && access.canCreate(PAGES_TABLE);
  const mayMove = access.ready && access.canMove(PAGES_TABLE, row.state === 'live' ? 'off' : 'live', row.state);
  const hosts = status?.hosts ?? [];
  const homeOf = status?.page?.homeOf ?? [];

  // Whether this person may change which page a host opens on: asked once, when there is a host.
  useEffect(() => {
    if (hosts.length === 0 || mayChangeHosts !== null) return;
    let live = true;
    void readDomains().then((domains) => (live ? setMayChangeHosts(domains !== null) : undefined));
    return () => {
      live = false;
    };
  }, [hosts.length, mayChangeHosts]);

  const turn = async (on: boolean): Promise<void> => {
    try {
      await move(row.key, on ? 'live' : 'off');
      toast(on ? t('editor.toast.liveAgain', 'The page is live again.') : t('editor.toast.off', 'The page is off. Visitors see “This page isn’t available.”'));
      onChanged();
    } catch (caught) {
      toast(refusalWords(t, asDataError(caught)), 'error');
    }
  };

  const home = async (host: string): Promise<void> => {
    try {
      await makeHome(host, row.slug);
      toast(t('editor.settings.madeHome', 'This page is now the home of {host}.', { host }));
      onChanged();
    } catch {
      toast(t('editor.settings.homeFailed', 'The home of {host} could not be changed. Try again.', { host }), 'error');
    }
  };

  const makeCopy = async (): Promise<void> => {
    setBusy(true);
    try {
      const name = t('editor.copy.name', '{name} (copy)', { name: row.name }).slice(0, 200);
      const slug = await freeSlug(`${row.slug}-copy`, taken);
      if (slug === null) throw new Error(t('editor.new.noAddress', 'No address was left for the page. Try another name.'));
      const draft = inLanguage(row.draft ?? row.published, language);
      const made = await write.create({ name, slug, language, draft: draft as DataValue });
      toast(t('editor.toast.copyIn', 'Copy made in {language}. Write it over in that language.', { language: languageName(language) }));
      setOpen(false);
      await navigate({ to: pageAt(String(made.row['id'] ?? '')) });
    } catch (caught) {
      toast(refusalWords(t, asDataError(caught)), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="secondary" iconLeft={<Icon name="settings-2" />}>
          {t('editor.title', 'Page')}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72" aria-label={t('editor.title', 'Page')}>
        <div className="flex flex-col gap-4 p-3">
          {row.state === 'draft' ? null : <ShowSwitch t={t} id={`show-${row.key}`} on={row.state === 'live'} homeOf={homeOf} mayMove={mayMove} onTurn={(on) => void turn(on)} />}
          {hosts.length === 0 ? null : (
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-bold">{t('editor.settings.domain', 'Your own domain')}</span>
              {hosts.map(({ host }) =>
                homeOf.includes(host) ? (
                  <span key={host} className="text-[12px] text-fg-muted">
                    {t('editor.settings.homeLine', '{address} opens this page.', { address: host })}
                  </span>
                ) : mayChangeHosts === true ? (
                  <Button key={host} variant="secondary" size="sm" onClick={() => void home(host)}>
                    {t('editor.settings.makeHome', 'Make this the home of {host}', { host })}
                  </Button>
                ) : null,
              )}
            </div>
          )}
          {mayCreate ? (
            <div className="flex flex-col gap-2">
              <Select
                label={t('editor.lang.title', 'Language')}
                value={language}
                onChange={(event) => setLanguage(event.target.value)}
                options={PAGE_LANGUAGES.map((tag) => ({ value: tag, label: languageName(tag) }))}
              />
              <span className="text-[12px] text-fg-muted">{t('editor.lang.note', 'One language per page. For another language, make a copy of the page and write it in that language.')}</span>
              <Button variant="secondary" size="sm" iconLeft={<Icon name="copy-plus" />} loading={busy} onClick={() => void makeCopy()}>
                {t('editor.copy.make', 'Make a copy')}
              </Button>
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
