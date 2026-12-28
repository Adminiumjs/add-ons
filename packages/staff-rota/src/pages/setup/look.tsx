/** What setting up needs beside the parts of the week (`srw-`) and of the hours (`srh-`). Every name begins with `srs-`. */
import type { ReactNode } from 'react';

const CSS = `
.srs-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
.srs-two.uneven{grid-template-columns:minmax(0,1fr) 400px}
.srs-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-content:start}
.srs-fields{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}
.srs-field{display:grid;gap:5px;font-weight:600;font-size:13px;min-width:0;max-width:100%}
.srs-field small,.srs-hint{font-weight:400;font-size:12.5px;color:var(--fg-muted)}
.srs-field input:not([type=date]){unicode-bidi:plaintext}[dir=rtl] .srs-field input:not([type=date]){text-align:right}
.srs-field small.bad{color:var(--danger);font-weight:600}
.srs .srw-in,.srs-sheet .srw-in{font-size:14px;min-height:40px}
.srs .srw-in.srw-n{font-size:13px}
.srs-stack input[type=file]{font:inherit;color:var(--fg-muted);max-width:100%}
.srs-stack input[type=file]::file-selector-button{min-height:40px;margin-inline-end:10px;padding:0 13px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);color:var(--fg);font:inherit;font-weight:600;cursor:pointer}
.srs-pick{display:flex;flex-wrap:wrap;gap:8px}
.srs-pick .srw-btn[aria-checked=true],.srs-pick .srw-btn[aria-pressed=true]{border:2px solid var(--accent);color:var(--accent)}
.srs-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:600;background:var(--surface-3);color:var(--fg-muted);white-space:nowrap}
.srs-chip.pos{background:var(--pos-soft);color:var(--pos)}.srs-chip.warn{background:var(--warn-soft);color:var(--warn)}
.srs-sheet{display:grid;gap:18px;align-content:start;padding:20px;font-size:14px}
.srs-sheet h2{font-size:17px;font-weight:800;margin:0}.srs-sheet p{margin:0}
.srs-part{border-top:1px solid var(--border-strong);padding-top:16px;display:grid;gap:8px;justify-items:start}
.srs-at{display:flex;align-items:flex-start;flex-wrap:wrap;gap:12px;padding:12px 0;border-top:1px solid var(--border)}
.srs-at:first-of-type{border-top:0;padding-top:0}
.srs-at{column-gap:10px}.srs-at .name{width:100%;font-weight:700;overflow-wrap:anywhere}
.srs-line{display:flex;gap:20px;padding:14px 0;border-top:1px solid var(--border-strong);align-items:flex-start}
.srs-line.wrap{flex-wrap:wrap}
.srs-same{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.srs-same>div{border:1px solid var(--border-strong);border-radius:12px;padding:12px 14px;background:var(--surface-2)}
.srs-steps{display:flex;padding:0;margin:0;list-style:none}
.srs-steps li{display:flex;align-items:center;gap:9px;flex:1;font-weight:600;color:var(--fg-muted)}
.srs-steps li:last-child{flex:none}
.srs-steps li::after{content:'';flex:1;height:2px;background:var(--border-strong);margin-inline-end:12px;min-width:8px}
.srs-steps li:last-child::after{display:none}
.srs-steps i{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-style:normal;font-weight:700;flex-shrink:0;border:1.5px solid var(--fg-subtle)}
.srs-steps li span{white-space:nowrap}
.srs-steps .on{color:var(--fg);font-weight:700}.srs-steps .on i{background:var(--accent);border-color:var(--accent);color:var(--accent-fg,#fff)}
.srs-go{display:flex;justify-content:space-between;align-items:center;gap:8px;border-top:1px solid var(--border-strong);padding-top:16px}
.srs-card{display:flex;align-items:center;gap:14px;width:100%;min-height:60px;padding:10px 16px;border-radius:12px;border:1px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font:inherit;text-align:start;cursor:pointer}
.srs-card>span{flex:1;min-width:0}.srs-card b{display:block}
.srs-card[aria-checked=true]{border:2px solid var(--accent);background:var(--accent-soft)}
.srs-card:disabled{cursor:default;opacity:.7}
.srs-nums td{white-space:nowrap}
.srs-nums input{text-align:end}
.srs-cell{display:inline-flex;align-items:center;gap:7px}
.srs-was{display:block;font-size:12.5px;color:var(--fg-muted);margin-top:3px}
.srs-typed{list-style:none;margin:0;padding:0;border:1px solid var(--border);border-radius:12px}
.srs-typed li{display:flex;align-items:center;gap:10px;padding:8px 12px}.srs-typed li+li{border-top:1px solid var(--border)}
.srs-digits{font-family:var(--font-mono);font-weight:700;font-size:52px;line-height:1.1;letter-spacing:.04em;white-space:nowrap}
.srs-connect{display:flex;gap:28px;align-items:center;flex-wrap:wrap}
.srs-connect ol{margin:0;padding-inline-start:18px;display:grid;gap:6px;flex:1 1 260px}
.srs-mid{justify-items:center;text-align:center}
.srs details summary{cursor:pointer;font-weight:600;text-decoration:underline;text-underline-offset:3px}
.srs details ul{margin:8px 0 0;padding-inline-start:18px;display:grid;gap:4px}
.srs.mid .srs-two,.srs.small .srs-two{grid-template-columns:minmax(0,1fr)}
.srs.tight .srs-two.uneven{grid-template-columns:minmax(0,1fr)}
.srs-end{flex:none}.srs-end .srs-pick{flex-wrap:nowrap}
.srs-unit{padding-top:10px}
.srs.small .srs-nums thead{display:none}
.srs.small .srs-nums tr{display:grid;grid-template-columns:1fr 1fr;padding:10px 14px;gap:6px 12px;border-top:1px solid var(--border)}
.srs.small .srs-nums :is(th,td){border:0;padding:0;white-space:normal}
.srs.small .srs-nums tbody th{grid-column:1/-1}
.srs.small .srs-nums td::before{content:attr(data-of);display:block;font-size:12px;color:var(--fg-muted)}
.srs.small .srs-nums td.none{display:none}
.srs.small .srs-nums td.pair{grid-column:1/-1}
.srs.small .srs-steps li:not([aria-current]) span{display:none}
.srs.small .srs-same{grid-template-columns:minmax(0,1fr)}
.srs.small .srs-digits{font-size:44px}
@media (pointer:coarse){.srs .srw-in,.srs-sheet .srw-in,.srs .srw-in.srw-n{min-height:44px;font-size:16px}}
`;
export const SetupLook = (): ReactNode => <style>{CSS}</style>;
