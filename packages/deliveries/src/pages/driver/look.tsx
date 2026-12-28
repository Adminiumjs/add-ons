/**
 * HOW THE DRIVER'S PHONE LOOKS. An add-on ships no stylesheet, so what these
 * screens need stands here, in the dashboard's colours. Sizes are in `rem`:
 * somebody who set large letters gets large letters. Every name begins with
 * `drv-`.
 */
import type { ReactNode } from 'react';

const CSS = `
.drv{position:relative;width:100%;max-width:560px;margin:0 auto;display:flex;flex-direction:column;font-size:1.0625rem;line-height:1.4;color:var(--fg);overflow-wrap:anywhere}
.drv *,.drv-over *{box-sizing:border-box}
.drv :is(h2,p,ul,ol,figure),.drv-over :is(h2,p){margin:0;padding:0}
.drv :is(ul,ol){list-style:none}
.drv h2{font-size:1.0625rem;font-weight:700;line-height:1.3}
.drv .drv-big,.drv-over .drv-big{font-size:1.5rem;line-height:1.22;font-weight:800;letter-spacing:-.02em}
.drv .drv-huge{font-size:1.75rem;line-height:1.2;font-weight:800;letter-spacing:-.02em}
.drv .drv-count{font-size:2.5rem;line-height:1.1;font-weight:800;letter-spacing:-.03em}
.drv-who{font-size:1.25rem;font-weight:700;line-height:1.3}
.drv-n{font-family:var(--font-mono);font-variant-ligatures:none;white-space:nowrap}
.drv-mut{color:var(--fg-muted)}.drv-small{font-size:1rem;line-height:1.35}.drv-b{font-weight:700}
.drv-pos{color:var(--pos)}.drv-warn{color:var(--warn)}.drv-danger{color:var(--danger)}.drv-info{color:var(--info)}.drv-sub{color:var(--fg-subtle)}
.drv svg,.drv-over svg{flex-shrink:0}
.drv-row{display:flex;align-items:center;gap:10px;min-width:0}.drv-row.top{align-items:flex-start}.drv-row.base{align-items:baseline}.drv-row.wrap{flex-wrap:wrap}
.drv-grow{flex:1 1 0;min-width:0}
.drv-col{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.drv-body{flex:1 0 auto;display:flex;flex-direction:column;gap:16px;padding-bottom:18px}
.drv-body>*{min-width:0}
.drv-down{margin-top:auto}
.drv-bar{height:5px;margin-bottom:0;background:var(--surface-3)}.drv-bar>div{height:5px;background:var(--accent)}
.drv-edge{margin-inline:calc(-1*var(--drv-side,16px))}
.drv-top{margin-top:calc(-1*var(--drv-up,16px))}
.drv-tabs{display:flex;background:var(--surface);border-bottom:1px solid var(--border-strong);padding:0 16px}
.drv-tabs button{flex:1 1 0;min-width:0;min-height:56px;display:flex;align-items:center;justify-content:center;gap:8px;border:0;border-bottom:3px solid transparent;background:none;color:var(--fg-muted);font:inherit;font-weight:700;cursor:pointer}
.drv-tabs button[aria-selected=true]{color:var(--accent);border-color:var(--accent)}
.drv-card{background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:var(--shadow);padding:14px 16px;min-width:0}
.drv-card.next{border:2px solid var(--accent);padding:4px 16px 14px}
.drv-card.flat{box-shadow:none}
.drv-note{background:var(--surface);border:1.5px solid var(--border-strong);border-radius:14px;padding:12px 14px}
.drv-btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:56px;padding:8px 14px;border-radius:14px;border:1.5px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font:inherit;font-size:1.125rem;font-weight:700;line-height:1.2;text-align:center;text-decoration:none;cursor:pointer;min-width:0;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.drv-btn:hover{background:var(--surface-2)}
.drv-btn.p{background:var(--accent);border-color:var(--accent);color:var(--accent-fg);box-shadow:var(--glow)}.drv-btn.p:hover{filter:brightness(1.06)}
.drv-btn.w{width:100%}
.drv-btn.h{min-height:72px;font-size:1.3125rem}
.drv-btn.hh{min-height:92px;font-size:1.3125rem}
.drv-btn.t{min-height:78px;font-size:1.0625rem;padding-inline:9px}
.drv-btn.q{padding-inline:0;border-color:transparent;background:none;font-weight:600;font-size:1.0625rem;text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1.5px;text-decoration-color:var(--fg-subtle)}
.drv-btn.s{padding-inline:8px}.drv-btn.q.s{white-space:nowrap}
.drv-btn[aria-disabled=true]{background:var(--surface-3);border-color:var(--border-strong);color:var(--fg-muted);box-shadow:none;cursor:default;filter:none}
.drv-btn[aria-pressed=true]{border:2.5px solid var(--accent);background:var(--accent-soft)}
.drv-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(8.6rem,100%),1fr));gap:12px}
.drv-aside{display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px}
.drv-bare:not(.drv-row,.drv-stop,.drv-strip){display:block}
.drv-bare{width:100%;border:0;background:none;padding:0;color:inherit;font:inherit;text-align:start;cursor:pointer;-webkit-tap-highlight-color:transparent}
.drv :is(button,a,input,textarea,canvas,[tabindex]):focus-visible,.drv-over :is(button,[tabindex]):focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.drv-no{display:inline-flex;align-items:center;justify-content:center;min-width:36px;height:36px;padding:0 7px;border-radius:10px;font:700 1.125rem/1 var(--font-mono);background:var(--surface-3);color:var(--fg)}
.drv-no.on{background:var(--accent);color:var(--accent-fg)}
.drv-list{border-top:1px solid var(--border-strong)}
.drv-list>li+li,.drv-li{border-top:1px solid var(--border-strong)}
.drv-card .drv-btn.q{text-align:start}
.drv-head{flex:1 1 5.5rem;min-width:0}
.drv-stop{display:grid;grid-template-columns:minmax(36px,auto) minmax(0,1fr) auto;gap:12px;align-items:center;min-height:68px;padding:9px 0}
.drv-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 11px 2px 9px;border-radius:999px;font-size:1rem;line-height:1.5;font-weight:700;background:var(--surface-3);color:var(--fg-muted)}
.drv-chip.info{background:var(--info-soft);color:var(--info)}.drv-chip.pos{background:var(--pos-soft);color:var(--pos)}.drv-chip.solid{background:var(--danger);color:var(--accent-fg)}
.drv-say{display:flex;align-items:flex-start;gap:10px;padding:13px 14px;border-radius:14px;background:var(--info-soft)}.drv-say>svg{margin-top:1px;color:var(--info)}
.drv-say.warn{background:var(--warn-soft)}.drv-say.warn>svg{color:var(--warn)}
.drv-say.danger{background:var(--danger-soft);border:1.5px solid var(--danger)}.drv-say.danger>svg{color:var(--danger)}
.drv-band{display:grid;grid-template-columns:30px minmax(0,1fr);gap:12px;padding:16px;background:var(--danger);color:var(--accent-fg)}
.drv-strip{display:flex;align-items:center;gap:10px;min-height:56px;padding:8px 12px 8px 16px;background:var(--warn-soft);line-height:1.3;color:var(--fg)}.drv-strip>svg:first-child{color:var(--warn)}
.drv-strip.sent{min-height:48px;background:var(--pos-soft)}.drv-strip.sent>svg:first-child{color:var(--pos)}
.drv-foot{position:sticky;bottom:0;z-index:3;margin-inline:calc(-1*var(--drv-side,16px));margin-bottom:calc(-1*var(--drv-down,16px));padding:12px var(--drv-side,16px) calc(16px + env(safe-area-inset-bottom,0px));background:var(--surface);border-top:1px solid var(--border-strong);display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.drv-items{font-size:1.1875rem;line-height:1.35}.drv-items li{display:grid;grid-template-columns:minmax(1.1rem,auto) minmax(0,1fr);gap:10px;padding:3px 0}
.drv-pick{display:flex;align-items:center;gap:13px;width:100%;min-height:56px;padding:6px 14px;border-radius:14px;border:1.5px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font:inherit;font-weight:700;font-size:1.125rem;line-height:1.25;text-align:start;cursor:pointer}
.drv-pick>i{width:24px;height:24px;flex-shrink:0;border-radius:50%;border:2px solid var(--fg-subtle);background:var(--surface)}
.drv-pick[aria-checked=true]{border:2.5px solid var(--accent);background:var(--accent-soft)}.drv-pick[aria-checked=true]>i{border:8px solid var(--accent)}
.drv-tick{display:flex;align-items:center;gap:14px;width:100%;min-height:76px;padding:10px 16px;border-radius:14px;border:1.5px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font:inherit;font-size:1.25rem;font-weight:700;text-align:start;cursor:pointer}
.drv-box{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;flex-shrink:0;border-radius:9px;border:2px solid var(--fg-subtle);background:var(--surface);color:var(--accent-fg)}
[aria-checked=true]>.drv-box,[aria-pressed=true]>.drv-box{background:var(--accent);border-color:var(--accent)}
.drv-field{display:grid;grid-template-columns:minmax(0,1fr);gap:7px}.drv-field label{font-weight:700}
.drv-field input{width:100%;min-width:0;min-height:56px;padding:0 16px;border:1.5px solid var(--fg-subtle);border-radius:14px;background:var(--surface);color:var(--fg);font:inherit;font-size:1.125rem;font-weight:500}
.drv-field input[aria-invalid=true]{border:2px solid var(--danger)}
.drv-sign{position:relative;flex:1 1 14rem;min-height:14rem;border:2px solid var(--fg-subtle);border-radius:14px;background:#fff;color:#17171c;overflow:hidden}
.drv-sign canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
.drv-sign span{position:absolute;top:10px;inset-inline-start:14px;color:#55555f;pointer-events:none}
.drv-sign i{position:absolute;inset-inline:11%;bottom:21%;border-top:2px solid #d5d5dd;pointer-events:none}
.drv-photo{display:block;width:100%;max-height:26rem;object-fit:contain;border-radius:14px;background:var(--surface-3)}
.drv-end{display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;padding:56px 8px}
.drv-end>span{display:flex;align-items:center;justify-content:center;width:60px;height:60px;border-radius:14px;background:var(--surface-3);color:var(--fg-muted)}
.drv-end>b{font-size:1.3125rem}
.drv-end p{max-width:20rem;text-wrap:balance}
.drv-result{box-sizing:border-box;width:auto;position:fixed;z-index:20;inset-inline:10px;bottom:calc(14px + env(safe-area-inset-bottom,0px));max-width:540px;margin-inline:auto;padding:12px 12px 6px 14px;border-radius:18px;border:2px solid var(--pos);background:var(--surface);box-shadow:var(--shadow-lg)}.drv-result.kept{border-color:var(--warn)}.drv-result.not{border-color:var(--danger)}
.drv-over{position:fixed;inset:0;z-index:60;background:var(--scrim);font-size:1.0625rem;line-height:1.4}
.drv-over>section{background:var(--danger);box-shadow:var(--shadow-lg);padding-bottom:16px;padding-top:env(safe-area-inset-top,0px)}
.drv-over>section>div{max-width:560px;margin-inline:auto}
.drv-over .drv-btn{margin-inline:16px;width:calc(100% - 32px)}
.drv-map{min-height:22rem}
.drv-spin{animation:drv-spin 1.1s linear infinite}
@keyframes drv-spin{to{transform:rotate(360deg)}}
[dir="rtl"] .drv-flip{transform:scaleX(-1)}
@media (max-height:700px){.drv .drv-huge{font-size:1.5rem}.drv-btn.hh{min-height:72px}.drv-btn.t{min-height:56px}.drv-body{gap:10px}.drv-body.tight .drv-tall{display:none}.drv-items{font-size:1.0625rem}}
@media (min-width:700px){.drv-foot{margin-inline:0;border:1px solid var(--border-strong);border-bottom:0;border-radius:14px 14px 0 0;padding-inline:16px}.drv-edge{margin-inline:0}.drv-top{margin-top:0}}
@media (prefers-reduced-motion:reduce){.drv-spin{animation:none}}
@media (prefers-reduced-motion:no-preference){.drv-btn{transition:background .12s,filter .12s}}
`;

export const Look = (): ReactNode => <style>{CSS}</style>;
