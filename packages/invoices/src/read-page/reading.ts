/**
 * A file is read beside the page, in a worker of its own, and for so long and no longer. Every place in it that could
 * take long is counted as it is read (`Budget`); this is for the place nobody thought of.
 */
import CODE from 'virtual:reader-code';

import { answer, type Answer } from '../read/answer.ts';

/** A file of 30 MB takes a slow phone a few seconds. */
export const READ_FOR = 20_000;

/** The worker says once that it runs, then what is in the file. */
export type FromReader = 'ready' | Answer;

export interface Reading {
  readonly answer: Promise<Answer>;
  /** Nobody waits for it any more. */
  end(): void;
}

function start(code: string): Worker | null {
  if (code === '' || typeof Worker === 'undefined') return null;
  const address = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try {
    return new Worker(address);
  } catch {
    return null;
  } finally {
    // Long after it has loaded, and never before.
    setTimeout(() => URL.revokeObjectURL(address), READ_FOR);
  }
}

export function readApart(bytes: Uint8Array, code: string = CODE): Reading {
  const worker = start(code);
  let end = (): void => undefined;
  const result = new Promise<Answer>((resolve) => {
    /** Where no worker may run the page reads it itself; the page says that it reads before it is busy with it. */
    const here = (): void => {
      const soon = setTimeout(() => resolve(answer(bytes)), 20);
      end = () => clearTimeout(soon);
    };
    if (worker === null) {
      here();
      return;
    }
    let runs = false;
    end = () => {
      clearTimeout(late);
      worker.terminate();
    };
    const late = setTimeout(() => {
      end();
      resolve({ why: 'heavy' });
    }, READ_FOR);
    worker.onmessage = ({ data }: MessageEvent<FromReader>) => {
      if (data === 'ready') {
        runs = true;
        worker.postMessage(bytes, [bytes.buffer]);
        return;
      }
      end();
      resolve(data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      end();
      // It never ran, or the file was too much for it: only the first is a reason to try it here.
      if (runs) resolve({ why: 'heavy' });
      else here();
    };
  });
  return { answer: result, end: () => end() };
}
