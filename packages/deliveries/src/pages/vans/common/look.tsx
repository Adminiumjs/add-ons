/**
 * HOW THE VANS AND THE SET-UP LOOK. An add-on ships no stylesheet, and the
 * dashboard's own classes are only those it uses itself, so what these pages
 * need stands here, in the dashboard's colours. Every name begins with `dvv-`.
 */
import type { ReactNode } from 'react';

const TONES = ['pos', 'warn', 'danger', 'info'].map((tone) => `.dvv-chip.${tone}{color:var(--${tone});background:var(--${tone}-soft)}.dvv-note.${tone}{background:var(--${tone}-soft)}.dvv-note.${tone}>svg,.dvv-in-${tone}{color:var(--${tone})}`).join('');

const CSS = `
.dvv{position:relative;font-size:13px;line-height:1.5;color:var(--fg);display:flex;flex-direction:column;gap:16px;min-width:0}
.dvv *{box-sizing:border-box}.dvv svg{flex-shrink:0}
:where(.dvv) :is(h2,h3,p,ul,ol,dl,dd,fieldset,legend){margin:0;padding:0;border:0;list-style:none;min-width:0}
.dvv-n{font-family:var(--font-mono);font-variant-numeric:tabular-nums;font-size:.96em;white-space:nowrap;font-variant-ligatures:none}
.dvv-row{display:flex;align-items:center;gap:10px}.dvv-wrap{flex-wrap:wrap}.dvv-col{display:flex;flex-direction:column;gap:12px;min-width:0}
.dvv-grow{flex:1;min-width:0}.dvv-mut{color:var(--fg-muted)}.dvv-sub{color:var(--fg-subtle)}.dvv-small{font-size:12.5px}
.dvv-any{overflow-wrap:anywhere}.dvv-cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dvv-nw{white-space:nowrap}
.dvv-hide{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.dvv-card{background:var(--surface);border:1px solid var(--border-strong);border-radius:14px;box-shadow:var(--shadow);min-width:0}
.dvv-card.warn{border:2px solid var(--warn)}.dvv-card.danger{border:2px solid var(--danger)}
.dvv h2{font-size:20px;font-weight:800;letter-spacing:-.02em;line-height:1.3}.dvv h3{font-size:15px;font-weight:700;letter-spacing:-.01em;line-height:1.4}
.dvv a,.dvv-link{color:var(--accent);font:inherit;font-weight:600;text-decoration:underline;text-underline-offset:3px;border:0;background:none;padding:0;cursor:pointer;text-align:start}
.dvv a:not(.dvv-btn)>svg,.dvv-link>svg{display:inline;vertical-align:-2px;margin-inline-end:4px}
.dvv :focus-visible,.dvv-pop :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.dvv-chip{display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding-block:2px;padding-inline:7px 9px;font-size:12px;font-weight:700;line-height:18px;white-space:nowrap;color:var(--fg-muted);background:var(--surface-3)}
.dvv-chip.accent{color:var(--accent);background:var(--accent-soft)}
${TONES}
.dvv-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 14px;border-radius:10px;border:1px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font-family:inherit;font-weight:600;font-size:13px;line-height:1.2;white-space:nowrap;cursor:pointer;text-decoration:none}
.dvv-btn:hover:not(:disabled):not([aria-disabled="true"]){background:var(--surface-3)}
.dvv-btn.p{background:var(--accent);border-color:var(--accent);color:var(--accent-fg);font-weight:700}
.dvv-btn.p:hover:not(:disabled):not([aria-disabled="true"]){background:color-mix(in srgb,var(--accent) 88%,var(--fg))}
.dvv-btn.g{border-color:transparent;background:transparent;color:var(--fg-muted)}
.dvv-btn.i{width:36px;padding:0;flex-shrink:0}.dvv-btn.w{width:100%}.dvv-btn.d{color:var(--danger)}
.dvv-btn:has(:focus-visible){outline:2px solid var(--accent);outline-offset:2px}
.dvv-btn:disabled,.dvv-btn[aria-disabled="true"]{background:var(--surface-3);border-color:var(--border-strong);color:var(--fg-subtle);cursor:default}
.dvv-btn.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
.dvv-sel{position:relative;display:flex;align-items:center;min-width:0}
.dvv-sel>svg{position:absolute;pointer-events:none;inset-inline-start:12px}.dvv-sel>svg:last-child{inset-inline-start:auto;inset-inline-end:11px}
.dvv-sel select{appearance:none;width:100%;min-height:36px;border-radius:10px;border:1px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font:600 13px/1.3 inherit;font-family:inherit;padding-block:0;padding-inline:36px 32px;text-overflow:ellipsis;cursor:pointer}
.dvv-sel.bare select{padding-inline-start:12px}.dvv-sel select:disabled{background:var(--surface-3);color:var(--fg-muted);cursor:default;opacity:1}
.dvv-field{display:flex;flex-direction:column;gap:5px;min-width:0}.dvv-field>span:first-child{font-weight:600}
.dvv-in{min-height:36px;width:100%;border-radius:10px;border:1px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font:500 13px/1.4 inherit;font-family:inherit;padding:0 12px}
textarea.dvv-in{padding:8px 12px;min-height:64px;resize:vertical}
.dvv-in::placeholder{color:var(--fg-subtle);opacity:1}.dvv-in.bad{border-color:var(--danger)}
.dvv-box{appearance:none;margin:0;width:18px;height:18px;border-radius:5px;border:1.5px solid var(--fg-subtle);background:var(--surface);flex-shrink:0;cursor:pointer;display:grid;place-content:center}
.dvv-box:checked{background:var(--accent);border-color:var(--accent)}
.dvv-box:checked::after{content:"";width:9px;height:5px;border:solid var(--accent-fg);border-width:0 0 2px 2px;transform:rotate(-45deg) translate(1px,-1px)}
.dvv-note{display:flex;gap:9px;padding:9px 13px;border-radius:10px;align-items:flex-start}.dvv-note>svg{margin-top:2px;flex-shrink:0}
.dvv-note.refused{background:var(--danger-soft);border:1.5px solid var(--danger)}.dvv-note.refused>svg{color:var(--danger)}
.dvv-yes{display:flex;align-items:center;gap:10px;padding:9px 16px;flex-wrap:wrap}.dvv-yes>svg{color:var(--pos);flex-shrink:0}
.dvv-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:40px 24px}.dvv-empty>span:first-child{width:44px;height:44px;border-radius:14px;display:grid;place-content:center;background:var(--surface-3);color:var(--fg-muted)}
.dvv-empty>b{font-size:14.5px}.dvv-empty>p{max-width:340px;text-wrap:balance;color:var(--fg-muted)}
.dvv-pop{position:absolute;z-index:30;background:var(--surface);color:var(--fg);border:1px solid var(--border-strong);border-radius:14px;box-shadow:var(--shadow-lg);padding:6px;font-size:13px;line-height:1.5;max-width:calc(100vw - 24px)}
.dvv-pop.talk{padding:16px}
.dvv-pick{display:flex;align-items:center;gap:10px;width:100%;min-height:38px;padding:0 10px;border:0;border-radius:8px;background:none;color:inherit;font:inherit;text-align:start;cursor:pointer}
.dvv-pick:hover,.dvv-pick:focus-visible{background:var(--surface-3)}.dvv-pick:disabled{color:var(--fg-subtle);cursor:default}
.dvv-veil{position:fixed;inset:0;background:var(--scrim);z-index:40}
.dvv-talk{position:fixed;z-index:41;inset:0;margin:auto;width:min(560px,calc(100vw - 24px));height:fit-content;max-height:calc(100dvh - 24px);overflow:auto;background:var(--surface);border-radius:16px;box-shadow:var(--shadow-lg);font-size:13px;line-height:1.5;color:var(--fg)}
.dvv-talk>header{display:flex;align-items:center;gap:10px;padding:16px 20px 8px}.dvv-talk>header h2{font-size:16px;font-weight:800;margin:0;flex:1}
.dvv-talk .body{padding:8px 20px 18px;display:flex;flex-direction:column;gap:14px}.dvv-talk footer{position:sticky;bottom:0;display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;padding:12px 20px;border-top:1px solid var(--border-strong);background:var(--surface)}
.dvv-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px 20px}.dvv-two .all{grid-column:1/-1}
.dvv-sk{display:block;height:15px;border-radius:6px;background:var(--surface-3)}

.dvv-due{display:flex;align-items:center;gap:14px;padding:16px 20px}.dvv-due>svg{flex-shrink:0}.dvv-due b{display:block;font-size:16px;line-height:1.45}
.dvv-due.warn>svg{color:var(--warn)}.dvv-due.danger>svg{color:var(--danger)}
.dvv-table{display:grid;grid-template-columns:minmax(0,1.33fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.42fr) max-content}
.dvv-table>[role=row]{display:grid;grid-template-columns:subgrid;grid-column:1/-1;align-items:start;padding:12px 20px;column-gap:16px;border-top:1px solid var(--border)}
.dvv-table>[role=row]:first-child{border-top:0;background:var(--surface-2);border-radius:14px 14px 0 0;color:var(--fg-muted);font-size:12.5px;padding-block:8px;border-bottom:1px solid var(--border-strong);margin-bottom:-1px}
.dvv-table .cell{min-width:0}.dvv-table .cell>b{display:block;font-weight:700}
.dvv-table .cell>a{font-size:14px}
.dvv-date{display:block;width:calc(100% + 20px);min-height:44px;margin:-3px -10px;padding:3px 10px;border:0;border-radius:10px;background:none;color:inherit;font:inherit;text-align:start;cursor:pointer}
.dvv-date b{display:block;font-weight:700}.dvv-date:hover{background:var(--surface-3)}.dvv-date[aria-expanded="true"]{outline:2px solid var(--accent);outline-offset:0;background:var(--surface)}
.dvv-days{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;justify-items:center}
.dvv-days span{color:var(--fg-subtle);font-size:11.5px;font-weight:600;line-height:22px}
.dvv-days button{width:34px;height:36px;border:0;border-radius:8px;background:none;color:inherit;font:inherit;font-variant-numeric:tabular-nums;cursor:pointer}
.dvv-days button:hover{background:var(--surface-3)}.dvv-days button[aria-pressed="true"]{background:var(--accent);color:var(--accent-fg);font-weight:700}.dvv-days button.now{box-shadow:inset 0 0 0 1.5px var(--fg-subtle)}
.dvv-mid .dvv-table{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.3fr)}
.dvv-vans{display:flex;flex-direction:column}.dvv-vans>li{padding:14px 16px;border-top:1px solid var(--border)}.dvv-vans>li:first-child{border-top:0}.dvv-vans .faults>b{display:block}
.dvv-fault{display:grid;grid-template-columns:230px minmax(0,1fr);gap:20px;padding:20px}.dvv-fault>.none{border:1px dashed var(--fg-subtle);border-radius:10px;height:120px;display:grid;place-content:center;color:var(--fg-muted)}
.dvv-fault img{display:block;width:100%;max-height:260px;object-fit:cover;border-radius:10px;background:var(--surface-3)}
.dvv-narrow .dvv-fault{grid-template-columns:minmax(0,1fr)}.dvv-narrow .dvv-fault>.none{height:72px}
.dvv-either{display:inline-flex;border-radius:10px;border:1px solid var(--fg-subtle);overflow:hidden;width:fit-content;max-width:100%}
.dvv-either label{display:flex;align-items:center;gap:7px;min-height:34px;padding:0 14px;font-weight:600;cursor:pointer;position:relative}
.dvv-either label+label{border-inline-start:1px solid var(--fg-subtle)}
.dvv-either input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}.dvv-either label:has(:focus-visible){outline:2px solid var(--accent);outline-offset:-2px;border-radius:9px}
.dvv-either label.on{background:var(--pos-soft);color:var(--pos)}.dvv-either label.on.no{background:var(--danger-soft);color:var(--danger);box-shadow:inset 0 0 0 1px var(--danger)}

.dvv-setup{display:grid;grid-template-columns:246px minmax(0,776px);gap:20px;align-items:start}
.dvv-steps{position:relative;padding:8px;display:flex;flex-direction:column}
.dvv-steps button{position:relative;display:flex;align-items:center;gap:10px;width:100%;min-height:43px;padding:0 12px;border:0;border-radius:10px;background:none;color:var(--fg);font:inherit;font-weight:600;text-align:start;cursor:pointer}
.dvv-steps button:hover{background:var(--surface-3)}.dvv-steps button[aria-current]{background:var(--accent-soft);color:var(--accent);font-weight:700}
.dvv-steps i{font-style:normal;width:24px;height:24px;border-radius:50%;display:grid;place-content:center;background:var(--surface-3);font-size:12px;font-weight:700;flex-shrink:0}
.dvv-steps [aria-current] i{background:var(--accent);color:var(--accent-fg)}.dvv-steps i.did{background:var(--pos-soft);color:var(--pos)}.dvv-steps i.lacks{background:var(--warn-soft);color:var(--warn)}
.dvv-steps hr{border:0;border-top:1px solid var(--border);margin:6px 8px}
.dvv-mid .dvv-setup,.dvv-narrow .dvv-setup{grid-template-columns:minmax(0,1fr);gap:14px}
.dvv-mid .dvv-steps,.dvv-narrow .dvv-steps{flex-direction:row;overflow-x:auto;gap:4px;scrollbar-width:thin}
.dvv-mid .dvv-steps button,.dvv-narrow .dvv-steps button{width:auto;flex-shrink:0;white-space:nowrap;padding:0 10px}
.dvv-narrow .dvv-steps button:not([aria-current]) .w{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.dvv-narrow .dvv-steps.first{justify-content:space-between}
.dvv-mid .dvv-steps hr,.dvv-narrow .dvv-steps hr{border-top:0;border-inline-start:1px solid var(--border);margin:8px 2px}
.dvv-step{padding:24px 25px 22px;display:flex;flex-direction:column;gap:20px}.dvv-narrow .dvv-step{padding:18px 16px 16px}
.dvv-part{display:flex;flex-direction:column;gap:10px;min-width:0}.dvv-part>p{color:var(--fg-muted);max-width:640px}
.dvv-foot{display:flex;align-items:center;gap:12px;padding-top:16px;border-top:1px solid var(--border-strong);flex-wrap:wrap}
.dvv-cards{display:flex;flex-wrap:wrap;gap:10px}
.dvv-pickcard{position:relative;display:flex;align-items:center;gap:10px;min-height:48px;padding:8px 17px;border:1px solid var(--fg-subtle);border-radius:12px;cursor:pointer;max-width:100%}
.dvv-pickcard.on{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);background:var(--accent-soft)}
.dvv-pickcard>span:last-child{min-width:0}.dvv-pickcard b{display:block;font-weight:600}.dvv-pickcard.on b{font-weight:700}.dvv-pickcard small{font-size:inherit;color:var(--fg-muted)}
.dvv-pickcard:has(:disabled){cursor:default;border-color:var(--border-strong)}
.dvv-pickcard input{appearance:none;margin:0;width:18px;height:18px;border-radius:50%;border:1.5px solid var(--fg-subtle);background:var(--surface);flex-shrink:0;cursor:inherit}
.dvv-pickcard input:checked{border:5.5px solid var(--accent)}
.dvv-list{border:1px solid var(--border-strong);border-radius:11px;overflow:hidden}.dvv-list>li{display:flex;align-items:center;gap:12px;min-height:40px;padding:6px 14px;border-top:1px solid var(--border)}.dvv-list>li:first-child{border-top:0}
.dvv-list>li>svg{flex-shrink:0}.dvv-list>li>.dvv-grow>b{font-weight:600}.dvv-list>li.off{color:var(--fg-muted);background:var(--surface-2)}
.dvv-switch{appearance:none;margin:0;position:relative;width:42px;height:24px;border-radius:999px;background:var(--fg-subtle);flex-shrink:0;cursor:pointer;transition:background .15s}
.dvv-switch::after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:18px;height:18px;border-radius:50%;background:var(--surface);transition:inset-inline-start .15s}
.dvv-switch:checked{background:var(--accent)}.dvv-switch:checked::after{inset-inline-start:21px;background:var(--accent-fg)}
.dvv-switch:disabled{opacity:.55;cursor:default}
.dvv-line{display:flex;align-items:center;gap:16px;min-height:52px}.dvv-line>span:first-child{flex:1;min-width:0}.dvv-line b{display:block;font-weight:600}
.dvv-missing{padding:14px 18px;display:flex;flex-direction:column;gap:8px}.dvv-missing li{display:flex;gap:10px;align-items:center;flex-wrap:wrap;min-height:32px}.dvv-missing li>svg{color:var(--warn);flex-shrink:0}
.dvv-week{display:flex;flex-wrap:wrap;gap:6px}.dvv-week label{position:relative;display:grid;place-content:center;min-width:48px;height:38px;padding:0 8px;border:1px solid var(--fg-subtle);border-radius:10px;font-weight:600;cursor:pointer}
.dvv-week input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}.dvv-week label.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}.dvv-week label:has(:focus-visible){outline:2px solid var(--accent);outline-offset:2px}

.dvv-drop{border:1.5px dashed var(--fg-subtle);border-radius:14px;padding:34px 20px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}
.dvv-drop.over{border-color:var(--accent);background:var(--accent-soft)}
.dvv-sheet{overflow:auto;border:1px solid var(--border-strong);border-radius:11px;max-height:320px}
.dvv-sheet table{border-collapse:collapse;min-width:100%;font-size:12.5px}.dvv-sheet th,.dvv-sheet td{padding:6px 10px;border-bottom:1px solid var(--border);text-align:start;vertical-align:top;max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dvv-sheet thead th{position:sticky;top:0;background:var(--surface-2);z-index:1;font-weight:600}.dvv-sheet .dvv-sel select{min-height:32px;min-width:128px;font-size:12.5px;padding-inline:9px 26px}
.dvv-sheet th.no,.dvv-sheet td.no{color:var(--fg-subtle);text-align:end;font-family:var(--font-mono)}.dvv-sheet .off{color:var(--fg-subtle)}
.dvv-tabs{display:flex;gap:8px;flex-wrap:wrap}
.dvv-found{border:1px solid var(--border-strong);border-radius:11px;max-height:430px;overflow:auto}.dvv-found>li{display:grid;grid-template-columns:64px minmax(0,1fr) minmax(0,1.1fr);gap:12px;padding:9px 14px;border-top:1px solid var(--border)}.dvv-found>li:first-child{border-top:0}
.dvv-narrow .dvv-found>li{grid-template-columns:52px minmax(0,1fr)}.dvv-narrow .dvv-found>li>:last-child{grid-column:2}
.dvv-bar{height:8px;border-radius:99px;background:var(--surface-3);overflow:hidden}.dvv-bar>span{display:block;height:100%;background:var(--accent);transition:width .2s}
.dvv-narrow .dvv-list>li{flex-wrap:wrap}.dvv-narrow .dvv-list>li{gap:4px 9px}.dvv-narrow .dvv-list>li>.dvv-grow{min-width:92px}.dvv-narrow .dvv-list>li>.dvv-btn.g{padding:0 4px;color:var(--accent)}
.dvv-narrow .dvv-two{grid-template-columns:minmax(0,1fr)}
.dvv-was{align-items:flex-start}.dvv-narrow .dvv-was{display:grid;grid-template-columns:17px minmax(0,1fr);gap:4px 10px}.dvv-narrow .dvv-was>.dvv-btn{grid-column:2;justify-self:start;padding:0;color:var(--accent)}
.dvv-narrow .dvv-note{flex-wrap:wrap}.dvv-narrow .dvv-note>.dvv-grow{flex-basis:170px}.dvv-narrow .dvv-note>.dvv-btn:not(.i){margin-inline-start:26px}
.dvv-touch .dvv-btn,.dvv-touch .dvv-sel select,.dvv-touch .dvv-in{min-height:44px}.dvv-touch .dvv-btn.i{width:44px}.dvv-touch .dvv-either label{min-height:42px}.dvv-touch .dvv-week label{height:44px}.dvv-touch .dvv-days button{width:40px;height:42px}
@media (pointer:coarse){.dvv-in,.dvv-sel select{font-size:16px!important}}
[dir="rtl"] .dvv-flip{transform:scaleX(-1)}
`;

export function Look(): ReactNode {
  return <style>{CSS}</style>;
}
