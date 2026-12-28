/**
 * HOW THE HOURS LOOK, beside the week's own parts (`srw-`). The dashboard's
 * colours, no stylesheet; every name begins with `srh-`.
 */
import type { ReactNode } from 'react';

const CSS = `
.srh{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;font-size:14px}
.srh h2,.srh h3,.srh p{margin:0}
.srh .srw-note{margin:0}
.srh .srw-btn{min-height:36px}
.srh-mut{color:var(--fg-muted)}
.srh-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.srh-head h2{font-size:17px;font-weight:800;letter-spacing:-.01em}
.srh-h2{font-size:14.5px;font-weight:700}
.srh-card{background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:var(--shadow);overflow:hidden;list-style:none;margin:0;padding:0}
.srh-card.pad{padding:16px 18px}
.srh-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.srh-grow{flex:1 1 auto;min-width:0}
.srh-end{text-align:end}
.srh-nw{white-space:nowrap}
.srh-q{padding:13px 18px}
.srh-q+.srh-q,.srh-group+.srh-group{border-top:1px solid var(--border-strong)}
.srh-q.quiet{background:var(--surface-2)}
.srh-line{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:4px 14px;align-items:center}
.srh-line .srw-face,.srh-tile{width:32px;height:32px;font-size:11.5px}
.srh-tile{display:inline-flex;align-items:center;justify-content:center;border-radius:50%;background:var(--surface-3);color:var(--fg-muted)}
.srh-line p{overflow-wrap:anywhere}
.srh-acts{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
.srh-acts .srw-btn,.srh .srw-btn.tall{min-height:44px}
.srh .srw-btn.on{border:2px solid var(--accent);color:var(--accent)}
.srh .srw-btn.danger{background:var(--danger);border-color:var(--danger);color:var(--surface)}
.srh-body{margin:14px 0 4px;padding-inline-start:46px;display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.srh-form{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap}
.srh-form .srw-field{font-size:13px}
.srh-form .srw-field.time{width:92px}
.srh-form .srw-field.why{flex:1 1 220px}
.srh-form .srw-in{min-height:44px;font-size:14px}
.srh-form .srw-btn{min-height:44px}
.srh-two{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.srh-pick{border:1px solid var(--border-strong);border-radius:10px;padding:12px 14px;display:grid;gap:4px;align-content:start;justify-items:start}
.srh-pick .big{font-size:17px}
.srh-wait{display:inline-flex;align-items:center;gap:7px;font-weight:600}
.srh-change{white-space:nowrap}
.srh-change svg{display:inline-block;vertical-align:-2px}
[dir=rtl] .srh-change svg{transform:scaleX(-1)}
.srh-fold{display:flex;align-items:center;gap:14px;width:100%;min-height:52px;padding:8px 18px;border:0;background:none;color:var(--fg);font:inherit;text-align:start;cursor:pointer;flex-wrap:wrap}
.srh-in{background:var(--surface-2);border-top:1px solid var(--border-strong)}
.srh-in .srh-q{padding-block:8px;padding-inline-start:64px}
.srh-in .srh-q+.srh-q{border-top-color:var(--border)}
.srh-in .srh-line{grid-template-columns:minmax(0,1fr) auto}
.srh-in .srh-body{padding-inline-start:0}
.srh-in .srh-line p{display:inline}
.srh-time{position:relative;margin-inline:26px}
.srh-time>*{position:absolute}
.srh-time .bed{inset-inline:0;top:32px;height:2px;background:var(--border-strong)}
.srh-time .bar{top:26px;height:14px;border-radius:5px;background:var(--accent)}
.srh-time .bar.gap{background:var(--surface);border:1.5px solid var(--accent);border-radius:0}
.srh-time .bar.open{background:repeating-linear-gradient(90deg,var(--accent) 0 6px,transparent 6px 12px);opacity:.75}
.srh-time .dot{top:0;width:0;display:flex;flex-direction:column;align-items:center;text-align:center;font-size:12px;line-height:16px;white-space:nowrap}
.srh-time .dot i{flex:none;display:block;width:12px;height:12px;border-radius:50%;margin:11px 0 9px;background:var(--fg);border:2px solid var(--surface);box-sizing:border-box}
.srh-time .dot.noted i{background:var(--surface);border:2px dashed var(--warn)}
.srh-time .dot span{position:relative}
.srh-time .dot.before>span{align-self:flex-end}.srh-time .dot.after>span{align-self:flex-start}
.srh-time .endword.late{justify-content:flex-end;margin-inline-start:22px}
.srh-time .end{top:20px;height:28px;border-inline-start:2px solid var(--fg-subtle)}
.srh-time .endword{top:68px;width:0;display:flex;justify-content:center;white-space:nowrap;font-size:12px;line-height:16px;color:var(--fg-muted)}
.srh-scroll{overflow-x:auto}
.srh table{width:100%;border-collapse:separate;border-spacing:0;font-size:14px}
.srh th,.srh td{padding:9px 8px;text-align:start;vertical-align:middle;font-weight:400}
.srh th:first-child,.srh td:first-child{padding-inline-start:18px}.srh th:last-child,.srh td:last-child{padding-inline-end:18px}
.srh thead th{background:var(--surface-2);font-size:12.5px;font-weight:700;color:var(--fg-muted);white-space:nowrap}
@media (max-width:480px){.srh-scroll thead th{white-space:normal;vertical-align:bottom}.srh-scroll :is(th,td){padding-inline:6px}.srh-scroll :is(th,td):first-child{padding-inline-start:14px}.srh-scroll :is(th,td):last-child{padding-inline-end:14px}}
.srh tbody th,.srh tbody td{border-top:1px solid var(--border)}
.srh tr.sum>*{background:var(--surface-2);font-weight:700;border-top-color:var(--border-strong)}
.srh .srh-end{text-align:end;white-space:nowrap}
.srh tr.under td{border-top:0;padding-top:0}
.srh-name{display:inline-flex}
.srh-name a{display:inline-flex;align-items:center;gap:10px;color:var(--fg);font-weight:700;text-decoration:none;text-underline-offset:3px;min-height:36px}
.srh-under{padding-inline-start:38px}
.srh-warn{color:var(--warn);display:inline-flex;vertical-align:-2px}
.srh-days{display:grid;grid-template-columns:118px 128px minmax(0,1fr) 60px 60px 104px;gap:14px;align-items:center}
.srh.mid .srh-days{grid-template-columns:96px 108px minmax(0,1fr) 46px 46px 36px}
.srh-dayhead{padding:10px 18px;background:var(--surface-2);font-size:12.5px;font-weight:700;color:var(--fg-muted);border-bottom:1px solid var(--border-strong)}
.srh-dayhead .mark{display:inline-block;height:12px;border-inline-start:2px solid var(--fg-subtle);vertical-align:-2px;margin-inline:8px 5px}
.srh-day{padding:12px 18px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.srh-day+.srh-day{border-top:1px solid var(--border-strong)}
.srh-notes{padding-inline-start:132px;display:grid;gap:8px}
.srh.mid .srh-notes{padding-inline-start:110px}
.srh-notes p{display:flex;gap:7px;align-items:flex-start}.srh-notes p>svg{flex:none;margin-top:3px}
.srh-old{display:grid;gap:4px;padding:10px 14px;border-radius:10px;background:var(--surface-2)}
.srh-old p,.srh-notes form p{display:block}
.srh-days .srw-icon{border:1px solid var(--border-strong)}
.srh s{text-decoration-thickness:1px;text-decoration-color:var(--fg-muted)}
.srh-foot{display:flex;gap:14px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--border-strong);background:var(--surface-2);padding:13px 18px}
.srh-search{width:220px}
.srh.small .srh-line{grid-template-columns:32px minmax(0,1fr)}
.srh.small .srh-line>.srh-acts,.srh.small .srh-line>.srh-wait{grid-column:1/-1;justify-content:stretch}
.srh.small .srh-acts>.srw-btn{flex:1 1 0;white-space:normal}
.srh.small .srh-body,.srh.small .srh-notes{padding-inline-start:0}
.srh.small .srh-in .srh-q{padding-inline-start:18px}
.srh.small .srh-in .srh-line{grid-template-columns:minmax(0,1fr)}
.srh.small .srh-two{grid-template-columns:1fr}
.srh.small .srh-q,.srh.small .srh-day{padding-inline:14px}
.srh.small .srh-search{width:100%}
.srh.small .srh-form .srw-btn{flex:1 1 100%}
.srh.small .srh-days{grid-template-columns:minmax(0,1fr) auto auto;gap:4px 12px}
.srh.small .srh-days>:nth-child(2){grid-area:1/2;text-align:end}
.srh.small .srh-days>:nth-child(6){grid-area:1/3}
.srh.small .srh-days .taps{grid-area:2/1/3/-1}
.srh.small .srh-days>:nth-child(4){grid-area:3/1/4/3}
.srh.small .srh-days>:nth-child(5){grid-area:3/3}
.srh-person{padding:12px 14px;display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.srh-person+.srh-person{border-top:1px solid var(--border-strong)}
.srh-sums{display:grid;grid-template-columns:repeat(4,auto);gap:2px 14px;justify-content:space-between}
.srh-sums dt{font-size:12px;color:var(--fg-muted)}.srh-sums dd{margin:0}
.srh-sums div{min-width:0}
@media (pointer:coarse){.srh .srw-btn,.srh-name a{min-height:44px}}
`;
export const HoursLook = (): ReactNode => <style>{CSS}</style>;
