/**
 * How the page looks. An add-on ships no stylesheet, and the dashboard's own
 * classes are only those it uses itself, so the invoice's paper and the cards
 * beside it stand here, in the dashboard's colours. Every name begins with
 * `rei-`. On paper only the invoice is printed, in black on white.
 */
import type { ReactNode } from 'react';

export const CSS = `
.rei{font-size:13px;line-height:1.45;color:var(--fg)}
.rei *,.rei-print *{box-sizing:border-box}
.rei-two{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;align-items:start}
.rei-side{display:flex;flex-direction:column;gap:12px;position:sticky;top:12px}
.rei-card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px}
.rei-card h2{font-size:14px;font-weight:700;margin:0 0 8px}
.rei-card p{margin:0 0 8px}.rei-card p:last-child{margin-bottom:0}
.rei-muted{color:var(--fg-muted)}
.rei-small{font-size:12px}
.rei-tech{margin-bottom:8px}.rei-tech summary{cursor:pointer;color:var(--fg-muted)}
.rei-tech dl{margin:8px 0 0}.rei-tech dt{color:var(--fg-muted);font-size:12px}.rei-tech dd{margin:0 0 6px;overflow-wrap:anywhere}
.rei-drop{display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;padding:56px 24px;border:1.5px dashed var(--border-strong);border-radius:18px;background:var(--surface);max-width:760px;margin:0 auto}
.rei-drop.over{border-color:var(--accent);background:var(--accent-soft)}
.rei-drop h2{font-size:18px;font-weight:800;margin:0;letter-spacing:-.01em}
.rei-drop p{margin:0;max-width:52ch;color:var(--fg-muted)}
.rei-drop svg{width:30px;height:30px;color:var(--fg-muted)}
.rei-refused{max-width:760px;margin:0 auto 14px}
.rei-choices{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.rei-verdict{display:flex;gap:9px;align-items:flex-start;font-weight:700;font-size:14px;margin:0 0 10px}
.rei-verdict svg{flex:none;width:18px;height:18px;margin-top:1px}
.rei-verdict.fits svg{color:var(--pos)}.rei-verdict.look svg{color:var(--warn)}.rei-verdict.wrong svg{color:var(--danger)}
.rei-points{list-style:none;margin:0 0 10px;padding:0;display:flex;flex-direction:column;gap:8px}
.rei-points li{display:flex;gap:8px;align-items:flex-start;overflow-wrap:anywhere}
.rei-points svg{flex:none;width:15px;height:15px;margin-top:2px}
.rei-points .wrong svg{color:var(--danger)}.rei-points .look svg{color:var(--warn)}
.rei-paper{padding:30px 32px;overflow-wrap:anywhere}
.rei-top{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;margin-bottom:22px}
.rei-top h1{font-size:22px;font-weight:800;letter-spacing:-.02em;margin:0 0 2px}
.rei-num{font-variant-numeric:tabular-nums}
.rei-mono{font-family:var(--font-mono),monospace;font-size:12.5px;font-variant-ligatures:none}
.rei-dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 14px;margin:0}
.rei-dl dt{color:var(--fg-muted)}.rei-dl dd{margin:0}
.rei-people{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:20px;margin-bottom:22px}
.rei h3,.rei-print h3{font-size:11.5px;font-weight:700;color:var(--fg-muted);margin:0 0 5px}
.rei-row{display:contents}
.rei-people .rei-dl,.rei-people .rei-row{display:block}
.rei-people .rei-row:not(.rei-long)>*{display:inline}
.rei-people .rei-row:not(.rei-long) dd::before{content:' '}
.rei-acts{display:none}.rei-acts-top{display:inline-flex;gap:8px}
.rei-name{font-weight:700;font-size:14px}
.rei-part{margin-bottom:22px}
.rei-part:last-child{margin-bottom:0}
.rei-table{width:100%;border-collapse:collapse}
.rei-table th{font-size:11.5px;font-weight:600;color:var(--fg-muted);text-align:start;padding:7px 8px;border-bottom:1.5px solid var(--border-strong);vertical-align:bottom}
.rei-table td{padding:9px 8px;border-bottom:1px solid var(--border);vertical-align:top}
.rei-table .end{text-align:end;white-space:nowrap}
.rei-table th{white-space:nowrap}
.rei-table th:first-child,.rei-table td:first-child{padding-inline-start:0}
.rei-table th:last-child,.rei-table td:last-child{padding-inline-end:0}
.rei-table .wide{min-width:180px;width:46%}
.rei-table .apart td{color:var(--fg-muted)}
.rei-line{font-weight:600}
.rei-pre{white-space:pre-line}
.rei .rei-more,.rei-print .rei-more{display:block;color:var(--fg-muted);font-size:12px;padding:4px 0}
.rei-sums{margin-inline-start:auto;width:min(340px,100%)}
.rei-sums div{display:flex;justify-content:space-between;gap:18px;padding:4px 0}
.rei-sums .rei-num{white-space:nowrap}
.rei-sums .big{border-top:1.5px solid var(--border-strong);margin-top:4px;padding-top:9px;font-weight:800;font-size:16px}
.rei-pay{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px}
.rei-box{border:1px solid var(--border);border-radius:10px;padding:12px}
.rei-files{list-style:none;margin:0;padding:0}
.rei-files li{display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--border)}
.rei-files li:last-child{border-bottom:0}.rei-files .grow{flex:1;min-width:0}
.rei-rest{margin:0;display:grid;gap:7px}
.rei-rest dt{color:var(--fg-muted);font-size:12px}.rei-rest dd{margin:0}
.rei-print{display:none}
@media (max-width:1080px){.rei-two{grid-template-columns:minmax(0,1fr)}.rei-side{position:static;order:-1}}
@media (max-width:640px){
.rei-acts-top{display:none}.rei-acts{display:flex;gap:8px;margin-bottom:12px}
.rei-paper{padding:18px 16px}
.rei-drop{padding:34px 16px}
.rei-table thead{display:none}
.rei-table,.rei-table tbody{display:block}
.rei-table tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 12px;padding:11px 0;border-bottom:1px solid var(--border)}
.rei-table td{display:block;border:0;padding:0}
.rei-table .wide{grid-column:1/-1;width:auto;min-width:0}
.rei-table .end{text-align:start;white-space:normal}
.rei-table td[data-name]::before{content:attr(data-name);display:block;font-size:11px;color:var(--fg-muted)}
}
@media print{
@page{size:A4;margin:14mm}
body.rei-printing>*:not(.rei-print){display:none!important}
html:has(body.rei-printing),body.rei-printing{background:#fff!important;color-scheme:light!important}
body.rei-printing>.rei-print{--fg:#000;--fg-muted:#444;--border:#ccc;--border-strong:#555;--surface:#fff;display:block;color:#000;background:#fff;font:11.5px/1.4 var(--font-sans),sans-serif}
.rei-print .rei-paper{padding:0;border:0}
.rei-print .rei-table thead{display:table-header-group}
.rei-print .rei-table{display:table}.rei-print .rei-table tbody{display:table-row-group}
.rei-print .rei-table tr{display:table-row;break-inside:avoid}
.rei-print .rei-table td{display:table-cell;border-bottom:1px solid #ccc;padding:6px 8px}
.rei-print .rei-table td:first-child{padding-inline-start:0}.rei-print .rei-table td:last-child{padding-inline-end:0}
.rei-print .rei-table .end{text-align:end;white-space:nowrap}
.rei-print .rei-table td[data-name]::before{content:none}
.rei-print .rei-sums,.rei-print .rei-box,.rei-print .rei-people{break-inside:avoid}
.rei-print button{display:none}
.rei-print .rei-card:not(.rei-paper){margin-top:18px;padding:10px 0 0;border:0;border-top:1px solid #ccc;border-radius:0;break-inside:avoid}
.rei-print ul{padding:0}
.rei-print .rei-foot{margin-top:18px;color:#444}
}
`;

export const Look = (): ReactNode => <style>{CSS}</style>;
