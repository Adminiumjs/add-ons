/**
 * WHAT THE KIT HAS NO PART FOR: a row of figures over a bar, a list of what an
 * act touches, a level against its mark. An add-on ships no stylesheet, and
 * the dashboard's own classes are only those it uses itself, so the little a
 * batch's page needs beside the kit stands here, in the dashboard's colours.
 * Every name begins with `inb-`.
 */
import { useEffect, useState, type ReactNode } from 'react';

import { lucideByName, type TableColumn, type Tone } from './host.ts';

export const CSS = `
.inb-figures{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:14px 20px}
.inb-figure{min-width:0}
.inb-name{display:flex;align-items:center;gap:7px;font-size:13px;color:var(--fg-muted)}
.inb-big{font-size:24px;font-weight:800;letter-spacing:-.02em;line-height:1.25;color:var(--fg);font-variant-numeric:tabular-nums}
.inb-small{font-size:13px;color:var(--fg-muted)}
.inb-dot{flex:none;width:9px;height:9px;border-radius:3px}
.inb-bar{display:flex;gap:3px;height:12px;margin-top:16px}
.inb-part{min-width:4px;border-radius:4px}
.inb-side{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:16px;align-items:start}
.inb-ways{display:flex;flex-wrap:wrap;gap:8px}
.inb-ways:empty{display:none}
.inb-start{width:100%;max-width:360px}
.inb-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px 20px;align-items:start}
.inb-box{border:1px solid var(--border);border-radius:12px;background:var(--surface-2);padding:14px 16px;font-size:13px}
.inb-box .inb-apart{margin-bottom:10px}
.inb-box h3{margin:0 0 10px;font-size:13px;font-weight:700;color:var(--fg)}
.inb-touch{display:flex;gap:11px;align-items:flex-start;padding:7px 0;line-height:1.45}
.inb-touch svg{flex:none;width:17px;height:17px;margin-top:1px}
.inb-touch b{display:block;font-weight:700;color:var(--fg)}
.inb-touch span{color:var(--fg-muted)}
.inb-pairs{margin:0;font-size:13px}
.inb-pairs>div{display:flex;justify-content:space-between;gap:16px;padding:10px 0;border-bottom:1px solid var(--border)}
.inb-pairs>div:last-child{border-bottom:0}
.inb-pairs dt{color:var(--fg-muted)}
.inb-pairs dd{margin:0;text-align:end;font-weight:600;color:var(--fg);overflow-wrap:anywhere}
.inb-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px;color:var(--fg)}
.inb-row svg{flex:none;width:16px;height:16px}
.inb-tag{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.inb-tag svg{flex:none;width:14px;height:14px}
.inb-keyed{white-space:normal}
.inb-more{font-size:13px}
.inb-scroll{overflow-x:auto;max-width:100%}
.inb-pad{padding:12px 16px}
.inb-item{padding:14px 16px;border-top:1px solid var(--border);font-size:13px;color:var(--fg)}
.inb-item .inb-track{max-width:none;margin:8px 0}
.inb-apart{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.inb-wide{margin-top:12px}
.inb-wide button,.inb-bottom button{width:100%;justify-content:center}
.inb-table{width:100%;border-collapse:collapse;font-size:13px;color:var(--fg)}
.inb-table th{padding:10px 14px;text-align:start;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--fg-muted);background:var(--surface-2);border-bottom:1px solid var(--border)}
.inb-table td{padding:12px 14px;vertical-align:top;border-bottom:1px solid var(--border)}
.inb-table tr:last-child td{border-bottom:0}
.inb-table th:first-child,.inb-table td:first-child{width:46%}
.inb-table td:nth-child(2){min-width:110px}
.inb-table .inb-end{text-align:end}
.inb-much{font-size:16px}
.inb-bottom{position:sticky;bottom:12px;z-index:5;padding:10px;border:1px solid var(--border);border-radius:14px;background:var(--surface);box-shadow:0 6px 20px rgb(0 0 0/.14)}
.inb-check{padding:12px 0;border-bottom:1px solid var(--border);font-size:13px;color:var(--fg)}
.inb-check:last-child{border-bottom:0;padding-bottom:0}
.inb-check p{margin:6px 0 2px}
.inb-quote{border-inline-start:3px solid var(--danger);padding-inline-start:12px;font-size:13px;color:var(--fg)}
.inb-quote p{margin:0 0 2px}
.inb-title{font-weight:700;color:var(--fg)}
.inb-danger{color:var(--danger)}
.inb-warn{color:var(--warn)}
.inb-track{height:7px;width:100%;max-width:170px;margin-top:6px;border-radius:4px;background:var(--surface-3);overflow:hidden}
.inb-fill{height:100%;border-radius:4px;background:var(--warn)}
.inb-end{text-align:end}
.inb-foot{padding:14px 18px}
.inb-line{display:flex;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1px solid var(--border);font-size:13px;color:var(--fg)}
.inb-line:last-child{border-bottom:0}
.inb-line b{display:block;font-weight:700}
@media (max-width:1199px){.inb-side{grid-template-columns:minmax(0,1fr)}}
@media (min-width:640px){.inb-beside{padding-top:21px}}
@media (max-width:639px){.inb-two{grid-template-columns:minmax(0,1fr)}}
`;

export function Look(): ReactNode {
  return <style>{CSS}</style>;
}

const NARROW = '(max-width: 639px)';

/** On a phone a page stands in one column, and its main button at the foot, under the thumb. */
export function usePhone(): boolean {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(NARROW).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(NARROW);
    const hear = (): void => setPhone(query.matches);
    hear();
    query.addEventListener('change', hear);
    return () => query.removeEventListener('change', hear);
  }, []);
  return phone;
}

/** Columns nobody sorts: a tap would sort one page of a longer list, and the room kept for its arrow pushes a heading off its numbers. */
export const unsorted = (columns: readonly TableColumn[]): TableColumn[] => columns.map((column) => ({ ...column, sortable: false }));

/** What the tones are drawn in. */
export const COLOUR: Readonly<Record<Tone, string>> = { neutral: 'var(--fg-muted)', accent: 'var(--accent)', pos: 'var(--pos)', warn: 'var(--warn)', danger: 'var(--danger)', info: 'var(--info)' };

/** One thing an act touches: a sentence, and one that explains it. */
export function Touch({ icon, tone, title, children }: { icon: string; tone: Tone; title: ReactNode; children?: ReactNode }): ReactNode {
  const Icon = lucideByName(icon);
  return (
    <div className="inb-touch" data-part="touch">
      <span style={{ color: COLOUR[tone], display: 'inline-flex' }} aria-hidden="true">
        <Icon />
      </span>
      <div>
        <b>{title}</b>
        {children === undefined || children === null ? null : <span>{children}</span>}
      </div>
    </div>
  );
}
