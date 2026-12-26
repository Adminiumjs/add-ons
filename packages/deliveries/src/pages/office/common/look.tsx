/**
 * HOW THE OFFICE LOOKS. An add-on ships no stylesheet, and the dashboard's own
 * classes are only those it uses itself, so what a day of rounds needs stands
 * here, in the dashboard's colours. Every name begins with `dvo-`.
 */
import type { ReactNode } from 'react';

const TONES = ['pos', 'warn', 'danger', 'info'].map((tone) => `.dvo-chip.${tone}{color:var(--${tone});background:var(--${tone}-soft)}.dvo-note.${tone}{background:var(--${tone}-soft)}.dvo-note.${tone}>svg,.dvo-in-${tone}{color:var(--${tone})}`).join('');

const CSS = `
.dvo{position:relative;font-size:13px;line-height:1.5;color:var(--fg);display:flex;flex-direction:column;gap:16px;min-width:0}
.dvo *{box-sizing:border-box}
.dvo h2,.dvo h3,.dvo p,.dvo ul,.dvo ol,.dvo dl,.dvo dd,.dvo fieldset{margin:0;padding:0;border:0;list-style:none}
.dvo-n{font-family:var(--font-mono);font-variant-numeric:tabular-nums;font-size:.96em;white-space:nowrap;font-variant-ligatures:none}
.dvo-row{display:flex;align-items:center;gap:10px}.dvo-wrap{flex-wrap:wrap}.dvo-col{display:flex;flex-direction:column;gap:12px;min-width:0}
.dvo-grow{flex:1;min-width:0}.dvo-mut{color:var(--fg-muted)}.dvo-sub{color:var(--fg-subtle)}.dvo-small{font-size:12.5px}
.dvo-cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dvo-any{overflow-wrap:anywhere}.dvo-end{text-align:end}.dvo-nw{white-space:nowrap}
/* A window over midnight names both its days: longer than a phone is wide. */
.dvo-wraps .dvo-n{white-space:normal}
.dvo-hide{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.dvo-card{background:var(--surface);border:1px solid var(--border-strong);border-radius:14px;box-shadow:var(--shadow);min-width:0}
.dvo-card.strong{border:2px solid var(--accent)}.dvo-card.warn{border:2px solid var(--warn)}
.dvo-card.over{outline:2px dashed var(--accent);outline-offset:3px}
.dvo-card>:is(ol,ul):last-child>li:last-child,.dvo-card>.dvo-foot:last-child{border-end-start-radius:13px;border-end-end-radius:13px}
.dvo-h{font-size:14.5px;font-weight:700;line-height:1.4}.dvo-big{font-size:20px;font-weight:800;letter-spacing:-.02em;line-height:1.3}
.dvo a,.dvo-link{color:var(--accent);font:inherit;font-weight:600;text-decoration:underline;text-underline-offset:3px;border:0;background:none;padding:0;cursor:pointer;text-align:start}
.dvo a.dvo-plain,.dvo-plain{color:var(--fg);text-decoration:none}.dvo a.dvo-plain:hover,.dvo-plain:hover{text-decoration:underline}
.dvo :focus-visible,.dvo-pop :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.dvo-chip{display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding-block:2px;padding-inline:7px 9px;font-size:12px;font-weight:700;line-height:18px;white-space:nowrap;color:var(--fg-muted);background:var(--surface-3)}
.dvo-chip.accent{color:var(--accent);background:var(--accent-soft)}
${TONES}
.dvo-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 14px;border-radius:10px;border:1px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font-family:inherit;font-weight:600;font-size:13px;line-height:1.2;white-space:nowrap;cursor:pointer}
.dvo-btn:hover:not(:disabled):not([aria-disabled="true"]){background:var(--surface-3)}
.dvo-btn.p{background:var(--accent);border-color:var(--accent);color:var(--accent-fg);font-weight:700}
.dvo-btn.p:hover:not(:disabled):not([aria-disabled="true"]){background:color-mix(in srgb,var(--accent) 88%,var(--fg))}
.dvo-btn.g{border-color:transparent;background:transparent;color:var(--fg-muted)}
.dvo-btn.i{width:36px;padding:0;flex-shrink:0}.dvo-btn.w{width:100%}.dvo-btn.d{color:var(--danger)}
.dvo-btn:disabled,.dvo-btn[aria-disabled="true"]{background:var(--surface-3);border-color:var(--border-strong);color:var(--fg-subtle);cursor:default}
.dvo-btn.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
.dvo-row>.dvo-sel{max-width:250px}
.dvo-sel{position:relative;display:flex;align-items:center;min-width:0}
.dvo-sel>svg{position:absolute;pointer-events:none;inset-inline-start:12px}.dvo-sel>svg:last-child{inset-inline-start:auto;inset-inline-end:11px}
.dvo-sel select{appearance:none;width:100%;min-height:36px;border-radius:10px;border:1px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font:600 13px/1.3 inherit;font-family:inherit;padding-block:0;padding-inline:36px 32px;text-overflow:ellipsis;cursor:pointer}
.dvo-sel.bare select{padding-inline-start:12px}.dvo-sel select:disabled{background:var(--surface-3);color:var(--fg-muted);cursor:default;opacity:1}
.dvo-sel.warn select{border-color:var(--warn);color:var(--warn)}.dvo-sel.warn{color:var(--warn)}
.dvo-field{display:flex;flex-direction:column;gap:5px;min-width:0}.dvo-field>span:first-child{font-weight:600}
.dvo-in{min-height:36px;width:100%;border-radius:10px;border:1px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font:500 13px/1.4 inherit;font-family:inherit;padding:0 12px}
textarea.dvo-in{padding:8px 12px;min-height:64px;resize:vertical}
.dvo-in::placeholder{color:var(--fg-subtle);opacity:1}.dvo-in.bad{border-color:var(--danger)}
.dvo-search{position:relative}.dvo-search>svg{position:absolute;top:0;bottom:0;margin-block:auto;inset-inline-start:12px;color:var(--fg-subtle);pointer-events:none}.dvo-search input{padding-inline-start:36px}
.dvo-box{appearance:none;margin:0;width:18px;height:18px;border-radius:5px;border:1.5px solid var(--fg-subtle);background:var(--surface);flex-shrink:0;cursor:pointer;display:grid;place-content:center}
.dvo-box:checked,.dvo-box:indeterminate{background:var(--accent);border-color:var(--accent)}
.dvo-box:checked::after{content:"";width:9px;height:5px;border:solid var(--accent-fg);border-width:0 0 2px 2px;transform:rotate(-45deg) translate(1px,-1px)}
.dvo-box:indeterminate::after{content:"";width:9px;height:2px;background:var(--accent-fg)}
.dvo-note{display:flex;gap:9px;padding:9px 13px;border-radius:10px;align-items:flex-start}.dvo-note>svg{margin-top:2px;flex-shrink:0}
.dvo-note.refused{background:var(--danger-soft);border:1.5px solid var(--danger)}.dvo-note.refused>svg{color:var(--danger)}
.dvo-yes{display:flex;align-items:center;gap:10px;padding:9px 16px;flex-wrap:wrap}.dvo-yes>svg{color:var(--pos);flex-shrink:0}
.dvo-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:40px 24px}.dvo-empty>span:first-child{width:44px;height:44px;border-radius:14px;display:grid;place-content:center;background:var(--surface-3);color:var(--fg-muted)}
.dvo-empty>b{font-size:14.5px}.dvo-empty>p{max-width:320px;text-wrap:balance;color:var(--fg-muted)}
.dvo-pop{position:absolute;z-index:30;background:var(--surface);color:var(--fg);border:1px solid var(--border-strong);border-radius:14px;box-shadow:var(--shadow-lg);padding:6px;font-size:13px;line-height:1.5;max-width:calc(100vw - 24px);max-height:min(70vh,560px);overflow:auto}
.dvo-pop.talk{padding:16px}
.dvo-pick{display:flex;align-items:center;gap:10px;width:100%;min-height:38px;padding:0 10px;border:0;border-radius:8px;background:none;color:inherit;font:inherit;text-align:start;cursor:pointer}
.dvo-pick:hover,.dvo-pick:focus-visible{background:var(--surface-3)}.dvo-pick:disabled{color:var(--fg-subtle);cursor:default}
.dvo-veil{position:fixed;inset:0;background:var(--scrim);z-index:40}
.dvo-side{position:fixed;z-index:41;inset-block:0;inset-inline-start:0;width:min(560px,100vw);background:var(--surface);box-shadow:var(--shadow-lg);overflow:auto;display:flex;flex-direction:column}
.dvo-talk{position:fixed;z-index:41;inset:0;margin:auto;width:min(620px,calc(100vw - 24px));height:fit-content;max-height:calc(100dvh - 24px);overflow:auto;background:var(--surface);border-radius:16px;box-shadow:var(--shadow-lg);font-size:13px;line-height:1.5;color:var(--fg)}
.dvo-talk>header{display:flex;align-items:center;gap:10px;padding:16px 20px 8px}.dvo-talk>header h2{font-size:16px;font-weight:800;margin:0;flex:1}
.dvo-talk .body{padding:8px 20px 18px;display:flex;flex-direction:column;gap:14px}.dvo-talk footer{position:sticky;bottom:0;display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;padding:12px 20px;border-top:1px solid var(--border-strong);background:var(--surface)}
.dvo-two{display:grid;grid-template-columns:1fr 1fr;gap:12px 16px}.dvo-two .all{grid-column:1/-1}
.dvo-sk{display:block;height:15px;border-radius:6px;background:var(--surface-3)}

.dvo-strip{padding:8px 18px;display:flex;align-items:center;gap:4px 34px;flex-wrap:wrap}.dvo-strip>b{font-size:14px;line-height:36px}
.dvo-strip a{display:flex;align-items:center;gap:0 10px;min-height:36px;flex-wrap:wrap;font-weight:400}
.dvo-dayrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.dvo-dayrow h2{font-size:20px;font-weight:800;letter-spacing:-.02em;min-width:108px;text-align:center}
.dvo-board{display:grid;grid-template-columns:minmax(0,572fr) minmax(0,612fr);gap:20px;align-items:start}
.dvo-rounds{display:grid;grid-template-columns:repeat(auto-fill,minmax(272px,1fr));gap:20px;align-items:start;min-width:0}
.dvo-sticky{position:sticky;top:calc(var(--dvo-bar,0px) + 12px)}
.dvo-list{overflow:hidden;display:flex;flex-direction:column}
.dvo-list.tall{overflow:clip;max-height:calc(100dvh - var(--dvo-bar,0px) - 24px)}.dvo-list.tall>.scroll{overflow:auto;min-height:120px}
.dvo-list.tall>.dvo-foot{position:sticky;bottom:0;z-index:2}
.dvo-group{display:flex;align-items:center;gap:10px;padding:6px 16px;background:var(--surface-2);border-top:1px solid var(--border-strong);font-size:12px;position:sticky;top:0;z-index:1}
.dvo-lines{display:grid;grid-template-columns:34px minmax(0,1fr) minmax(0,1fr) max-content max-content;column-gap:10px}.dvo-bare .dvo-lines{grid-template-columns:34px minmax(0,1fr) minmax(0,1fr) max-content}.dvo-compact .dvo-lines{display:block}
.dvo-lines>div,.dvo-lines ul,.dvo-lines li,.dvo-lines .dvo-group,.dvo-line{display:grid;grid-template-columns:subgrid;grid-column:1/-1;min-width:0}.dvo-lines .dvo-group>b{grid-column:span 2}
.dvo-compact .dvo-lines>div,.dvo-compact ul,.dvo-compact li{display:block}.dvo-compact .dvo-lines .dvo-group{display:flex}
.dvo-line{gap:10px;align-items:center;min-height:40px;padding:4px 16px;border-top:1px solid var(--border);cursor:pointer}
.dvo-line.on{background:var(--accent-soft)}.dvo-line:hover:not(.on){background:var(--surface-2)}
.dvo-compact .dvo-line{grid-template-columns:18px minmax(0,1fr) auto;min-height:52px}
.dvo-foot{display:flex;align-items:center;gap:10px;padding:11px 16px;border-top:1px solid var(--border-strong);background:var(--surface);flex-wrap:wrap}
.dvo-split{display:inline-flex}.dvo-split>.dvo-btn:first-child{border-start-end-radius:0;border-end-end-radius:0}.dvo-split>.dvo-btn:last-child{border-start-start-radius:0;border-end-start-radius:0;border-inline-start-color:var(--accent-fg)}
.dvo-head{display:flex;flex-direction:column;gap:9px;padding:14px 14px 13px}
.dvo-legend{display:flex;justify-content:space-between;gap:10px;background:var(--surface-2);border-top:1px solid var(--border-strong);padding:6px 14px;font-size:12px;color:var(--fg-muted)}
.dvo-stop{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:8px;padding:6px 14px;min-height:49px;align-items:center;border-top:1px solid var(--border)}
.dvo-stop.fresh{background:var(--accent-soft)}.dvo-stop.gone{color:var(--fg-muted)}
.dvo-stop span{min-width:0}.dvo-stop .dvo-chip{justify-self:end}.dvo-about{display:flex;align-items:center;justify-content:flex-end;gap:5px;font-size:12.5px}.dvo-about.out{color:var(--warn);font-weight:700}
.dvo-new{border:1.5px dashed var(--fg-subtle);border-radius:14px;min-height:150px;padding:24px 18px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;background:none;color:inherit;font:inherit;cursor:pointer}
.dvo-new.over{border-color:var(--accent);background:var(--accent-soft)}

.dvo-round{display:grid;grid-template-columns:minmax(0,500px) minmax(0,1fr);gap:20px;align-items:start}.dvo-round.live{grid-template-columns:minmax(0,560px) minmax(0,1fr)}
.dvo-place{display:grid;grid-template-columns:20px 26px minmax(0,1fr) auto minmax(66px,auto);gap:10px;padding:6px 16px;min-height:48px;align-items:center;border-top:1px solid var(--border);background:var(--surface);position:relative}
.dvo-place.goods{grid-template-columns:20px 26px minmax(0,1fr) minmax(0,1fr) auto minmax(66px,auto)}
.dvo-place.done{background:var(--surface-2)}.dvo-place.held{background:var(--accent-soft);outline:2px solid var(--accent);outline-offset:-2px;z-index:2}
.dvo-grip{display:grid;place-content:center;width:28px;height:36px;margin-inline-start:-6px;border:0;border-radius:8px;background:none;color:var(--fg-subtle);cursor:grab;touch-action:none}
.dvo-grip[aria-pressed="true"]{color:var(--accent)}.dvo-grip:active{cursor:grabbing}
.dvo-narrow .dvo-place{grid-template-columns:20px 22px minmax(0,1fr) auto}
.dvo-narrow .dvo-place>.dvo-row:has(>.dvo-chip){grid-column:3/-1;justify-content:space-between!important}
.dvo-pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}.dvo-narrow .dvo-pair{grid-template-columns:1fr}
.dvo-seq{display:flex;flex-wrap:wrap;gap:4px}.dvo-seq span{min-width:21px;text-align:center;border-radius:6px;padding:1px 3px;font-weight:700;background:var(--surface-3)}.dvo-seq span.moved{background:var(--accent);color:var(--accent-fg)}
.dvo-map{display:block;width:100%;background:var(--surface-3)}

.dvo-stopgrid{display:grid;grid-template-columns:minmax(0,420px) minmax(0,1fr);gap:20px;align-items:start}.dvo-stopgrid.mid{grid-template-columns:minmax(0,300px) minmax(0,1fr)}
.dvo-facts{margin-top:4px!important}.dvo-facts>div{display:grid;grid-template-columns:112px minmax(0,1fr);gap:12px;padding:8px 0;border-top:1px solid var(--border)}.dvo-facts dt{color:var(--fg-muted)}
.dvo-event{display:grid;grid-template-columns:76px 24px minmax(0,1fr);gap:10px;padding:11px 0;border-top:1px solid var(--border);align-items:start}
.dvo-narrow .dvo-event{grid-template-columns:70px 20px minmax(0,1fr);gap:8px}
.dvo-event s{color:var(--fg-muted)}
.dvo-left{display:grid;grid-template-columns:18px minmax(0,1.1fr) minmax(0,1.2fr) minmax(0,262px);gap:14px;padding:10px 18px;align-items:center;min-height:54px;border-top:1px solid var(--border)}
.dvo-left.no{grid-template-columns:minmax(0,1.1fr) minmax(0,1.2fr) minmax(0,262px)}
.dvo-left>:last-child{display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap}
.dvo-narrow .dvo-left,.dvo-narrow .dvo-left.no{grid-template-columns:minmax(0,1fr)}.dvo-narrow .dvo-left:not(.no){grid-template-columns:18px minmax(0,1fr)}.dvo-narrow .dvo-left:not(.no)>:nth-child(n+3){grid-column:2}
.dvo-narrow .dvo-left>:last-child{justify-content:flex-start}.dvo-narrow .dvo-left>:last-child:empty{display:none}
.dvo-narrow .dvo-board,.dvo-mid .dvo-board,.dvo-narrow .dvo-round,.dvo-mid .dvo-round,.dvo-narrow .dvo-stopgrid{grid-template-columns:minmax(0,1fr)}
.dvo-narrow .dvo-two{grid-template-columns:1fr}
.dvo-own{text-align:match-parent}
.dvo-narrow .dvo-wrap>.dvo-grow:not(:empty){flex-basis:200px}.dvo-narrow .dvo-btn:not(.i){white-space:normal;max-width:100%;padding-block:5px}
.dvo-narrow .dvo-row>.dvo-sel{max-width:100%}.dvo-narrow .dvo-wrap>.dvo-sel:not(.dvo-search){flex:1 1 220px}
.dvo-narrow .dvo-facts>div{grid-template-columns:92px minmax(0,1fr)}.dvo-narrow .dvo-facts dd>.dvo-link{display:block;margin-inline-start:0!important}
.dvo-narrow .dvo-note{flex-wrap:wrap}.dvo-narrow .dvo-note>.dvo-grow{flex-basis:170px}.dvo-narrow .dvo-note>:is(.dvo-btn:not(.i),.dvo-row,.dvo-wrap){margin-inline-start:26px}
.dvo-touch .dvo-btn,.dvo-touch .dvo-sel select,.dvo-touch .dvo-in,.dvo-touch .dvo-pick{min-height:44px}.dvo-touch .dvo-btn.i{width:44px}.dvo-touch .dvo-line{min-height:48px}.dvo-touch .dvo-grip{height:44px}
@media (pointer:coarse){.dvo-in,.dvo-sel select{font-size:16px!important}}
[dir="rtl"] .dvo-flip{transform:scaleX(-1)}
`;

export function Look(): ReactNode {
  return <style>{CSS}</style>;
}
