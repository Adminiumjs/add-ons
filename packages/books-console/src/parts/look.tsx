/** The look the host's parts have no part for. Every colour is the dashboard's own, so dark and the accents follow by themselves; every side is a start or an end, so it reads from the right as well. */
import type { ReactNode } from 'react';

const CSS = `
.bc{display:flex;flex-direction:column;gap:14px;margin-inline:auto;width:100%;min-width:0;font-size:13px;line-height:1.5;color:var(--fg)}
.bc h2,.bc h3,.bc p,.bc ul,.bc ol,.bc dl,.bc dd{margin:0;padding:0}.bc ul,.bc ol{list-style:none}
.bc b{font-weight:700}
.bc-card{background:var(--surface);border:1px solid var(--border-strong);border-radius:14px;box-shadow:var(--shadow);min-width:0}
.bc-pad{padding:18px 20px;display:flex;flex-direction:column;gap:14px}
.bc-flat{overflow:hidden}
.bc-row{display:flex;align-items:center;gap:12px;min-width:0}.bc-top{align-items:flex-start}.bc-wrap{flex-wrap:wrap}.bc-grow{flex:1;min-width:0}.bc-wide{flex:1 1 210px;min-width:0}
.bc-line{padding:14px 20px}.bc-line+.bc-line,.bc-over{border-top:1px solid var(--border)}
.bc-mut{color:var(--fg-muted)}.bc-small{font-size:12.5px}.bc-nw{white-space:nowrap}.bc-any{overflow-wrap:anywhere}
.bc-h2{font-size:14.5px;font-weight:700}.bc-big{font-size:23px;font-weight:800;letter-spacing:-.02em;line-height:1.25;text-wrap:balance}.bc-mid{font-size:19px;font-weight:800;letter-spacing:-.02em;line-height:1.3;text-wrap:balance}
.bc-f{font-variant-numeric:tabular-nums;white-space:nowrap}
.bc-m{font-family:var(--font-mono,"JetBrains Mono",ui-monospace,monospace);font-variant-numeric:tabular-nums;font-size:.96em;overflow-wrap:anywhere}
.bc-tile{width:46px;height:46px;border-radius:14px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.bc-chip{display:inline-flex;width:fit-content;align-items:center;gap:5px;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:700;line-height:18px;white-space:nowrap}
.bc-neutral{color:var(--fg-muted);background:var(--surface-3)}.bc-accent{color:var(--accent);background:var(--accent-soft)}
.bc-pos{color:var(--pos);background:var(--pos-soft)}.bc-warn{color:var(--warn);background:var(--warn-soft)}.bc-danger{color:var(--danger);background:var(--danger-soft)}.bc-info{color:var(--info);background:var(--info-soft)}
.bc-ink-pos{color:var(--pos)}.bc-ink-warn{color:var(--warn)}.bc-ink-danger{color:var(--danger)}.bc-ink-info{color:var(--info)}.bc-ink-neutral{color:var(--fg-muted)}
.bc-icon{display:block;flex-shrink:0}
.bc-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px;align-items:stretch}
.bc-three{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:12px}
.bc-aside{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,340px);gap:14px;align-items:start}
.bc-kv{display:grid;gap:0}.bc-kv>div{display:flex;gap:12px;justify-content:space-between;padding:8px 0;align-items:baseline}.bc-kv>div+div{border-top:1px solid var(--border)}.bc-kv dt{color:var(--fg-muted);min-width:0;overflow-wrap:anywhere}.bc-kv dd{font-weight:600;text-align:end;flex-shrink:0;max-width:66%;overflow-wrap:anywhere}
.bc-sum{display:flex;gap:12px;align-items:baseline;border-top:2px solid var(--fg-subtle);padding-top:10px;margin-top:6px}
.bc-step{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;flex-shrink:0}
.bc-now{background:var(--accent);color:var(--accent-fg)}.bc-later{box-shadow:none;background:var(--surface-2)}
.bc-copy{display:flex;align-items:center;min-height:36px;padding:7px 12px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface-2);flex:1 1 220px;min-width:0}
.bc-lines{width:100%;border-collapse:collapse}.bc-lines th{font-weight:600;font-size:12px;color:var(--fg-muted);text-align:start;padding:8px 20px;background:var(--surface-2);border-block:1px solid var(--border)}.bc-lines td{padding:11px 20px;border-top:1px solid var(--border);vertical-align:middle}.bc-lines tr:first-child td{border-top:0}
.bc-then{width:100%;border-collapse:collapse}.bc-then th,.bc-then td{padding:8px 0;vertical-align:baseline;text-align:start;font-weight:400}.bc-then th+th,.bc-then td{text-align:end;padding-inline-start:12px}.bc-then td{font-weight:600}.bc-then thead th{font-size:12px;font-weight:600;color:var(--fg-muted);padding-top:0}.bc-then tbody tr{border-top:1px solid var(--border)}.bc-then tbody th{color:var(--fg-muted);overflow-wrap:anywhere}
.bc-link{color:var(--accent);font-weight:600;text-decoration:underline;text-underline-offset:3px;background:none;border:0;padding:0;font-size:inherit;font-family:inherit;cursor:pointer;text-align:start}
.bc-link:focus-visible,.bc summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}
.bc summary{cursor:pointer;font-weight:600}
.bc-docs a{color:inherit;text-decoration:none}.bc-docs a:hover{text-decoration:underline;text-underline-offset:3px}.bc-docs tr:hover td{background:var(--surface-2)}.bc-docs td{vertical-align:top}.bc-docs th:nth-child(1){width:104px}.bc-docs th:nth-child(3){width:190px}.bc-docs th:nth-child(4){width:120px}.bc-docs th:nth-child(5){width:230px}.bc-lines .bc-end{text-align:end}
.bc-fix{flex-shrink:0}.bc-only-small{display:none}
.bc-scroll{overflow-x:auto;max-width:100%}
.bc-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (max-width:620px){.bc-headword{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}}
[dir="rtl"] .bc-flip{transform:scaleX(-1)}
.bc[lang^="ar"] *,.bc[lang^="ar"]{letter-spacing:0}
@container bc (max-width:760px){.bc-aside{grid-template-columns:minmax(0,1fr)}}
@container bc (max-width:620px){
.bc-lines,.bc-lines tbody,.bc-lines tr,.bc-lines td{display:block;width:100%}.bc-lines thead{display:none}.bc-lines tr{padding:12px 16px;border-top:1px solid var(--border)}.bc-lines tr:first-child{border-top:0}.bc-lines td{padding:4px 0;border:0}.bc-only-small{display:inline}.bc-lines td.bc-end{text-align:start}.bc-docs td.bc-end{text-align:end}
.bc-docs tr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px}.bc-docs td{width:auto;padding:0}.bc-docs td:nth-child(1){order:4}.bc-docs td:nth-child(2){display:contents}.bc-docs td:nth-child(2)>a{order:1}.bc-docs td:nth-child(2)>div{order:3;grid-column:1/-1}.bc-docs td:nth-child(4){order:2;font-weight:700}.bc-docs td:nth-child(3){order:5}.bc-docs td:nth-child(5){order:6;grid-column:1/-1}.bc-docs a{display:block;min-height:24px}
.bc-line{padding:14px 16px}.bc-pad{padding:16px}.bc-acts{width:100%}.bc-acts button{min-height:44px;flex:1 1 auto}.bc-big{font-size:20px}
}
`;

/** The words of a button in the page's head: on a phone its picture stands alone, so the title keeps its room, and a screen reader still says them. */
export function HeadWord({ children }: { children: ReactNode }): ReactNode {
  return <span className="bc-headword">{children}</span>;
}

/** The width a page takes: the box its parts measure themselves by, not the window. */
export function Frame({ width = 960, tag, children }: { width?: number; tag: string; children: ReactNode }): ReactNode {
  return (
    <div style={{ containerType: 'inline-size', containerName: 'bc' }}>
      <style>{CSS}</style>
      <div className="bc" lang={tag} style={{ maxWidth: width }}>
        {children}
      </div>
    </div>
  );
}
