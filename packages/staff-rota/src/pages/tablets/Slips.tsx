/** Start codes on paper, to cut apart: each strip is for one person, and says what to do with it. */
import { requireAddOnRuntime } from '@adminium/add-on-contracts/runtime';
import { useEffect, useRef, type ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { threes } from '../shared/pin-door.ts';

/** The dashboard's own copy, asked for the one function: its shim would carry every name there is into this file. */
const { createPortal } = requireAddOnRuntime().reactDom as unknown as { createPortal: (children: ReactNode, into: Element) => ReactNode };

export interface Slip {
  memberId: string;
  name: string;
  code: string;
  /** Until when it can be used, in words. */
  until: string;
}
const CSS = `
@media print{
@page{size:A4 portrait;margin:12mm}
.srt-slips>div{height:49mm;border-bottom:1.5px dashed #767682;display:grid;grid-template-columns:1fr 70mm;gap:6mm;align-items:center;break-inside:avoid;font-size:14px}
.srt-slips b{font-size:21px}.srt-slips p{margin:4px 0 0}
.srt-slips .code{text-align:center}.srt-slips .code div{font:700 38px var(--font-mono),monospace;white-space:nowrap}
.srt-slips .code p{font-size:13px}.srt-slips>small{display:block;margin-top:10px;font-size:12.5px;color:#333}
}`;

export function Slips({ t, slips, digits, onDone }: { t: AddOnTranslate; slips: readonly Slip[]; digits: number; onDone: () => void }): ReactNode {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const after = (): void => done.current();
    document.body.classList.add('srw-printing');
    window.addEventListener('afterprint', after);
    const timer = setTimeout(() => window.print(), 50);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', after);
      document.body.classList.remove('srw-printing');
    };
  }, []);
  return createPortal(
    <div className="srw-paper srt-slips" data-part="slips">
      <style>{CSS}</style>
      {slips.map((one) => (
        <div key={one.memberId} data-part="slip">
          <div>
            <b><bdi>{one.name}</bdi></b>
            <p>{t('tablets.slip.name', '1. Touch your name on the tablet.')}</p>
            <p>{t('tablets.slip.code', '2. Type this code.')}</p>
            <p>{digits === 6 ? t('tablets.slip.six', '3. Choose six digits that only you know.') : t('tablets.slip.four', '3. Choose four digits that only you know.')}</p>
          </div>
          <div className="code">
            <div dir="ltr">{threes(one.code)}</div>
            <p>{t('tablets.until', 'Until {moment}', { moment: one.until })}</p>
          </div>
        </div>
      ))}
      <small>{t('tablets.slip.cut', 'Cut along the lines. Give each person only their own.')}</small>
    </div>,
    document.body,
  );
}
