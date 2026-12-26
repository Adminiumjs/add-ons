/** The phone's two waiting lists. Apart from the screens, so that the same two run in the tests on a real server. */
import { openQueue, type NewLine, type Queue, type QueueLine, type QueueSession, type QueueStore } from './kept/offline.ts';
import { metaOf } from './round.ts';
import { afterRefused, pictureSession } from './session.ts';

export const waits = (line: QueueLine): boolean => line.state === 'waiting' || line.state === 'sending';

export interface Lists {
  acts: Queue;
  pictures: Queue;
  /** Stops both; nothing kept is lost. */
  stop: () => void;
}
/** Both lists over one session. */
export function openLists(session: QueueSession, stores: { acts: QueueStore; pictures: QueueStore }, online: () => boolean = () => typeof navigator === 'undefined' || navigator.onLine !== false): Lists {
  const acts = openQueue({ session, store: stores.acts, online, afterRefused });
  const pictures = openQueue({ session: pictureSession(session, acts.lines), store: stores.pictures, online: () => online() && !acts.lines().some(waits) });
  let busy = false;
  const stop = acts.subscribe(() => {
    const lines = acts.lines();
    // A picture of something that was not taken shows nobody anything.
    const refused = new Set(lines.filter((line) => line.state === 'refused').map((line) => line.id));
    for (const picture of pictures.lines()) if (picture.state === 'waiting' && refused.has(metaOf(picture).act ?? '')) void pictures.remove(picture.id);
    const now = lines.some(waits);
    if (busy && !now) void pictures.send();
    busy = now;
  });
  return { acts, pictures, stop };
}

/** A line as soon as the phone has it for good; the list itself answers only when it was sent. It leaves "waiting" once it is written. */
export async function written(queue: Queue, line: NewLine): Promise<QueueLine> {
  await queue.ready;
  const before = new Set(queue.lines().map((one) => one.id));
  return new Promise<QueueLine>((resolve, reject) => {
    let stop: () => void = () => undefined;
    const look = (): void => {
      const found = queue.lines().find((one) => !before.has(one.id) && one.op === line.op);
      if (found === undefined || found.state === 'waiting') return;
      stop();
      resolve(found);
    };
    stop = queue.subscribe(look);
    queue.add(line).then(({ line: added }) => (stop(), resolve(added)), reject);
  });
}
