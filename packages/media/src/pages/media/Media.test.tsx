// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetWorld, seed, world } from '../testing/host.tsx';
import { Media } from './Media.tsx';
import { MAX_BYTES } from './model.ts';

const PICTURE = 'file_00000000000000000000000001';
const VIDEO = 'file_00000000000000000000000002';
const PDF = 'file_00000000000000000000000003';

const ROWS = [
  { id: 'm1', title: 'Spring window', file: PICTURE, kind: 'picture', alt: 'A shop window with flowers', caption: null, tags: 'spring, window', made_with_ai: false, source: null, for_table: null, for_record: null, created_at: '2026-12-01T10:00:00Z' },
  { id: 'm2', title: 'Opening reel', file: VIDEO, kind: 'video', alt: null, caption: 'We are open!', tags: 'spring, reel', made_with_ai: 1, source: 'studio:reel-15s', for_table: 'events', for_record: '42', created_at: '2026-12-03T10:00:00Z' },
  { id: 'm3', title: 'Price list', file: PDF, kind: 'document', alt: null, caption: null, tags: 'springtime', made_with_ai: false, source: null, for_table: null, for_record: null, created_at: '2026-12-02T10:00:00Z' },
];

const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i += 1) await act(async () => undefined);
};

async function draw(rows = ROWS): Promise<void> {
  seed('media', rows);
  render(<Media />);
  await settle();
}

const cards = (): string[] => within(screen.getByRole('list', { name: 'Media' })).getAllByRole('button').map((one) => one.getAttribute('data-media') ?? '');
const lists = () => world.calls.filter((call) => call.kind === 'list');
const chooser = (): HTMLInputElement => screen.getByLabelText('Choose files to upload');

async function choose(...files: File[]): Promise<void> {
  await act(async () => {
    fireEvent.change(chooser(), { target: { files } });
  });
  await settle();
}

const file = (name: string, type: string, size?: number): File => {
  const one = new File(['bytes'], name, { type });
  if (size !== undefined) Object.defineProperty(one, 'size', { value: size });
  return one;
};

beforeEach(() => resetWorld());
afterEach(() => cleanup());

describe('the gallery', () => {
  it('says what Media is for when there is nothing in it, and offers the upload there', async () => {
    await draw([]);
    expect(screen.getByText('Keep your pictures, videos and files here')).toBeTruthy();
    expect(screen.getByText(/the ones you upload and the ones made for you/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Upload' })).toHaveLength(2);
  });

  it('shows every item newest first: a picture by its file, a video and a PDF by their icons', async () => {
    await draw();
    expect(cards()).toEqual(['m2', 'm3', 'm1']);
    const picture = screen.getByRole('button', { name: /Spring window/ });
    expect(picture.querySelector('img')?.getAttribute('src')).toBe(`/api/v1/files/${PICTURE}/content`);
    // The picture is decoration of a button its title already names.
    expect(picture.querySelector('img')?.getAttribute('alt')).toBe('');
    expect(screen.getByRole('button', { name: /Opening reel/ }).querySelector('[data-icon="video"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: /Price list/ }).querySelector('[data-icon="file-text"]')).not.toBeNull();
  });

  it('marks what was made with AI', async () => {
    await draw();
    expect(within(screen.getByRole('button', { name: /Opening reel/ })).getByText('Made with AI')).toBeTruthy();
    expect(within(screen.getByRole('button', { name: /Spring window/ })).queryByText('Made with AI')).toBeNull();
  });

  it('shows one kind when it is chosen, asking the server for it', async () => {
    await draw();
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Show' })).getByRole('radio', { name: 'Videos' }));
    await settle();
    expect(cards()).toEqual(['m2']);
    expect(screen.getByRole('radio', { name: 'Videos' }).getAttribute('aria-checked')).toBe('true');
  });

  it('offers the tags it holds, and shows only what carries the tag chosen, not a longer word', async () => {
    await draw();
    const tag = screen.getByLabelText('Tag') as HTMLSelectElement;
    expect([...tag.options].map((one) => one.textContent)).toEqual(['Any tag', 'reel', 'spring', 'springtime', 'window']);
    fireEvent.change(tag, { target: { value: 'spring' } });
    await settle();
    expect(cards()).toEqual(['m2', 'm1']);
  });

  it('finds by title, and says when nothing matches, with a way back', async () => {
    await draw();
    const search = screen.getByRole('combobox', { name: 'Search by title' });
    fireEvent.change(search, { target: { value: 'reel' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    await settle();
    expect(cards()).toEqual(['m2']);
    fireEvent.change(search, { target: { value: 'nothing like this' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    await settle();
    expect(screen.getByText('Nothing matches')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await settle();
    expect(cards()).toEqual(['m2', 'm3', 'm1']);
  });

  it('reads one page at a time and moves between pages', async () => {
    const many = Array.from({ length: 50 }, (_, index) => ({ ...ROWS[0]!, id: `p${String(index).padStart(2, '0')}`, created_at: `2026-11-${String((index % 28) + 1).padStart(2, '0')}T10:00:00Z` }));
    await draw(many);
    expect(cards()).toHaveLength(48);
    const pages = screen.getByRole('navigation', { name: 'More media' });
    expect(within(pages).getByRole('button', { name: 'Previous' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(within(pages).getByRole('button', { name: 'Next' }));
    await settle();
    expect(cards()).toHaveLength(2);
    expect(lists().length).toBe(0);
  });
});

describe('an upload', () => {
  it('makes the row with a title and kind from the file, then puts the file in it', async () => {
    await draw([]);
    await choose(file('summer-sale_banner.png', 'image/png'));
    const made = world.tables['media']!;
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ title: 'summer sale banner', kind: 'picture' });
    expect(world.uploads).toEqual([{ table: 'media', column: 'file', key: String(made[0]!['id']), name: 'summer-sale_banner.png', type: 'image/png', size: 5 }]);
    expect(String(made[0]!['file'])).toMatch(/^file_/);
    expect(world.toasts.at(-1)).toMatchObject({ variant: 'success', title: 'summer-sale_banner.png was added to Media.' });
  });

  it('takes several files at once, one after another', async () => {
    await draw([]);
    await choose(file('a.mp4', 'video/mp4'), file('b.pdf', 'application/pdf'));
    expect(world.tables['media']!.map((row) => [row['title'], row['kind']])).toEqual([
      ['a', 'video'],
      ['b', 'document'],
    ]);
    expect(world.uploads.map((one) => one.name)).toEqual(['a.mp4', 'b.pdf']);
  });

  it('follows the kind Adminium reads from the bytes, where the browser said otherwise', async () => {
    await draw([]);
    world.readType = () => 'video/mp4';
    await choose(file('clip.webm', ''));
    expect(world.tables['media']![0]).toMatchObject({ kind: 'video' });
    world.readType = () => 'application/pdf';
    await choose(file('scan.png', 'image/png'));
    expect(world.tables['media']![1]).toMatchObject({ kind: 'document' });
  });

  it('refuses a kind the column does not take, and a file over 100 MB, before anything is written', async () => {
    await draw([]);
    await choose(file('photo.heic', 'image/heic'), file('huge.mp4', 'video/mp4', MAX_BYTES + 1));
    expect(world.calls.filter((call) => call.kind === 'create')).toEqual([]);
    expect(world.uploads).toEqual([]);
    expect(world.toasts.map((one) => one.title)).toEqual([
      'photo.heic was not uploaded. Media takes pictures (PNG, JPEG, WebP, GIF), videos (MP4, WebM) and PDF files.',
      'huge.mp4 was not uploaded. A file can be up to 100 MB.',
    ]);
  });

  it('leaves no row behind when the file is refused', async () => {
    await draw([]);
    world.refuseUpload = true;
    await choose(file('a.png', 'image/png'));
    expect(world.calls.map((call) => call.kind).filter((kind) => kind !== 'list' && kind !== 'get')).toEqual(['create', 'remove']);
    expect(world.tables['media']).toEqual([]);
    expect(world.toasts.at(-1)).toMatchObject({ variant: 'error', title: 'a.png could not be uploaded.' });
  });

  it('is not offered to a reader who may not add media, nor on an Adminium with no upload', async () => {
    world.cannot.add('create:media');
    await draw([]);
    expect(screen.queryByRole('button', { name: 'Upload' })).toBeNull();
    cleanup();
    resetWorld();
    world.noUpload = true;
    await draw([]);
    expect(screen.queryByRole('button', { name: 'Upload' })).toBeNull();
    expect(screen.getByText('This Adminium cannot upload files on this page. Update Adminium to upload here.')).toBeTruthy();
  });

  it('has a labelled chooser that takes only the kinds the column takes', async () => {
    await draw([]);
    expect(chooser().getAttribute('accept')).toContain('image/png');
    expect(chooser().getAttribute('accept')).toContain('video/webm');
    expect(chooser().getAttribute('accept')).not.toContain('svg');
    expect(chooser().multiple).toBe(true);
  });
});

describe('the detail sheet', () => {
  async function open(title: RegExp): Promise<HTMLElement> {
    fireEvent.click(screen.getByRole('button', { name: title }));
    await settle();
    return screen.getByRole('dialog');
  }

  it('edits the title, alt text, caption and tags of a picture, and saves only what changed', async () => {
    await draw();
    const sheet = await open(/Spring window/);
    expect(within(sheet).getByRole('heading', { name: 'Spring window' })).toBeTruthy();
    expect(within(sheet).getByRole('img').getAttribute('alt')).toBe('A shop window with flowers');
    const save = within(sheet).getByRole('button', { name: 'Save' });
    expect(save.hasAttribute('disabled')).toBe(true);
    fireEvent.change(within(sheet).getByLabelText('Title'), { target: { value: ' Spring window, front ' } });
    fireEvent.change(within(sheet).getByLabelText('Caption'), { target: { value: 'New in the window.' } });
    fireEvent.change(within(sheet).getByLabelText('Tags'), { target: { value: 'spring, Spring, front' } });
    await settle();
    expect(within(sheet).getByText(/18 of 2,200 characters/)).toBeTruthy();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    await settle();
    expect(world.calls.filter((call) => call.kind === 'update')).toEqual([
      { kind: 'update', table: 'media', key: 'm1', values: { title: 'Spring window, front', alt: 'A shop window with flowers', caption: 'New in the window.', tags: 'spring, front' } },
    ]);
    expect(world.toasts.at(-1)).toMatchObject({ variant: 'success', title: 'Saved.' });
  });

  it('asks for a title before it saves', async () => {
    await draw();
    const sheet = await open(/Spring window/);
    fireEvent.change(within(sheet).getByLabelText('Title'), { target: { value: '   ' } });
    await settle();
    expect(within(sheet).getByRole('alert').textContent).toBe('Give it a title.');
    expect(within(sheet).getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(true);
  });

  it('plays a video, asks no alt text of it, and shows that AI made it and what for, without a way to change that', async () => {
    await draw();
    const sheet = await open(/Opening reel/);
    expect(sheet.querySelector('video')?.getAttribute('src')).toBe(`/api/v1/files/${VIDEO}/content?inline=true`);
    expect(within(sheet).queryByLabelText('Alt text')).toBeNull();
    expect(within(sheet).getByText('Marked by what made it. The mark cannot be changed here.')).toBeTruthy();
    expect(within(sheet).queryByRole('checkbox')).toBeNull();
    expect(within(sheet).getByText('studio:reel-15s')).toBeTruthy();
    expect(within(sheet).getByText('events · 42')).toBeTruthy();
  });

  it('opens a PDF in the browser, and downloads any file from the dashboard’s files route', async () => {
    await draw();
    const sheet = await open(/Price list/);
    expect(within(sheet).getByRole('link', { name: 'Open the PDF' }).getAttribute('href')).toBe(`/api/v1/files/${PDF}/content?inline=true`);
    const download = within(sheet).getByRole('link', { name: 'Download' });
    expect(download.getAttribute('href')).toBe(`/api/v1/files/${PDF}/content`);
    expect(download.hasAttribute('download')).toBe(true);
  });

  it('copies the file’s link, which opens for people signed in', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await draw();
    const sheet = await open(/Spring window/);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Copy link' }));
    await settle();
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/api/v1/files/${PICTURE}/content?inline=true`);
    expect(world.toasts.at(-1)).toMatchObject({ title: 'Link copied. It opens for people signed in to this Adminium.' });
  });

  it('deletes only once it is confirmed', async () => {
    await draw();
    const sheet = await open(/Price list/);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Delete' }));
    await settle();
    expect(world.calls.filter((call) => call.kind === 'remove')).toEqual([]);
    const confirm = screen.getAllByRole('dialog').at(-1)!;
    expect(within(confirm).getByRole('heading', { name: 'Delete “Price list”?' })).toBeTruthy();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await settle();
    expect(world.calls.filter((call) => call.kind === 'remove')).toEqual([{ kind: 'remove', table: 'media', key: 'm3' }]);
    expect(world.toasts.at(-1)).toMatchObject({ variant: 'success', title: '“Price list” was deleted.' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('filters the gallery by a tag pressed in the sheet', async () => {
    await draw();
    const sheet = await open(/Opening reel/);
    fireEvent.click(within(sheet).getByRole('button', { name: 'reel' }));
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cards()).toEqual(['m2']);
  });

  it('is only looked at by a reader who may not change media', async () => {
    world.cannot.add('update:media');
    await draw();
    expect(screen.getByText('You can look at media here, but not change it.')).toBeTruthy();
    const sheet = await open(/Spring window/);
    expect((within(sheet).getByLabelText('Title') as HTMLInputElement).disabled).toBe(true);
    expect(within(sheet).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(within(sheet).queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(within(sheet).getByRole('link', { name: 'Download' })).toBeTruthy();
  });
});

describe('in another language', () => {
  it('speaks the reader’s language, kinds and all', async () => {
    world.locale = 'de-DE';
    await draw();
    expect(screen.getByRole('list', { name: 'Medien' })).toBeTruthy();
    expect(within(screen.getByRole('radiogroup', { name: 'Anzeigen' })).getByRole('radio', { name: 'Bilder' })).toBeTruthy();
    expect(within(screen.getByRole('button', { name: /Opening reel/ })).getByText('Mit KI erstellt')).toBeTruthy();
  });
});
