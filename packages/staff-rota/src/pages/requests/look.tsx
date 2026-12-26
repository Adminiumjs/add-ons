/** How the requests look: a card for each, two people beside each other, and one press for an answer. Every name begins with `srq-`. */
import type { ReactNode } from 'react';

const CSS = `
.srq{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;max-width:980px;font-size:0.875rem;line-height:1.45;color:var(--fg);overflow-wrap:anywhere}
.srq *{box-sizing:border-box}
.srq p,.srq h2{margin:0}
.srq h2{font-size:0.9375rem;font-weight:700}
.srq-row{display:flex;align-items:center;gap:9px;min-width:0}
.srq-row.wrap{flex-wrap:wrap}
.srq-grow{flex:1 1 0;min-width:0}
.srq-mut{color:var(--fg-muted)}
.srq-when{text-align:end}
.srq-n{font-family:var(--font-mono);font-variant-ligatures:none;white-space:nowrap}
.srq-title{font-size:1.0625rem;font-weight:800;letter-spacing:-.01em}
.srq svg{flex-shrink:0}
.srq-card{background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:var(--shadow);padding:16px 18px;display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.srq-box{border:1px solid var(--border-strong);border-radius:12px;padding:12px 14px;display:grid;align-content:start;gap:10px;background:var(--surface-2);min-width:0}
.srq-shift{border-radius:8px;padding:8px 11px;background:var(--surface-3)}
.srq-pair{display:grid;grid-template-columns:minmax(0,1fr) 40px minmax(0,1fr);gap:10px;align-items:stretch}
.srq-pair>span{display:grid;place-items:center;color:var(--fg-muted)}
.srq-many{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:14px}
.srq-face{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex-shrink:0;border-radius:50%;background:var(--surface-3);font-size:0.6875rem;font-weight:700}
.srq-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:0.75rem;font-weight:600;background:var(--surface-3);color:var(--fg-muted);white-space:nowrap}
.srq-chip.info{background:var(--info-soft);color:var(--info)}.srq-chip.pos{background:var(--pos-soft);color:var(--pos)}.srq-chip.danger{background:var(--danger-soft);color:var(--danger)}
.srq-note{display:flex;align-items:flex-start;gap:9px;padding:10px 13px;border-radius:10px;background:var(--info-soft)}
.srq-note>svg{margin-top:1px;color:var(--info)}
.srq-note.warn{background:var(--warn-soft)}.srq-note.warn>svg{color:var(--warn)}
.srq-note.danger{background:var(--danger-soft)}.srq-note.danger>svg{color:var(--danger)}
.srq-note.pos{background:var(--pos-soft)}.srq-note.pos>svg{color:var(--pos)}
.srq-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:36px;padding:6px 14px;border-radius:10px;border:1px solid var(--fg-subtle);background:var(--surface);color:var(--fg);font:inherit;font-weight:600;cursor:pointer}
.srq-btn:hover{background:var(--surface-2)}
.srq-btn.main{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.srq-btn.main:hover{filter:brightness(1.06)}
.srq-btn[aria-disabled=true]{background:var(--surface-3);border-color:var(--border-strong);color:var(--fg-muted);cursor:default;filter:none}
.srq :is(button,input):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.srq-acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}
.srq-field{display:grid;gap:5px;flex:1 1 240px;font-weight:600}
.srq-field input{min-height:36px;padding:6px 11px;border:1px solid var(--fg-subtle);border-radius:10px;background:var(--surface);color:var(--fg);font:inherit;font-weight:400;width:100%}
.srq ul{margin:0;padding:0;list-style:none}
.srq-breaks li{display:flex;gap:7px;align-items:flex-start}
.srq-breaks svg{margin-top:2px;color:var(--warn)}
@media (max-width:700px){.srq{font-size:1rem}.srq h2{font-size:1.0625rem}.srq-card{padding:14px}.srq-pair{grid-template-columns:minmax(0,1fr)}.srq-pair>span svg{transform:rotate(90deg)}.srq-btn{min-height:48px;flex:1 1 auto}.srq-field input{min-height:48px}.srq-chip{font-size:0.875rem}.srq-when{flex:1 0 100%;text-align:start}}
`;

export const Look = (): ReactNode => <style>{CSS}</style>;
