/**
 * HOW THE WEEK LOOKS. An add-on ships no stylesheet, and the dashboard's own
 * classes are only those it uses itself, so what a table of a week needs
 * stands here, in the dashboard's colours. Every name begins with `srw-`.
 */
import type { ReactNode } from 'react';

const CSS = `
.srw{position:relative;font-size:13px;color:var(--fg);line-height:1.4}
.srw *{box-sizing:border-box}
.srw-n{font-family:var(--font-mono);font-size:12px;font-variant-ligatures:none}
.srw-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:14px}
.srw-head h2{font-size:17px;font-weight:800;letter-spacing:-.01em;margin:0;white-space:nowrap}
@media (max-width:700px){.srw-head h2{white-space:normal;min-width:0;max-width:calc(100% - 92px)}}
.srw-push{margin-inline-start:auto}
.srw-group{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.srw-icon{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border:0;background:none;border-radius:10px;color:var(--fg);cursor:pointer}
.srw-icon:hover{background:var(--surface-3)}
.srw-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:600;background:var(--surface-3);color:var(--fg-muted);white-space:nowrap}
.srw-chip.pos{background:var(--pos-soft);color:var(--pos)}.srw-chip.danger{background:var(--danger-soft);color:var(--danger)}
.srw-place{display:inline-flex;align-items:center;gap:6px;font-weight:600}
.srw-link{border:0;background:none;padding:10px 4px;color:var(--fg);font:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px;cursor:pointer;text-align:start}
.srw-cols{display:flex;align-items:flex-start;gap:14px}
.srw-main{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:14px}
.srw-side{flex:0 0 248px;position:sticky;top:calc(var(--srw-bar,0px) + 12px);max-height:calc(100dvh - var(--srw-bar,0px) - 24px);overflow:auto}
.srw-side.wide{flex-basis:376px}
.srw-card{background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:var(--shadow)}
.srw-pad{padding:14px}
.srw-card h3{font-size:14px;font-weight:700;margin:0 0 8px}
.srw-table{position:relative;background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:var(--shadow);overflow:clip}
.srw-table table{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed}
.srw-table th,.srw-table td{border-bottom:1px solid var(--border);border-inline-end:1px solid var(--border);padding:3px;vertical-align:top;text-align:start;font-weight:400}
.srw-table tr>*:last-child{border-inline-end:0}
.srw-table tbody:last-child tr:last-child>*{border-bottom:0}
.srw-table thead th{position:sticky;top:var(--srw-bar,0px);z-index:2;background:var(--surface-2);font-size:12px;font-weight:600;color:var(--fg-muted);padding:9px 8px}
.srw-table thead th.today{color:var(--accent)}
.srw-table col.name{width:160px}
.srw-table.narrow col.name{width:106px}
.srw-table th.band{font-weight:700;background:var(--surface-2);padding:9px 8px}
.srw-band{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.srw-who{padding:7px 5px!important;vertical-align:middle!important}
.srw-who>div{display:flex;align-items:center;gap:9px}
.srw-who b{display:block;font-weight:700;overflow-wrap:anywhere}
.srw-sub{font-size:12px;color:var(--fg-muted)}
.srw-whole{white-space:nowrap}
.srw-under{margin:-6px 8px 8px}
.srw-sub.warn{color:var(--warn);font-weight:700}
.srw-face{flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;font-size:10.5px;font-weight:700}
.t0{background:var(--accent-soft);color:var(--accent)}.t1{background:var(--pos-soft);color:var(--pos)}.t2{background:var(--info-soft);color:var(--info)}.t3{background:var(--surface-3);color:var(--fg-muted)}
.srw-cell{display:flex;flex-direction:column;gap:3px;min-height:44px;height:100%}
.srw-shift{position:relative;display:block;width:100%;min-height:44px;padding:4px 5px;border:1.5px solid transparent;border-radius:8px;background:var(--surface-3);color:var(--fg);font:inherit;font-size:12px;text-align:start;cursor:pointer;overflow-wrap:anywhere;hyphens:auto}
.srw-shift .srw-n{display:block;font-weight:600;font-size:11.5px;letter-spacing:-.02em;white-space:nowrap}
.narrow .srw-shift{padding:4px 3px}.narrow .srw-shift .srw-n{font-size:10.5px;letter-spacing:-.045em}
.srw-shift.j1{background:var(--pos-soft)}.srw-shift.j2{background:var(--info-soft)}.srw-shift.j3{background:var(--accent-soft)}
.srw-shift.warned{border-color:var(--warn)}
.srw-shift.gap{background:var(--danger-soft);border:1.5px dashed var(--danger);color:var(--danger);font-weight:600}
.srw-shift.off{background:none;border:1px solid var(--border);color:var(--fg-muted)}
.srw-shift.off .srw-n,.srw-shift.off .srw-job{text-decoration:line-through}
.srw-shift[draggable=true]{cursor:grab}
.srw-shift.lifted{opacity:.45}
.srw-sign{position:absolute;inset-block-end:4px;inset-inline-end:4px;color:var(--warn);display:inline-flex;gap:3px;background:inherit}
.narrow .srw-sign{position:static;display:flex;justify-content:flex-end;background:none}
.srw-sign.seen{color:var(--fg-muted)}
.srw-add{display:flex;flex:1 1 auto;align-items:center;justify-content:center;width:100%;min-height:44px;border:0;background:none;border-radius:8px;color:var(--fg-muted);cursor:pointer}
.srw-add.more{flex:0 0 auto;min-height:26px}
.srw-add svg{opacity:0}
.srw-add:hover,.srw-add:focus-visible{background:var(--surface-2)}
.srw-add:hover svg,.srw-add:focus-visible svg,.moving .srw-add svg{opacity:1}
.srw td.over,.srw .srw-add.over{background:var(--accent-soft);outline:2px dashed var(--accent);outline-offset:-3px;border-radius:8px}
.srw button:focus-visible,.srw-panel button:focus-visible,.srw-pop button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.srw-shift.open{outline:2px solid var(--accent);outline-offset:1px}
.srw-away{display:flex;align-items:center;gap:6px;padding:5px 8px;color:var(--fg-muted);font-size:12px;background:repeating-linear-gradient(135deg,var(--surface-3) 0 7px,transparent 7px 14px);border-radius:8px;min-height:22px;pointer-events:none}
.srw-away.tall{min-height:38px}
.srw-away.on{margin-inline-start:-4px;border-start-start-radius:0;border-end-start-radius:0}
.srw-away.off{margin-inline-end:-4px;border-start-end-radius:0;border-end-end-radius:0}
.srw-bed{position:relative}
.srw-bed>.srw-away{position:absolute;inset:0;z-index:0}
.srw-bed>.srw-add{position:relative;z-index:1}
.srw-bed>.srw-add:hover{background:none}
[dir=rtl] :is(.lucide-arrow-left,.lucide-arrow-right,.lucide-chevron-left,.lucide-chevron-right):not([class*='rtl:']){transform:scaleX(-1)}
.srw-note{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-radius:12px;background:var(--info-soft);margin-bottom:14px}
.srw-note>svg{flex:none;margin-top:1px;color:var(--info)}
.srw-note .grow{flex:1 1 auto;min-width:0}
.srw-note>.grow~*{margin-block:-8px}
@media (max-width:560px){.srw-note:has(>.grow+*){flex-wrap:wrap}.srw-note:has(>.grow+*)>.grow{flex:1 1 calc(100% - 34px)}.srw-note>.grow~*{margin-block:0;margin-inline-start:26px}}
.moving .srw-bed .srw-away{color:transparent}
.srw-note.warn{background:var(--warn-soft)}.srw-note.warn>svg{color:var(--warn)}
.srw-note.pos{background:var(--pos-soft)}.srw-note.pos>svg{color:var(--pos)}
.srw-note.danger{background:var(--danger-soft);border:1px solid var(--danger)}.srw-note.danger>svg{color:var(--danger)}
.srw-panel .srw-note,.srw-side .srw-note,.srw-pop .srw-note,.srw-stack .srw-note{margin-bottom:0}
.srw-do{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 8px;border:0;background:none;border-radius:9px;color:var(--fg);font:inherit;font-weight:600;cursor:pointer;white-space:nowrap}
.srw-do:hover{background:color-mix(in srgb,var(--fg) 7%,transparent)}
.srw-btn{text-wrap:balance;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:44px;padding:0 13px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);color:var(--fg);font:inherit;font-weight:600;cursor:pointer;white-space:nowrap}
.srw-btn:hover{background:var(--surface-2)}
.srw-btn.main{background:var(--accent);border-color:var(--accent);color:var(--accent-fg,#fff)}
.srw-btn:disabled{opacity:.55;cursor:default;background:var(--surface-3);border-color:var(--border);color:var(--fg-muted)}
.srw-btn.low{min-height:36px}
.srw-btn.all{width:100%}
.srw-warn{display:flex;gap:9px;align-items:flex-start;padding:7px 0}
.srw-warn>svg{flex:none;margin-top:2px;color:var(--warn)}
.srw-warn.red>svg,.srw-warn.gap>svg{color:var(--danger)}
.srw-warn .grow{flex:1 1 auto;min-width:0}
.srw-warn .srw-link{padding:0;line-height:1.35}
.srw-warn .srw-btn{flex:none;padding:0 10px}
.srw-rule{border:0;border-top:1px solid var(--border);margin:10px 0}
.srw-line{display:flex;gap:12px;align-items:center;padding:9px 13px;margin-bottom:12px}
.srw-line .grow{flex:1;min-width:0}
.srw-line .srw-warn{padding:1px 0}
.srw-open{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:4px 26px;padding:6px 13px 12px;border-top:1px solid var(--border)}
.srw-card.line{margin-bottom:12px}
.srw-pop{position:absolute;z-index:20;width:268px;background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:var(--shadow-lg);padding:8px;font-size:13px}
.srw-pop .srw-top{padding:6px 8px 8px}
.srw-pop .srw-top b{display:block}
.srw-pick{display:flex;align-items:center;gap:10px;width:100%;min-height:40px;padding:6px 9px;border:1.5px solid transparent;border-radius:9px;background:none;color:var(--fg);font:inherit;text-align:start;cursor:pointer}
.srw-pick:hover,.srw-pick:focus-visible{background:var(--surface-2)}
.srw-pick .grow{flex:1;min-width:0}
.srw-pick b{font-weight:600}
.srw-pick.on{border-color:var(--accent);background:var(--accent-soft)}
.srw-pick:disabled{cursor:default}
.srw-pick .can{color:var(--pos);font-weight:600;font-size:12px}
.srw-scroll{max-height:320px;overflow:auto}
.srw-daychips{display:flex;gap:4px;padding:4px 8px 8px}
.srw-daychips button{flex:1 1 0;min-width:0;min-height:32px;padding:0;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--fg);font:inherit;font-size:12px;cursor:pointer}
.srw-daychips button[aria-pressed=true]{background:var(--accent-soft);border-color:var(--accent);color:var(--accent);font-weight:700}
.srw-empty{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px;padding:12px 14px;margin-bottom:12px}
.srw-empty>.grow{flex:1 1 220px;min-width:0}
.srw-empty p{margin:2px 0 0;color:var(--fg-muted)}
.srw-empty .tile{display:inline-flex;padding:9px;border-radius:10px;background:var(--surface-3)}
.srw-panelin{display:flex;flex-direction:column;gap:12px;padding:16px;font-size:13px;color:var(--fg)}
.srw-panelin h2{font-size:16px;font-weight:800;margin:0;flex:1;min-width:0}
.srw-panelin h3{font-size:13px;font-weight:700;margin:2px 0 0}
.srw-panelin h4{font-size:12px;font-weight:600;color:var(--fg-muted);margin:6px 0 2px}
.srw-row{display:flex;align-items:center;gap:8px}
.srw-fields{display:grid;grid-template-columns:76px 76px 70px minmax(0,1fr);gap:8px}
.srw-field{display:flex;flex-direction:column;gap:5px;font-weight:600;font-size:12.5px;min-width:0}
.srw-in{width:100%;min-height:44px;padding:8px 10px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);color:var(--fg);font:inherit;font-weight:400;font-size:16px}
.srw-in.srw-n{font-family:var(--font-mono);font-size:14px}
.srw-in[aria-invalid=true]{border-color:var(--danger)}
.srw-in:focus{outline:2px solid var(--accent);outline-offset:0}
textarea.srw-in{min-height:60px;resize:vertical;font-size:14px}
select.srw-in{font-size:14px;padding-inline:8px}
.srw-bad{color:var(--danger);font-weight:600}
.srw-panel{position:fixed!important;margin:0!important;inset-block:0;inset-inline-end:0;width:420px;max-width:100vw!important;border-radius:0!important;border-block:0!important;border-inline-end:0!important;background:var(--surface)!important;overflow:auto!important;display:block!important}
.srw-panel.low{inset-block-start:auto;inset-inline:0;width:auto;max-width:none!important;max-height:82dvh;border-radius:18px 18px 0 0!important;padding:10px 10px calc(14px + env(safe-area-inset-bottom));font-size:14px}
.srw-panel.low .srw-pick{min-height:48px}
.srw-panel.low .srw-pop{position:static;width:auto;border:0;box-shadow:none;background:none;padding:0;font-size:14px}
.srw-panel.low .srw-scroll{max-height:none}
.srw-panel.low .srw-under{margin-top:10px}
@media (pointer:coarse){.srw-pick{min-height:46px}.srw-daychips button{min-height:44px}.srw-icon,.srw-do,.srw-btn.low{min-height:44px}.srw-icon{min-width:44px}.srw-in,.srw-in.srw-n,textarea.srw-in,select.srw-in{font-size:16px}}
.srw-strip{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-bottom:12px}
.srw-strip button{position:relative;display:flex;flex-direction:column;align-items:center;gap:1px;min-height:52px;justify-content:center;border:1px solid var(--border);border-radius:11px;background:var(--surface);color:var(--fg);font:inherit;font-size:12px;cursor:pointer;padding:4px 0}
.srw-strip button b{font-size:15px}
.srw-strip button.today{color:var(--accent)}
.srw-strip button[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft);color:var(--accent)}
.srw-strip i{position:absolute;top:5px;inset-inline-end:5px;width:7px;height:7px;border-radius:50%;background:var(--warn)}
.srw-strip i.gap{background:var(--danger)}
.srw-list{list-style:none;margin:0;padding:0}
.srw-list>li{display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid var(--border)}
.srw-list>li:last-child{border-bottom:0}
.srw-list .grow{flex:1;min-width:0}
.srw-list .srw-shift{flex:1}
.srw-list .srw-add{width:44px;flex:none}
.srw-list .srw-add svg{opacity:1}
.srw-people{list-style:none;margin:0;padding:0}
.srw-people>li{display:flex;align-items:center;gap:11px;padding:10px 13px;border-top:1px solid var(--border)}
.srw-people .grow{flex:1;min-width:0}
.srw-people .end{white-space:nowrap}
.srw-two{display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:14px;align-items:start}
.srw-two.one{grid-template-columns:minmax(0,1fr)}
.srw-stack{display:flex;flex-direction:column;gap:12px}
.srw-check{display:flex;align-items:center;gap:9px;min-height:44px;cursor:pointer}
.srw-check input{width:18px;height:18px;accent-color:var(--accent)}
.srw-paper{display:none}
@media print{
@page{size:A4 landscape;margin:11mm}
body.srw-printing>*:not(.srw-paper){display:none!important}
body.srw-printing{background:#fff!important}
body.srw-printing>.srw-paper{display:block;color:#000;background:#fff;font:12px var(--font-sans),sans-serif}
.srw-paper section{break-after:page}.srw-paper section:last-child{break-after:auto}
.srw-paper header{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px}
.srw-paper h1{font-size:20px;font-weight:800;margin:0}
.srw-paper table{width:100%;border-collapse:collapse;table-layout:fixed}
.srw-paper th,.srw-paper td{border:1px solid #333;padding:5px 7px;text-align:start;vertical-align:top;font-weight:400;overflow-wrap:anywhere}
.srw-paper thead th,.srw-paper tbody th{font-weight:700}
.srw-paper thead{display:table-header-group}.srw-paper tr{break-inside:avoid}
.srw-paper .srw-n{font-weight:600;display:block;font-family:var(--font-mono);font-size:11.5px;white-space:nowrap}
.srw-paper .srw-sub{color:#333}
}
@media (prefers-reduced-motion:no-preference){.srw-pop{animation:srw-in .12s ease-out}@keyframes srw-in{from{opacity:0;transform:translateY(-3px)}}}
`;

export const Look = (): ReactNode => <style>{CSS}</style>;
