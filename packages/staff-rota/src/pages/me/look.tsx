/**
 * HOW THE PHONE LOOKS. An add-on ships no stylesheet, so what these screens
 * need stands here, in the dashboard's colours. Sizes are in `rem`: somebody
 * who set large letters gets large letters. Every name begins with `srm-`.
 */
import type { ReactNode } from 'react';

const CSS = `
.srm{--pad:16px;position:relative;width:100%;max-width:560px;margin:0 auto;display:flex;flex-direction:column;font-size:1.0625rem;line-height:1.4;color:var(--fg);overflow-wrap:anywhere}
.srm *{box-sizing:border-box}
.srm h2{font-size:1.1875rem;font-weight:800;letter-spacing:-.01em;margin:0}
.srm p{margin:0}
.srm ul,.srm ol{list-style:none;margin:0;padding:0}
.srm-body{flex:1 0 auto;display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-content:start;padding-bottom:18px}
.srm-n{font-family:var(--font-mono);font-variant-ligatures:none;white-space:nowrap}
.srm-mut{color:var(--fg-muted)}
.srm-small{font-size:1rem}
.srm-b{font-weight:700}
.srm-big{font-size:min(2.25rem,12.4vw);font-weight:800;letter-spacing:-.02em;line-height:1.1}
.srm-big .srm-n{letter-spacing:-.05em}
.srm-mid{font-size:min(1.875rem,10.9vw);font-weight:800;letter-spacing:-.02em;line-height:1.15}
.srm-next{font-size:min(1.5rem,9vw);font-weight:800;letter-spacing:-.02em;line-height:1.2}
.srm-what{font-size:1.1875rem;font-weight:700;margin-top:6px}
.srm-card{background:var(--surface);border:1px solid var(--border-strong);border-radius:14px;padding:18px 16px;min-width:0}
.srm-card.quiet{background:var(--surface-2);padding:13px 14px}
.srm-card.ask{border:2px solid var(--accent);padding:16px}
.srm-card.list{padding:0;overflow:hidden}
.srm-row{display:flex;align-items:center;gap:10px;min-width:0}
.srm-row.top{align-items:flex-start}
.srm-grow{flex:1 1 0;min-width:0}
.srm-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.srm-tight{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.srm svg{flex-shrink:0}
.srm-btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:56px;padding:10px 18px;border-radius:14px;border:1.5px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font:inherit;font-size:1.125rem;font-weight:700;line-height:1.25;cursor:pointer;text-align:center;min-width:0;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.srm-btn:hover{background:var(--surface-2)}
.srm-btn.wide{width:100%}
.srm-btn.main{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.srm-btn.main:hover{filter:brightness(1.06)}
.srm-btn.huge{min-height:72px;font-size:1.3125rem;font-weight:800}
.srm-btn.quiet{border-color:transparent;background:none;text-decoration:underline;text-underline-offset:4px}
.srm-btn small{display:block;font-size:1rem;font-weight:600}
.srm-btn[aria-disabled=true]{background:var(--surface-3);border-color:var(--border-strong);color:var(--fg-muted);cursor:default;filter:none}
.srm-btn[aria-pressed=true],.srm-btn[aria-checked=true]{border:2px solid var(--accent);color:var(--accent);background:var(--accent-soft)}
.srm-icon{display:inline-flex;align-items:center;justify-content:center;width:52px;height:52px;flex-shrink:0;border:0;background:none;border-radius:14px;color:var(--fg);cursor:pointer}
.srm-icon:hover{background:var(--surface-3)}
.srm-bare{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;border:0;background:none;padding:0;color:inherit;font:inherit;text-align:start;cursor:pointer}
.srm :is(button,a,input,[tabindex]):focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.srm-week{font-size:1rem}
.srm-week li{display:grid;grid-template-columns:minmax(3.9rem,auto) minmax(0,1fr);gap:10px;align-items:center;min-height:34px;padding:4px 10px;margin-inline:-10px;border-radius:10px}
.srm-week li[aria-current]{background:var(--accent-soft);color:var(--accent);font-weight:700}
.srm-lines>li{border-top:1px solid var(--border-strong)}
.srm-lines>li:first-child{border-top:0}
.srm-lines>li[aria-current]{background:var(--accent-soft)}
.srm-line{display:flex;align-items:flex-start;gap:10px;width:100%;min-height:52px;padding:10px 14px;text-align:start}
[dir=rtl] .srm :is(.lucide-arrow-left,.lucide-arrow-right,.lucide-chevron-left,.lucide-chevron-right,.lucide-log-in,.lucide-log-out){transform:scaleX(-1)}
.srm-line .day{width:5.2rem;white-space:nowrap;flex-shrink:0;font-weight:700;line-height:1.3}
.srm-link{min-height:56px;padding:6px 14px;gap:12px}
.srm-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;font-size:1rem;font-weight:700;background:var(--surface-3);color:var(--fg-muted);white-space:nowrap}
.srm-chip.info{background:var(--info-soft);color:var(--info)}.srm-chip.pos{background:var(--pos-soft);color:var(--pos)}.srm-chip.warn{background:var(--warn-soft);color:var(--warn)}
.srm-note{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:12px;background:var(--info-soft);min-width:0}
.srm-note>svg{margin-top:2px;color:var(--info)}
.srm-note.warn{background:var(--warn-soft)}.srm-note.warn>svg{color:var(--warn)}
.srm-note.pos{background:var(--pos-soft)}.srm-note.pos>svg{color:var(--pos)}
.srm-note.danger{background:var(--danger-soft)}.srm-note.danger>svg{color:var(--danger)}
.srm-strip{display:flex;align-items:center;gap:9px;margin-bottom:14px;padding:10px 14px;border-radius:12px;background:var(--warn-soft);font-size:1rem}
.srm-strip svg{color:var(--warn)}
.srm-foot{position:sticky;bottom:0;z-index:3;margin-inline:calc(-1*var(--srm-side,16px));margin-bottom:calc(-1*var(--srm-down,16px));padding:12px var(--srm-side,16px) calc(14px + env(safe-area-inset-bottom,0px));background:var(--surface);border-top:1px solid var(--border-strong)}
.srm-pick{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:8px 14px;border-radius:14px;border:1.5px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font:inherit;text-align:start;cursor:pointer}
.srm-pick[aria-checked=true]{border:2px solid var(--accent);background:var(--accent-soft)}
.srm-pick[aria-checked=true]>svg:last-child{color:var(--accent)}
.srm-pick[aria-disabled=true]{border-color:var(--border-strong);color:var(--fg-muted);cursor:default}
.srm-face{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;flex-shrink:0;border-radius:50%;background:var(--surface-3);color:var(--fg);font-size:.8125rem;font-weight:800;line-height:1}
.srm-tabs{display:flex;background:var(--surface);border:1px solid var(--border-strong);border-radius:14px;overflow:hidden}
.srm-card .srm-tabs{border-width:0 0 1px;border-radius:0}
.srm-tabs button{flex:1 1 0;min-width:0;min-height:52px;padding:8px 10px;border:0;border-bottom:3px solid transparent;background:none;color:var(--fg-muted);font:inherit;font-weight:700;cursor:pointer}
.srm-tabs button[aria-selected=true]{color:var(--accent);border-bottom-color:var(--accent)}
.srm-no{display:inline-flex;align-items:center;justify-content:center;min-width:30px;height:30px;border-radius:50%;background:var(--surface-3);font-size:1rem;font-weight:800}
.srm-field{display:grid;gap:6px;font-weight:700;min-width:0}
.srm-field input{width:100%;min-width:0;min-height:56px;padding:8px 14px;border:1.5px solid var(--fg-subtle);border-radius:14px;background:var(--surface);color:var(--fg);font:inherit;font-size:1.125rem;font-weight:500}
.srm-field input[aria-invalid=true]{border:2px solid var(--danger)}
.srm-field .bad{color:var(--danger);font-weight:700}
.srm-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(9rem,100%),1fr));gap:12px}
.srm-lines>[aria-current] .day{color:var(--accent)}
.srm-days{display:grid;grid-template-columns:repeat(auto-fit,minmax(max(3.9rem,20%),1fr));gap:12px}
[dir=rtl] .srm-days{grid-template-columns:repeat(3,1fr)}
.srm-days .srm-btn{min-height:52px;padding:6px;white-space:nowrap}
.srm-end{display:grid;gap:10px;justify-items:center;text-align:center;padding:56px 10px}
.srm-end>svg{color:var(--fg-muted)}.srm-end>svg.pos,.srm-pos{color:var(--pos)}.srm-end>svg.warn,.srm-warn{color:var(--warn)}
.srm-over{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:color-mix(in srgb,#000 48%,transparent)}
.srm-sheet{width:100%;max-width:560px;max-height:90dvh;overflow:auto;background:var(--surface);border-radius:22px 22px 0 0;padding:22px 16px calc(28px + env(safe-area-inset-bottom,0px));display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.srm-steps li{display:flex;align-items:center;gap:12px;min-height:44px}
.srm-dot{width:26px;height:26px;flex-shrink:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;border:2px dashed var(--fg-subtle)}
.srm-dot.done{border:0;background:var(--accent);color:var(--accent-fg)}
.srm-struck{text-decoration:line-through}
@media (min-width:700px){.srm-over{align-items:center}.srm-sheet{border-radius:22px}.srm-foot{margin-inline:0;border:1px solid var(--border-strong);border-bottom:0;border-radius:14px 14px 0 0;padding-inline:16px}}
.srm-paper{display:none}
@media print{
@page{size:A4;margin:14mm}
body.srm-printing>*:not(.srm-paper){display:none!important}
body.srm-printing{background:#fff!important}
body.srm-printing>.srm-paper{display:block;color:#000;background:#fff;font:15px var(--font-sans),sans-serif}
.srm-paper h1{font-size:22px;font-weight:800;margin:0 0 2px}
.srm-paper p{margin:0 0 14px;color:#333}
.srm-paper table{width:100%;border-collapse:collapse}
.srm-paper th,.srm-paper td{border:1px solid #333;padding:8px 10px;text-align:start;vertical-align:top;font-weight:400}
.srm-paper th{width:26%;font-weight:700}
}
@media (prefers-reduced-motion:no-preference){.srm-btn{transition:background .12s,filter .12s}}
`;

export const Look = (): ReactNode => <style>{CSS}</style>;
