/** Saving what became of a stop: the goods first, then the act, then its picture, and never twice for two presses. */
import { useRef } from 'react';

import * as acts from './acts.ts';
import { isoOf } from './clock.ts';
import type { NewLine } from './kept/offline.ts';
import { lackOf, type Handed, type Lack, type Lacking } from './acts.ts';
import type { StepProps } from './Stop.tsx';
import { toHand, type Stop } from './round.ts';
import { failedWords, handedWords } from './words.ts';

export interface Picture {
  kind: 'signature' | 'photo';
  blob: Blob;
}

/** What was put in before it is said who took it, kept through a closed page. */
export interface HandDraft {
  /** Who took it, where a signature is still to come. */
  how: Handed | null;
  lacks: Record<string, { amount: number; why: Lacking }>;
  note: string;
}

export function useSave({ t, driver, finished }: StepProps, stop: Stop) {
  const busy = useRef(false);
  const { phone } = driver;
  const once = async (line: (at: number) => NewLine, table: 'handovers' | 'tries', picture: Picture | null, before: readonly NewLine[] = []): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    try {
      const at = Date.now();
      const held = picture === null ? null : await phone.hold('proofs', 'file', picture.blob);
      for (const one of before) await phone.say(one);
      const said = await phone.say(line(at));
      if (picture !== null && held !== null && said.op.type === 'create' && said.op.table === table) await phone.sayWithPicture(acts.pictureOf(stop, { line: said.id, table, stop: stop.id, saidAt: isoOf(at) }, picture.kind, held, picture.blob.size, at));
      for (const key of [`hand:${stop.id}`, `photo:${stop.id}`, `left:${stop.id}`, `fail:${stop.id}`]) void phone.drafts.drop(key);
      finished(said, stop);
    } finally {
      busy.current = false;
    }
  };
  const goods = toHand(stop);
  const lacksOf = (draft: Pick<HandDraft, 'lacks'>): Lack[] => goods.map((one) => ({ goods: one, ...(draft.lacks[one.id] ?? lackOf(one)) }));
  const save = {
    lacksOf,
    /** Left somewhere is said on a page of its own: what was put in on the one before it goes along. */
    left: async (how: Handed, picture: Picture | null = null) => {
      const draft = (await phone.drafts.read<HandDraft>(`hand:${stop.id}`)) ?? { lacks: {}, note: '' };
      return save.hand({ ...how, kind: 'left', note: [draft.note, how.note].filter(Boolean).join('. ') }, { picture, lacks: lacksOf(draft) });
    },
    hand: (how: Handed, { picture = null, lacks = [] }: { picture?: Picture | null; lacks?: readonly Lack[] } = {}) => {
      const changed = lacks.filter((one) => {
        const was = lackOf(one.goods);
        return was.amount !== one.amount || (one.amount > 0 && was.why !== one.why);
      });
      return once((at) => acts.handedOver(stop, how, at, handedWords(t, stop, how)), 'handovers', picture, changed.map((one) => acts.goodsLack(stop, one, one.goods.name)));
    },
    fail: (reasonId: string, reason: string, note: string, picture: Picture | null) => once((at) => acts.notDelivered(stop, { reasonId, note }, at, failedWords(t, reason)), 'tries', picture),
    mistake: async () => {
      if (busy.current) return;
      busy.current = true;
      await phone.say(acts.pressedByMistake(stop, Date.now(), t('myRound.said.mistake', 'Not handed over after all')));
      busy.current = false;
    },
    goods,
  };
  return save;
}
