/**
 * Reads one file apart from the page. A stranger wrote it: should a way be left
 * to keep the reader busy for hours, it is this one that is busy, and the page
 * ends it. It has no name but `answer`, asks nobody and keeps nothing.
 */
import { answer } from '../read/answer.ts';
import type { FromReader } from './reading.ts';

const page = globalThis as unknown as { onmessage: ((event: { readonly data: Uint8Array }) => void) | null; postMessage(message: FromReader): void };
page.onmessage = ({ data }) => page.postMessage(answer(data));
page.postMessage('ready');
