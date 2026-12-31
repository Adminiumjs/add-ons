/**
 * Reads a file made to do harm the way the page does: in a thread of its own, which is ended when it takes too long. A
 * limit that no longer holds is then a test that fails; read in the test's own thread it would be one that never ends.
 */
import { Worker } from 'node:worker_threads';

import { readerCode } from '../../scripts/reader-code.mjs';
import type { FromReader } from '../read-page/reading.ts';
import type { Answer } from '../read/answer.ts';

/** What a worker in a browser has by itself. */
const AS_IN_A_BROWSER = "const {parentPort}=require('node:worker_threads');globalThis.postMessage=(said)=>parentPort.postMessage(said);parentPort.on('message',(data)=>globalThis.onmessage({data}));";

let code: Promise<string> | null = null;

/** A page that waits ten seconds has already been given up on. */
export async function answerWithin(bytes: Uint8Array, most = 8000): Promise<Answer | 'too long'> {
  const worker = new Worker(AS_IN_A_BROWSER + (await (code ??= readerCode())), { eval: true });
  try {
    return await new Promise((resolve, reject) => {
      worker.on('error', reject);
      worker.on('message', (said: FromReader) => {
        if (said !== 'ready') {
          resolve(said);
          return;
        }
        // The time it takes to start is none of the file's.
        setTimeout(() => resolve('too long'), most).unref();
        worker.postMessage(bytes);
      });
    });
  } finally {
    await worker.terminate();
  }
}
